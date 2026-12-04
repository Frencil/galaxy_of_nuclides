"use strict";

var Nucleus = function(nuclide, id){

    if (typeof nuclide != "object"){ return; }

    // ID is required to render so seed all instances with a random ID if one isn't passed
    if (typeof id != "undefined"){
        this.id = id.toString();
    } else {
        this.id = String.fromCharCode(65 + Math.floor(Math.random() * 26)) + Date.now();
    }

    this.selector = null;
    this.nucleons_selector = null;
    this.ejecta_selector = null;

    this.original_nuclide = null;
    this.nuclide = null;
    this.particles = {};
    this.count = { proton: 0, neutron: 0 };
    this.width_sum = 0;
    this.show_labels = false;
    this.force = null;
    this.gravity = 0.9;
    this.collide = null;
    this.jitter = 0;           // Milliseconds between random nudges to keep the layout alive (0 = off)
    this.jitter_distance = 0.2; // Nudge size in nucleon-radius units
    this.jitter_timer = null;
    this.absorbing = false;     // True while a particle is flying in (electron capture)

    // If a nuclide has been passed set it with the special setter method
    if (nuclide instanceof Nuclide){
        this.setNuclide(nuclide);
    }

    return this;

};

Nucleus.prototype.setNuclide = function(nuclide){
    if (this.nuclide == null){
        this.original_nuclide = nuclide;
    }
    this.nuclide = nuclide;
    (function(nucleus){
        while (nucleus.count.proton != nucleus.nuclide.protons){
            if (nucleus.count.proton < nucleus.nuclide.protons){
                nucleus.add(new Proton());
            } else {
                nucleus.removeByType("proton");
            }
        }
        while (nucleus.count.neutron != nucleus.nuclide.neutrons){
            if (nucleus.count.neutron < nucleus.nuclide.neutrons){
                nucleus.add(new Neutron());
            } else {
                nucleus.removeByType("neutron");
            }
        }
        // Collision pass run on every tick. Positions are moved directly and the same displacement
        // is added to the velocity, which matches how d3 v3's Verlet-integrated force layout
        // (velocity = x - previous x) carried such moves into the following ticks.
        nucleus.collide = function(alpha){
            var quadtree = d3.quadtree(nucleus.particlesArray(), function(d){ return d.x; }, function(d){ return d.y; });
            var shift = function(p, dx, dy){
                p.x += dx; p.y += dy;
                p.vx += dx; p.vy += dy;
            };
            return function(d) {
                var r = d.circle.r * 1.7,
                nx1 = d.x - r,
                nx2 = d.x + r,
                ny1 = d.y - r,
                ny2 = d.y + r;
                quadtree.visit(function(quad, x1, y1, x2, y2) {
                    if (!quad.length) { // leaf node (coincident points are chained via .next)
                        do {
                            var q = quad.data;
                            if (q === d){ continue; }
                            var x = d.x - q.x,
                                y = d.y - q.y,
                                l = Math.sqrt(x * x + y * y),
                                r = (d.circle.r + q.circle.r) - 6.28 * Math.abs(d.circle.r - q.circle.r);
                            if (l < r && l != 0) {
                                l = (l - r) / l * alpha;
                                x *= l;
                                y *= l;
                                shift(d, -x, -y);
                                shift(q, x, y);
                            }
                        } while ((quad = quad.next));
                    }
                    return x1 > nx2 || x2 < nx1 || y1 > ny2 || y2 < ny1;
                });
            };
        };
    })(this);
    return this;
};

Nucleus.prototype._settableAttributes = { id: "string",
                                          gravity: "float",
                                          jitter: "int",
                                          show_labels: "boolean" };

Nucleus.prototype.attr = function(attr, value){
    if (typeof this._settableAttributes[attr] == "undefined"){
        console.log("Particle error: " + attr + " is not a valid attribute");
        return;
    }
    if (typeof value == "undefined"){
        return this[attr];
    } else {
        switch (this._settableAttributes[attr]){
        case "int":
            this[attr] = parseInt(value);
            break;
        case "float":
            this[attr] = parseFloat(value);
            break;
        case "boolean":
            this[attr] = Boolean(value);
        case "string":
            this[attr] = value.toString();
            break;
        default:
            this[attr] = value;
            break;
        }
        return this;
    }
};

Nucleus.prototype.add = function(particle){
    this.count[particle.type]++;
    this.particles[particle.id] = particle;
    this.width_sum += particle.circle.r;
    return this;
}

