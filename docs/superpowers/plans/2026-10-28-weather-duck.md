# Weather Duck Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scout dresses for the forecast weather: today by default, or the day the resident asks about. Scout answers forecast questions offline from the saved 14-day forecast.

**Architecture:** The pure day and weather logic lives in `shared/forecast-day.mjs`, which the server chat route and the browser both import. The browser builds offline answers in `src/resident/offlineScout.js` from the IndexedDB bundle. `DuckCharacter` gets one `weather` prop, and each group adds props and a pose to the shared body.

**Tech Stack:** React 19, three.js, Node `node:test`, Playwright, plain ESM `.mjs` on the server.

**Spec:** `docs/superpowers/specs/2026-10-28-weather-duck-design.md`

## Global Constraints

- The user makes all git commits. Each task ends by reporting changed files, never `git commit`.
- Groups: `clear` = 0,1,2,3,45,48; `drizzle` = 51,53,55,61,80; `heavyRain` = 63,65,81,82; `thunderstorm` = 95,96,99. Anything else is `null` (plain duck).
- "Today" is the Manila date (`Asia/Manila`).
- The `weather` object is always `{ date: "YYYY-MM-DD", label: string, group: string | null }`.
- Forecast answers never say "safe" or "no warnings". Offline forecast answers say "saved forecast", give the retrieval time and place, and say it is not an official warning.
- No lightning flash. Reduced motion means a still pose with no particles.
- Only Scout ducks change. The Direction page and Info panel ducks get no prop.
- Unit tests: `npm test`. Lint: `npm run lint`. E2E: `npx playwright test tests/offline.spec.mjs`.

## Review Focus

1. Late-night Manila: at 23:30 UTC (07:30 Manila the next day) "today" and "tomorrow" must use the Manila date, not UTC. Pinned in Task 2 (`askedDay` boundary test).
2. A saved bundle from before this change (days without `code`): offline answers still give text, and the duck is plain. Pinned in Task 4 (`legacy bundle` test).
3. A weekday that is today ("Friday" asked on a Friday) means today, not next week. Pinned in Task 2.
4. A question naming both a day word and "linggo" as week ("ulan ba ngayong linggo?"): it means today, not Sunday. Pinned in Task 2.
5. A network failure mid-request while online (server down): Scout falls back to the offline answer instead of "Unable to reach the AI service". Pinned in Task 4 (Playwright route abort).

---

### Task 1: Forecast code, grouping and today's duck plumbing (Phase 0)

**Files:**
- Modify: `server/live/forecast.mjs` (add `duckWeather`; `code` in `normalizeForecast`)
- Create: `shared/forecast-day.mjs` (`localDate`, `dayLabel`, `weatherForDay`)
- Modify: `src/offline/bundle.js:57-59` (re-export `localDate` from the shared module)
- Modify: `src/resident/ResidentAssessment.jsx`, `src/resident/AssessmentPanel.jsx`, `src/resident/HazardSupport.jsx`, `src/resident/ScoutCharacter.jsx`, `src/components/Duck/Duckcharacter.jsx` (prop only)
- Test: `tests/live/offline.test.mjs` (`code`), new `tests/live/forecast-day.test.mjs`

**Interfaces:**
- Produces: `duckWeather(code: number | undefined) => "clear" | "drizzle" | "heavyRain" | "thunderstorm" | null`
- Produces: `localDate(now: number, timeZone = "Asia/Manila") => "YYYY-MM-DD"` (moved from bundle.js unchanged)
- Produces: `dayLabel(date: string, today: string, language: "en" | "fil") => string`: "Today"/"Ngayon", "Tomorrow"/"Bukas", otherwise the weekday from `toLocaleDateString` (`en-PH` / `fil-PH`, `weekday: "long"`, `Asia/Manila`)
- Produces: `weatherForDay(envelope, date: string, now: number, language) => { date, label, group } | null`. It returns null when the envelope is unavailable or has no day with that date.
- Produces: `DuckCharacter({ size, animated, weather })` and `ScoutCharacter({ size, weather })`, where `weather` is a group string or null.

- [ ] **Step 1: Write failing tests**

In `tests/live/offline.test.mjs`, extend the existing `normalizeForecast` test so `days[0].code` equals the fixture's `weather_code[0]`.

