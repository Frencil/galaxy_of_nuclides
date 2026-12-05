"use strict";

var cacheKey = "2026-12-05T11:31:57";

// Initialize master data object for matter
var matter = {
    min_halflife_exp:         0,
    max_halflife_exp:         0,
    max_neutrons:             0,
    max_neutron_spread:       0,
    absolute_max_neutrons:    0,
    max_nuclides_per_element: 0,
    min_nuclides_per_element: 0,
    total_nuclides:           0,
    sprite_map_max:           0,
    element_name_map: {},
    nuclide_name_map: {},
    nuclideExists: function(protons, neutrons){
        if (typeof this.elements[protons] == 'undefined' || typeof this.elements[protons].nuclides[neutrons] == 'undefined'){
            return false;
        } else {
            return true;
        }
    }
};

// Initialize palette
var palette = new Palette();

// Initialize questions
var questions = new Questions();
questions.cache['setup'] = { title: "Loading...", scale: null };

// Primary setup function (chain of callbacks fired on page load)
function setup(){
    initializeApplication(function(){
        d3.select("#curtain_text").text("loading...");
        loadElements(function(){
            d3.select("#curtain_text").text("loading....");
            loadNuclides(function(){
                d3.select("#curtain_text").text("loading.....");
                renderApplication(function(){
                    questions.finalize();
                    display.transition_speed = 0.8;
                    display.ready = true;
                    d3.select("#curtain_text").text("welcome!");
                    d3.select("#curtain").transition().duration(1000).style("opacity",0);
                    d3.timeout(function(){
                        d3.select("#curtain").style("display", "none");
                    }, 1100);
                });
            });
        });
    });
}

// d3.csv attaches a `columns` property to the rows array; drop it so for...in
// loops over the rows (and matter.elements) only see the rows themselves
function csvRows(rows){
    delete rows.columns;
    return rows;
}

function loadElements(callback) {
    d3.csv("assets/data/elements.csv?r=" + cacheKey, function(d) {
        return new Element(d.protons, d.period, d.group, d.symbol, d.name, d.has_image, d.info);
    }).then(function(rows) {
        matter.elements = csvRows(rows);
        for (var e in matter.element_name_map){
            matter.element_name_map[e] = matter.elements[matter.element_name_map[e]];
        }
        callback();
    }, function(error) {
        console.log("Error loading elements: " + error);
    });
}

function loadNuclides(callback){
    d3.csv("assets/data/nuclides.csv?r=" + cacheKey, function(d) {
        var n = new Nuclide().setProtons(d.protons).setNeutrons(d.neutrons).setHalflife(d.halflife);
        if (typeof d.decay_modes != "undefined"){ n.setDecayModes(d.decay_modes); }
        return n;
    }).then(function(rows) {
        rows = csvRows(rows);
        for (var n in rows){
            matter.elements[rows[n].protons].addNuclide(rows[n]);
        }
        callback();
    }, function(error) {
        console.log("Error loading nuclides: " + error);
    });
}

// Scale an array of path stops and generate a path string
function pathString(path){
    var result = '';
    for (var s in path){
        var val = path[s] * display.scale;
        if (!(s % 2)){
            result += (s == 0 ? "M" : "L");
        }
        result += val + " ";
    }
    return result;
}

// Scale that fits the full layout area into the viewport (never below 1)
function computeScale(){
    display.available_width = window.innerWidth
        || document.documentElement.clientWidth
        || document.getElementsByTagName('body')[0].clientWidth;
    display.available_height = window.innerHeight
        || document.documentElement.clientHeight
        || document.getElementsByTagName('body')[0].clientHeight;
    return Math.max( Math.min( display.available_width / display.area.w,
                               display.available_height / display.area.h ), 1 );
}

// Size the SVG for the current scale, purge all top-level <g>, and rebuild the region groups, the
// curtain, and the title (from the logo, which must already be loaded into display.logo_xml)
function buildRegions(){
    d3.select("#galaxy_of_nuclides")
        .style("width", (display.area.w * display.scale) + "px")
        .style("height", (display.area.h * display.scale) + "px");
    d3.selectAll("g").remove();

    // Initialize all defined regions
    var initRegions = function(regions, parent){
        for (var region in regions){
            (function(region){
                var r = regions[region];
                var translate = "translate(" + r.x * display.scale + ","
                                             + r.y * display.scale + ")";
                d3.select(parent).append("g")
                    .attr("id", region)
                    .attr("transform", translate);
                if (r.regions !== undefined){
                    initRegions(r.regions, '#' + region);
                }
            })(region);
        }
    };
    initRegions(display.regions, "svg");

    display.regions.curtain.draw();
    display.regions.title.draw(document.importNode(display.logo_xml.documentElement, true));
}

