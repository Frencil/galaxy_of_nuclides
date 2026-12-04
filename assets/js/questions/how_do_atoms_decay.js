"use strict";

questions.cache['how_do_atoms_decay'] = {

    title: "How do Atoms Decay?",

    scale: "nuclide",

    components: {
        thumbnail: { x: 137, y: 98 },
    },
  
    periodic_table: {
        origin:  { x: 137, y: 64 },
        element: { w: 2.6, m: 0.288 },
        nuclide: { w: (2.6 / display.nuclides_per_row), m: 0 },
        show_labels: false,
        show_hitboxes: false,
        coordsFunction: display.periodic_table.getElementCoords
    },

    chart_of_nuclides: {
        origin:  { x: 174.2, y: 15 },
        nuclide: { w: 14.8, m: 0 },
        coordsFunction: function(){ return [174.2 * display.scale, 15 * display.scale]; },
        show_labels: true,
        show_hitboxes: false,
        highlight_row: false
    },

    captions: [
        { x: 2, y: 8, line_height: 3.1,
          copy: "Of the over 3,000 different types of nuclides most are [emi]unstable[emi], meaning they decay into other nuclides.[br]Atoms can decay in a variety of different ways. Seven of the more common decay modes are modeled here."
        },
        { x: 137, y: 4, line_height: 6, id: "caption_nuclide_name",
          copy: "[em2]Carbon-12[em2]"
        },
        { x: 137, y: 34, line_height: 4, id: "caption_nuclide_halflife",
          copy: "[em4]Half-life:[em4] ..."
        },
        { x: 137, y: 40, line_height: 2.6, id: "caption_nuclide_caption",
          copy: " "
        },
    ],
        
    // Follow-up questions with which to populate the questions region
    questions: [
        'What is an Element?',
        'What is a Nuclide?'
    ],

    onload: function(){
        document.getElementById("input_protons").value = 6;
        document.getElementById("input_neutrons").value = 6;
        this.setNuclide("input");
        var coords = display.periodic_table.getElementCoords(matter.elements[6], this.periodic_table);
        var w = this.periodic_table.element.w * display.scale;
        d3.select("#element_highlightbox").style("display", "block")
            .attr("x", coords[0]).attr("y", coords[1]).attr("width", w).attr("height", w);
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

                // Set halflife caption
                var c = new Caption().text("[em4]Half-life:[em4] " + this.bignucleus.nuclide.halflife.repApproximate())
                    .x(137).y(34).lineHeight(4).appendTo(d3.select("#caption_nuclide_halflife"));

                // Set nuclide caption
                var c = new Caption().text(this.bignucleus.nuclide.caption)
                    .x(137).y(40).lineHeight(2.6).appendTo(d3.select("#caption_nuclide_caption"));

                // Enable/disable decay panels and stepper buttons
                d3.select("#decay_a").classed("disabled", !this.bignucleus.decay("a",true));
                d3.select("#decay_bp").classed("disabled", !this.bignucleus.decay("b+",true));
                d3.select("#decay_bm").classed("disabled", !this.bignucleus.decay("b-",true));
                d3.select("#decay_ec").classed("disabled", !this.bignucleus.decay("ec",true));
                d3.select("#decay_sf").classed("disabled", !this.bignucleus.decay("sf",true));
                d3.select("#decay_p").classed("disabled", !this.bignucleus.decay("p",true));
                d3.select("#decay_n").classed("disabled", !this.bignucleus.decay("n",true));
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
                panel.text.append("tspan").attr("class", "decay_panel_title")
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
                column_right[panel.x] = Math.max(column_right[panel.x] || 0, panel.box[2]);
            });
            panels.forEach(function(panel){
                var b = panel.box;
                panel.bg.attr("x", b[0] * s).attr("y", b[1] * s)
                    .attr("width", (column_right[panel.x] - b[0]) * s).attr("height", (b[3] - b[1]) * s);
            });

            // Lay the columns out left to right with a fixed gutter between them, and move the beta-plus
            // panel up so the gutter between the beta panels matches the gutter between the alpha and
            // proton-emission panels in the first column
            var column_gutter = 4;
            var gutter = panels.p.box[1] - panels.a.box[3];
            var beta_dx = (column_right[panels.a.x] + column_gutter) - panels.bm.box[0];
            var bp_dy = (panels.bm.box[3] + gutter) - panels.bp.box[1];
            var sf_dy = (panels.ec.box[3] + gutter) - panels.sf.box[1];
            var ec_dx = (column_right[bx] + beta_dx + column_gutter) - panels.ec.box[0];
            panels.bm.g.attr("transform", "translate(" + beta_dx * s + ",0)");
            panels.bp.g.attr("transform", "translate(" + beta_dx * s + "," + bp_dy * s + ")");
            panels.ec.g.attr("transform", "translate(" + ec_dx * s + ",0)");
            panels.sf.g.attr("transform", "translate(" + ec_dx * s + "," + sf_dy * s + ")");

            // Center the block of cards horizontally between the left edge of the stage and the
            // periodic table / element thumbnail, so the margins on both sides are equal
            var cards_left = panels.a.box[0];
            var cards_right = column_right[ex] + ec_dx;
            var space_right = questions.cache.how_do_atoms_decay.periodic_table.origin.x;
            var center_dx = (space_right - (cards_right - cards_left)) / 2 - cards_left;
            panel_group.attr("transform", "translate(" + center_dx * s + ",0)");

            d3.select("#specifics").append("path")
                .attr("d",pathString([137, 12.4, 189, 12.4]))
                .attr("stroke","#FFFFFF").style("stroke-width","1")
                .attr("fill","none");
            d3.select("#specifics").append("path")
                .attr("d",pathString([137, 32.2, 189, 32.2]))
                .attr("stroke","#FFFFFF").style("stroke-width","1")
                .attr("fill","none");

            d3.select("#specifics").append("text").append("tspan")
                .attr("class","em3").attr("x", 137 * display.scale).attr("y", 19.5 * display.scale)
                .style("font-size", 3.2 * display.scale + "px")
                .text("Protons:");
            d3.select("#specifics").append("foreignObject")
                .attr("width", 12.5 * display.scale).attr("height", 6.6 * display.scale)
                .attr("x", 155 * display.scale).attr("y", 14.7 * display.scale)
                .append("xhtml:body")
                .html("<input id=\"input_protons\" class=\"nucleon\" maxlength=\"3\" value=\"" + nucleus.count.proton + "\" style=\"width: " + 11 * display.scale + "px;\" onChange=\"questions.current.setNuclide('input');\">");
            stepper("link_inc_p", 14.7, 1, 0, -1);
            stepper("link_dec_p", 18.0, -1, 0, 1);

            d3.select("#specifics").append("text").append("tspan")
                .attr("class","em1").attr("x", 137 * display.scale).attr("y", 28 * display.scale)
                .style("font-size", 3.2 * display.scale + "px")
                .text("Neutrons:");
            d3.select("#specifics").append("foreignObject")
                .attr("width", 12.5 * display.scale).attr("height", 6.6 * display.scale)
                .attr("x", 155 * display.scale).attr("y", 23.2 * display.scale)
                .append("xhtml:body")
                .html("<input id=\"input_neutrons\" class=\"nucleon\" maxlength=\"3\" value=\"" + nucleus.count.neutron + "\" style=\"width: " + 11 * display.scale + "px;\" onChange=\"questions.current.setNuclide('input');\">");
            stepper("link_inc_n", 23.2, 0, 1, -1);
            stepper("link_dec_n", 26.5, 0, -1, 1);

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