In `tests/live/forecast-day.test.mjs`:
```js
test("duckWeather groups every code", () => {
  for (const c of [0,1,2,3,45,48]) assert.equal(duckWeather(c), "clear");
  for (const c of [51,53,55,61,80]) assert.equal(duckWeather(c), "drizzle");
  for (const c of [63,65,81,82]) assert.equal(duckWeather(c), "heavyRain");
  for (const c of [95,96,99]) assert.equal(duckWeather(c), "thunderstorm");
  for (const c of [7, undefined, null]) assert.equal(duckWeather(c), null);
});
test("weatherForDay labels and groups a forecast day", () => {
  // envelope days 2026-10-28 (code 0), 2026-10-29 (code 51), 2026-10-30 (code 65); now = 2026-10-28T06:00Z
  assert.deepEqual(weatherForDay(env, "2026-10-29", now, "en"), { date: "2026-10-29", label: "Tomorrow", group: "drizzle" });
  assert.deepEqual(weatherForDay(env, "2026-10-30", now, "fil").label, "Biyernes");
  assert.equal(weatherForDay(env, "2026-11-20", now, "en"), null);
  assert.equal(weatherForDay({ status: "unavailable", data: null }, "2026-10-28", now, "en"), null);
});
```

- [ ] **Step 2: Run `npm test` and confirm both fail** (`duckWeather` is not exported; `code` is undefined)

- [ ] **Step 3: Implement**

- `duckWeather` uses a lookup object next to `WEATHER_CODES`.
- Add `code: daily.weather_code[i]` in `normalizeForecast`.
- Move `localDate` into `shared/forecast-day.mjs`. In bundle.js, keep `export { localDate } from "../../shared/forecast-day.mjs"` and use it.
- Make `forecastLine` in `server/live/scout-context.mjs` use `localDate` and `dayLabel(…, "en")` instead of its inline copies.

- [ ] **Step 4: Plumb today's weather (no visual change)**

- In `ResidentAssessment`, when `location` is set:
  - `const area = roundPoint(location.lat, location.lon)`
  - `useLiveFeed("forecast", area ? \`?lat=${area.lat2}&lon=${area.lon2}\` : "", 60 * 60e3)`
  - `todayWeather = weatherForDay(envelope, remainingForecastDays(envelope, now)[0]?.date, now, language)`
  - In the assessment phase `location` is always set (App only enters it with a location), so the hook is called unconditionally. If `area` is null, `todayWeather` is null.
- Pass `todayWeather` as a prop through `AssessmentPanel` (to `ScoutConversation` and `HazardSupport`) to every `<ScoutCharacter weather={todayWeather?.group} />`.
- `DuckCharacter` accepts `weather` and adds it to the effect deps. It renders plain for now.

- [ ] **Step 5: Run `npm test` and `npm run lint` and confirm both pass.** Open the app, pick a location, and check in the DevTools network tab that one `/api/live/forecast` request is made and the duck looks the same.

- [ ] **Step 6: Report changed files to the user (no commit)**

---

### Task 2: Asked-day detection (Phase 1, shared logic)

**Files:**
- Modify: `shared/forecast-day.mjs` (`askedDay`, `weatherQuestion`)
- Modify: `server/live/scout-context.mjs:59` (`intents.rain` becomes the imported `weatherQuestion`)
- Test: `tests/live/forecast-day.test.mjs`

**Interfaces:**
- Produces: `weatherQuestion: RegExp`, with the same source as today's `intents.rain`.
- Produces: `askedDay(message: string, today: string) => "YYYY-MM-DD" | null`

- [ ] **Step 1: Write failing tests** (`today = "2026-10-28"`, a Wednesday)

```js
const cases = [
  ["will it rain today?", "2026-10-28"], ["uulan ba ngayon?", "2026-10-28"],
  ["tomorrow?", "2026-10-29"], ["uulan ba bukas", "2026-10-29"],
  ["rain on Friday", "2026-10-30"], ["ulan sa Biyernes", "2026-10-30"],
  ["Wednesday weather", "2026-10-28"],           // weekday that is today
  ["Tuesday?", "2026-11-03"],                    // next occurrence
  ["ulan ba sa Linggo?", "2026-11-01"],          // Sunday
  ["ulan ba ngayong linggo?", "2026-10-28"],     // "ngayon" wins, "linggo" = week
  ["ulan ba this linggo", null],
  ["forecast for 2026-11-05", "2026-11-05"],
  ["will it rain?", null],
];
for (const [m, want] of cases) test(`askedDay: ${m}`, () => assert.equal(askedDay(m, "2026-10-28"), want));
test("askedDay uses the Manila date passed in", () =>
  assert.equal(askedDay("tomorrow", localDate(Date.parse("2026-10-28T23:30:00Z"))), "2026-10-30"));
```

