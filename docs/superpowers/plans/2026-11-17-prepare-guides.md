# Prepare Hazard Guides Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal** — Add assessment-linked, official-source Prepare guides for flood, landslide, and storm surge in English and Filipino, with complete offline reading.

**Architecture** — A small static JSON catalog is imported into the application and cached by the existing Workbox service worker. A shared React reader serves the resident panel, demo, and no-saved-area offline entry. Existing hazard presentation supplies suggestion eligibility and caveats.

**Tech stack** — React 19, Vite 8, JavaScript ES modules, existing CSS, Node's test runner, Playwright, and the installed Workbox/PWA plugins.

**Spec** — [Prepare hazard guides design](../specs/2026-11-17-prepare-guides-design.md). Read both documents before execution. These documents are planning drafts for review.

## Global constraints

- The full content target is 24 guide variants, covering three hazards, four phases, and two languages.
- Use stable hazard IDs `flood`, `landslide`, `surge`, phase IDs `prepare`, `worsening`, `during`, `after`, and language IDs `en`, `fil`.
- Drafts remain in the review document and are excluded from the app catalog.
- Never silently switch the instruction language.
- Keep bundle version 2 and its area privacy behavior.
- Reading instructions requires zero network requests.
- Use existing Figtree typography, palette, spacing, and panel styles.
- The offline prerequisite is a successful production service-worker installation and completed app precache during an earlier connected visit.
- Feature completion requires all 24 reviewed variants.
- No new dependencies, backend routes, database migration, or live AI generation are needed.
- Before execution, inspect the worktree and preserve pre-existing edits. The planning checkout already contains staged and unstaged Scout, deployment, and other work. Commit checkpoints require an isolated, verified task-owned diff. Use explicit paths and exclude unrelated staged changes.

## Review focus

- A saved or refreshed assessment belongs to a different area or release. Suggestions must come only from the current settled session and matching release, covered in Tasks 2 and 3.
- An unavailable or ambiguous result still contains source classifications. Only presentation indicators explicitly accepted by the spec may create suggestions, covered in Task 2.
- The user has never opened another hazard or language before losing signal. Every bundled variant must still render after offline reload, covered in Task 4.
- Weather saving fails, the bundle is absent or version 2, or the saved area is deleted. General guides remain reachable without changing area-data compatibility, covered in Task 4.
- A catalog update fails or a translation is missing. Keep the prior cached app available and show exact-language missing content without substitution, covered in Tasks 2 through 4.

## File map

| File | Responsibility |
| --- | --- |
| Create `docs/preparedness/content-review.md` | Source evidence, draft text, 24-variant coverage ledger, exact reviewed revisions, translation and reuse evidence |
| Create `data/preparedness/guides.json` | Approved source sections and published guide variants |
| Create `src/resident/prepare.js` | Import catalog, localized UI copy, phase list, guide lookup, suggestion selection |
| Create `src/resident/PreparePanel.jsx` | Shared hazard and phase reader, metadata, missing-content state |
| Modify `src/resident/AssessmentPanel.jsx` | Prepare entry body, ready-session context, heading/return focus, action subtitle |
| Modify `src/resident/demo/DemoAssessmentPanel.jsx` | Replace duplicate empty Prepare UI with shared reader |
| Modify `src/resident/resident.css` | Scoped reader layout and controls in the existing design |
| Modify `src/App.jsx` | Pass language-change callback to offline empty screen |
| Modify `src/offline/OfflineEmpty.jsx` and `src/offline/offline.css` | Guide entry without an area bundle, language and Back controls, necessary reader styling |
| Modify `src/offline/OfflineStatus.jsx` | Clarify deletion of saved area data and continued guide availability |
| Create `tests/hazards/prepare-content.test.mjs` | Published catalog and review-evidence invariants, included by existing `npm test` glob |
| Create `tests/hazards/prepare.test.mjs` | Pure lookup, suggestion, ordering, missing-context tests |
| Create `tests/prepare.spec.mjs` | Resident and demo interactions, metadata, language and focus behavior |
| Modify `tests/offline.spec.mjs` | Production service-worker guide coverage and no-area/update failure cases |

