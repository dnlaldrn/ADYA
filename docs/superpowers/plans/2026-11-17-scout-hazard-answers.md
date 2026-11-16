# Scout Hazard Answers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scout answers "is my area prone to flood, landslide or storm surge" with the NOAH levels for the pinned location, identically online and offline.

**Architecture:** A pure function in the browser composes the answer from `session.assessment`, which the panel already holds (offline it comes from the saved bundle via `useHazardAssessment.js`). The chat calls it after the hotline check and before the offline/server branch, so no request is sent for hazard questions. No server or bundle change.

**Tech Stack:** React (Vite), `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-17-scout-hazard-answers-design.md`

## Global Constraints

- **No git commits.** The user commits. Each task ends by listing changed files.
- Never state or imply a place is safe. Never state a level when the assessment is loading, missing or unavailable for that hazard.
- Unavailable/Unknown/outside-pilot hazards are shown with their reason, never omitted.
- Level labels come from `presentHazard` (`src/resident/presentation.js`); do not write new level wording.
- Scenario meanings and reason texts stay in the source's English in Filipino mode.
- No new dependencies. No "details" buttons in the chat bubble.

## Review Focus

1. "Will it flood tomorrow?" contains a weather word: Scout gives the mapped flood level with the "not current conditions" caveat, not a forecast and not a prediction (Task 1 test).
2. "Storm surge" contains "storm", a server warning word: it must be answered as a hazard, in the browser (Task 1 test).
3. "Is there a flood warning?" / "typhoon signal?" must still reach the PAGASA answer (Task 1 test, `null`).
4. "Should I evacuate because of the flood?" must reach the server's safety answer, not a levels list (Task 1 test, `null`).
5. An assessment missing one hazard entry: that hazard is listed as unavailable, the others keep their levels (Task 1 test).

---

### Task 1: `hazardReply` in `src/resident/scout.js`

**Files:**
- Modify: `src/resident/scout.js` (replace the whole file; `getScoutReply` is unused outside its test)
- Test: `tests/hazards/scout.test.mjs` (rewrite)

**Interfaces:**
- Consumes: `titles`, `presentHazard(result, language, hazardPackage)` from `./presentation.js`; `pickScenario(entry, scenarioId?)` from `../../shared/hazard-contract.mjs`.
- Produces: `hazardReply(message: string, { session, language = "en", online = true } = {}) → { text: string } | null`. `null` means "not a hazard question; use the existing chat path".

- [ ] **Step 1: Rewrite the test file**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hazardReply } from '../../src/resident/scout.js';
import { syntheticAssessment } from '../helpers/hazard-fixtures.mjs';

const ready = (assessment = syntheticAssessment()) => ({ session: { phase: 'ready', assessment } });
const text = (message, options = ready()) => hazardReply(message, options)?.text;

test('a general hazard question lists all three hazards with source and caveat', () => {
  const reply = text('is my area prone to flood, landslide or storm surge or anything related');
  assert.match(reply, /^NOAH hazard maps at your pinned location:/);
  assert.match(reply, /• Flood: Synthetic A hazard level \(Synthetic scenario for software tests only\)/);
  assert.match(reply, /• Landslide susceptibility: Synthetic A hazard level/);
  assert.match(reply, /• Storm surge: Synthetic A hazard level/);
  assert.match(reply, /Source: Synthetic test publisher\. These are modeled hazard levels for this point, not current conditions and not a guarantee of safety\.$/);
  for (const message of ['What hazards are here?', 'What is my risk?', 'May panganib ba dito?', 'explain my assessment'])
    assert.equal(text(message).match(/•/g).length, 3, message);
});

test('naming hazards answers only those hazards', () => {
  assert.equal(text('Baha ba dito?').match(/•/g).length, 1);
  assert.match(text('Baha ba dito?'), /• Flood:/);
  assert.match(text('storm surge?'), /• Storm surge:/);
  assert.equal(text('flood or landslide?').match(/•/g).length, 2);
  // Review Focus 1: a weather word does not turn a hazard question into a forecast.
  assert.match(text('Will it flood tomorrow?'), /• Flood: Synthetic A hazard level[\s\S]*not current conditions/);
});

test('questions for other answer paths return null', () => {
  for (const message of ['Will it rain tomorrow?', 'hello', 'Is there a flood warning?', 'typhoon signal?', 'may babala ba ng baha?', 'Should I evacuate because of the flood?', 'Is it safe?'])
    assert.equal(hazardReply(message, ready()), null, message);
});