Cover every weekday in both languages with a loop: Monday/Lunes, Tuesday/Martes, Wednesday/Miyerkules, Thursday/Huwebes, Friday/Biyernes, Saturday/Sabado, Sunday/"sa Linggo".

- [ ] **Step 2: Run `npm test` and confirm the new tests fail**

- [ ] **Step 3: Implement `askedDay`**

Check in this order: ISO date, then today words, then tomorrow words, then weekdays. Today words are `/\btoday|\bngayon/i` with no trailing boundary, so "ngayong" matches.
- Weekdays match on word boundaries, case-insensitive. The exception is Linggo, which matches only `/\bsa Linggo\b/i` or a case-sensitive `Linggo` that is not at the start of the message.
- Do date arithmetic on `Date.parse(\`${today}T12:00:00+08:00\`)` plus whole days, reading the weekday with `getUTCDay()` on the noon-Manila timestamp. Return the first date at offset 0–6 whose weekday matches.

- [ ] **Step 4: Run `npm test`: all pass, and the existing `scout.test.mjs` is still green after the regex move**

- [ ] **Step 5: Report changed files to the user (no commit)**

---

### Task 3: `weather` in the chat reply and the chat duck caption (Phase 1, wiring)

**Files:**
- Modify: `server/live/scout-context.mjs` (add `chatWeather`)
- Modify: `server/http/app.mjs` (the `/api/chat` handler, after `loadScoutFeeds`)
- Modify: `src/resident/AssessmentPanel.jsx` (`ScoutConversation` state and caption)
- Modify: `src/resident/resident.css` (`.scout-weather-caption`)
- Test: `tests/live/scout.test.mjs`

**Interfaces:**
- Consumes: `weatherQuestion`, `askedDay`, `weatherForDay`, `localDate` (Tasks 1–2)
- Produces: `chatWeather(message, feeds, language, now = Date.now()) => { date, label, group } | undefined`
- Produces: `/api/chat` 200 body `{ response, weather? }`

- [ ] **Step 1: Write failing tests** with the existing `withServer` and `envelope` helpers and a stub model:

- "rain on Friday?" with a forecast that includes 2026-10-30: `body.weather.date === "2026-10-30"`, plus its group and label "Friday".
- "will it rain?": `body.weather.date === "2026-10-28"`, label "Today".
- "what is a lahar?": no `weather` key.
- "rain on 2026-12-25": no `weather` key.
- Forecast `status: "unavailable"`: no `weather` key.
- A warnings question (answered directly): no `weather` key.

- [ ] **Step 2: Run `npm test` and confirm they fail**

- [ ] **Step 3: Implement**

- `chatWeather` returns undefined unless `weatherQuestion.test(message)`. Otherwise it calls `weatherForDay(feeds.forecast, askedDay(message, today) ?? today, now, language) ?? undefined`.
- In app.mjs, add `weather: chatWeather(...)` to the model-answer reply only. The greeting and direct answers stay as they are.

- [ ] **Step 4: Client**

- `ScoutConversation` gets `todayWeather` and holds `const [shownWeather, setShownWeather] = useState(null)`.
- On each reply with `data.weather`, call `setShownWeather(data.weather)`.
- The chat `<ScoutCharacter size={220} weather={(shownWeather ?? todayWeather)?.group} />`.
- When a weather is shown, put a `<p className="scout-weather-caption">` under it. The `label` from `weatherForDay` stays capitalised. The caption lower-cases it only for today and tomorrow:
  - English: "Dressed for today's weather", "Dressed for tomorrow's weather", "Dressed for Friday's weather".
  - Filipino: "Pang-panahon ngayon", "Pang-panahon bukas", "Pang-panahon ng Biyernes".

- [ ] **Step 5: Run `npm test` and `npm run lint`: pass.** With Ollama running, ask "will it rain tomorrow?" and check the caption reads "Dressed for tomorrow's weather".

- [ ] **Step 6: Report changed files to the user (no commit)**

---

### Task 4: Offline Scout forecast answers (Phase 2)

**Files:**
- Create: `src/resident/offlineScout.js`
- Modify: `src/resident/AssessmentPanel.jsx` (`send()` offline and network-error path)
- Modify: `docs/live/scout.md` (replace the "Offline, Scout does not answer" line)
- Test: new `tests/live/offline-scout.test.mjs`, `tests/offline.spec.mjs`