Nucleus.prototype.remove = function(particle){
    this.count[particle.type]--;
    d3.select("#" + particle.id).remove();
    this.width_sum -= particle.circle.r;
    delete this.particles[particle.id];
    return this;
}

Nucleus.prototype.removeByType = function(type){
    var particle = null; var p = 0;
    while (particle == null && p < this.particlesArray().length){
        if (this.particlesArray()[p].type == type){ particle = this.particlesArray()[p]; }
        p++;
    }
    if (particle != null){
        this.remove(particle);
    }
    return particle;
}

Nucleus.prototype.reset = function(){
    this.force.stop();
    if (this.nuclide != this.original_nuclide){
        this.setNuclide(this.original_nuclide);
    }
    this.restart();
}

Nucleus.prototype.particlesArray = function(){
    var nucleus = this;
    return Object.keys(nucleus.particles).map(function (key) {return nucleus.particles[key]});
}

Nucleus.prototype.appendTo = function(parentSelector){
    this.selector = parentSelector.append("g").attr("id", this.id);
    this.nucleons_selector = this.selector.append("g");
    this.ejecta_selector = this.selector.append("g");
    this.restart();
    this.startJitter();
    return this;
};

// Once the force layout cools off it stops ticking and the nucleons freeze in place.
// While jitter is on, every `jitter` ms one random nucleon is nudged and the layout is
// warmed just enough to react. Between nudges the layout cools and stops on its own, so
// the cost is a few ticks per nudge rather than a permanently hot simulation.
Nucleus.prototype.startJitter = function(){
    this.stopJitter();
    if (!(this.jitter > 0)){ return this; }
    (function(nucleus){
        nucleus.jitter_timer = setInterval(function(){
            // Questions are torn down by removing their nodes, so stop once detached
            if (!document.body.contains(nucleus.selector.node())){
                nucleus.stopJitter();
            } else if (!document.hidden){
                nucleus.nudge();
            }
        }, nucleus.jitter);
    })(this);
    return this;
};

Nucleus.prototype.stopJitter = function(){
    if (this.jitter_timer != null){
        clearInterval(this.jitter_timer);
        this.jitter_timer = null;
    }
    return this;
};

Nucleus.prototype.nudge = function(){
    var nodes = this.force.nodes();
    if (nodes.length == 0){ return this; }
    var d = nodes[Math.floor(Math.random() * nodes.length)];
    if (d.fixed){ return this; } // hovered or being dragged
    var angle = Math.random() * 2 * Math.PI;
    var dist = this.jitter_distance * d.circle.r;
    // Move the nucleon and give it the same small kick of velocity in that direction
    var dx = Math.cos(angle) * dist, dy = Math.sin(angle) * dist;
    d.x += dx; d.y += dy;
    d.vx += dx; d.vy += dy;
    // Wake the layout if it has stopped; a low alpha keeps the forces gentle
    if (this.force.alpha() < 0.02){ this.force.alpha(0.02).restart(); }
    return this;
};

Nucleus.prototype.restart = function(){
    (function(nucleus){
        if (nucleus.force){ nucleus.force.stop(); } // don't leave the previous layout ticking the same nodes
        var dim = Math.sqrt(nucleus.width_sum);
        var chargeDist = Math.sqrt(nucleus.width_sum) / 2;
        // Configured to reproduce the d3 v3 force layout this was tuned with: size [dim, dim],
        // charge -2 (chargeDistance), gravity, friction 0.5, alpha starting at 0.1 and decaying
        // by 1% per tick until it falls below 0.005.
        nucleus.force = d3.forceSimulation(nucleus.particlesArray())
            .alpha(0.1).alphaDecay(0.01).alphaMin(0.005)
            .velocityDecay(0.5)
            .force("gravity", nucleus.gravityForce(dim / 2, dim / 2))
            .force("charge", d3.forceManyBody().strength(-2).theta(0.8).distanceMin(0).distanceMax(chargeDist));
        nucleus.nucleons_selector.selectAll("g.nucleon").remove();
        var nodes = nucleus.nucleons_selector.selectAll("g.nucleon")
            .data(d3.shuffle(nucleus.particlesArray())).enter().append("g")
            .attr("class", "nucleon")
            .attr("id", function(d) { return d.id; })
            .call(nucleus.dragBehavior());
        nodes.append("circle")
            .attr("r", function(d) { return d.circle.r; })
            .attr("fill", function(d) { return d.circle.fill; })
            .attr("stroke", function(d) { return d.circle.stroke; })
            .style("stroke-width", function(d) { return d.circle.stroke_width; })
        if (nucleus.show_labels){
            nodes.append("text")
                .attr("fill", function(d) { return d.text.fill; })
                .attr("transform", function(d){ return "translate(" + [d.text.x, d.text.y] + ")"; })
                .style("font-size", function(d){ return d.text.font_size + "px"; })
                .text(function(d){ return d.text.text; });
        }
        nucleus.force.on("tick", function() {
            nucleus.nucleons_selector.selectAll("g.nucleon")
                .each(nucleus.collide(.1))
                .attr("transform", function(d){ return "translate(" + [d.x, d.y] + ")"; });
        });
    })(this);
};