`src/sw.js`, `vite.config.js`, offline bundle/store/sync modules, and Playwright configuration already support the chosen approach. Inspect their behavior during verification. Modify them only if an observed failure proves a necessary dependency. In particular, imported JSON compiles into JavaScript covered by the current precache glob.

## Task 1 — Build the source and review packet

**Files** — Create `docs/preparedness/content-review.md`, `data/preparedness/guides.json`, and `tests/hazards/prepare-content.test.mjs`.

**Interfaces** — Produce the catalog shape specified in the design. Its `version` is a nonempty release string, source IDs are unique section references, and each guide is keyed by `(hazardId, phase, language)`. Every guide has a revision, adaptation label, actual review record, and 3 to 6 source-referenced text steps. A source's publisher date may be null. Drafts live in the review packet. Review evidence headings are stable references.

- [ ] **Step 1. Create the coverage ledger and source evidence.** Start with the four linked sources in the spec. Make one ledger row for each of the 24 variants, recording phase support, English review, Filipino review, reuse terms, and publication readiness. Inspect PHIVOLCS warning-sign images. Locate official resident guidance for storm-surge during/after phases. Record exact section/page and applicable jurisdiction for every selected source. A news article about a guide does not replace the underlying guide.
- [ ] **Step 2. Draft concise English guides and Filipino counterparts.** Preserve the source's conditions and distinguish agency text, ADYA summaries, and ADYA translations. Verify that the content applies to the actual hazard, phase, and Batangas audience. Keep local contacts in their jurisdiction. Record unresolved source or translation issues in the ledger.
- [ ] **Step 3. Write catalog acceptance checks in `tests/hazards/prepare-content.test.mjs`.** Import JSON using the existing Node JSON import-attribute pattern. Cover these assertions as independently named tests.

```js
assert.equal(catalog.guides.length, 24);
assert.equal(new Set(catalog.guides.map(guide =>
  `${guide.hazardId}/${guide.phase}/${guide.language}`
)).size, 24);
```

Also assert membership of all three IDs, all four phases, and both languages. For every guide assert 3 to 6 nonempty steps, unique tuple, nonempty revision, allowed adaptation, nonempty actual reviewer, valid date-only review date no later than the check date, and an evidence heading matching that exact revision. Resolve every `sourceId` to a nonempty title, agency, section, valid date-only access date, nullable publisher date, and HTTPS URL on its recorded official host. Read the review packet and verify each evidence reference exists. Automated checks verify records and completeness. The human review step below establishes the truth of those records.

- [ ] **Step 4. Run `node --test tests/hazards/prepare-content.test.mjs`.** Expect failure while the catalog is absent or incomplete. This is a content acceptance check, and a missing approval must remain an explicitly incomplete item.
- [ ] **Step 5. Obtain and record actual review of each revision.** Use the project's existing human review process. A human reviewer checks source fidelity and applicability, and a competent Filipino reviewer checks translated meaning. Record actual dates and reviewers. No outreach is authorized by this plan. When reviewer input is unavailable, keep this step pending and continue independent software tasks using synthetic fixtures restricted to tests.
- [ ] **Step 6. Publish reviewed variants into `guides.json` and rerun the catalog checks.** Maintain `sources` only for referenced, approved material. Expected final result is 24 reviewed variants with every check passing. A temporarily empty `guides` array is permitted during development for exercising unavailable states and cannot satisfy feature acceptance.
- [ ] **Step 7. Record the content checkpoint.** Review the published catalog against the ledger and retain the exact review evidence for its revision. Commit only verified task-owned files if the execution checkout supports a clean task checkpoint.

## Task 2 — Add guide lookup and assessment suggestions

**Files** — Create `src/resident/prepare.js` and `tests/hazards/prepare.test.mjs`. Reuse `tests/helpers/hazard-fixtures.mjs`.

**Consumes** — Task 1's catalog. Existing `hazardIds`, `pickScenario(entry)`, and `presentHazard(result, language, hazardPackage)`. Assessment and release use their existing nested scenario formats.