test('a safety question about a hazard refuses to confirm safety, then gives the levels', () => {
  const reply = text('Is my house safe from flood?');
  assert.match(reply, /^I can't tell you whether it's safe\. Follow your barangay or LGU, and PAGASA\. NOAH hazard maps/);
  assert.match(reply, /• Flood:/);
  assert.doesNotMatch(reply, /\bis safe\b|\bare safe\b/i);
});

test('no level is stated without a validated result', () => {
  const loading = text('flood', { session: { phase: 'loading_assessment' } });
  assert.equal(loading, 'The hazard assessment is still loading. Ask again in a moment.');
  assert.equal(text('flood', { session: { phase: 'error' } }), 'No hazard result is available for this location.');
  assert.equal(text('flood', { session: { phase: 'error' }, online: false }), 'No hazard result is available for this location. Offline, only the saved area has one.');
  const assessment = syntheticAssessment();
  assessment.hazards[0].results[0] = { ...assessment.hazards[0].results[0], state: 'unavailable', classification: null, reason: 'outside_pilot' };
  assert.match(text('flood', ready(assessment)), /• Flood: Unavailable — Outside pilot coverage/);
  assert.doesNotMatch(text('flood', ready(assessment)), /Synthetic A|Source:/);
  // Review Focus 5: a missing hazard entry is listed, not dropped.
  const partial = syntheticAssessment();
  partial.hazards = partial.hazards.filter(h => h.hazardId !== 'surge');
  const reply = text('hazards', ready(partial));
  assert.match(reply, /• Storm surge: Unavailable — This hazard has no validated result\./);
  assert.match(reply, /• Flood: Synthetic A hazard level/);
});