**Interfaces:**
- Consumes: `weatherQuestion`, `askedDay`, `weatherForDay`, `localDate`, `dayLabel`, plus `remainingForecastDays` from `src/offline/bundle.js`
- Produces: `offlineForecastReply(message: string, bundle, now: number, language) => { text: string, weather?: { date, label, group } }`

- [ ] **Step 1: Write failing unit tests**, one per row of the spec table. The bundle is `{ area: { placeName: "Lipa" }, feeds: { forecast: env } }`, and `now` is 2026-10-28T06:00Z:

- `null` bundle: text is "I have no saved forecast. Connect once to save this area for offline use."
- "what is a lahar?": text starts "Offline I can only answer from the saved forecast." and has no `weather`.
- An envelope whose days all end before 2026-10-28: text is "Forecast expired. Connect to get a new one."
- "rain on 2026-12-25": text is "My saved forecast covers Oct 28 – Oct 30. Ask about a day in that range."
- "rain on Friday?":
  - text starts "Friday (Oct 30): Heavy rain, 24–31 °C, 80% chance of rain, about 12 mm."
  - it includes "Saved forecast for Lipa, retrieved Oct 28" and "may be out of date"
  - it ends "A forecast, not an official warning."
  - `weather.group` is "heavyRain"
- A day with `rainChance: null`: the text has no "chance of rain" and no "–".
- `legacy bundle`: days without `code` give text, and `weather.group === null`.
- `language: "fil"`: Filipino copy for the no-forecast and Friday cases. Tagalog strings: "Wala akong naka-save na forecast. Kumonekta minsan para ma-save ang lugar na ito.", and for answers "Naka-save na forecast para sa Lipa, nakuha … — maaaring luma na. Forecast ito, hindi opisyal na babala."
- No output contains `/\bsafe\b|no warnings|ligtas/i`.

- [ ] **Step 2: Run `npm test` and confirm they fail**

- [ ] **Step 3: Implement `offlineForecastReply`**

- Go through the spec's table rows in order.
- Format dates with `toLocaleDateString(locale, { month: "short", day: "numeric", timeZone: "Asia/Manila" })` and the retrieval time with hour and minute added.
- Build the number clauses only for non-null values.

- [ ] **Step 4: Wire `send()`**

- `if (!navigator.onLine)`: answer offline.
- In the `catch`: if `error.name === "TypeError"`, which is what `fetch` throws on a network failure, answer offline. Any other error keeps `failure`.
- Answering offline means: `const r = offlineForecastReply(message, await offlineStore.get(), Date.now(), language)`, then `setReply(r.text)`, `setOffline(true)` so the saved-weather link stays, and `if (r.weather) setShownWeather(r.weather)`.
- Remove the old "needs a connection" early return. Keep the `openSaved` link.

- [ ] **Step 5: Playwright tests** in `tests/offline.spec.mjs`, following the existing save-area flow:

- Go offline with `context.setOffline(true)`, open Scout, ask "will it rain tomorrow?", and expect the reply to contain "Saved forecast for" and the caption to contain "tomorrow's weather".
- Online, run `page.route("**/api/chat", r => r.abort())`, ask the same question, and expect the same saved-forecast reply.

- [ ] **Step 6: Run `npm test`, `npm run lint` and `npx playwright test tests/offline.spec.mjs`: all pass.** Update `docs/live/scout.md` step 5 and "Not covered" to describe offline forecast answers.

- [ ] **Step 7: Report changed files to the user (no commit)**

---

### Task 5: Dev preview switch and Clear duck (Phase 3)

**Files:**
- Modify: `src/components/Duck/Duckcharacter.jsx`
- Modify: `src/resident/ScoutCharacter.jsx` (dev override)

**Interfaces:**
- Consumes: the `weather` prop (Task 1)
- Produces: inside the `DuckCharacter` effect, a `dress(weather)` step after the head and wings are built that adds group meshes and returns `{ update(t, dt), hidesBlink: boolean }` for the tick loop. Tasks 6–8 add their branches to it.

- [ ] **Step 1: Dev override.** In `ScoutCharacter`: `const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get("duck") : null;` and pass `weather={forced ?? weather}`.

- [ ] **Step 2: Sunglasses**

