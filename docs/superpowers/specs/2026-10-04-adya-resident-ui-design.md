# ADYA Resident UI Design Proposal

**Date:** 2026-10-04  
**Status:** Draft for review; no UI implementation authorized by this document  
**Basis:** Approved `2026-10-04-adya-resident-risk-map-design.md`  
**Visitor mode:** Operate

## Design intent

A resident should be able to confirm a Philippine location, identify available warnings and conditions, distinguish those from long-term susceptibility, and find reviewed preparation steps. The interface must remain understandable when some providers fail.

Reading this as a public-service map for Philippine residents, with a calm cartographic interface. Proposed dials: ENERGY 1 / RHYTHM 1 / MOTION 1. The focal point changes with the task: location search, confirmed pin, then the highest-priority available assessment information.

Product requirements come from the approved source spec. Layouts and visual choices below are proposals. Preservation of the globe, blue identity, and duck remains open pending the user's preference. No real-time conditions, hazard classifications, agency endorsements, or reviewed guidance are inferred from reference images.

## Current project assessment

Reviewed the React source, CSS, and all four screenshots in `image-ref/`. This is a source and reference review, not a browser usability test.

| Current surface | Evidence | Required change |
| --- | --- | --- |
| Globe entry | `EarthHero` offers search and optional geolocation | Show distinguishable Philippine search candidates and continue to pin confirmation |
| Flow | `App` moves from globe through animation to homepage | Add explicit candidate, confirmation, and assessment states |
| Search | One Nominatim result is selected automatically; query is sent directly to a third party | Support ambiguity, geographic eligibility, retry, and the approved privacy architecture |
| Transition | Cloud transition defaults to 1,800 ms delay plus 4,200 ms duration | Do not make a six-second animation a prerequisite for assessment access |
| Assessment | `InfoPanel` contains an empty information/forecast area | Separate warnings, conditions, rainfall, and independent susceptibility results |
| Map | `MapPanel` shows a MAP placeholder and generic legend controls | Define meaningful layers, legends, source coverage, and fallback behavior |
| Scout | Opening chat replaces the information panel | Keep location context and warning access available while asking Scout |
| Navigation | Placeholder logo, `#` links, and footer; hotline field has no results | Replace with task navigation and sourced support information |
| Scope | Get SMS button and unused directions page exist | Exclude SMS and route planning from the resident release flow |
| Responsive behavior | Homepage uses two columns without breakpoint-specific reflow | Define phone, intermediate, and wide layouts explicitly |

The reference images demonstrate map emphasis, layer legends, and source information. Do not copy their hazard classifications, facility listings, branding, or scenarios into ADYA.

## Layout approaches to review

### A. Warning strip, map, and expandable assessment

A compact warning summary sits above the map. The assessment opens in a panel below or over a limited part of the map, with explicit expand/collapse buttons in addition to touch gestures.

```text
+--------------------------------------------------+
| ADYA   Confirmed place       English / Filipino   |
| Official warning summary, when available         |
+--------------------------------------------------+
|                                                  |
|                    MAP + PIN                     |
|                         Layers | Legend | 2D/3D  |
+--------------------------------------------------+
| Assessment: weather, rainfall, susceptibility     |
| Expand assessment        Prepare       Ask Scout |
+--------------------------------------------------+
```

**Strength:** preserves map context and adapts well to phones.  
**Tradeoff:** collapsed content must clearly indicate additional results, especially unavailable sections.

### B. Assessment view and map view

A resident initially reads a full-width assessment. A prominent Map control opens the same mounted map; returning restores the assessment scroll position. Both views keep the confirmed place and warning access visible.

```text
+--------------------------------------------------+
| ADYA   Confirmed place       English / Filipino   |
| Assessment [selected]                    Map     |
+--------------------------------------------------+
| Official warnings                                |
| Current weather + forecast                       |
| Recent rainfall                                  |
| Long-term susceptibility: three independent rows |
| Prepare                              Ask Scout   |
+--------------------------------------------------+
```

