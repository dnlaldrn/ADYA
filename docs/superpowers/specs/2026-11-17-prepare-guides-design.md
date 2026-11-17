# Prepare hazard guides design

2026-11-17, Asia/Taipei. Draft for review. Requested deliverables are this specification and its implementation plan.

## Intent and scope

Residents should be able to move from an ADYA assessment to practical preparation guidance for flood, landslide, or storm surge. They should find short official-source instructions in English and Filipino and read the complete guides without a network connection after the app has been cached.

The requested feature includes hazard selection, assessment-based suggestions, the demo's four preparation phases, citations, actual content-review dates, and offline access. The full content target is 24 guide variants, covering three hazards, four phases, and two languages.

Existing checklist, household-plan, contacts-directory, and Scout expansion ideas are outside this request. This feature requires neither an account nor a new service dependency.

## Existing behavior and integration points

- `src/resident/AssessmentPanel.jsx` sets `view` to `prepare` from the real resident flow but renders no Prepare body. It already owns Back navigation, the heading ref, and panel scrolling.
- `src/resident/demo/DemoAssessmentPanel.jsx` contains an empty Prepare sketch with a hazard select, four phases, and PAGASA resource links.
- `src/resident/assessment.js` supplies English and Filipino navigation labels. `shared/hazard-contract.mjs` provides `hazardIds` and `pickScenario`. `src/resident/presentation.js` re-exports `presentHazard`, which preserves source-map, unknown, and ambiguity distinctions.
- `src/offline/bundle.js` currently uses bundle version 2. `syncOffline` saves one area and depends on live-feed requests. Guides must remain usable when those requests fail.
- `src/sw.js` already precaches built JavaScript, CSS, and app navigation through Workbox. `vite.config.js` includes JavaScript chunks in the manifest.
- `src/App.jsx` opens the saved area offline or renders `src/offline/OfflineEmpty.jsx` when no area has been saved. Both paths need access to Prepare.
- The resident UI design already requires human-reviewed safety content and translations. A source-access date supplies separate evidence from a content-review date. See [the existing Prepare requirements](2026-10-04-adya-resident-ui-design.md).

## Approaches considered

| Approach | Consequences |
| --- | --- |
| Bundle a small reviewed guide catalog with the app | Both languages and every hazard are available through the existing app cache. Publishing revised text requires a new app build. Recommended for this scope. |
| Fetch a guide catalog and store it with the saved area | Allows independent content updates but requires new download, validation, refresh, and partial-failure handling. Couples guide access to area storage unless another entry path is added. |
| Link to agency websites | Gives direct access to agency material while connected. Complete offline guides would require another mechanism. |

The proposed design uses the bundled catalog. This architecture and the interaction details below are planning decisions for the user to review.

## Resident experience

### Entry and navigation

1. Select Prepare from the assessment panel to open a shared `PreparePanel` within the existing panel.
2. Show the confirmed place when one exists. Provide all three hazard choices even if assessment loading failed, coverage is unknown, or the location is outside the pilot.
3. Show a compact section of guides suggested by the current assessment. Selecting one sets the hazard and starts at Prepare now.
4. Display the selected phase's short numbered instructions, source citations, and review date.
5. Back returns to the assessment and restores focus to its Prepare button.

The no-saved-area offline screen provides an Open preparation guides action. It opens the same component without a location or assessment, with a Back action to that screen and a language selector. The demo uses the same component with generic browsing and its existing demonstration context. Sample results do not generate location-specific suggestions.

### Hazard and phase controls

Use stable identifiers and localized labels.

| Identifier | English | Filipino |
| --- | --- | --- |
| `flood` | Flood | Baha |
| `landslide` | Landslide | Pagguho ng lupa |
| `surge` | Storm surge | Daluyong ng bagyo |
| `prepare` | Prepare now | Maghanda ngayon |
| `worsening` | When conditions worsen | Kapag lumalala ang sitwasyon |
| `during` | During the event | Habang may sakuna |
| `after` | After the event | Pagkatapos ng sakuna |

These Filipino interface labels are proposed wording. Safety-text review also checks that phase labels preserve the intended meaning.

Use a labeled native select for each control on all screen sizes. This reuses the existing hazard selector pattern and accommodates four long bilingual phase names in the narrow resident panel. Keep the selected hazard and phase when the language changes. Start at `flood` and `prepare` when there is no suggestion. On first entry with suggestions, start with the first suggested hazard in the fixed flood, landslide, surge order.

Manual selection persists while that Prepare view is mounted. Assessment refreshes may update the suggestion section but must preserve the chosen hazard and phase. Reopening Prepare uses the latest assessment. Changing the confirmed location remounts the resident flow as it does today.

### Assessment-based suggestions

