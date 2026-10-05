# Resident assessment desktop verification

Date: 2026-10-04. Delivery scope: demonstration resident interface, not the production risk-map release.

## Result and visual authority

The reference guides the navy header, yellow location pin, continuous map, floating layers/legend, and right assessment column. The approved specs and the user's latest clarification govern behavior. No 2D/3D mode switch is rendered. Buildings automatically begin at zoom 15, with interpolated heights from 15 to 16. The camera remains top-down unless manually tilted. Upstream building extrusions are removed so they cannot bypass that threshold or render twice.

Automatic layer emphasis changes from illustrative rainfall at regional zoom to susceptibility at local/detailed zoom. A manual layer change disables automatic selection; Follow zoom level restores it. Individual source/detail, preparation, and Scout views retain the mounted map and confirmed location.

## Evidence

- `npm test`: five passing state tests, including zoom, exclusive hazard selection, automatic emphasis, demo search, and unavailable coverage.
- `npm run test:e2e`: eight passing Chrome journeys: fresh search/confirmation/reset; source details/preparation/Scout/language; layers/legend/recenter/automatic restore; narrow-screen controls; actual building features at detailed zoom and optional tilt; mobile basemap failure and retry; all seven provenance views and twelve hazard/phase combinations; Scout safety-boundary response and conversation reset.
- `npm run lint`: exit 0.
- `npm run build`: exit 0; MapLibre worker bundled separately. Production preview loaded the map with no page errors or failed HTTP responses in the smoke check.
- `git diff --check`: exit 0.
- Captures at reference size 1672×941, desktop 1440×900, detailed zoom with manual tilt, and phone 390×844. At reference size, assessment panel client and content height both measure 877 px. Page width matches viewport at 1672, 390, and 320 px.
- Screenshot comparisons corrected excessive sidebar height, map color relationships, loaded-tile capture timing, and mobile overlay collisions. The map uses real basemap geometry with explicitly schematic sample susceptibility cells, rather than a flattened reference-image background.
- Independent read-only review found early/duplicate upstream building extrusions and a mobile legend blocking Retry map. Both fixes have browser coverage. Returning from a supporting view restores heading focus; language changes update the document language.

Local screenshot files (ignored generated artifacts):

- `.impeccable/review/desktop-reference-size.png`
- `.impeccable/review/desktop.png`
- `.impeccable/review/building-detail.png`
- `.impeccable/review/mobile.png`

Reproduce captures with the app running: `node scripts/capture-resident.mjs http://127.0.0.1:5173`. An alternative preview URL can be passed as the argument.

## UI delivery gate

- **Hard gate PASS for demonstration scope:** sample banner/result labels, three independent hazards with explicitly unavailable surge coverage, empty reviewed-guidance state, map loading/error/retry, working tested task controls, visible focus, no page overflow, and no invented agency provenance. Measured text contrast: body 8.67:1; source links 5.30:1; warning text 6.13:1; sample labels 10.76:1; header 11.99:1; banner indicator 4.78:1.
- **Purpose gate PASS:** navy preserves the supplied visual direction; yellow identifies the confirmed point; map and reading column keep spatial and textual information together; light surfaces aid reading; compact system sans follows the approved UI proposal without another font download; section marker colors distinguish information types; shadows separate floating map controls from map geometry; stripes mean unavailable coverage.
- **Liveliness PASS:** ENERGY 1 / RHYTHM 1 / MOTION 1. The map/pin is the spatial focal point, while official warnings lead the reading panel. ADYA's navy/yellow relationship repeats through location and Scout controls. Short map movements respect reduced-motion preferences.
- **Craftsmanship PASS for demonstration scope:** source records are explicit, controls have behavior, keyboard return focus and responsive controls were exercised, and the production map was run. No assessment values or guidance are represented as operational truth.

The mechanical design detector reports two aesthetic warnings: Arial/system sans and narrow colored heading markers. They are retained deliberately to follow the supplied reference and the proposal's readable system-font choice. These are not arbitrary decorative cards or a new marketing identity.

## Remaining production work

Geographic eligibility, privacy-preserving backend proxies, forecast/warnings/satellite rainfall, validated official susceptibility datasets, terrain ingestion, provider freshness/conflict contracts, reviewed bilingual guidance, and grounded live Scout remain separate integration work from the approved architecture. The restored original landing supports browser geolocation and Philippine location search through the existing public Nominatim service. Assessment values remain demonstration fixtures at every selected location. The UI does not send provider assessment requests or persist coordinates.

OpenFreeMap's current style produces nonfatal upstream shield-filter/missing-POI-icon warnings in some locations. Vite reports the large MapLibre rendering chunk. Neither prevents the verified map, text fallback, or build; no runtime-error-free claim is made about every third-party style/resource combination.

## Existing Scout character follow-up

The user's supplied Three.js duck now appears in the Ask Scout action and conversation header through `ScoutCharacter.jsx`. At the user's follow-up request, both instances use the original cursor-following animation, blink, idle bob, and click hop. Reduced-motion preference keeps the character still. Pointer events reach the character and bubble to the Ask Scout button so clicking the duck opens the conversation. Browser captures confirmed the character in both desktop placements and the mobile button, with no page errors or horizontal overflow. The action retains its accessible text. Local captures: `scout-button.png`, `scout-header.png`, and `scout-button-mobile.png` in `.impeccable/review/`.

## Collapsible assessment follow-up

Hide assessment expands the existing map across the workspace; Show assessment restores the sidebar. The same map and assessment components remain mounted, preserving manual layer choices, camera state, source view, and Scout conversation. A ResizeObserver updates the map canvas when the sidebar changes width. The toggle exposes expanded state and the controlled panel ID, retains keyboard focus, and has English/Filipino labels. Compact desktop widths use an icon control with the same accessible name. The toggle remains above map error overlays; phone map-only mode fills the available viewport. Hidden Scout canvases skip rendering and zero-size resize updates.

The added browser regression verifies full-width canvas resizing, hidden sidebar, retained Flood detail, retained manual landslide layer, and focus after reopening.

At the user's visual refinement request, the toggle is now an arrow tab attached to the assessment's left edge at mid-height. When closed, the tab stays attached to the workspace's right edge and points left to reopen. Its full accessible name, tooltip, focus treatment, and 44 px target remain. Desktop captures are `assessment-edge-arrow.png` and `assessment-edge-arrow-closed.png`; measured alignment is flush to the panel boundary and viewport edge. The collapse and narrow-viewport regressions still pass.

## Landing restoration and panel motion

The user's follow-up overrides the earlier pin-confirmation step. The original EarthHero globe and CloudTransition now lead directly from a successful location search to ResidentAssessment. Reset returns to an empty globe search. Reduced-motion users bypass the zoom transition. The original public geocoder remains a prototype dependency; backend proxying and search ambiguity handling still require production integration.

The assessment column and attached arrow animate together over 320 ms. The panel remains mounted and becomes inert immediately when closed; visibility hides after the animation. Browser measurements confirmed map widths of 941.77 px before closing, 1415.39 px during closing, and 1440 px after closing. Rapid reversal settled at full width, and reduced-motion transition duration was 0 s. Inspected captures: `restored-globe.png`, `restored-zoom.png`, and `panel-closing.png` in `.impeccable/review/`.

Verification after these changes: lint, production build, all five unit tests, all nine browser journeys, and git diff whitespace checks passed. The new browser journey mocks the geocoder response while exercising the original globe/cloud transition, direct assessment entry, and reset. Real hazard-provider integration was not implemented; NOAH/LiPAD feasibility was researched only, as requested.