// Pull every nucleon toward the center of the layout. Like d3 v3's force layout gravity this
// moves positions directly (and so also feeds into velocity, see collide()).
Nucleus.prototype.gravityForce = function(cx, cy){
    var nodes = [], gravity = this.gravity;
    var force = function(alpha){
        var k = alpha * gravity;
        for (var i = 0; i < nodes.length; i++){
            var d = nodes[i];
            var dx = (cx - d.x) * k, dy = (cy - d.y) * k;
            d.x += dx; d.y += dy;
            d.vx += dx; d.vy += dy;
        }
    };
    force.initialize = function(_){ nodes = _; };
    return force;
};

// Drag behavior for nucleons, matching d3 v3's force.drag: a nucleon is pinned in place
// while hovered (flag 4) or dragged (flag 2), and dragging it reheats the layout.
Nucleus.prototype.dragBehavior = function(){
    var nucleus = this;
    var pin = function(d){
        if (d.fixed){
            if (d.fx == null){ d.fx = d.x; d.fy = d.y; }
        } else {
            d.fx = null; d.fy = null;
        }
    };
    var drag = d3.drag()
        .on("start", function(event, d){ d.fixed |= 2; pin(d); })
        .on("drag", function(event, d){
            d.fx = event.x; d.fy = event.y;
            nucleus.force.alpha(0.1).restart();
        })
        .on("end", function(event, d){ d.fixed &= ~6; pin(d); });
    return function(selection){
        selection
            .on("mouseover.force", function(event, d){ d.fixed |= 4; pin(d); })
            .on("mouseout.force", function(event, d){ d.fixed &= ~4; pin(d); })
            .call(drag);
    };
};

Nucleus.prototype._decayModes = [
    "a", "b+", "b-", "p", "n",
    ["b+","b+"], ["b-","b-"], ["p","p"], ["n","n"], 
    ["b+","a"], ["b-","a"], ["b+","p"], ["b-","n"],
    ["b-","n","n"], ["b-","n","n","n"], ["b-","n","n","n","n"],
    ["b+","a","a"], ["b+","a","a","a"], ["b+","p", "p"]
];

