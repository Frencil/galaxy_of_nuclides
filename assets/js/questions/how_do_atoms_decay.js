"use strict";

questions.cache['how_do_atoms_decay'] = {

    title: "How do Atoms Decay?",

    scale: "nuclide",

    // Below the nuclide name and proton/neutron inputs (ending at the rule at y = 30.7) the right
    // column stacks, with equal 4-unit gutters: the observed decay modes card (see load), the periodic
    // table and the element thumbnail. The thumbnail (29 units tall) ends at y = 131, the bottom of the
    // time slider column's bracket, as do the decay mode cards. The periodic table is 2.888 units per
    // row; its top is the free-neutron cell 1.5 rows above origin.y and its bottom the actinide row,
    // 9 rows below origin.y, plus a 2.6 cell.
    components: {
        thumbnail: { x: 137, y: 131 - 29 },
    },
  
    periodic_table: {
        origin:  { x: 137, y: 131 - 29 - 4 - 2.6 - 9 * 2.888 },
        element: { w: 2.6, m: 0.288 },
        nuclide: { w: (2.6 / display.nuclides_per_row), m: 0 },
        show_labels: false,
        show_hitboxes: false,
        coordsFunction: display.periodic_table.getElementCoords
    },

    chart_of_nuclides: {
        origin:  { x: 174.2, y: 13.5 },
        nuclide: { w: 14.8, m: 0 },
        coordsFunction: function(){ return [174.2 * display.scale, 13.5 * display.scale]; },
        show_labels: true,
        show_hitboxes: false,
        highlight_row: false
    },

    captions: [
        { x: 2, y: 8, line_height: 3.1,
          copy: "Of the over 3,000 different types of nuclides most are [emi]unstable[emi], meaning they decay into other nuclides.[br]Atoms can decay in a variety of different ways. Seven of the more common decay modes are modeled here."
        },
        { x: 137, y: 2.5, line_height: 6, id: "caption_nuclide_name",
          copy: "[em2]Carbon-12[em2]"
        },
    ],
        
    // Follow-up questions with which to populate the questions region
    questions: [
        'What is an Element?',
        'What is a Nuclide?'
    ],

    // The decay mode cards, by id, with the mode each performs (see Nucleus.decay)
    decay_cards: { a: "a", bm: "b-", bp: "b+", ec: "ec", sf: "sf", p: "p", n: "n" },

    // Which decay mode cards a nuclide's observed decay modes (NUBASE codes) correspond to, as
    // { card id: true }. NUBASE's B+ covers both positron emission (e+) and electron capture (EC), and
    // beta-delayed modes (B-n, B+p, ...) begin with a beta decay, so they count for the beta cards too.
    // Double-beta and multi-particle modes (2B-, 2p, ...) don't correspond to any card.
    observedCards: function(nuclide){
        var observed = {};
        nuclide.decay_modes.forEach(function(dm){
            var mode = dm.mode, beta = mode.slice(0, 2);
            if (mode == "A"){ observed.a = true; }
            if (mode == "p"){ observed.p = true; }
            if (mode == "n"){ observed.n = true; }
            if (mode == "SF"){ observed.sf = true; }
            if (beta == "B-"){ observed.bm = true; }
            if (beta == "B+"){ observed.bp = true; observed.ec = true; }
            if (mode == "e+"){ observed.bp = true; }
            if (mode == "EC"){ observed.ec = true; }
        });
        return observed;
    },

    // The ids of the cards that directly perform a decay mode (NUBASE code), as an array (empty if none
    // does). B+ is beta-plus and/or electron capture, so it performs both of those cards.
    modeCards: function(mode){
        var cards = { "A": ["a"], "B-": ["bm"], "B+": ["bp", "ec"], "e+": ["bp"], "EC": ["ec"], "SF": ["sf"],
                      "p": ["p"], "n": ["n"] };
        return cards[mode] || [];
    },

    // The ids of the cards for a nuclide's primary decay mode, as { card id: true }: marked with a star
    primaryCards: function(nuclide){
        var cards = {}, primary = nuclide.primaryDecayMode();
        if (primary != null){
            this.modeCards(primary.mode).forEach(function(card){ cards[card] = true; });
        }
        return cards;
    },

    // The ids of the cards for a nuclide's other observed decay modes, as { card id: true }: marked with
    // a circle. This is every observed card (see observedCards) the primary mode doesn't cover, so a card
    // implied only by a beta-delayed mode (e.g. B-n with no B- listed) is marked too.
    secondaryCards: function(nuclide){
        var cards = {}, observed = this.observedCards(nuclide), primary = this.primaryCards(nuclide);
        for (var card in observed){
            if (!primary[card]){ cards[card] = true; }
        }
        return cards;
    },

    onload: function(){
        this.showNuclide(6, 6);
    },

    // Set the nuclide shown (by the proton and neutron inputs) and highlight its element in the periodic
    // table, positioned from the table's settings since the table may still be transitioning into place
    showNuclide: function(protons, neutrons){
        if (!matter.nuclideExists(protons, neutrons)){ return; }
        document.getElementById("input_protons").value = protons;
        document.getElementById("input_neutrons").value = neutrons;
        this.setNuclide("input");
        var coords = display.periodic_table.getElementCoords(matter.elements[protons], this.periodic_table);
        var w = this.periodic_table.element.w * display.scale;
        d3.select("#element_highlightbox").style("display", "block")
            .attr("x", coords[0]).attr("y", coords[1]).attr("width", w).attr("height", w);
    },

    // Keep the nuclide shown across a redraw (see rerenderApplication in setup.js)
    saveState: function(){
        return { protons: this.bignucleus.count.proton, neutrons: this.bignucleus.count.neutron };
    },
    restoreState: function(state){
        this.showNuclide(state.protons, state.neutrons);
    },
    
    load: function(callback) {

        // Generate the starter nuclide
        this.bignucleus = new Nucleus(matter.elements[1].nuclides[0])
            .attr("id","bignucleus").attr("show_labels",true).attr("jitter",500).appendTo(d3.select("#specifics"));
        d3.select("#bignucleus").attr("transform","translate(" + 50 * display.scale + "," + 31.5 * display.scale + ") scale(" + 2.6 * display.scale + ")");

        this.setNuclide = function(source){
            var changed = false;
            if (source == "input"){
                var p = document.getElementById("input_protons").value, n = document.getElementById("input_neutrons").value;
                if (matter.nuclideExists(p, n)){
                    this.bignucleus.setNuclide(matter.elements[p].nuclides[n]).restart();
                    changed = true;
                } else {
                    return;
                }
            } else {
                if (    document.getElementById("input_protons").value != this.bignucleus.count.proton
                     || document.getElementById("input_neutrons").value != this.bignucleus.count.neutron ){
                    changed = true;
                    document.getElementById("input_protons").value = this.bignucleus.count.proton;
                    document.getElementById("input_neutrons").value = this.bignucleus.count.neutron;
                }
            }
            if (changed){

                // Highlight the element in the thumbnail and periodic table
                display.highlightElement(this.bignucleus.nuclide.parentElement);

                // Show the nuclide from the dataset
                d3.selectAll("g.nuclide").style("display", "none");
                d3.select("#element_" + this.bignucleus.count.proton + "_nuclide_" + this.bignucleus.count.neutron + "_display").style("display", null);

                // Set the slider to the nuclide's halflife
                var exp = matter.max_halflife_exp;
                if (!this.bignucleus.nuclide.isStable){
                    exp = this.bignucleus.nuclide.halflife.exponent + Math.log10(this.bignucleus.nuclide.halflife.base) + 0.01;
                }
                display.time_slider.slideToExponent(exp);

                // Set nuclide name
                d3.select("#caption_nuclide_name").select("tspan").text(this.bignucleus.nuclide.name());

                // Show the half-life and observed decay modes
                this.showObservedDecayModes(this.bignucleus.nuclide);

                // Decay mode cards: disabled (25% opacity) if the decay leads outside the dataset; otherwise
                // clickable, at 60% opacity if the nuclide isn't observed to decay that way. A star marks
                // the card for the nuclide's primary decay mode, and a circle the cards for its other modes.
                var nucleus = this.bignucleus;
                var observed = this.observedCards(nucleus.nuclide), primary = this.primaryCards(nucleus.nuclide);
                var secondary = this.secondaryCards(nucleus.nuclide);
                for (var card in this.decay_cards){
                    var possible = nucleus.decay(this.decay_cards[card], true);
                    d3.select("#decay_" + card).classed("disabled", !possible)
                        .classed("unobserved", possible && !observed[card]);
                    d3.select("#decay_" + card + "_star").style("display", primary[card] ? null : "none");
                    d3.select("#decay_" + card + "_circle").style("display", secondary[card] ? null : "none");
                }

                // Stepper buttons
                var p = this.bignucleus.count.proton, n = this.bignucleus.count.neutron;
                d3.select("#link_inc_p").classed("disabled", !matter.nuclideExists(p + 1, n));
                d3.select("#link_dec_p").classed("disabled", !matter.nuclideExists(p - 1, n));
                d3.select("#link_inc_n").classed("disabled", !matter.nuclideExists(p, n + 1));
                d3.select("#link_dec_n").classed("disabled", !matter.nuclideExists(p, n - 1));
            }
        };

        // Make some links
        (function(nucleus){

            // Up/down buttons beside the proton and neutron inputs. Each is an invisible rect (the click
            // target, so neighboring buttons' click areas can't overlap) with an equilateral triangle
            // centered on it pointing up (dir = -1) or down (dir = 1).
            var stepper = function(id, y, dp, dn, dir){
                var size = 3.3 * display.scale;
                var g = d3.select("#specifics").append("g")
                    .attr("id", id).attr("class", "stepper")
                    .attr("transform", "translate(" + 167.8 * display.scale + "," + y * display.scale + ")")
                    .on("click", function(){
                        var p = nucleus.count.proton + dp, n = nucleus.count.neutron + dn;
                        if (matter.nuclideExists(p, n)){
                            nucleus.setNuclide(matter.elements[p].nuclides[n]).restart();
                            questions.current.setNuclide();
                        }
                    });
                g.append("rect").attr("width", size).attr("height", size);
                var side = 2.2 * display.scale, h = side * Math.sqrt(3) / 2, c = size / 2;
                g.append("path")
                    .attr("d", "M" + (c - side / 2) + "," + (c - dir * h / 2)
                             + "L" + (c + side / 2) + "," + (c - dir * h / 2)
                             + "L" + c + "," + (c + dir * h / 2) + "Z");
            };

            // Decay mode panels. Each is a rounded box holding a bold title, a short description, and
            // particle illustrations. The whole box is the click target that performs the decay; it is
            // dimmed and disabled (see setNuclide) when the current nuclide can't decay that way.
            // Boxes are sized to their rendered contents and boxes in the same column share a width.
            var s = display.scale, pad = 1.5;
            // A five-pointed star (path data, in pixels) centered at cx, cy (stage units) with outer radius r
            // Markers for decay modes: a star for the primary mode, a smaller circle for other modes that
            // have a card. Sizes are for the decay mode cards' corners and full-size observed card rows.
            var star_radius = 1.3, circle_radius = 0.6, marker_gap = 1.0, star_inset = 1.2;
            var starPath = function(cx, cy, r){
                var points = [];
                for (var i = 0; i < 10; i++){
                    var radius = (i % 2) ? r * 0.45 : r, angle = Math.PI * (i / 5 - 0.5);
                    points.push(((cx + radius * Math.cos(angle)) * s) + "," + ((cy + radius * Math.sin(angle)) * s));
                }
                return "M" + points.join("L") + "Z";
            };
            var panel_group = d3.select("#specifics").append("g").attr("id", "decay_panels");
            var panels = [];
            var decayPanel = function(id, mode, x, y, title){
                var g = panel_group.append("g")
                    .attr("id", "decay_" + id).attr("class", "decay_panel")
                    .on("click", function(){
                        if (d3.select(this).classed("disabled")){ return; }
                        nucleus.decay(mode, false, function(){ questions.current.setNuclide(); });
                    });
                var panel = { id: id, g: g, x: x, extents: [] };
                panel.bg = g.append("rect").attr("class", "decay_panel_bg").attr("rx", 4).attr("ry", 4);
                panel.text = g.append("text").attr("class", "caption");
                panel.title = panel.text.append("tspan").attr("class", "decay_panel_title")
                    .attr("x", x * s).attr("y", y * s).style("font-size", 3 * s + "px")
                    .text(title);
                // Add a line of description text
                panel.line = function(x, y, size, copy){
                    panel.text.append("tspan")
                        .attr("x", x * s).attr("y", y * s).style("font-size", size * s + "px")
                        .text(copy);
                    return panel;
                };
                // Add an illustration (a Particle or Nucleus) centered at x, y; r is its drawn radius
                panel.graphic = function(obj, id, x, y, scale, r){
                    obj.attr("id", id).appendTo(g);
                    d3.select("#" + id).attr("transform", "translate(" + x * s + "," + y * s + ") scale(" + scale * s + ")");
                    panel.extents.push([x - r, y - r, x + r, y + r]);
                    return panel;
                };
                panels.push(panel);
                panels[id] = panel;
                return panel;
            };

            // Protons and neutrons are drawn at one size in every card; pr and nr are their radii
            var ns = 1.53, pr = 1 * ns, nr = 0.9 * ns;

            // A "Convert: A to B" row (text at x, baseline y) illustrated as A → B to the right of the
            // text, which ends about 28.3 units in
            var convertRow = function(panel, x, y, from, to, id){
                var r1 = (from === Proton) ? pr : nr, r2 = (to === Proton) ? pr : nr;
                var c1 = x + 29.4 + r1, arrow = c1 + r1 + 0.75, c2 = arrow + 2.8 + r2;
                return panel.line(arrow, y - 0.5, 2.3, "→")
                    .graphic(new from(), id + "_" + from.prototype.type, c1, y - 1, ns, r1)
                    .graphic(new to(), id + "_" + to.prototype.type, c2, y - 1, ns, r2);
            };

            // Alpha Decay
            // A static helium-4 nucleus: protons left and right, neutrons above and below. Each
            // proton/neutron pair partially overlaps; drawing the neutrons last keeps every label visible.
            var ad = 1.7 * ns / 1.6, ax = 29.9 + pr + ad;
            decayPanel("a", "a", 4, 90, "(α) Alpha")
                .line(4, 94, 2.3, "• Eject an alpha particle:")
                .line(4, 97.5, 2, "(2 protons + 2 neutrons,")
                .line(4, 100, 2, "or a Helium-4 nucleus)")
                .graphic(new Proton(), "a_decay_proton_1", ax - ad, 94, ns, pr)
                .graphic(new Proton(), "a_decay_proton_2", ax + ad, 94, ns, pr)
                .graphic(new Neutron(), "a_decay_neutron_1", ax, 94 - ad, ns, nr)
                .graphic(new Neutron(), "a_decay_neutron_2", ax, 94 + ad, ns, nr);

            // Proton Emission
            decayPanel("p", "p", 4, 109, "(p) Proton-Emission")
                .line(4, 113, 2.3, "• Eject a proton:")
                .graphic(new Proton(), "p_decay_proton", 22.2 + pr, 112, ns, pr);

            // Neutron Emission
            decayPanel("n", "n", 4, 122, "(n) Neutron-Emission")
                .line(4, 126, 2.3, "• Eject a neutron:")
                .graphic(new Neutron(), "n_decay_neutron", 23.4 + nr, 125, ns, nr);

            // The beta and electron capture columns are built at provisional x positions (bx, ex) and
            // shifted into place below, once the columns to their left have been measured
            var bx = 46.7, ex = bx + 49;

            // Beta-Minus Decay
            convertRow(decayPanel("bm", "b-", bx, 90, "(β-) Beta-Minus")
                .line(bx, 94, 2.3, "• Convert: neutron to proton"), bx, 94, Neutron, Proton, "bm_decay")
                .line(bx, 98, 2.3, "• Eject an electron:")
                .line(bx, 102, 2.3, "• Eject an electron antineutrino:")
                .graphic(new Electron(), "bm_decay_electron", bx + 22, 97, 3.2, 1.28)
                .graphic(new ElectronAntiNeutrino(), "bm_decay_electronantineutrino", bx + 35, 101, 7, 1.4);

            // Beta-Plus Decay
            convertRow(decayPanel("bp", "b+", bx, 115, "(β+) Beta-Plus")
                .line(bx, 119, 2.3, "• Convert: proton to neutron"), bx, 119, Proton, Neutron, "bp_decay")
                .line(bx, 123, 2.3, "• Eject a positron (anti-electron):")
                .line(bx, 127, 2.3, "• Eject an electron neutrino:")
                .graphic(new Positron(), "bp_decay_positron", bx + 35.5, 122.5, 3.2, 1.28)
                .graphic(new ElectronNeutrino(), "bp_decay_electronneutrino", bx + 31, 126, 7, 1.4);

            // Electron Capture
            convertRow(decayPanel("ec", "ec", ex, 90, "(EC) Electron Capture")
                .line(ex, 94, 2.3, "• Absorb an electron:")
                .line(ex, 98, 2.3, "• Convert: proton to neutron"), ex, 98, Proton, Neutron, "ec_decay")
                .line(ex, 102, 2.3, "• Eject an electron neutrino:")
                .graphic(new Electron(), "ec_decay_electron", ex + 24.4, 93, 3.2, 1.28)
                .graphic(new ElectronNeutrino(), "ec_decay_electronneutrino", ex + 31, 101, 7, 1.4);

            // Spontaneous Fission (in the electron capture column, below it)
            decayPanel("sf", "sf", ex, 115, "(SF) Spontaneous Fission")
                .line(ex, 119, 2.3, "• Split into two smaller nuclei")
                .line(ex, 122.5, 2, "(the heavier one remains)")
                .line(ex, 126.5, 2.3, "• Eject a few neutrons:")
                .graphic(new Neutron(), "sf_decay_neutron_1", ex + 24.3 + nr, 125.5, ns, nr)
                .graphic(new Neutron(), "sf_decay_neutron_2", ex + 26.7 + nr, 125.5, ns, nr)
                .graphic(new Neutron(), "sf_decay_neutron_3", ex + 29.1 + nr, 125.5, ns, nr);

            // Size each panel's box to its text and illustrations, then give boxes in a column a common width
            var column_right = {};
            panels.forEach(function(panel){
                var b = panel.text.node().getBBox();
                var box = [b.x / s, b.y / s, (b.x + b.width) / s, (b.y + b.height) / s];
                panel.extents.forEach(function(e){
                    box = [Math.min(box[0], e[0]), Math.min(box[1], e[1]), Math.max(box[2], e[2]), Math.max(box[3], e[3])];
                });
                panel.box = [panel.x - pad, box[1] - pad, box[2] + pad, box[3] + pad];
                // Leave room beside the title for the corner star
                var title_right = panel.x + panel.title.node().getComputedTextLength() / s;
                var right = Math.max(panel.box[2], title_right + marker_gap + 2 * star_radius + star_inset);
                column_right[panel.x] = Math.max(column_right[panel.x] || 0, right);
            });
            panels.forEach(function(panel){
                var b = panel.box;
                panel.bg.attr("x", b[0] * s).attr("y", b[1] * s)
                    .attr("width", (column_right[panel.x] - b[0]) * s).attr("height", (b[3] - b[1]) * s);
                // Star (primary decay mode) and circle (other decay modes) markers in the top right corner,
                // shown by setNuclide
                var marker_x = column_right[panel.x] - star_inset - star_radius, marker_y = b[1] + star_inset + star_radius;
                panel.g.append("path").attr("id", "decay_" + panel.id + "_star").attr("class", "decay_star")
                    .attr("d", starPath(marker_x, marker_y, star_radius))
                    .style("display", "none");
                panel.g.append("circle").attr("id", "decay_" + panel.id + "_circle").attr("class", "decay_star")
                    .attr("cx", marker_x * s).attr("cy", marker_y * s).attr("r", circle_radius * s)
                    .style("display", "none");
            });

            // Lay the columns out left to right with a fixed gutter between them. Columns 2 and 3 are
            // stacked up from the bottom of the first column, with the same gutter between their panels
            // as between the alpha and proton-emission panels in the first column.
            var column_gutter = 4;
            var gutter = panels.p.box[1] - panels.a.box[3];
            var cards_bottom = panels.n.box[3];
            var beta_dx = (column_right[panels.a.x] + column_gutter) - panels.bm.box[0];
            var ec_dx = (column_right[bx] + beta_dx + column_gutter) - panels.ec.box[0];
            var bp_dy = cards_bottom - panels.bp.box[3];
            var bm_dy = (panels.bp.box[1] + bp_dy - gutter) - panels.bm.box[3];
            var sf_dy = cards_bottom - panels.sf.box[3];
            var ec_dy = (panels.sf.box[1] + sf_dy - gutter) - panels.ec.box[3];
            panels.bm.g.attr("transform", "translate(" + beta_dx * s + "," + bm_dy * s + ")");
            panels.bp.g.attr("transform", "translate(" + beta_dx * s + "," + bp_dy * s + ")");
            panels.ec.g.attr("transform", "translate(" + ec_dx * s + "," + ec_dy * s + ")");
            panels.sf.g.attr("transform", "translate(" + ec_dx * s + "," + sf_dy * s + ")");

            // Center the block of cards horizontally between the left edge of the stage and the
            // periodic table / element thumbnail, so the margins on both sides are equal, and move it
            // down so the cards end at y = 131 (the bottom of the time slider column's bracket)
            var cards_left = panels.a.box[0];
            var cards_right = column_right[ex] + ec_dx;
            var space_right = questions.cache.how_do_atoms_decay.periodic_table.origin.x;
            var center_dx = (space_right - (cards_right - cards_left)) / 2 - cards_left;
            var bottom_dy = 131 - cards_bottom;
            panel_group.attr("transform", "translate(" + center_dx * s + "," + bottom_dy * s + ")");

            // Observed decay modes card (not a button): spans the right column from one gutter below
            // the rule under the proton/neutron inputs to one gutter above the periodic table
            var right_gutter = 4;
            var table = questions.cache.how_do_atoms_decay.periodic_table;
            var observed_top = 30.7 + right_gutter;
            var observed_bottom = table.origin.y - 1.5 * (table.element.w + table.element.m) - right_gutter;
            d3.select("#specifics").append("rect")
                .attr("id", "observed_decay_card").attr("class", "observed_decay_card")
                .attr("x", table.origin.x * s).attr("y", observed_top * s)
                .attr("width", 52 * s).attr("height", (observed_bottom - observed_top) * s)
                .attr("rx", 4).attr("ry", 4);
            var observed_content = d3.select("#specifics").append("g").attr("id", "observed_decay_content");

            // Readable labels for NUBASE decay mode codes, in the style of the decay mode card titles
            var decay_mode_labels = {
                "A":   "(α) Alpha",
                "B-":  "(β-) Beta-Minus",
                "B+":  "(β+) Beta-Plus (incl. EC)",
                "e+":  "(β+) Positron emission",
                "EC":  "(EC) Electron Capture",
                "p":   "(p) Proton-Emission",
                "2p":  "(2p) Two-Proton Emission",
                "3p":  "(3p) Three-Proton Emission",
                "n":   "(n) Neutron-Emission",
                "2n":  "(2n) Two-Neutron Emission",
                "3n":  "(3n) Three-Neutron Emission",
                "SF":  "(SF) Spontaneous Fission",
                "2B-": "(2β-) Double Beta-Minus",
                "2B+": "(2β+) Double Beta-Plus or EC"
            };
            var delayed_particles = { n: ["neutron", "neutrons"], p: ["proton", "protons"], A: ["alpha", "alphas"],
                                      t: ["triton", "tritons"], d: ["deuteron", "deuterons"], SF: ["fission", "fission"] };
            var elementBySymbol = function(symbol){
                return matter.elements.filter(function(e){ return e.symbol == symbol; })[0];
            };
            // Beta-delayed modes (e.g. B-n, B+2p, B+pA) are a beta decay followed by particle emission
            var isDelayed = function(mode){ return /^B[+-](\d*(SF|A|p|n|t|d))+$/.test(mode); };
            var decayModeLabel = function(mode){
                if (decay_mode_labels[mode]){ return decay_mode_labels[mode]; }
                if (isDelayed(mode)){
                    var parts = [], symbol = "β" + mode.charAt(1), re = /(\d*)(SF|A|p|n|t|d)/g, m;
                    while ((m = re.exec(mode.slice(2))) != null){
                        var count = m[1] ? parseInt(m[1]) : 1;
                        symbol += m[1] + (m[2] == "A" ? "α" : m[2]);
                        parts.push((count > 1 ? count + " " : "") + delayed_particles[m[2]][count > 1 ? 1 : 0]);
                    }
                    return "(" + symbol + ") then " + parts.join(" + ");
                }
                var cluster = mode.match(/^(\d+)([A-Z][a-z]?)$/);
                if (cluster){
                    var element = elementBySymbol(cluster[2]);
                    return "(" + mode + ") Cluster: " + (element ? element.name + "-" + cluster[1] : mode);
                }
                if (/^\d+[A-Z][a-z]?(\+\d+[A-Z][a-z]?)+$/.test(mode)){
                    return "(" + mode + ") Cluster emission";
                }
                return "(" + mode + ")";
            };
            var superscript = function(text){
                var map = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
                return text.toString().split("").map(function(c){ return map[c] || c; }).join("");
            };
            // A decay mode's share of decays, e.g. "35.9%", "~100%", "<0.1%" (any share under 0.1%), or
            // "unknown" when unmeasured; "(est.)" marks values estimated from systematics. Values are
            // rounded to at most three digits (3 significant figures, 2 below 1%) without trailing zeros,
            // and a share just under 100% that would round up to "100%" reads ">99.9%" instead.
            var formatPercent = function(dm){
                if (dm.percent === null){ return "unknown"; }
                var v = dm.percent, q = dm.qualifier, text;
                if (v < 0.1 && q != ">"){
                    text = "<0.1";
                } else {
                    var rounded = parseFloat(v.toPrecision(v < 1 ? 2 : 3));
                    if (rounded >= 100 && v < 100 && (q == "" || q == ">")){
                        text = ">99.9";
                    } else {
                        text = q + rounded.toString();
                    }
                }
                return text + "%" + (dm.estimated ? " (est.)" : "");
            };

            // Fill the observed decay modes card for a nuclide: its half-life (or that it's stable), then a
            // rule, a title and one row per decay mode with its share of decays right-aligned, primary mode first.
            // Beta-delayed modes, and NUBASE's EC / positron breakdown of a B+ branch, are indented under
            // their parent. Every row uses the same font size; rows are spaced closer together if needed
            // to fit the card.
            var card_pad = 2.5, heading_size = 3.3, row_size = 2.5, row_spacing = 3.4, indent = 2.5;
            var card_x = table.origin.x + card_pad, card_right = table.origin.x + 52 - card_pad;
            // Shrink a text element's font, if needed, so it is no wider than max_width (stage units)
            var fitWidth = function(text, size, max_width){
                var width = text.node().getComputedTextLength();
                if (width > max_width * s){ text.style("font-size", size * max_width * s / width + "px"); }
            };
            // Half-lives under a second come back from Time with caption markup for the exponent
            // ("3 x 10[sup]-8[sup] seconds"); write it with Unicode superscripts instead
            var plainTime = function(text){
                return text.replace(/ x 10\[sup\](-?\d+)\[sup\]/, function(m, exp){ return "×10" + superscript(exp); });
            };
            var headingLine = function(y, bold, rest){
                var text = observed_content.append("text").attr("class", "caption")
                    .attr("x", card_x * s).attr("y", y * s)
                    .style("font-size", heading_size * s + "px");
                text.append("tspan").attr("class", "decay_panel_title").text(bold);
                if (rest){ text.append("tspan").text(" " + rest); }
                fitWidth(text, heading_size, card_right - card_x);
            };
            questions.cache.how_do_atoms_decay.showObservedDecayModes = function(nuclide){
                observed_content.selectAll("*").remove();
                var y = observed_top + card_pad + 0.75 * heading_size;
                if (nuclide.isStable){
                    headingLine(y, "Stable", "(does not decay)");
                } else {
                    headingLine(y, "Half-life:", plainTime(nuclide.halflife.repApproximate()));
                }
                // The card has room for three rows: show the first three decay modes (primary first)
                var max_rows = 3;
                var modes = nuclide.decay_modes.slice(0, max_rows);
                if (modes.length == 0){ return; }
                // A rule between the half-life and the decay modes, centered in the gap between the half-life
                // text's descenders (~0.25 of its size below the baseline) and the title's capitals (~0.72 above)
                var gap = 1.3 * heading_size + 2.4;
                var rule_y = y + (0.25 * heading_size + gap - 0.72 * heading_size) / 2;
                observed_content.append("path").attr("class", "observed_decay_rule")
                    .attr("d", pathString([card_x, rule_y, card_right, rule_y]));
                y += gap + 0.9;
                headingLine(y, "Observed Decay Modes:");
                var first = y + 1.1 * heading_size + 0.8, last = observed_bottom - card_pad - 0.25 * row_size;
                var spacing = (modes.length > 1) ? Math.min(row_spacing, (last - first) / (modes.length - 1)) : 0;
                var has_bplus = modes.some(function(dm){ return dm.mode == "B+"; });
                var question = questions.cache.how_do_atoms_decay;
                modes.forEach(function(dm, i){
                    // Nested rows: beta-delayed modes, and the e+/EC breakdown of a listed B+
                    var nested = isDelayed(dm.mode) || (has_bplus && (dm.mode == "EC" || dm.mode == "e+"));
                    var x = card_x + (nested ? indent : 0);
                    var row_y = (first + i * spacing) * s;
                    // Unmeasured branches read "unknown", in italics
                    observed_content.append("text").attr("class", "caption")
                        .attr("x", card_right * s).attr("y", row_y).attr("text-anchor", "end")
                        .style("font-size", row_size * s + "px")
                        .style("font-style", (dm.percent === null) ? "italic" : null)
                        .text(formatPercent(dm));
                    // Each row's marker sits in a column wide enough for the star: a star for the primary mode
                    // (listed first), a circle for other top-level modes that have a card, otherwise a bullet
                    var marker_w = 2 * star_radius + marker_gap;
                    var cx = x + star_radius, cy = row_y / s - 0.36 * row_size;
                    if (i == 0){
                        observed_content.append("path").attr("class", "decay_star")
                            .attr("d", starPath(cx, cy, star_radius));
                    } else if (!nested && question.modeCards(dm.mode).length){
                        observed_content.append("circle").attr("class", "decay_star")
                            .attr("cx", cx * s).attr("cy", cy * s).attr("r", circle_radius * s);
                    } else {
                        observed_content.append("text").attr("class", "caption")
                            .attr("x", cx * s).attr("y", row_y).attr("text-anchor", "middle")
                            .style("font-size", row_size * s + "px").text("•");
                    }
                    observed_content.append("text").attr("class", "caption")
                        .attr("x", (x + marker_w) * s).attr("y", row_y)
                        .style("font-size", row_size * s + "px")
                        .text(decayModeLabel(dm.mode));
                });
            };

            d3.select("#specifics").append("path")
                .attr("d",pathString([137, 10.9, 189, 10.9]))
                .attr("stroke","#FFFFFF").style("stroke-width","1")
                .attr("fill","none");
            d3.select("#specifics").append("path")
                .attr("d",pathString([137, 30.7, 189, 30.7]))
                .attr("stroke","#FFFFFF").style("stroke-width","1")
                .attr("fill","none");

            d3.select("#specifics").append("text").append("tspan")
                .attr("class","em3").attr("x", 137 * display.scale).attr("y", 18 * display.scale)
                .style("font-size", 3.2 * display.scale + "px")
                .text("Protons:");
            d3.select("#specifics").append("foreignObject")
                .attr("width", 12.5 * display.scale).attr("height", 6.6 * display.scale)
                .attr("x", 155 * display.scale).attr("y", 13.2 * display.scale)
                .append("xhtml:body")
                .html("<input id=\"input_protons\" class=\"nucleon\" maxlength=\"3\" value=\"" + nucleus.count.proton + "\" style=\"width: " + 11 * display.scale + "px;\" onChange=\"questions.current.setNuclide('input');\">");
            stepper("link_inc_p", 13.2, 1, 0, -1);
            stepper("link_dec_p", 16.5, -1, 0, 1);

            d3.select("#specifics").append("text").append("tspan")
                .attr("class","em1").attr("x", 137 * display.scale).attr("y", 26.5 * display.scale)
                .style("font-size", 3.2 * display.scale + "px")
                .text("Neutrons:");
            d3.select("#specifics").append("foreignObject")
                .attr("width", 12.5 * display.scale).attr("height", 6.6 * display.scale)
                .attr("x", 155 * display.scale).attr("y", 21.7 * display.scale)
                .append("xhtml:body")
                .html("<input id=\"input_neutrons\" class=\"nucleon\" maxlength=\"3\" value=\"" + nucleus.count.neutron + "\" style=\"width: " + 11 * display.scale + "px;\" onChange=\"questions.current.setNuclide('input');\">");
            stepper("link_inc_n", 21.7, 0, 1, -1);
            stepper("link_dec_n", 25, 0, -1, 1);

            // Make the mini periodic table clickable: each element shows its most stable nuclide.
            // The dashed highlight box marks the current element; while the mouse is over an element
            // that element gets the hover outline instead (hiding the dashed box if it's the current one).
            var periodic_table = questions.cache.how_do_atoms_decay.periodic_table;
            var element_w = periodic_table.element.w * display.scale;
            var hovered = null;
            var mostStableNuclide = function(element){
                var best = null, best_hl = -Infinity;
                for (var n in element.nuclides){
                    var nuclide = element.nuclides[n];
                    var hl = nuclide.isStable ? Infinity : nuclide.halflife.exponent + Math.log10(nuclide.halflife.base);
                    // Strictly greater, scanning in order of increasing neutrons, keeps the fewest neutrons on ties
                    if (best == null || hl > best_hl || (hl == best_hl && nuclide.neutrons < best.neutrons)){
                        best = nuclide; best_hl = hl;
                    }
                }
                return best;
            };
            var showCurrentBox = function(show){
                d3.select("#element_highlightbox").style("display", show ? "block" : "none");
            };
            d3.select("#specifics").append("g").attr("id", "element_buttons")
                .selectAll("rect")
                .data(matter.elements.filter(function(e){ return mostStableNuclide(e) != null; }))
                .enter().append("rect")
                .attr("class", "element_button")
                .attr("transform", function(d){
                    var c = display.periodic_table.getElementCoords(d, periodic_table);
                    return "translate(" + c[0] + "," + c[1] + ")";
                })
                .attr("width", element_w).attr("height", element_w)
                .attr("rx", 0.4 * display.scale).attr("ry", 0.4 * display.scale)
                .on("mouseover", function(event, d){
                    hovered = d.protons;
                    if (d.protons == nucleus.count.proton){ showCurrentBox(false); }
                    display.setThumbnail(d.protons);
                })
                .on("mouseout", function(event, d){
                    hovered = null;
                    if (d.protons == nucleus.count.proton){ showCurrentBox(true); }
                    display.setThumbnail(nucleus.count.proton);
                })
                .on("click", function(event, d){
                    var nuclide = mostStableNuclide(d);
                    nucleus.setNuclide(nuclide).restart();
                    questions.current.setNuclide();
                    // The clicked element is now the current one and is still under the mouse
                    if (hovered == d.protons){ showCurrentBox(false); }
                })
                .append("title").text(function(d){ return "Show the most stable nuclide of " + d.name; });

        })(this.bignucleus);
            
        callback();

    }

};