Use each hazard's default scenario, matching the assessment panel. Resolve its package from the same release and call the existing `presentHazard` function.

- Include hazards whose presentation indicator is `available` or `source` and whose assessment and release belong to the settled current session.
- Preserve source-map coverage caveats and source-level wording from `presentHazard` in the suggestion reason.
- Exclude `none`, `unknown`, `ambiguous`, `loading`, `error`, and `unavailable` indicators from suggestions. All three hazard choices remain accessible.
- Keep suggestions in flood, landslide, surge order. Suggestion membership links guidance to the displayed assessment. It does not compare severity across different hazards or scenarios.
- When nothing qualifies, show a localized sentence inviting the resident to choose a hazard. Include no claim about the location's safety.
- Use a saved assessment only through the existing matching-area offline session behavior. Keep its existing saved-copy context visible.

General preparedness guidance remains readable regardless of assessment availability. Phase selection is manual and defaults to Prepare now. Mapped susceptibility never automatically advances the event phase.

### Readability and metadata

Each guide variant contains 3 to 6 short steps, normally one or two sentences per step. Retain every safety condition needed to preserve the source's meaning even when this makes a step longer. Use plain text and semantic lists. Each step references the source section supporting it, and the displayed guide includes its source agency, publication title, source link, language, and content-review date.

Dates display as day, abbreviated month, and year using `en-PH` or `fil-PH`. Date-only values are formatted without timezone shifts. Localized metadata identifies ADYA adaptations and translations separately from agency-issued wording.

Use existing Figtree typography, palette, spacing, and panel styles. Native selects and visible labels supply keyboard behavior. On opening, focus the Prepare heading. Keep visible focus, 44 px control targets, and reading order at 200% zoom and 390 px viewport width. Source links identify the agency and document and disclose that they open another tab.

## Official content and editorial review

### Starting sources

Sources below were accessed on 2026-11-17. That is a research date, not an ADYA review date.