test('Filipino mode uses Filipino labels and fixed sentences', () => {
  const reply = text('baha', { ...ready(), language: 'fil' });
  assert.match(reply, /^Mga hazard map ng NOAH sa iyong naka-pin na lokasyon:/);
  assert.match(reply, /• Flood: Synthetic A na antas ng hazard/);
  assert.match(reply, /Pinagmulan: Synthetic test publisher\. Mga na-modelong antas ng hazard ito para sa puntong ito, hindi kasalukuyang kalagayan at hindi garantiya ng kaligtasan\.$/);
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `node --test tests/hazards/scout.test.mjs`
Expected: FAIL, `hazardReply` is not exported.

- [ ] **Step 3: Replace `src/resident/scout.js` with `hazardReply`**

Decisions the tests do not fully pin:

- Word lists (case-insensitive):
  - hazards: `flood|baha` → flood, `landslide|guho` → landslide, `surge|daluyong` → surge
  - general (all three): `prone|hazard|risk|panganib|delikado|susceptib|assessment|result`
  - other path (return `null` first, before anything else): `warning|alert|signal|advisor|babala|typhoon|bagyo|pagasa|evacuat|lumikas`
  - safety: `\bsafe|ligtas`
- Order: other-path words → `null`. No hazard word and no general word → `null` (this is why "Is it safe?" is `null`). Then loading / no-assessment replies. Then the list.
- Loading is `session?.phase?.startsWith("loading")` with no `session.assessment`.
- Hazard order in the list is always flood, landslide, surge.
- Each line: `• ${titles[id]}: ${view.label}` followed by ` (${result.scenario.meaning})` when `result.state === "available"`, otherwise ` — ${view.description}`. `view = presentHazard(result, language, pkg)` where `pkg` is the matching scenario package from `session.release` (as the old `getScoutReply` looked it up), or `undefined` when there is no release.
- A hazard with no entry or no result: `• ${title}: Unavailable — This hazard has no validated result.` (label `Hindi available` in Filipino).
- `Source: ${publisher}.` uses the publishers of the listed available results, unique, joined with `, `. When none is available, omit the `Source:` sentence and keep the caveat sentence.
- Layout: `[safety prefix]intro\nline\nline\n\noutro`.
- Fixed copy:

| Key | English | Filipino |
| --- | --- | --- |
| intro | `NOAH hazard maps at your pinned location:` | `Mga hazard map ng NOAH sa iyong naka-pin na lokasyon:` |
| source | `Source: X. ` | `Pinagmulan: X. ` |
| caveat | `These are modeled hazard levels for this point, not current conditions and not a guarantee of safety.` | `Mga na-modelong antas ng hazard ito para sa puntong ito, hindi kasalukuyang kalagayan at hindi garantiya ng kaligtasan.` |
| safety prefix | `I can't tell you whether it's safe. Follow your barangay or LGU, and PAGASA. ` | `Hindi ko masasabi kung ligtas. Sundin ang iyong barangay o LGU, at ang PAGASA. ` |
| loading | `The hazard assessment is still loading. Ask again in a moment.` | `Naglo-load pa ang hazard assessment. Magtanong muli maya-maya.` |
| none | `No hazard result is available for this location.` | `Walang hazard result para sa lokasyong ito.` |
| none, offline suffix | ` Offline, only the saved area has one.` | ` Kapag offline, ang naka-save na lugar lang ang mayroon.` |
| no result | `This hazard has no validated result.` | `Walang validated na resulta ang hazard na ito.` |

- [ ] **Step 4: Run the tests**

Run: `node --test tests/hazards/scout.test.mjs` then `npm test`
Expected: all pass.

- [ ] **Step 5: Report changed files** (`src/resident/scout.js`, `tests/hazards/scout.test.mjs`). Do not commit.

---

### Task 2: Wire into the chat, offline e2e, docs

**Files:**
- Modify: `src/resident/AssessmentPanel.jsx` (`ScoutConversation` props near line 43, `send()` near line 101, the `<ScoutConversation>` call near line 629)
- Modify: `tests/offline.spec.mjs` (inside `saved area works offline…`, right after the hotline assertions ending near line 146)
- Modify: `docs/live/scout.md`

**Interfaces:**
- Consumes: `hazardReply(message, { session, language, online })` from Task 1.

- [ ] **Step 1: Add the failing Playwright assertions**

Insert after the `data-weather` `phone` assertion, while still offline and in the Scout view:

```js
  // Hazard levels come from the saved assessment, by code: same answer offline as online.
  await page.getByLabel('Ask Scout a question').fill('Is my area prone to flood, landslide or storm surge?');
  await page.getByRole('button', { name: 'Send question' }).click();
  const hazardLog = page.getByRole('log', { name: "Scout's reply" });
  await expect(hazardLog).toContainText('NOAH hazard maps at your pinned location:');
  for (const title of ['Flood:', 'Landslide susceptibility:', 'Storm surge:']) await expect(hazardLog).toContainText(title);
  await expect(hazardLog).toContainText('not a guarantee of safety');
  await expect(page.locator('.scout-conversation [data-weather]')).not.toHaveAttribute('data-weather', 'phone');
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx playwright test tests/offline.spec.mjs -g "saved area works offline"`
Expected: FAIL at `NOAH hazard maps` (Scout replies with the "Offline I can only answer from the saved forecast" text).

- [ ] **Step 3: Wire `hazardReply` into `AssessmentPanel.jsx`**

- Import `hazardReply` from `./scout`.
- Add a `session` prop to `ScoutConversation` and pass `session={session}` at the call site.
- In `send()`, directly after the hotline block (after its `return setReply(hotline.text)`), before `if (!navigator.onLine)`: call `hazardReply(message, { session, language, online: navigator.onLine })`; when it returns a reply, `setOffline(false)`, `setReply(reply.text)` and return. `setHotlines(null)` has already happened through `setHotlines(hotline)`.
- Do not send anything to `/api/chat` for these questions and do not touch `askedWeather`.

- [ ] **Step 4: Run the checks**

Run: `npx playwright test tests/offline.spec.mjs`, then `npm test`, then `npm run lint`
Expected: all pass.

- [ ] **Step 5: Update `docs/live/scout.md`**

- In "How an answer is made", add a step before the current step 1: hazard-level questions (flood, landslide, storm surge, "prone", "hazard", "risk") are answered in the browser by code from the assessment already on screen (`src/resident/scout.js`), online and offline; warning, signal and evacuation questions are not, and go on to the steps below.
- Replace the first sentence of "Not covered" with: offline, hazard answers exist only for the saved area; a pin moved within the same ~1 km saved area reuses the result saved for the earlier pin.

- [ ] **Step 6: Report changed files** (`src/resident/AssessmentPanel.jsx`, `tests/offline.spec.mjs`, `docs/live/scout.md`). Do not commit.
