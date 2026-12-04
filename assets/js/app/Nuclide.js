"use strict";

var Nuclide = function(){
    this.index = null;
    this.protons = null;
    this.neutrons = null;
    this.halflife = null;
    this.isStable = null;
    this.parentElement = null;
    this.decay_modes = [];
};

Nuclide.prototype.name = function(){
    return this.parentElement.name + '-' + (this.protons + this.neutrons);
}

Nuclide.prototype.setProtons = function(value){
    this.protons = parseInt(value);
    return this;
}

Nuclide.prototype.setNeutrons = function(value){
    this.neutrons = parseInt(value);
    return this;
}

Nuclide.prototype.setHalflife = function(value){
    var halflife_base = 0;
    var halflife_exp  = 0;
    if (value != "infinity"){
        this.isStable = false;
        var halflife_breakdown = value.toString().match("(\\d(.?)+)E((-?)\\d+)");
        if (halflife_breakdown != null){
            halflife_base = parseFloat(halflife_breakdown[1]);
            halflife_exp  = parseInt(halflife_breakdown[3]);
        } else {
            halflife_base = parseFloat(value);
            halflife_exp  = 0;
        }
        // Normalize half life to one digit left of the decimal place for the base
        var difference_magnitude = Math.floor(Math.log(halflife_base) / Math.log(10));
        if (difference_magnitude != 0){
            halflife_base /= Math.pow(10, difference_magnitude);
            halflife_exp  += difference_magnitude;
        }
        if (halflife_exp > matter.max_halflife_exp) { matter.max_halflife_exp = halflife_exp; }
        if (halflife_exp < matter.min_halflife_exp) { matter.min_halflife_exp = halflife_exp; }
    } else {
        this.isStable = true;
    }
    this.halflife = new Time(halflife_base, halflife_exp);
    return this;
}

// Parse the observed decay modes from the nuclides.csv decay_modes column, e.g. "B-:100;B-n:35;B-2n:?".
// Entries are MODE:PERCENT pairs, primary (largest) branch first. PERCENT is a number optionally
// prefixed with "~" (approximate), "<" or ">" (limits) and optionally suffixed with "#" (estimated from
// systematics), or "?" when the branch is known but unmeasured. Mode codes are NUBASE's (B-, B+, EC,
// e+, A, p, n, 2p, SF, B-n, 14C, ...); see lib/process-nubase-data.py. Each mode becomes
//   { mode: "B-n", percent: 35, qualifier: "", estimated: false }
// with percent null when unmeasured and qualifier one of "", "~", "<", ">".
// Stable nuclides have no decay modes. Note that beta-delayed modes (B-n, B+p, ...) are sub-branches of
// their parent beta decay, so percentages can add up to more than 100.
Nuclide.prototype.setDecayModes = function(value){
    this.decay_modes = [];
    var entries = (value == null) ? [] : value.toString().split(";");
    for (var e = 0; e < entries.length; e++){
        var entry = entries[e].trim();
        if (entry == ""){ continue; }
        var colon = entry.lastIndexOf(":");
        var mode = (colon == -1) ? entry : entry.slice(0, colon);
        var value_text = (colon == -1) ? "?" : entry.slice(colon + 1);
        var match = value_text.match(/^([~<>]?)([0-9.]+(?:[eE][+-]?[0-9]+)?)(#?)$/);
        this.decay_modes.push({
            mode: mode,
            percent: match ? parseFloat(match[2]) : null,
            qualifier: match ? match[1] : "",
            estimated: match ? match[3] == "#" : false
        });
    }
    return this;
};

// The primary (most likely) decay mode, or null for stable nuclides and any without decay mode data
Nuclide.prototype.primaryDecayMode = function(){
    return this.decay_modes.length ? this.decay_modes[0] : null;
};
