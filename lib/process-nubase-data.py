#!/usr/bin/env python3
"""
Build nuclides.csv from a NUBASE data file (e.g. nubase.mas26 from
https://amdc.impcas.ac.cn/masstables/Ame2026/nubase.mas26).

Usage:
    python3 lib/process-nubase-data.py path/to/nubase.mas26 [output.csv]

Writes nuclides.csv in the current directory unless an output path is given.

Output columns:
    protons, neutrons   Z and N of the ground state
    halflife            seconds, e.g. "609.8" or "3.888E+8"; "infinity" if stable
    halflife_confirmed  "y" if the half-life is measured; "n" if it is
                        estimated from systematics (marked "#" in NUBASE) or
                        is only an experimental limit ("<"/">" in NUBASE)
    decay_modes         semicolon-separated MODE:PERCENT pairs, primary
                        (largest) branch first, e.g. "B-:100;B-n:35".
                        PERCENT is a number, optionally prefixed with "~"
                        (approximate), "<" or ">" (limits) and optionally
                        suffixed with "#" (estimated from systematics), or
                        "?" when the branch is known but unmeasured.
                        Mode codes are NUBASE's: B- (beta minus), B+ (beta
                        plus and/or electron capture), EC (electron capture
                        only), e+ (positron emission only), A (alpha), p, 2p,
                        n, 2n, SF (spontaneous fission), 2B- / 2B+ (double
                        beta), beta-delayed modes like B-n, B-2n, B+p, B+A,
                        and cluster emission like 14C or 24Ne. Beta-delayed
                        modes are sub-branches of their parent B- / B+ so
                        percentages can add up to more than 100. Empty for
                        stable nuclides.
"""
import csv, re, sys

# Confirm arguments
if len(sys.argv) not in (2, 3):
    print("Provide path to NuBase dataset (and optionally an output path)")
    exit(1)
outputPath = sys.argv[2] if len(sys.argv) == 3 else "nuclides.csv"

# Read NuBase dataset or fail
fname = sys.argv[1]
try:
    with open(fname) as f:
        lines = f.readlines()
except IOError:
    print(f"File '{fname}' doesn't exist")
    exit(1)

# Define offsets for the data we want to extract
# These offsets are defined in the NuBase data file indexed from
# 1, not 0, so we define them initially 1-indexed for ease and
# then subtract 1 from each for use.
offsets = {
    "massNumber": (1, 3),
    "atomicNumber": (5, 7),
    "isIsomer": (8, 8),
    "halfLifeQty": (70, 78),
    "halfLifeUnit": (79, 80),
    "halfLifeUnc": (82, 88),
    "decayModes": (120, 209),
}
for key in offsets.keys():
    offsets[key] = (offsets[key][0] - 1, offsets[key][1])

# Define time multipliers. NUBASE uses 1 year = 365.2422 days.
yearSeconds = 86400 * 365.2422
timeMultipliers = {
    "ys": 1E-24,
    "zs": 1E-21,
    "as": 1E-18,
    "fs": 1E-15,
    "ps": 1E-12,
    "ns": 1E-9,
    "us": 1E-6,
    "ms": 1E-3,
    "s": 1,
    "m": 60,
    "h": 3600,
    "d": 86400,
    "y": yearSeconds,
    "ky": yearSeconds * 1E3,
    "My": yearSeconds * 1E6,
    "Gy": yearSeconds * 1E9,
    "Ty": yearSeconds * 1E12,
    "Py": yearSeconds * 1E15,
    "Ey": yearSeconds * 1E18,
    "Zy": yearSeconds * 1E21,
    "Yy": yearSeconds * 1E24,
}

def field(line, key):
    return line[offsets[key][0]:offsets[key][1]].strip()

def formatHalflife(qty, unit):
    """Convert e.g. ('12.32', 'y') to seconds formatted like '3.888E+8'."""
    if unit not in timeMultipliers.keys():
        print(f"Unrecognized half life unit: '{unit}'")
        raise Exception("Unable to parse; check half life units")
    sigFigs = max(len(qty.replace(".", "").lstrip("0")), 1)
    halflife = float(qty) * timeMultipliers[unit]
    halflife = '{:g}'.format(float('{:.{p}g}'.format(halflife, p=sigFigs))).replace("e", "E")
    return re.sub(r"E([+-])0*(\d)", r"E\1\2", halflife)