function initializeApplication(callback){

    questions.current = questions.cache.setup;
    display.scale = computeScale();

    // Load the logo, then lay out the regions and draw the curtain and title
    // d3.svg fetches and parses the file as image/svg+xml
    d3.svg("assets/images/svg/logo.svg").then(function(xml) {
        display.logo_xml = xml;
        buildRegions();
        callback();
    });

}

// Fire all defined draw methods for regions
// NOTE: skip title and curtain since those are drawn ahead of time by buildRegions()
function drawRegions(regions){
    for (var region in regions){
        var r = regions[region];
        if (region != 'title' && region != 'curtain'){
            if (typeof r.init == "function"){ r.init(); }
            if (typeof r.draw == "function"){ r.draw(); }
        }
        if (r.regions !== undefined){
            drawRegions(r.regions);
        }
    }
}

function renderApplication(callback){

    drawRegions(display.regions);

    // Set elapsed time
    display.setElapsedTimeExp(null);

    // Parse the URL to determine which question to load first.
    // Default to "What is Nuclides.org?"
    var url = questions.parseUrl();
    if (url.id != null){
        if (url.element != null){ display.next_element = url.element; }
        questions.call(url.id, callback);
    } else {
        questions.call("what_is_nuclides_org", callback);
    }

}

// Redraw everything at a new scale when the viewport is resized. Everything is drawn in pixels already
// multiplied by display.scale, so a new scale means rebuilding every region and reloading the current
// question. Carried over: the current question (and element, on element pages), the elapsed time, and
// any question-specific state the question saves through its optional saveState() / restoreState(state)
// methods. In-flight animations and hover highlights are not carried over.
var resize_timer = null;
function scheduleRerender(){
    clearTimeout(resize_timer);
    resize_timer = setTimeout(rerenderApplication, 250);
}
window.addEventListener("resize", scheduleRerender);

function rerenderApplication(){
    // Wait until the initial load, and any question navigation, has finished
    if (!display.ready || questions.next != null){ scheduleRerender(); return; }
    var scale = computeScale();
    if (Math.abs(scale - display.scale) < 0.001){ return; }

    // Capture state
    var question = questions.current;
    var question_id = null;
    for (var id in questions.cache){
        if (questions.cache[id] === question && id != 'setup'){ question_id = id; }
    }
    if (question_id == null){ return; }
    var state = (typeof question.saveState == "function") ? question.saveState() : undefined;
    var elapsed_time_exp = display.elapsed_time_exp;

    // Stop the current question's animation and any transitions, then rebuild at the new scale
    questions.haltAnimation(question);
    d3.select("#galaxy_of_nuclides").selectAll("*").interrupt();
    display.scale = scale;
    buildRegions();
    d3.select("#curtain").style("display", "none");
    drawRegions(display.regions);

    // Restore the elapsed time (moving the slider without leaving it highlighted)
    if (elapsed_time_exp != null){
        display.time_slider.slideToExponent(elapsed_time_exp);
        display.time_slider.highlightSlider(false);
    }
    display.setElapsedTimeExp(elapsed_time_exp);

    // Reload the question without transitions or a new history entry. questions.current is reset so the
    // reload treats the key's scales (redrawn hidden) as needing to be shown.
    var transition_speed = display.transition_speed;
    display.transition_speed = 0;
    questions.current = questions.cache.setup;
    if (question.element_specific){ display.next_element = display.current_element; }
    questions.call(question_id, function(){
        questions.finalize(true);
        display.transition_speed = transition_speed;
    }, state);
}

// Listen for popstate events (users navigating history through browser controls)
// to make that navigation work as expected
window.onpopstate = function(event) {
    if (typeof event.state == "object"){
        if (typeof event.state.question == "string"){
            questions.call(event.state.question, function(){
                questions.finalize(true);
            });
        }
    }
};
