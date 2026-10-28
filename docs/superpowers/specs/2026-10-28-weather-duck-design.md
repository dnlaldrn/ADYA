# Weather duck and offline Scout forecast answers

Date: 2026-10-28
Status: implemented; amended 2026-10-28 after user testing (see Amendment)

## Goal

Scout, the duck in the resident assessment, dresses for the forecast weather. It shows today by default. When the resident asks Scout about a forecast day, the chat duck dresses for that day. Scout answers forecast questions offline from the 14-day forecast saved in IndexedDB.

## Amendment (2026-10-28, after user testing)

The user asked "tommorow"; the model answered for tomorrow but code fell back to today, so the duck showed today's weather. Changes:

- The duck is plain until Scout answers a forecast question. There is no today-by-default outfit; `ResidentAssessment` no longer fetches the forecast for the duck, and the action-button duck is always plain.
- The caption under the duck is removed.
- `askedDay` also reads misspellings of tomorrow (`tom+or+ow`, `tmr`, `tmrw`), "day after tomorrow" / "makalawa", and month dates in English and Filipino ("October 29", "Okt 29"). `weatherQuestion` also accepts "wheather" and a bare "tommorow".
- `DuckCharacter` exposes its outfit as `data-weather` for tests.

Sections below that describe the today default or the caption are superseded by this amendment.

## Decisions

| Topic | Decision |
|---|---|
| Build approach | One `DuckCharacter` with a `weather` prop (`"clear" \| "drizzle" \| "heavyRain" \| "thunderstorm" \| null`). Each variant adds props and a pose to the shared body. No copies of the component. |
| Ducks that change | Scout only: the action button duck and hazard card duck show today, and the chat duck follows the asked day. The Direction page and Info panel ducks stay plain. |
| Code grouping | By rain intensity (table below). |
| Which day | Today by default. The chat duck switches to the day the resident asks about. Code detects the day, not the model. |
| Offline scope | Forecast questions get a code-built answer from the saved forecast. Other questions get an honest fallback. |

## Weather code groups

`duckWeather(code)` lives next to `WEATHER_CODES` in `server/live/forecast.mjs`. The client already imports from this file.

| Group | Duck | Codes |
|---|---|---|
| `clear` | Sunglasses | 0, 1, 2, 3, 45, 48 |
| `drizzle` | Wings cover the head | 51, 53, 55, 61, 80 |
| `heavyRain` | Umbrella | 63, 65, 81, 82 |
| `thunderstorm` | Raincoat with wind | 95, 96, 99 |
| `null` | Plain duck | any other code, missing code |

`normalizeForecast` adds the raw `code` to each day, next to `condition`. A bundle saved before this change has no `code`, so its duck is plain while its text answers still work.

## Data flow

### Today (default)

`ResidentAssessment` calls `useLiveFeed("forecast", "?lat=…&lon=…")` once for the selected location, using the rounded point from `roundPoint`. It takes the first of `remainingForecastDays(envelope, now)` and passes `{ date, label, group }` down through `AssessmentPanel` and `HazardSupport` to `ScoutCharacter`, which passes it to `DuckCharacter`. `useLiveFeed` already falls back to the saved bundle offline. With no forecast the duck is plain.

### Asked day (online)

New module `shared/forecast-day.mjs`, used by both server and client:

- `weatherQuestion`: the regex that is currently `intents.rain` in `server/live/scout-context.mjs`, moved here. `scout-context.mjs` imports it.
- `askedDay(message, today)` returns an ISO date or `null`. It recognises:
  - `today` / `ngayon`, which gives today;
  - `tomorrow` / `bukas`, which gives today + 1;
  - English and Filipino weekday names (Monday–Sunday, Lunes, Martes, Miyerkules, Huwebes, Biyernes, Sabado, Linggo), which give the next such day, counting today;
  - an ISO date `YYYY-MM-DD`.
- The Linggo rule: in Filipino "linggo" means both Sunday and "week". It is read as Sunday only in "sa Linggo" or when it is capitalised mid-sentence. Otherwise it is not a day.
- `today` is the Manila date (`localDate(now, "Asia/Manila")` from `src/offline/bundle.js`, moved or re-exported so the server can use it).

`POST /api/chat` adds an optional field to its response:

```json
{ "response": "…", "weather": { "date": "2026-10-30", "label": "Friday", "group": "heavyRain" } }
```

- A weather question names a day that is in the forecast: `weather` is that day.
- A weather question names no day: `weather` is today.
- The question is not about weather, the day is outside the forecast, or the forecast is unavailable: no `weather` field.
- The greeting reply and the code-built warnings answers include no `weather` field.

`label` is "Today", "Tomorrow" or the weekday name, in the interface language. These are the same labels `forecastLine` builds for the model.

`ScoutConversation` keeps the last `weather` it received and shows it on the chat duck. A reply without `weather` leaves the duck unchanged. Remounting the conversation (new assessment or new location) resets it to today.

Under the chat duck a short caption reads "Dressed for Friday's weather" / "Pang-panahon ng Biyernes". When it shows today it reads "Dressed for today's weather". The caption is visible text, so screen readers read it.

## Offline Scout

### When