# A decay branch, e.g. "B-=100", "B-n=16 1", "A~99.50 21", "B+p<0.38", "SF ?"
decayModePattern = re.compile(r"^([0-9A-Za-z+\-]+?)\s*(=|~|<|>|\s\?$|\?$)\s*(\S*)")

def parseDecayModes(text):
    """Turn the NUBASE BR field into an ordered 'MODE:PERCENT;...' string."""
    modes = []
    for token in text.split(";"):
        token = token.strip()
        if token == "" or token.startswith("IS="):  # IS = isotopic abundance
            continue
        match = decayModePattern.match(token)
        if not match:
            print(f"Unrecognized decay mode: '{token}'")
            continue
        mode, operator, value = match.groups()
        operator = operator.strip()
        number = re.match(r"^[0-9.]+(?:[eE][+-]?[0-9]+)?", value)
        if operator == "?" or value == "?" or not number:
            modes.append((mode, "?", -1.0))
            continue
        number = number.group(0)
        if float(number) == 0:
            continue  # branch searched for and not seen
        percent = ("" if operator == "=" else operator) + number.replace("e", "E")
        if "#" in value:
            percent += "#"
        modes.append((mode, percent, float(number)))
    # Primary (largest) branch first; ties and unmeasured branches keep
    # NUBASE's order.
    modes.sort(key=lambda m: -m[2])
    return ";".join(f"{mode}:{percent}" for mode, percent, _ in modes)

# Loop through lines to build a list of parsed lines
parsedLines = []
for line in lines:

    # Skip header lines
    if line.startswith("#"):
        continue

    # Skip isomers
    if field(line, "isIsomer") != "0":
        continue

    # Collect and initially parse values
    massNumber = int(field(line, "massNumber"))
    atomicNumber = int(field(line, "atomicNumber"))
    halfLifeQty = field(line, "halfLifeQty")
    halfLifeUnit = field(line, "halfLifeUnit")
    halfLifeUnc = field(line, "halfLifeUnc")

    # Some limits (e.g. 73Rb "<81 ns") are given only in the uncertainty field
    if halfLifeQty == "":
        limit = re.match(r"^([<>][0-9.]+)\s*([A-Za-z]+)$", halfLifeUnc)
        if limit:
            halfLifeQty, halfLifeUnit = limit.groups()

    # Skip any nuclides that are not explicitly stable or have
    # a numeric half life
    if halfLifeQty == "p-unst" or halfLifeQty == "":
        continue

    # Determine proton and neutron numbers
    protons = atomicNumber
    neutrons = massNumber - atomicNumber

    # Normalize half life values. "#" marks values estimated from
    # systematics; "<" and ">" mark experimental limits.
    if halfLifeQty == "stbl":
        halflife = "infinity"
        confirmed = "y"
        decayModes = ""
    else:
        confirmed = "n" if re.search("[<>#]", halfLifeQty) else "y"
        halflife = formatHalflife(re.sub("[<>#~]", "", halfLifeQty), halfLifeUnit)
        decayModes = parseDecayModes(field(line, "decayModes"))

    # Apply to parsedLines
    parsedLines.append([protons, neutrons, halflife, confirmed, decayModes])

# Sort parsedLines by protons, then neutrons
parsedLines.sort(key=lambda y: (y[0], y[1]))

# Generate final CSV
with open(outputPath, "w", newline="") as f:
    writer = csv.writer(f, lineterminator="\n")
    writer.writerow(["protons", "neutrons", "halflife", "halflife_confirmed", "decay_modes"])
    writer.writerows(parsedLines)

print("NUBASE DATA PARSED SUCCESSFULLY")
print("Nuclides:", len(parsedLines),
      "| confirmed half-life:", sum(1 for l in parsedLines if l[3] == "y"),
      "| unconfirmed:", sum(1 for l in parsedLines if l[3] == "n"),
      "| stable:", sum(1 for l in parsedLines if l[2] == "infinity"))