**Produces** — Export `guideCatalog`, `prepareCopy`, `preparePhases` in fixed phase order, `getGuide(catalog, hazardId, phase, language)` returning an exact matching record or `null`, and `suggestedGuides(assessment, release, language = 'en')` returning `{ hazardId, label, description }[]`. Invalid or missing context returns `[]`. A suggestion uses the existing presentation's label and description.

- [ ] **Step 1. Write failing pure tests.** Use small synthetic catalog records inside tests and the existing synthetic assessment/release helpers. Include the following exact lookup expectations.

```js
assert.equal(getGuide(catalog, 'flood', 'prepare', 'en'), englishGuide);
assert.equal(getGuide(catalog, 'flood', 'prepare', 'fil'), null);
assert.equal(getGuide(catalog, 'invalid', 'prepare', 'en'), null);
assert.deepEqual(suggestedGuides(null, release), []);
assert.deepEqual(suggestedGuides(assessment, null), []);
```

For suggestions, assert flood/landslide/surge ordering even if input hazards are shuffled. Verify default scenario selection against a nondefault scenario with a different result. Verify same-release matching, missing entries, and mismatched dataset/package identity. Reject malformed context without throwing. Accept presentation indicators `available` and `source`, preserve demo coverage descriptions, and exclude every other indicator, including the documented no-intersection `none` case. Existing presentation fixtures supply the legacy demo source-classification path. A test with a real `demo_source_map` result verifies its caveat survives.

- [ ] **Step 2. Run `node --test tests/hazards/prepare.test.mjs`.** Expect the new module or exports to be missing.
- [ ] **Step 3. Implement the exports.** Import the JSON catalog, keep copy in English and Filipino, and reuse the existing scenario/presentation functions. Resolve each result only against its matching release/package, including dataset and dataset-version identity, before applying the indicator rule. Do not create a separate severity ranking. `getGuide` performs exact tuple lookup with no fallback.
- [ ] **Step 4. Run `node --test tests/hazards/prepare.test.mjs tests/hazards/presentation.test.mjs`.** Expect both suites to pass. A reader must be able to change language without changing stored hazard/phase IDs.
- [ ] **Step 5. Record the helper checkpoint.** Inspect the diff for duplicated hazard presentation logic and remove it if present. Commit only task-owned changes when isolated.

## Task 3 — Connect the shared Prepare reader

**Files** — Create `src/resident/PreparePanel.jsx` and `tests/prepare.spec.mjs`. Modify `src/resident/AssessmentPanel.jsx`, `src/resident/demo/DemoAssessmentPanel.jsx`, and `src/resident/resident.css`.

**Consumes** — Task 2's exports and the existing panel navigation. Read the current Scout changes before editing the shared assessment file.

**Produces** — Default-export `PreparePanel({ language, location = null, assessment = null, release = null, headingRef })`. It owns selection state. A `prepare-view` root contains a heading, optional location, suggestions, labeled hazard and phase selects, a guide body or localized unavailable state, source metadata, adaptation label, review date, and catalog version. Parent wrappers own Back and language controls.