// Pass an array of valid decay mode strings to decay the nucleus.
// Optionally pass the test flag (true) to get a boolean signifying if the decay modes are valid or not.
// Optionally pass a callback to run once the nucleus has changed. For most modes that is right away;
// for electron capture it is when the captured electron reaches the nucleus. While an electron is in
// flight further decays are ignored (returning false).
Nucleus.prototype.decay = function(modes, test, callback){
    if (typeof test == "undefined"){ var test = false; }
    // While a captured electron is in flight the nucleus is mid-decay: ignore further decays
    if (!test && this.absorbing){ return false; }
    var p = this.count.proton;
    var n = this.count.neutron;
    var ejecta = [];
    var absorbed = [];
    var fission = null; // The chosen split (see fissionSplit), if fissioning
    if (typeof modes == 'string'){ modes = [modes]; }
    for (var m in modes){
        var mode = modes[m];
        switch(mode){
        case 'a': // Alpha
            p -= 2; n -= 2;
            ejecta.push(new Nucleus(matter.elements[2].nuclides[2]).attr("show_labels", true));
            break;
        case 'b-': // Beta-Minus
            p += 1; n -= 1;
            ejecta.push(new Electron());
            ejecta.push(new ElectronAntiNeutrino());
            break;
        case 'b+': // Beta-Plus
            p -= 1; n += 1;
            ejecta.push(new Positron());
            ejecta.push(new ElectronNeutrino());
            break;
        case 'ec': // Electron Capture
            p -= 1; n += 1;
            absorbed.push(new Electron());
            ejecta.push(new ElectronNeutrino());
            break;
        case 'sf': // Spontaneous Fission: possible from Z = 90 up. The split is random (see fissionSplit);
                   // a test checks that the most likely split gives two nuclides in the dataset.
            // Only the split is chosen here; the nucleons that leave are picked in finish (below), once
            // the decay is sure to go ahead, so a decay that doesn't happen never disturbs the nucleus.
            var split = (p >= 90) ? this.fissionSplit(p, n, !test) : null;
            if (split == null){ return false; }
            p = split.heavy[0]; n = split.heavy[1];
            fission = split;
            break;
        case 'p':
            p -= 1; // Proton Emission
            ejecta.push(new Proton());
            break;
        case 'n':
            n -= 1; // Neutron Emission
            ejecta.push(new Neutron());
            break;
        default:
            console.log("Invalid decay mode: " + mode);
            return false;
            break;
        }
    }
    if (test){
        return matter.nuclideExists(p, n);
    } else {
        if (!matter.nuclideExists(p, n)){
            console.log("Unable to decay: " + modes + "; target nuclide outside of dataset");
        } else {
            var nucleus = this, target = matter.elements[p].nuclides[n];
            var finish = function(){
                if (fission != null){
                    // The lighter fragment and free neutrons are made of this nucleus's own nucleons, so
                    // they leave from exactly where they are; the heavier fragment is what remains
                    var parts = nucleus.fissionParticles(fission);
                    ejecta.push(new Nucleus(matter.elements[fission.light[0]].nuclides[fission.light[1]])
                        .attr("show_labels", true).adopt(parts.fragment, parts.angle));
                    parts.neutrons.forEach(function(d){ d.eject_from = [d.x, d.y]; ejecta.push(d); });
                    parts.fragment.concat(parts.neutrons).forEach(function(d){ nucleus.remove(d); });
                }
                nucleus.setNuclide(target);
                nucleus.restart();
                for (var e in ejecta){
                    ejecta[e].appendTo(nucleus.ejecta_selector);
                    nucleus.eject(ejecta[e]);
                }
                if (typeof callback == "function"){ callback(); }
            };
            if (absorbed.length){
                this.absorb(absorbed, finish);
            } else {
                finish();
            }
        }
    }
    return this;
};

// Fly particles in from random directions to the center of the nucleus, where they vanish, then
// call back. The callback is skipped if in the meantime the nucleus was set to a different nuclide
// (e.g. by the steppers) or removed from the page (e.g. by navigating to another question).
Nucleus.prototype.absorb = function(particles, callback){
    var nucleus = this, nuclide = this.nuclide;
    var center = Math.sqrt(this.width_sum) / 2;
    var distance = center + 10;
    var remaining = particles.length;
    this.absorbing = true;
    particles.forEach(function(particle){
        particle.appendTo(nucleus.ejecta_selector);
        var angle = Math.random() * 2 * Math.PI;
        var x_init = center + Math.cos(angle) * distance;
        var y_init = center + Math.sin(angle) * distance;
        d3.select("#" + particle.id)
            .attr("transform", "translate(" + x_init + "," + y_init + ")").style("opacity", 0)
            .transition().duration(1200).ease(d3.easePolyIn.exponent(2.5))
            .attr("transform", "translate(" + center + "," + center + ")")
            .styleTween("opacity", function(){ return function(t){ return String(Math.min(1, t * 5)); }; })
            .remove()
            .on("end", function(){
                remaining--;
                if (remaining > 0){ return; }
                nucleus.absorbing = false;
                if (nucleus.nuclide === nuclide && document.body.contains(nucleus.selector.node())){
                    callback();
                }
            })
            .on("interrupt", function(){ nucleus.absorbing = false; });
    });
};

