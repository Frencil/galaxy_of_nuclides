"use strict";

var cacheKey = "2026-12-05T13:07:26";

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
                    d3.select("#column_overlays").style("display", null);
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

// Choose the layout (see display.layout) and return the scale that fits it into the viewport (never
// below 1). Each side column can collapse into an overlay on its own: of the four layouts (neither,
// right only, left only, or both collapsed) the one with the largest scale wins, and among those tied
// for it (e.g. when the viewport's height limits the scale) the widest, so columns stay expanded
// wherever they fit. Nothing collapses if the full layout's scale is at least
// display.collapse_below_scale.
function computeScale(){
    display.available_width = window.innerWidth
        || document.documentElement.clientWidth
        || document.getElementsByTagName('body')[0].clientWidth;
    display.available_height = window.innerHeight
        || document.documentElement.clientHeight
        || document.getElementsByTagName('body')[0].clientHeight;
    var vw = display.available_width, vh = display.available_height;
    var left = display.regions.questions.w, right = display.regions.key.regions.slider.w;
    var layouts = [ { left: false, right: false }, { left: false, right: true },
                    { left: true,  right: false }, { left: true,  right: true } ];
    layouts.forEach(function(l){
        l.w = display.area.w - (l.left ? left : 0) - (l.right ? right : 0);
        l.scale = Math.min(vw / l.w, vh / display.area.h);
    });
    var best = layouts[0];
    if (best.scale < display.collapse_below_scale){
        layouts.forEach(function(l){
            // Listed widest first, so a layout replaces the best only if it's clearly larger in scale
            if (l.scale > best.scale * 1.001){ best = l; }
        });
    }
    display.layout = { collapse_left: best.left, collapse_right: best.right,
                       offset_x: best.left ? left : 0, w: best.w };
    return Math.max(best.scale, 1);
}

// Collapsed layout: build the collapsed side column overlays and the buttons that open and close them,
// positioned level with the SVG (see positionColumnOverlays). Each column is an HTML panel (so it can blur what's behind it) holding its
// own SVG, into which its region is drawn. Hidden until the application has loaded.
function buildColumnOverlays(){
    var s = display.scale;
    var container = d3.select("body").append("div").attr("id", "column_overlays")
        .style("display", display.ready ? null : "none");
    positionColumnOverlays();
    var buttonSize = function(button, w, h, font){
        button.style("width", w * s + "px").style("height", h * s + "px").style("font-size", font * s + "px");
    };
    [ { side: "left",  w: display.regions.questions.w,           label: "?",       title: "Questions" },
      { side: "right", w: display.regions.key.regions.slider.w,  label: "⏲\uFE0E", title: "Elapsed time slider" }
    ].filter(function(c){ return display.layout["collapse_" + c.side]; }).forEach(function(c){
        var column = container.append("div").attr("id", "column_" + c.side).attr("class", "side_column " + c.side)
            .style("width", c.w * s + "px").style("height", display.area.h * s + "px");
        column.append("svg").attr("id", "column_" + c.side + "_svg")
            .attr("width", c.w * s).attr("height", display.area.h * s);
        // The close button's × is drawn (not a text glyph) so it sits exactly centered in any font
        var close = column.append("button").attr("class", "column_button close " + c.side)
            .attr("title", "Close").attr("aria-label", "Close")
            .style("top", 1.5 * s + "px")
            .on("click", function(){ display.closeColumns(); });
        var cross = close.append("svg").attr("viewBox", "0 0 10 10")
            .attr("width", 4 * s).attr("height", 4 * s);
        cross.append("path").attr("d", "M2,2L8,8M8,2L2,8");
        buttonSize(close, 10, 10, 6);
        var open = container.append("button").attr("id", "open_" + c.side).attr("class", "column_button open " + c.side)
            .attr("title", c.title).text(c.label)
            .style("bottom", 1.5 * s + "px")
            .on("click", function(){ display.openColumn(c.side); });
        buttonSize(open, 10, 10, 6);
    });
}

// Keep the side column overlays (if any) level with the SVG, but spanning the full width of the
// viewport: the SVG is centered, and when its height limits the scale there are empty margins beside it.
// The buttons and columns sit at the viewport's edges rather than over the content's edges.
function positionColumnOverlays(){
    var svg = document.getElementById("galaxy_of_nuclides").getBoundingClientRect();
    d3.select("#column_overlays")
        .style("left", "0px").style("top", svg.top + "px")
        .style("width", document.documentElement.clientWidth + "px").style("height", svg.height + "px");
}

// Size the SVG for the current scale and layout, purge all top-level <g> (and any side column overlays),
// and rebuild the region groups, the curtain, and the title (from the logo, which must already be loaded
// into display.logo_xml)
function buildRegions(){
    d3.select("#galaxy_of_nuclides")
        .style("width", (display.layout.w * display.scale) + "px")
        .style("height", (display.area.h * display.scale) + "px");
    d3.selectAll("g").remove();
    d3.select("#column_overlays").remove();
    if (display.layout.collapse_left || display.layout.collapse_right){ buildColumnOverlays(); }

    // Initialize all defined regions. A region marked as an overlay whose side is collapsed is drawn into
    // its side column's SVG instead. When the left column is collapsed, top-level regions shift left past
    // it; the title, curtain and stage, which start at or inside that column, start at the left edge.
    var initRegions = function(regions, parent, top){
        for (var region in regions){
            (function(region){
                var r = regions[region], x = r.x, p = parent;
                if (r.overlay && display.layout["collapse_" + r.overlay]){
                    p = "#column_" + r.overlay + "_svg";
                    x = 0;
                } else if (top){
                    x = Math.max(0, r.x - display.layout.offset_x);
                }
                var translate = "translate(" + x * display.scale + ","
                                             + r.y * display.scale + ")";
                d3.select(p).append("g")
                    .attr("id", region)
                    .attr("transform", translate);
                if (r.regions !== undefined){
                    initRegions(r.regions, '#' + region, false);
                }
            })(region);
        }
    };
    initRegions(display.regions, "#galaxy_of_nuclides", true);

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
    var previous = display.layout, scale = computeScale();
    if (Math.abs(scale - display.scale) < 0.001 && previous.collapse_left == display.layout.collapse_left
        && previous.collapse_right == display.layout.collapse_right){
        positionColumnOverlays();
        return;
    }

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

    // Reload the question without transitions or a new history entry. questions.current is reset so the
    // reload treats the key's scales (redrawn hidden) as needing to be shown.
    var transition_speed = display.transition_speed;
    display.transition_speed = 0;
    questions.current = questions.cache.setup;
    if (question.element_specific){ display.next_element = display.current_element; }
    // The elapsed time is restored last: a question may move the slider as it loads (e.g. How do Atoms
    // Decay? sets it to the shown nuclide's half-life), but a redraw shouldn't change it.
    questions.call(question_id, function(){
        questions.finalize(true);
        display.transition_speed = transition_speed;
    }, state, function(){
        // Move the slider without leaving it highlighted
        if (elapsed_time_exp != null){
            display.time_slider.slideToExponent(elapsed_time_exp);
            display.time_slider.highlightSlider(false);
        } else {
            display.time_slider.slideTo(display.time_slider.y_min, false);
            display.time_slider.highlightSlider(false);
        }
        display.setElapsedTimeExp(elapsed_time_exp);
    });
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