- Two `part(head, "#1b1230", …)` lens discs with outline over each eye pivot. Position them at the eye pivots' x of ±0.31, y 0.5, z just in front of the eyes, and flatten them in z.
- A thin bridge part between the lenses, and two arm parts toward the head sides.
- A small white `MeshBasicMaterial` glint on each lens.
- The lenses are children of `head` so they follow head turns. Eye pupils stay hidden behind them.
- The blink is skipped (`hidesBlink: true`).

- [ ] **Step 3: Check**

- `npm run lint` passes.
- `npm run dev`, then open `?duck=clear`. Screenshot the chat duck (220 px) and the hazard card duck (42 px), and confirm the glasses read at both sizes.
- Repeat with reduced motion emulated in DevTools: the still pose shows the glasses.
- With no `?duck` set, the duck matches today's weather.

- [ ] **Step 4: Report changed files and screenshots to the user (no commit)**

---

### Task 6: Drizzle duck, wings cover the head (Phase 4)

**Files:** Modify `src/components/Duck/Duckcharacter.jsx`

- [ ] **Step 1: Pose**

- The `drizzle` branch overrides wing rotation in `update`: `wingR.rotation.z ≈ 2.6`, `wingL.rotation.z ≈ -2.6`, plus a slight x tilt so both wings meet above the head.
- `root.rotation.x ≈ 0.08` (leaning in).
- A shiver: `root.position.x = Math.sin(t * 40) * 0.006`.
- The existing flap and hop still work.

- [ ] **Step 2: Drops.** 6 small light-blue stretched spheres with no outline. Each one falls from y 2.4 to y -0.9, then respawns at a random x in [-1.6, 1.6]. They only animate when `shouldAnimate` is true, and are hidden in the still pose.

- [ ] **Step 3: Check** with `?duck=drizzle` at 220 and 42 px and with reduced motion. Lint passes.

- [ ] **Step 4: Report changed files and screenshots to the user (no commit)**

---

### Task 7: Heavy-rain duck, umbrella (Phase 5)

**Files:** Modify `src/components/Duck/Duckcharacter.jsx`

- [ ] **Step 1: Umbrella**

- Make the umbrella a child of `wingR` so it moves with the raised wing (`wingR.rotation.z ≈ 2.3` in `update`).
- Canopy: a hemisphere `SphereGeometry(1, 32, 16, 0, 2π, 0, π/2)` with toon material (`#3d7bd9`) and an outline, scaled to cover the head (radius about 1.3) and centred above the head.
- Shaft: a thin cylinder down to the wing. Handle: a small torus arc (`TorusGeometry` with arc π) at the bottom.
- Dispose the new geometries (the cleanup traversal already does this, since they are not `sphere`).

- [ ] **Step 2: Rain.** About 14 thin streaks that fall faster than in drizzle. Skip any streak whose x falls inside the canopy radius while it is above the canopy height. The umbrella sways with `Math.sin(t * 1.5) * 0.05`.

- [ ] **Step 3: Check** with `?duck=heavyRain` at both sizes and with reduced motion. Lint passes.

- [ ] **Step 4: Report changed files and screenshots to the user (no commit)**

---

### Task 8: Thunderstorm duck, raincoat with wind (Phase 6)

**Files:** Modify `src/components/Duck/Duckcharacter.jsx`

- [ ] **Step 1: Raincoat**

- A coat shell: `part(root, "#ffb627", [0, -0.05, 0], [1.06, 0.92, 1.0])` with an outline, covering the body. Keep the belly hidden or re-tint it.
- A hood: `part(head, "#ffb627", [0, 0.48, -0.08], [0.86, 0.8, 0.8])`. It must leave the face, beak and eyes visible. Check that the outline doesn't cover the eyes.
- A coat hem flap: one flattened part at the lower back that pivots on a group.

- [ ] **Step 2: Wind**

- Lean: `root.rotation.z = -0.12 + Math.sin(t * 1.7) * 0.05`.
- The hem flap rotates `Math.sin(t * 9) * 0.25`.
- 5 white, semi-transparent horizontal streaks (thin stretched spheres, `MeshBasicMaterial`, opacity 0.6) move from x 2.2 to x -2.2 at different heights, then respawn.
- No lightning.
- Still pose: the lean and coat show, with no streaks.

- [ ] **Step 3: Check**

- `?duck=thunderstorm` at both sizes and with reduced motion. Lint passes.
- Run the full checks: `npm test`, `npx playwright test`.

- [ ] **Step 4: Report changed files and screenshots to the user (no commit)**
