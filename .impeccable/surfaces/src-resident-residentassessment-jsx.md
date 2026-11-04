---
version: 1
slug: "src-resident-residentassessment-jsx"
primary_target: "src/resident/ResidentAssessment.jsx"
related_targets: ["src/live/LiveCloudMap.jsx","src/components/EarthHero.jsx"]
---

# ADYA resident app

Scope: assessment screen, live weather view, header, map controls, side panel, Scout, globe landing search. The /?demo page keeps its own layout. Visitor mode: Operate.
Audience and job: a resident checks warnings, weather and hazards for one place, calmly at home or urgently on a phone. Success: warnings first, the state of their place readable in seconds, the map always usable.
Constraints: PRODUCT.md commitments stay: globe and cloud entry, hazard palette, animated Scout, attached panel arrow, collapse motion, map interactions. Keep the warning shift the user asked for. Lucide icons throughout.
Avoid: generic SaaS dashboard (stat tiles and rows of soft cards).
Quality bar: Windy (the user's named peer). Direction: the category standard, by the user's choice.

## Direction contract

THESIS: A full-bleed map is the product, and everything else floats over it. Refuses the fixed header-plus-column page and any dashboard of stat cards.

OWN-WORLD: White floating surfaces, ink #111827, one blue #2563EB for actions and selection, grouped grey #F3F4F6 lists, soft offset shadows, Figtree throughout, Lucide line icons. The hazard palette stays as the only other colour. Red is reserved for an active warning.

STORY: The resident sees their place on the map and its name at the head of the sheet, reads any warning first, opens today, the forecast or the live view from their rows, then scans hazard levels. Live weather swaps the map under the same sheet.

FIRST VIEWPORT: Map fills the whole window. Top left, a floating pill holds the logo and location search; beside it a compact pill for About, Contact, language. Right, a floating white sheet with the place name, warnings, a grouped weather list and a grouped hazard list. Bottom left, a floating map toolbar. Live view adds a floating timeline bar at the bottom of the map.

FORM: Category standard, chosen by the user over the roll's assigned direction; the composition is .impeccable/mocks/decision/canon.html. seed:1a7fb8542d6cd87a. Signature interaction: the warning shift, where a warning that applies to the resident's area turns the search ring and the sheet's warning block red. Motion: the sheet collapses along one axis; 200ms state transitions.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
