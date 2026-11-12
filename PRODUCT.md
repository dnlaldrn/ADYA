# ADYA Product Context

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React/Vite/Tailwind and Three.js entry, MapLibre assessment map, Node HTTP API, indexed PostGIS source geometry and immutable PMTiles/Caddy delivery. The Batangas real-source release remains incomplete; software fixtures are not source validation.

## Users

Residents checking a home, current location, or another place in the Philippines, including people using narrow screens, lower-powered phones, assistive technology, or slow connections.

## Product Purpose

Help a resident select coordinates and understand independently sourced flood, landslide and storm-surge susceptibility in the Batangas pilot. The demo shows the 5-year rain return flood map, the landslide map and storm surge advisory level SSA1. Coverage is verified from NOAH's metadata for the whole province; a point inside Batangas with no mapped hazard zone reads "Very low", which is not a guarantee of safety, and overlapping NOAH levels show the more severe one. A labeled 14-day Open-Meteo forecast, live NASA GIBS cloud imagery and NASA IMERG satellite-estimated rainfall (observed, about 5–6 hours behind, shown as a rate range) are available, and the selected area works offline from the last saved copy. PAGASA public alerts (CAP feed: flood advisories, tropical cyclone warnings and alerts) are shown first and matched to the resident only within the Batangas pilot or where an alert's shape covers the area; other PAGASA advisories that are not published as CAP are not covered. Prepare shows general all-hazard steps in four phases (English and Filipino) with links to PAGASA, UP NOAH, NDRRMC and the Philippine Red Cross; they are not yet agency-reviewed item by item. Scout answers from the same live data with sources and times; warning and safety questions are answered by code rather than the language model (see `docs/live/scout.md`). Scout needs a connection.

## Operating Context

Every fresh visit starts at location search. Browser geolocation is optional. Selection proceeds directly through the existing globe/cloud transition, with no confirmation screen. Checking another location clears the assessment and Scout. Explicit refresh updates the result and map release together.

## Capabilities and Constraints

- Distinguish observed conditions, forecasts, official warnings, and modeled susceptibility.
- Prioritize official warnings, followed by current conditions and forecasts, then susceptibility.
- Report hazards independently without a combined safety or risk score.
- Missing information must remain unavailable rather than become a low-hazard result.
- Include agency, dataset, dates, coverage, resolution or scenario, and limitations with results.
- Present honest partial assessments, stale information, and conflicting source results.
- Offer English and Filipino explanations and reviewed preparedness content.
- Ground Scout in the confirmed assessment and reviewed guidance; cite agencies and avoid unsupported safety declarations, predictions, orders, or rescue and medical advice.
- No accounts, remembered precise locations, SMS, background push notifications, or professional dispatch workflows in the first release.
- Do not persist precise coordinates or full address queries in browser storage, logs, or analytics. Offline mode is the one documented exception: the device keeps a 2-decimal (about 1 km) rounded area, a short place name, the saved forecast, cloud image, hazard result (at the rounded point) and map tiles for about 5 km around that area. Never the exact pin or the search text. "Delete offline data" removes all of it.
- Provider access, reuse terms, attribution, coverage, and reliability require validation before production integration.

## Brand Commitments

The product name is ADYA and the assistant is Scout. The approved Batangas specification preserves the globe/cloud entry, hazard palette, animated Scout, attached panel arrow, collapse motion and map interactions.

## Evidence on Hand

- Approved product and architecture design: `docs/superpowers/specs/2026-10-04-adya-resident-risk-map-design.md`.
- Existing globe and cloud transition: `src/components/EarthHero.jsx` and `src/components/CloudTransition.jsx`.
- Existing duck character: `src/components/DuckCharacter.jsx`.
- Reference screenshots: `image-ref/`. These show reference interfaces, not ADYA's implementation or confirmed data integrations.
- Source/coverage blockers and real-pilot status: `docs/hazards/source-coverage-report.md` and `docs/hazards/pilot-acceptance.md`. No real source record is approved. Development fixtures remain explicitly isolated.

## Product Principles

- Put agency warnings and understandable information before visual spectacle.
- Never infer safety from missing information or from the absence of a warning.
- Keep current conditions distinct from long-term susceptibility.
- Make source provenance and uncertainty understandable.
- Preserve the resident's confirmed pin through recoverable failures.

## Accessibility & Inclusion

Support keyboard navigation, visible focus, screen readers, reduced motion, adequate color contrast, and severity labels beyond color. Three-dimensional rendering is an enhancement; the core assessment must remain available when it is disabled or unavailable. Bilingual content and long place names must fit responsive layouts.