**Strength:** simplest reading experience and strongest fallback on small or low-powered devices.  
**Tradeoff:** switching views makes map and classification comparison less immediate.

### C. Map with a persistent assessment sidebar

A large continuous map sits beside a readable assessment column. Details, preparation, and Scout use the column without remounting the map. On phones, use approach A's expandable assessment pattern, with a full-page reading fallback when needed.

```text
+---------------------------------------------------------------+
| ADYA   Confirmed place   Check another location   EN / Filipino |
+--------------------------------------+------------------------+
|                                      | Official warnings      |
|                                      | Current weather        |
|               MAP + PIN              | Forecast rainfall      |
|                                      | Recent rainfall        |
|                                      | Long-term susceptibility|
| Layers | Legend | Recenter | 2D / 3D  | Prepare     Ask Scout  |
+--------------------------------------+------------------------+
```

**Strength:** residents can compare a map boundary with its explanation without losing context.  
**Tradeoff:** needs deliberate intermediate-width behavior and careful control of panel density.

**Recommendation:** approach C on wide screens, approach A on phones, with approach B available as the accessible reading fallback. This extends the existing map/information arrangement while fixing its hierarchy and mobile behavior. No approach is selected yet.

## Resident journey and screen requirements

### 1. Find a location

Retain the globe as an optional branded background if the user wants it. The search form is ordinary HTML and remains usable before textures load or when WebGL fails.

- Primary heading: Check a location in the Philippines.
- Label: Address, barangay, city, or municipality.
- Actions: Search and Use my location, both visibly labeled.
- Results list: place name plus barangay when available, city/municipality, and province. Do not truncate away the disambiguating context.
- States: initial, searching, candidates, no matches, connection error, unsupported location, geolocation requesting, denied, and inaccurate location.
- Explain the fresh-visit privacy behavior briefly; make manual search available after permission denial.
- Put English / Filipino selection at entry and retain it throughout the current flow.

### 2. Confirm the pin

Selecting a result places a candidate pin on a two-dimensional map. Show its place label, geolocation accuracy when available, and the instruction Check the pin before viewing your assessment.

- Primary action: Check this location.
- Secondary actions: Adjust pin and Search again.
- Support map click/tap or dragging and an equivalent keyboard-accessible adjustment method, such as explicit directional controls and editable coordinates.
- Changing the candidate updates its label and invalidates any prior assessment.
- Reject locations outside supported Philippine coverage with a useful explanation. Do not substitute a bounding box for the final geographic eligibility policy.
- Assessment requests begin only after confirmation.

### 3. Read the assessment

Keep the confirmed location label visible. Use the following reading order without a combined score:

1. **Official warnings:** agency, warning title, affected area, issue/validity time, and source link. Match agency wording and severity vocabulary. If retrieval fails, say warning information is unavailable. If a supported source returns no matching warning, qualify the statement with that source and retrieval time; it is not a safety declaration.
2. **Current weather:** only show Observed when the provider actually supports that classification. Show forecast-derived current conditions as modeled provider information, with time and source.
3. **Forecast weather and rainfall:** a short near-term summary plus an expandable hourly list or chart. Identify the forecast interval and units.
4. **Recent satellite-estimated rainfall:** accumulation period, units, observation interval, source, and retrieval time. Do not describe it as a street-level measurement.
5. **Long-term susceptibility:** separate rows for flood, rain-induced landslide, and storm surge. Each row includes a text classification or Unavailable, source, dataset date, and an explanation action.
6. **Preparation and Scout:** supporting actions after the essential information.

Use section headings and dividers rather than an equal-weight dashboard grid. Always show all three hazard rows, including unavailable ones. Place Susceptibility does not mean an event is happening now beside the group rather than hiding it in a footer.

### 4. Explore the map