- [ ] **Step 1. Write failing browser cases through the real entry.** Reuse current request-stubbing patterns and `syntheticAssessment`/`syntheticManifest`, keeping all fixtures inside tests. Verify Prepare opens after normal location selection, all three hazards and four phases are accessible, and source metadata and review dates correspond to the exact selected variant. Assert suggested buttons select their guide, while all hazards remain reachable after unavailable, unknown, ambiguous, failed, or outside-pilot results.
- [ ] **Step 2. Add interaction regressions.** Check that switching to Filipino retains hazard and phase, that Back restores focus to Prepare, and that the heading receives focus when opened. Hold an assessment refresh request and assert stale results generate no suggestions, the selected guide remains stable, and resolved refresh data updates suggestions without resetting selection. Test a release mismatch and a no-content development state. Missing-Filipino behavior is also covered by Task 2's exact lookup test and must be manually exercised with a temporary unreviewed development catalog omission restored before acceptance.
- [ ] **Step 3. Run `npx playwright test tests/prepare.spec.mjs`.** Expect Prepare body assertions to fail against the current empty resident view.
- [ ] **Step 4. Implement the reader and real-panel wiring.** Use the localized labels in the spec and native selects with stable IDs. Initialize selection once from suggestions. Pass assessment/release only for `session.phase === 'ready'` with no session error and the current matching release. Reuse parent heading ref and navigation. Add a ref to the assessment's Prepare button for Back focus. Replace its hardcoded unavailable subtitle with localized guide-browsing copy. Render step text through React and source references through HTTPS anchors. Format date-only review values without a timezone shift.
- [ ] **Step 5. Replace the demo's duplicated Prepare sketch.** Mount the shared reader without assessment context and retain the demonstration banner and existing Back behavior. Remove only the now-unused Prepare hazard/phase state and duplicated selector, empty state, and reference links. Test the shared reader through `/?demo` in the dev-only demo configuration.
- [ ] **Step 6. Add scoped styles and run browser checks.** Use existing CSS tokens and controls. At 390 px and 1280 px verify readable lists, source wrapping, visible focus, 44 px targets, language changes, and 200% zoom without horizontal overflow. Run `npx playwright test tests/prepare.spec.mjs` and `npm run lint`. Expect both to pass, apart from separately documented pre-existing failures.
- [ ] **Step 7. Record the reader checkpoint.** Confirm all selected guide variants show their own review date and adaptation label and that source links disclose another tab and connection requirement. Commit only task-owned changes when isolated.

## Task 4 — Prove offline access with and without a saved area

**Files** — Modify `src/App.jsx`, `src/offline/OfflineEmpty.jsx`, `src/offline/offline.css`, `src/offline/OfflineStatus.jsx`, and `tests/offline.spec.mjs`.

**Consumes** — Task 3's reader. Existing PWA precache and `OfflineEmpty({ language })` entry. Existing production-browser fixtures in `tests/offline.spec.mjs`.

**Produces** — `OfflineEmpty({ language = 'en', onLanguage })` with an Open preparation guides button and an internal reader view. App supplies `onLanguage={setLanguage}`. The reader view has a native language selector wired to that callback and a localized Back action returning focus to the entry button. Generic browsing passes no area/assessment to `PreparePanel`.

- [ ] **Step 1. Extend the production offline tests before implementing.** Open the production app and wait for `navigator.serviceWorker.ready` and page control. Do not open Prepare before disconnecting. Remove network fixtures, disable network, reload, open Prepare, and visit all 24 tuples. Compare instructions and metadata with approved catalog records and assert there are no guide API calls or source-page fetches. Network-source anchors remain identifiable references.
- [ ] **Step 2. Cover no-area and failure paths.** In fresh browser contexts, precache the app without selecting a location, then disconnect and reload. Assert the no-copy screen opens generic guides in both languages and Back returns focus. With a saved version-2 bundle, delete the area data and repeat. Simulate a failed weather sync and a no-maps saved bundle, then prove Prepare still reads all variants. Keep existing exact-pin privacy and area-deletion assertions intact. Update only assertions affected by the deletion label change.
- [ ] **Step 3. Add a failed app-update regression.** Install the baseline worker, retain its catalog version, then return online. In a test-only response transform, change the precache revision of `index.html` in the emitted `sw.js` body to a unique test revision and assert exactly one manifest entry changed. Force the resulting `index.html` fetch to fail using context-level routing that also observes worker requests. The new revision makes this a required cache install even when the original URL is already cached. Call `registration.update()`, observe the candidate worker fail installation, and then disconnect/reload. Assert the old active worker and catalog version still serve readable guides. Assert the candidate attempted the failed resource so the check proves a failed update. Restore all routes after the case. Reuse the existing Workbox lifecycle.
- [ ] **Step 4. Run `npx playwright test --config playwright.production.config.mjs tests/offline.spec.mjs`.** Expect new no-area guide-entry assertions to fail before the wrapper is implemented. Existing saved-area tests should still execute.
- [ ] **Step 5. Implement the no-area wrapper and copy.** Add the language callback in App and local reader-open state in OfflineEmpty. Revise its body to explain that guides can be read while saved area data is absent. Localize the new action and Back controls. Rename the deletion action to `Delete saved area data` / `Burahin ang naka-save na datos ng lugar` and explain that general guides remain in the cached app. Ensure reader styles load through the no-area path even when ResidentAssessment has never mounted. Keep CSS import ownership explicit and avoid importing map/resident-shell code into OfflineEmpty solely for styles.
- [ ] **Step 6. Verify the emitted precache and rerun offline tests.** Confirm the compiled catalog/reader chunk and required CSS appear in `dist/sw.js`'s precache manifest. All variants must load even if unopened before disconnecting. The production test command rebuilds automatically. Expect all offline tests to pass and bundle version 2 to remain readable. Only investigate PWA configuration changes if this test exposes a genuine missing dependency.
- [ ] **Step 7. Record the offline checkpoint.** Keep assertions proving external fixtures cannot answer after disconnection. Commit only task-owned changes when isolated.