| Hazard | Official source | Verified coverage and follow-up |
| --- | --- | --- |
| Flood | DOST-PAGASA, Floods | Includes Flood Safety Rules with before, when warned, during, and after sections. These map naturally to the four phases. [Source](https://www.pagasa.dost.gov.ph/learning-tools/floods) |
| Storm surge | DOST-PAGASA, Storm Surge | Explains the hazard, warning levels, early preparation, and evacuation preparation. Additional official resident guidance must be located and reviewed for during and after content. [Source](https://www.pagasa.dost.gov.ph/information/storm-surge) |
| Landslide | DOST-PHIVOLCS, Landslide Preparedness | Covers preparedness, hazard mapping, warning signs, and early warning systems. Some content is in images and requires inspection before adaptation. [Source](https://www.phivolcs.dost.gov.ph/landslide-preparedness/) |
| Landslide supplement | Quezon City Government, What to Do In Case of Landslide | Provides before, during, and after steps in English and Filipino. Review general applicability to the Batangas pilot. Local contacts and local evacuation arrangements belong to that jurisdiction. [Source](https://quezoncity.gov.ph/qcitizen-guides/what-to-do-in-case-of-landslide/) |

DOST-PAGASA and DOST-PHIVOLCS are primary references. Official DENR-MGB, OCD/NDRRMC, DOST, and LGU publications may supplement missing resident guidance after applicability review. Each actual instruction must have supporting source material for its hazard and phase. Generic flood instructions require explicit applicability review before reuse for storm surge. Publisher availability alone establishes neither completeness nor review approval.

### Content workflow

1. Record source title, publisher, URL, exact section or page, access date, publisher date when supplied, and applicable reuse/translation terms in `docs/preparedness/content-review.md`.
2. Draft the 12 English hazard-phase guides and their Filipino counterparts in that review document. Map every step to its supporting sections. Inspect source images or PDF pages when they contain the relevant instruction.
3. Resolve conflicts, outdated wording, missing phase coverage, and geographic limitations before selecting text. Preserve conditions in electrical, evacuation, water, and re-entry instructions.
4. A human content reviewer checks source fidelity and applicability. A competent Filipino reviewer checks translated safety meaning. Record the actual reviewer, date, and the exact guide revision reviewed. The same person may perform both reviews when qualified.
5. Move approved variants into the bundled catalog. Each approved variant has its own review metadata. Text changes require review of the changed variant and its paired translation where meaning is affected.

No reviewer or review date has been supplied in this request. The implementation plan includes the editorial work and explicitly records this dependency. Software and clearly marked missing-content states can be implemented while reviews are pending. Feature completion requires all 24 reviewed variants.

Missing guides or translations display a localized unavailable message for that exact hazard, phase, and language, followed by available official reference links. Keep all selection controls working. Never silently switch the instruction language. Reference links indicate that a connection is required. Drafts remain in the review document and are excluded from the app catalog.

## Data and code boundaries

Create `data/preparedness/guides.json` with this shape. Names below describe types, not sample review evidence.

```text
{
  version: string,
  sources: [{ id, agency, title, url, section, accessedAt, publishedAt }],
  guides: [{
    hazardId: 'flood' | 'landslide' | 'surge',
    phase: 'prepare' | 'worsening' | 'during' | 'after',
    language: 'en' | 'fil',
    revision: string,
    adaptation: 'agency-text' | 'adya-summary' | 'adya-translation',
    review: { reviewedBy: string, reviewedAt: 'YYYY-MM-DD', evidenceRef: string },
    steps: [{ text: string, sourceIds: string[] }]
  }]
}
```

Source sections get separate source IDs when needed for step-level attribution. `publishedAt` may be null when the publisher supplies no date. `accessedAt` is a date-only value. `review.evidenceRef` names a heading in the review document containing the approved revision and translation review evidence where applicable. The visible review date belongs to the selected guide variant. Each source URL must be HTTPS on a recorded official publisher host.

Create `src/resident/prepare.js` for catalog lookup, localized Prepare copy, the phase list, and assessment suggestion selection. Import JSON into the module so Vite emits it in a precached JavaScript chunk. Reuse `hazardIds`, `pickScenario`, and `presentHazard`. Validate catalog invariants and source references with repository tests. Rendering uses React text nodes and regular links.

Create `src/resident/PreparePanel.jsx` as the shared reader. Props are `language`, optional `location`, optional `assessment`, optional `release`, and optional `headingRef`. The calling assessment supplies data only when the session is ready and error-free. Missing context produces generic browsing. The component owns hazard and phase selections and imports the bundled catalog.

The no-area offline wrapper supplies its own language selector and localized Back action because it sits outside `ResidentHeader`. The real and demo assessment wrappers keep their existing navigation.

## Offline behavior

The catalog and reader ship with the app's JavaScript and CSS. All approved variants and attribution metadata are included in the existing Workbox precache, including variants the resident has never opened. Source webpages remain external references. Reading instructions requires zero network requests.

The offline prerequisite is a successful production service-worker installation and completed app precache during an earlier connected visit. A fresh browser that has never cached ADYA cannot open the app offline. Development mode continues to have no service worker.

An offline launch with a saved area reaches Prepare from the assessment. An offline launch without a saved area reaches Prepare through `OfflineEmpty`, including after Delete offline data. Existing area deletion removes stored area information and map tiles. General guides remain part of the cached application, and the deletion label and offline-screen explanation should make that scope clear.

App updates replace catalog versions through the existing service-worker lifecycle. An offline session keeps its cached version and its real review dates until an update installs successfully. A failed update must leave the previous complete cached application usable. No guide freshness claim derives from a recent weather save.

Keep bundle version 2 and its area privacy behavior. The guide catalog has no coordinates or user history. Neither weather-feed availability nor map storage capacity controls guide access.

## Acceptance criteria

1. Prepare opens real content through the ordinary resident assessment entry and returns with focus restored.
2. Flood, landslide, and storm surge remain selectable in both languages for ready, loading, failed, unknown, ambiguous, and outside-pilot assessments.
3. Suggestions follow the existing default-scenario presentation and preserve demo/source-map uncertainty. Unsettled or stale sessions generate no suggestion. Selecting a guide remains stable through refresh and language changes.
4. All 24 guide variants contain reviewed source-backed instructions. Every step resolves to an official source section, and each visible variant has a genuine review date and evidence for its revision.
5. A deliberately missing translation shows its exact localized unavailable state with working controls and no language substitution.
6. After app precaching, all 24 variants can be opened on a fresh offline reload, including hazards and languages never previously opened.
7. Guides also open offline without an area bundle, after area deletion, during a failed weather sync, and without cached map tiles.
8. Source identities, guide review dates, adaptation labels, and cached-version context remain readable offline. External sources indicate their connection requirement.
9. A production-browser test proves service-worker access with network fixtures removed before disconnecting. An update-failure test proves that the previously installed catalog remains usable.
10. Keyboard navigation, heading and return focus, 390 px and 1280 px layouts, 200% zoom, and the demo flow are checked. Existing production fixture exclusion checks continue to pass.

## Decisions to review and remaining dependencies

The bundled catalog, native phase select, deterministic suggestion membership, no-area offline entry, and reuse of the shared reader in the demo are proposed implementation choices. The request explicitly establishes both languages, official sources, the three hazards, offline access, and the demo's four phases.

The remaining content dependencies are official source coverage for every phase, source-specific reuse and translation evidence, and actual human review of each safety-text variant. This specification authorizes no outreach or publication and supplies no fabricated content approval. The companion plan covers software work and editorial completion as separate checkable deliverables.