- Country/regional: emphasize rainfall, forecasts, and official warning areas where supported geometries exist.
- City/municipal: introduce susceptibility, rivers, and terrain context.
- Neighborhood/street: detailed boundaries and available building extrusions.
- Treat zoom thresholds as tuning decisions based on actual dataset resolution, not promised values.
- Manual layer choices persist during the current assessment and take precedence over automatic emphasis until the resident restores automatic mode.
- Group controls as Weather and warnings, Susceptibility, and Map context. Keep weather available at detailed zoom.
- Prefer one susceptibility fill at a time for readable interpretation; switching the fill does not remove other results from the assessment.
- Show the active layer's name, time or scenario, units, legend, and attribution near the map.
- Distinguish missing coverage using an explicit label and neutral pattern; use text and patterns alongside severity colors.
- Map clicks inspect geometry. Panning or inspecting another point does not silently change the confirmed location. Provide an explicit Check this point flow.
- A basemap outage leaves the confirmed location and text assessment usable. Explain unavailable terrain/buildings without removing hazard information.

### 5. Explain a hazard and its sources

Selecting a hazard opens a focused detail view with the title, classification, plain-language meaning, information type, and relevant limitations first.

An expandable source section includes original agency classification, dataset/version, dataset date, import/retrieval time, geographic coverage, resolution, scenario/return period, and a source link. Unknown metadata stays visibly Not supplied by source rather than receiving an invented value.

Conflicting results appear together, each with its own agency, classification, date, and scenario. Do not average them or imply a single settled class. A point near a boundary should expose resolution limitations rather than imply building-level certainty.

### 6. Prepare

Provide hazard selection and the four approved phases: Prepare now, When conditions worsen, During the event, After the event. Use a select or vertical list on narrow screens rather than a cramped four-tab row.

Show the selected language, agency citation, source link, and review date on each content item. Only human-reviewed content belongs in the published library. If a translation or reviewed item is missing, disclose that state; do not silently substitute unreviewed content or automatically translate safety instructions for publication.

### 7. Ask Scout

Show a compact Scout identity and the confirmed place in a dedicated conversation view. Keep a warning summary or persistent View official warnings action available. On desktop, keep the map visible; on phones, retain a direct return to the assessment.

Suggested prompts: Explain my flood result; What information is unavailable?; Show preparation steps. Answers link to the displayed result or reviewed guidance and cite the responsible agency. Do not invent source citations.

Handle sending, reply pending, failed reply with retry, unsupported question, and unavailable assessment context. Scout should explain uncertainty and redirect unsupported safety, evacuation, structural, rescue, or medical questions according to the approved requirements.

### 8. Start over

Check another location returns to empty search and clears coordinates, results, map selection, pending requests, and location-specific Scout conversation. Reload does the same. Requests completed after a reset or location change must not populate the new assessment.

## Proposed visual system

This is a proposed continuation of the existing identity, subject to the outstanding brand preference.

| Decision | Proposal | Reason |
| --- | --- | --- |
| Application theme | Light reading surfaces; dark globe introduction only if retained | The main task requires reading source details and comparing map information |
| Brand colors | Existing navy `#042A41` and action blue `#004671` | Preserve recognizable color relationships from the current project |
| Surface colors | White and a restrained cool neutral | Keep map overlays and semantic states visually distinct |
| Main accent | Existing yellow `#FFD23F` for the confirmed pin and entry action | Connect the location selected at entry with the assessed point |
| Semantic colors | Separate warning/severity tokens with text and patterns | Avoid using brand color or green to imply safety |
| Typography | One readable sans family with system fallbacks; approximately 16 px body equivalent | Keep bilingual paragraphs and data labels readable without extra font weight downloads |
| Shape | Modest corner radii on controls; stronger containment only for overlays | Make inputs, rows, and elevated panels distinguishable |
| Spacing | Small gaps within a result; larger gaps between information types | Make current conditions and susceptibility separate at a glance |
| Mascot | Small existing duck near Scout if retained; static fallback | Identify the assistant without competing with warnings or adding a mandatory renderer |
| Motion | Short state transitions; no required globe/cloud choreography | Feedback should explain task changes without delaying results |