- `!navigator.onLine`, or
- `fetch("/api/chat")` throws a network error (`TypeError`, not `AbortError`).

An HTTP error response from a reachable server keeps today's "Unable to reach the AI service" message.

### Answer builder

New function `offlineForecastReply(message, bundle, now, language)` in `src/resident/offlineScout.js`. It returns `{ text, weather? }`.

| Case | Reply (English shown; Filipino in the interface language) | `weather` |
|---|---|---|
| No bundle or no saved forecast | "I have no saved forecast. Connect once to save this area for offline use." | none |
| Not a weather question | "Offline I can only answer from the saved forecast. Ask about today, tomorrow or a day this week." | none |
| No remaining days (`remainingForecastDays` empty) | Reuses ForecastPanel's "Forecast expired. Connect to get a new one." | none |
| Asked day not in the remaining days | "My saved forecast covers Oct 28 – Nov 10. Ask about a day in that range." | none |
| Asked day found (no day means today) | "Friday (Oct 30): Heavy rain, 24–31 °C, 80% chance of rain, about 12 mm. Saved forecast for Lipa, retrieved Oct 28 9:00 AM — may be out of date. A forecast, not an official warning." | that day |

Rules:

- Every forecast answer says it is a saved forecast, gives the retrieval time (`envelope.issuedAt`, Manila time) and the place name (`bundle.area.placeName`), and says it is not an official warning.
- An answer never says "safe" or "no warnings".
- Missing numbers are left out of the sentence rather than shown as "–".

Every offline reply keeps the existing "Open saved weather and warnings" link when `onLive` is available.

### Duck offline

An offline answer with `weather` updates the chat duck and caption exactly as an online one does.

## The four ducks

All four are built in `DuckCharacter` with the existing `part()` helper, toon material and outline. The new meshes are disposed in the existing cleanup traversal.

| Group | Props and pose | Animation (when motion is allowed) |
|---|---|---|
| `clear` | Two dark lens discs over the eyes, a bridge and arms, a light glint per lens. The blink is hidden behind the lenses. | Existing idle, cursor tracking, hop. |
| `drizzle` | Wings raised up over the head like a roof, body leaning in slightly. | A small shiver; a few drops fall around the duck. |
| `heavyRain` | One wing raised holding an umbrella (dome canopy, shaft, J handle). | Rain streaks fall outside the canopy, not under it; a slight umbrella sway. |
| `thunderstorm` | A raincoat shell over the body and a hood on the head, in a coat colour with outline. | The body leans and sways into the wind, the coat edge flaps, and horizontal wind streaks cross. No lightning flash. |

- Reduced motion (`prefers-reduced-motion` or `animated={false}`) renders the outfit in a still pose with no particles.
- Each variant must read at Scout's 42–44 px size as well as at 220 px.
- An unknown or `null` weather renders today's plain duck, unchanged.
- `aria-label` stays on the wrapper. `ScoutCharacter` keeps `aria-hidden`, and the caption carries the meaning.

## Phases

| Phase | Scope | Visible result |
|---|---|---|
| 0 | `code` in `normalizeForecast`; `duckWeather`; forecast fetch in `ResidentAssessment`; `weather` prop through `ScoutCharacter` to `DuckCharacter` (accepted, renders plain). | Nothing changes visually. |
| 1 | `shared/forecast-day.mjs` (`askedDay`, `weatherQuestion`, Manila `today`); `weather` field in `/api/chat`; chat duck follows the asked day; caption. | Caption follows questions. Duck still plain. |
| 2 | `offlineForecastReply`; offline and network-error path in `ScoutConversation`; `docs/live/scout.md` updated. | Scout answers forecast questions offline. |
| 3 | Clear: sunglasses. | |
| 4 | Drizzle: wings cover the head. | |
| 5 | Heavy rain: umbrella. | |
| 6 | Thunderstorm: raincoat with wind. | |

The user reviews each phase before the next one starts. The user makes all commits.

## Testing

- `tests/live/offline.test.mjs` (where `normalizeForecast` is tested today): `normalizeForecast` returns `code`.
- `duckWeather`: every listed code maps to its group; unknown codes and `undefined` map to `null`.
- `askedDay`: today/ngayon, tomorrow/bukas, every weekday in both languages (including when it is today), the Linggo rule ("sa Linggo" is Sunday, "this linggo" is not a day), an ISO date, no day, and a Manila date boundary (`now` at 23:30 UTC).
- `tests/live/scout.test.mjs`: the chat reply's `weather` field for a named day, no day, a non-weather question, a day out of range and an unavailable forecast.
- `offlineForecastReply`: every row of the table, plus Filipino wording.
- `tests/offline.spec.mjs` (Playwright): save an area, go offline, ask "will it rain tomorrow?", then check the reply text and the caption.
- Duck phases 3–6: run the app and screenshot each variant at 220 px and 42 px. The variant is forced with a dev-only `?duck=<group>` query parameter, gated on `import.meta.env.DEV` like the demo flag.

## Out of scope

- Ducks outside Scout (Direction page, Info panel).
- Choosing a day by tapping the Live Weather 14-day list.
- Answering warnings or assessment questions offline.
- Hourly or "right now" weather. The duck follows daily codes.
- A lightning flash effect.