## Task 5 — Review content completeness and finish verification

**Files** — Review the catalog, content packet, and all changed files from Tasks 1 through 4. Update those files only when a check identifies a concrete defect.

**Consumes** — All prior deliverables, including the completed human content review packet. The acceptance matrix below is the completion record for this feature.

- [ ] **Step 1. Confirm all 24 reviewed variants.** Run `node --test tests/hazards/prepare-content.test.mjs tests/hazards/prepare.test.mjs`. Check the review ledger manually against the selected catalog revision. If human reviews or phase sources are pending, report exactly those remaining items and keep content completion pending.
- [ ] **Step 2. Run `npm test` and `npm run lint`.** Expected result is passing unit and lint checks. Attribute unrelated worktree failures accurately and resolve regressions introduced by this feature.
- [ ] **Step 3. Run `npx playwright test tests/prepare.spec.mjs`.** Expected result is passing resident/demo, bilingual, selection, and focus cases.
- [ ] **Step 4. Run `npm run test:e2e:production`.** Expected result is passing production fixture-exclusion tests plus all saved-area/no-area/offline/update-failure cases. This command performs a production build through its web server configuration.
- [ ] **Step 5. Inspect the reader in the browser.** Check desktop and mobile sizes, keyboard-only use, zoom, English/Filipino source metadata, missing translation in a temporary development state, and unavailable assessment context. Restore temporary content changes and rerun only checks affected by the restoration.
- [ ] **Step 6. Request a final review against the spec and connected callers.** Use `superpowers:requesting-code-review` during execution. Review guidance attribution and review truthfulness, scenario identity, offline chunk availability, focus, and preservation of unrelated Scout/deployment work. Address material findings and rerun affected checks.
- [ ] **Step 7. Record the final task-owned diff and handoff.** Provide the actual test results and any remaining content dependencies. Follow the user's chosen integration workflow. Publication is a separate action requiring its existing authorization.

## Acceptance matrix

| Spec criteria | Owning work and evidence |
| --- | --- |
| 1, ordinary entry and Back focus | Task 3 browser tests |
| 2, all hazards/languages in every assessment state | Tasks 2 and 3 tests |
| 3, suggestions, caveats, refresh and selection stability | Tasks 2 and 3 tests |
| 4, 24 reviewed variants and genuine attribution | Tasks 1 and 5 review packet and catalog checks |
| 5, missing translation | Task 2 lookup assertions and Task 3 development-state browser check |
| 6, unopened variants after offline reload | Task 4 production tests |
| 7, no bundle, deletion, feed failure and no maps | Task 4 production tests |
| 8, offline attribution and version context | Tasks 3 and 4 browser assertions |
| 9, fixture-free offline proof and failed update | Task 4 production tests |
| 10, accessibility, demo and production exclusions | Tasks 3 and 5 browser verification |

## Planning handoff

Recommended execution is inline with `superpowers:executing-plans`, because the tasks share a small catalog and reader interface. A final independent code review remains part of Task 5. The user can choose subagent-driven execution instead.

Review the specification and this plan before starting implementation. Confirm the proposed bundled catalog, assessment suggestion rule, and no-area offline entry. Human source/applicability and Filipino safety-text approvals are actual content dependencies inherited from the existing resident UI requirements.