Do not use yellow text on white for classifications. Color contrast and map-pattern legibility require measurement on the eventual rendered interface. No pairing is certified by this draft.

## Responsive and accessibility requirements

- Wide: map plus approximately 360-420 px assessment column, adjusted to fit real content.
- Intermediate: narrower panel or an explicit assessment/map switch when simultaneous panes stop being readable.
- Narrow: warning summary, map, and expandable assessment; full-height detail/Scout views with obvious return actions. Support at least 320 px width without horizontal page overflow.
- Test long Philippine addresses, long agency names, Filipino labels, multiple warnings, and missing timestamps.
- Use rem-based reading sizes, visible focus, labeled controls, approximately 44 px touch targets, and non-color severity communication.
- Do not require dragging, map interaction, hover, or animations to access the assessment.
- Keyboard users can operate search results, adjust/confirm the pin, control layers, open/close details, and return from Scout. Manage focus after view changes.
- Announce search completion and material errors without repeatedly announcing every weather refresh. Background refresh does not steal focus or reset reading position.
- Support reduced motion, text enlargement, the phone keyboard, browser safe areas, and lower-power rendering. Stop/dispose decorative renderers after entry.

## Independent section states

| State | Resident-facing treatment | Recovery |
| --- | --- | --- |
| Loading | Named section with a restrained skeleton or loading label | Other completed sections remain usable |
| Available | Result, source, data time, and freshness | Open explanation/source details |
| Unavailable | Reason when known; no classification or zero substituted | Source/coverage explanation or retry if appropriate |
| Error | Name the failed section and preserve the confirmed pin | Retry that section |
| Stale | Last valid result and its actual data/retrieval times, visibly marked | Refresh; keep stale information visible if refresh fails |
| Conflict | Each source result and its scenario/date | Compare details and original sources |

Distinguish dataset date from successful retrieval time. Express times with explicit Philippine time context, and mark unknown or invalid source times. Freshness policy depends on validated provider cadence; the designer must not invent a universal timeout.

## Suggested delivery sequence

1. Review the layout approach and identity carryovers in this proposal.
2. Design location search, pin confirmation, and the responsive assessment shell together.
3. Demonstrate the shell using visibly labeled fixture data covering loading, missing coverage, stale data, errors, and conflicts.
4. Add map layer behavior, explanations/provenance, and bilingual reviewed preparedness views.
5. Add Scout's grounded conversation states and preserved warning access.
6. Integrate validated provider contracts and conduct geographic, accessibility, mobile, failure, and Scout evaluations from the approved spec.

This sequence is a UI planning outline, not a reviewed engineering implementation plan. Backend provider integration and content review remain separate required work.

## Review checklist and open decisions

- Select a layout approach or specify a change to the recommendation.
- Confirm whether the globe, current colors, and Scout duck should carry forward.
- Tune breakpoints, map zoom emphasis, and typography against actual rendered content.
- Confirm validated provider fields, warning coverage, source timestamps, and freshness policies before data-bound screens are finalized.
- Human reviewers must approve safety guidance and Filipino translations before publication.

Planning quality check:

- **Hard gate PASS (proposal scope):** examples contain no invented live results, safety guarantees, endorsements, or unsupported facility claims; required loading/error/missing states are specified. Browser behavior and contrast remain implementation checks.
- **Purpose gate PASS:** each major visual decision has a reason in the proposed visual-system table.
- **Liveliness PASS (proposal scope):** explicit calm dials, a focal task per screen, structural spacing, and the recurring confirmed-pin accent are specified.
- **Craftsmanship PASS (proposal scope):** all first-release resident tasks map to a screen or action; reference screenshots are identified as references, and open decisions remain explicit. No rendered UI, build, or click-through verification is claimed.
