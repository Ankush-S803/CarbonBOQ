"""Assign each BOQ line to a building element, from its section heading or its description."""

import re

ELEMENTS: dict[str, str] = {
    "foundation": "Foundation & substructure",
    "structure": "Structure (frame & slabs)",
    "walls": "Walls & partitions",
    "finishes": "Finishes",
    "doors_windows": "Doors & windows",
    "roofing": "Roofing & waterproofing",
    "external": "External works",
    "services": "Services (MEP)",
    "other": "Other",
}

# Order matters: first match wins.
_SECTION_RULES: list[tuple[str, str]] = [
    ("foundation", r"sub[- ]?structure|foundation|footing|plinth|below gl|earth ?work"),
    ("structure", r"super[- ]?structure|frame|r\.?c\.?c|structural|concrete work"),
    ("walls", r"masonry|brick ?work|block ?work|walls?|partition"),
    ("doors_windows", r"door|window|joinery|glazing|fenestration"),
    ("roofing", r"roof|terrace|water ?proof"),
    ("finishes", r"finish|plaster|floor|tiling|paint|ceiling|cladding"),
    ("external", r"external|landscap|site development|paving|road|compound|boundary"),
    ("services", r"electric|plumbing|sanitary|mep|hvac|fire|drainage|services|lift"),
]

_DESC_RULES: list[tuple[str, str]] = [
    ("foundation", r"footing|foundation|raft|pile|plinth beam|plinth|grade beam|pcc .*below|"
     r"below (?:footing|foundation)|sand filling|soling|anti.?termite|excavat|d\.?p\.?c|"
     r"damp proof"),
    ("doors_windows", r"door|window|ventilator|\bshutters?\b|chowkhat|glazing|glass|grill"),
    ("roofing", r"waterproofing (?:membrane|treatment)|app membrane|bitumen|terrace|\broofing|"
     r"roof (?:sheet|insulation|tile)"),
    ("structure", r"column|beam|slab|lintel|staircase|stair|chajja|sunshade|shear wall|"
     r"retaining wall|reinforcement|tmt|fe ?500|fe ?415|shuttering|centering|structural steel"),
    ("walls", r"brick|block|masonry|aac|partition"),
    ("finishes", r"plaster|tile|tiling|flooring|skirting|dado|paint|emulsion|putty|"
     r"granite|kota|marble|false ceiling|pop|gypsum|punning|distemper"),
    ("external", r"paver|kerb|compound wall|boundary wall|landscap|road|drain|external"),
    ("services", r"wiring|cable|conduit|pipe|sanitary|plumbing|fixture|pump|electric|"
     r"switch|light|water tank|lift"),
]  # fmt: skip


def classify_element(description: str, section: str = "") -> str:
    """Section headings win when they are specific; the description decides otherwise."""
    desc = description.lower()
    sec = section.lower()
    # Structural concrete in a foundation section belongs to foundation; finishes inside a
    # "superstructure" section belong to finishes. So: description rules for specific
    # elements first, then section rules, then remaining description rules.
    for key, pattern in _DESC_RULES:
        if key in {"foundation", "doors_windows", "roofing"} and re.search(pattern, desc):
            return key
    if sec:
        for key, pattern in _SECTION_RULES:
            if re.search(pattern, sec):
                # Within a structure section, walls/finishes still go to their element.
                if key in {"structure", "foundation"}:
                    for k2, p2 in _DESC_RULES:
                        if k2 in {"walls", "finishes"} and re.search(p2, desc):
                            return k2
                return key
    for key, pattern in _DESC_RULES:
        if re.search(pattern, desc):
            return key
    return "other"
