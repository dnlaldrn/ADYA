# Scout hazard answers design

Date: 2026-11-17. Status: awaiting approval. Size: small change.

## Intent

A resident asks Scout "is my area prone to flood, landslide or storm surge or anything related" and gets the NOAH hazard levels for their pinned location. Today Scout cannot: the live chat never sees the assessment (`docs/live/scout.md`, "Not covered"). It must work online and offline.

## Goals, non-goals, anti-goals

- Goal: Scout states the flood, landslide and storm-surge levels for the pin, with source, scenario and the "not a guarantee of safety" caveat. Same answer online and offline.
- Non-goal: predicting events ("will it flood tomorrow"), combining hazard levels with live weather or warnings in one answer, any new scenario or data.
- Anti-goal: Scout saying or implying a place is safe, or stating a level when the assessment is loading, missing or outside coverage.

## Feasibility

| Mode | Works? | Why |
| --- | --- | --- |
| Online | Yes | The panel already holds `session.assessment` for the pin. |
| Offline, saved area | Yes | `useHazardAssessment.js` loads the saved assessment from the offline bundle when the server is unreachable. |
| Offline, another area | No result | Only one area is saved. Scout says no hazard result is available for this location; it never guesses. |

Inherited limit: offline, a pin moved inside the same ~1 km saved area reuses the result saved for the earlier pin (existing panel behaviour).

## Approaches

1. **Code in the browser, both modes (chosen by user).** One answer path, no server change, reuses `src/resident/scout.js`.
2. Code on the server online, browser code offline. Rejected: two paths to keep in agreement; only useful to merge hazards with live warnings, which is not asked for.
3. Give the levels to the model online. Rejected: answers differ by mode, and the 3B model broke the "never say safe" rules in the 2026-10-28 test.

## Design

**`src/resident/scout.js`**: replace the unused `getScoutReply` with `hazardReply(message, session, language)`. It returns `{ text }`, or `null` when the message is not a hazard question. The old refusal and "preparedness not available" branches are deleted (the server answers safety questions; the Prepare guide exists now).

Which questions it takes:

- Names one or more hazards (flood/baha, landslide/guho, surge/daluyong): answer those hazards.
- General hazard question (prone, hazard, risk, panganib, "anything related", "my assessment/result"): answer all three.
- Asks about warnings, alerts, signals or babala: returns `null`, so the PAGASA warnings answer is used as today. "Storm surge" must not count as a warning question even though the server's warning words include "storm"; this is why the browser checks hazards before calling the server.
- Contains safe/ligtas together with a hazard word: the answer starts with "I can't tell you whether it's safe. Follow your barangay or LGU, and PAGASA." and then gives the levels. "Is it safe?" with no hazard word still goes to the server.

What it says:

- One line per hazard: title, level label from `presentHazard` (already English/Filipino), and the scenario meaning when a level is available. Unavailable/Unknown/outside-pilot rows are shown with their reason, never omitted.
- Then one fixed sentence, English or Filipino: source publisher, "modeled hazard levels for the pinned point, not current conditions, not a guarantee of safety".
- Assessment loading: "still loading, ask again shortly". No assessment: "no hazard result is available for this location"; offline it adds that only the saved area works offline.

**`src/resident/AssessmentPanel.jsx`**: pass `session` to `ScoutConversation`. In `send()`, after the hotline check and before the offline/server branch, call `hazardReply`; if it returns an answer, show it and stop. No request is sent.

**No server change. No bundle change.**

## Calls made by the builder (not user decisions)

- No "details" buttons in the chat bubble. The chat has no link rendering today, and the details are one tap away in the panel.
- Scenario meanings and reason texts stay in the source's English in Filipino mode, as in the panel.
- Hazard answers do not change the duck's outfit, except clearing the phone outfit as any non-hotline answer does.

## Left to the builder

Exact word lists and the Filipino wording of the fixed sentences.

## Testing

- `tests/hazards/scout.test.mjs` (rewrite for `hazardReply`): the user's question returns all three levels; one named hazard returns one; "flood warning" and "what's the weather" return `null`; "safe from flood" starts with the cannot-say-safe line and contains no "is safe"; loading and missing assessment state no level; an unavailable hazard is shown with its reason; Filipino labels.
- One Playwright case in `tests/offline.spec.mjs`: offline in the saved area, ask the question, see the three levels.
- Update `docs/live/scout.md` ("Not covered" and the answer steps).