// Choose how a nucleus with Z protons and N neutrons splits in spontaneous fission. Returns
// { heavy: [Z, N], light: [Z, N], neutrons: count of free neutrons }, or null if no split into two
// nuclides in the dataset is found. With random false the most likely split is returned.
// A simple model of the general pattern, not of any one nuclide's measured fragment yields:
//  - Up to about Fm-258 nuclei split unevenly, the heavier fragment near Z = 54 (by tin-132); heavier
//    nuclei split about evenly. Fragment charges vary by a few units from one fission to the next.
//  - Both fragments keep the parent's neutron-to-proton ratio.
//  - A few neutrons fly free, on average ~2 for U-238 rising to ~4 for the heaviest nuclei.
Nucleus.prototype.fissionSplit = function(Z, N, random){
    var A = Z + N;
    var gauss = function(){
        if (!random){ return 0; }
        var u = 1 - Math.random(), v = Math.random();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    var symmetric = (A >= 258);
    var zh_mean = symmetric ? Z / 2 : 54, zh_sigma = symmetric ? 3 : 2.5;
    var nu_mean = Math.min(Math.max(2 + 0.12 * (A - 238), 1), 5);
    var exists = function(z, n){ return n >= 0 && matter.nuclideExists(z, n); };
    for (var attempt = 0; attempt < (random ? 20 : 1); attempt++){
        var zh = Math.round(zh_mean + gauss() * zh_sigma);
        zh = Math.min(Math.max(zh, Math.ceil(Z / 2)), Z - 20);
        var zl = Z - zh;
        var nu = Math.min(Math.max(Math.round(nu_mean + gauss() * 1.2), 0), 8);
        // Search outward from the drawn neutron count and the even-ratio neutron share for a split
        // into two known nuclides
        var nu_steps = [0, 1, -1, 2, -2], share_steps = [0, 1, -1, 2, -2, 3, -3, 4, -4];
        for (var i = 0; i < nu_steps.length; i++){
            var free = nu + nu_steps[i];
            if (free < 0){ continue; }
            var remaining = N - free;
            for (var j = 0; j < share_steps.length; j++){
                var nh = Math.round(remaining * zh / Z) + share_steps[j], nl = remaining - nh;
                if (exists(zh, nh) && exists(zl, nl)){
                    var heavy = [zh, nh], light = [zl, nl];
                    if (zl + nl > zh + nh){ heavy = [zl, nl]; light = [zh, nh]; }
                    return { heavy: heavy, light: light, neutrons: free };
                }
            }
        }
    }
    return null;
};

// Send a particle (or a whole Nucleus) flying off and fading out. By default it starts at the center
// and heads in a random direction; particle.eject_from ([x, y]) and particle.eject_angle (radians)
// override either.
Nucleus.prototype.eject = function(particle){
    var center = Math.sqrt(this.width_sum) / 2;
    var angle = (typeof particle.eject_angle == "number") ? particle.eject_angle : Math.random() * 2 * Math.PI;
    var from = particle.eject_from || [center, center];
    var distance = Math.sqrt(this.width_sum) * 6;
    var to = [from[0] + Math.cos(angle) * distance, from[1] + Math.sin(angle) * distance];
    d3.select("#" + particle.id).attr("transform","translate(" + from + ")");
    d3.select("#" + particle.id).transition().duration(3000).ease(d3.easeCubicOut)
        .attr("transform","translate(" + to + ")").style("opacity", 0).remove();
};

// Choose which of this nucleus's nucleons leave in a fission described by split (see fissionSplit).
// A random direction is picked; the lighter fragment takes the protons and neutrons furthest toward
// that side, and the free neutrons are the next neutrons in line (from the neck between the two
// fragments). Returns { angle, fragment: [particles], neutrons: [particles] }.
Nucleus.prototype.fissionParticles = function(split){
    var angle = Math.random() * 2 * Math.PI, ux = Math.cos(angle), uy = Math.sin(angle);
    var particles = this.particlesArray();
    var byProjection = function(type){
        return particles.filter(function(d){ return d.type == type; })
            .sort(function(a, b){ return (b.x * ux + b.y * uy) - (a.x * ux + a.y * uy); });
    };
    var protons = byProjection("proton"), neutrons = byProjection("neutron");
    var zl = split.light[0], nl = split.light[1];
    return {
        angle: angle,
        fragment: protons.slice(0, zl).concat(neutrons.slice(0, nl)),
        neutrons: neutrons.slice(nl, nl + split.neutrons)
    };
};

// Take over existing particles (e.g. a fission fragment's nucleons from its parent), keeping their
// arrangement. They are shifted so their center sits at this nucleus's layout center, and eject_from
// is set so that, appended where the particles came from, they appear exactly where they were.
// Optionally set the direction eject() will send this nucleus off in.
Nucleus.prototype.adopt = function(particles, angle){
    var nucleus = this;
    this.particles = {};
    this.count = { proton: 0, neutron: 0 };
    this.width_sum = 0;
    var cx = 0, cy = 0;
    particles.forEach(function(d){
        nucleus.add(d);
        cx += d.x / particles.length;
        cy += d.y / particles.length;
    });
    var c = Math.sqrt(this.width_sum) / 2;
    particles.forEach(function(d){
        d.x += c - cx; d.y += c - cy;
        d.vx = 0; d.vy = 0;
        d.fx = null; d.fy = null; d.fixed = 0; // clear any hover/drag pinning from the parent
    });
    this.eject_from = [cx - c, cy - c];
    if (typeof angle == "number"){ this.eject_angle = angle; }
    return this;
};
