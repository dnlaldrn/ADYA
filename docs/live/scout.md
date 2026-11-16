# Scout and live data

Scout (`POST /api/chat`) answers from the same server live cache as the live weather page: PAGASA warnings, Open-Meteo forecast, NASA IMERG rainfall and NASA GIBS clouds. Code is in `server/live/scout-context.mjs`.

## How an answer is made

0. **Hazard-level questions are answered in the browser by code, before any request.** A question that names flood, landslide or storm surge, or asks generally ("prone", "hazard", "risk", "panganib"), is answered from the assessment already on screen (`hazardReply` in `src/resident/scout.js`): one line per hazard with its level and scenario, the source, and "not current conditions and not a guarantee of safety". The answer is the same online and offline. Warning, signal, typhoon, evacuation and what-to-do ("prepare", "gagawin", "tips") questions are not taken here and go on to the steps below; so does a general word inside a weather question ("risk of rain tomorrow"). "Safe from flood?" gets "I can't tell you whether it's safe" and then the levels.
1. The server rounds the resident's point to about 1 km. Only that area is used for the feeds, the place-name lookup and the prompt.
2. **Warning and safety questions are answered by code, not by the model.** The answer is built from the PAGASA feed with the same Batangas pilot matching as the live page. It never says "safe" or "no warnings". It says when no alert lists the area, when the province is unconfirmed, and when warnings could not be checked.
3. Other questions go to the local model (Ollama, `qwen2.5:3b-instruct`) with a "LIVE DATA" block. Every line in that block carries its source, time and STALE/UNAVAILABLE status. Forecast days are labelled Today/Tomorrow/weekday.
4. Code appends a "Source:" line to model answers (forecast, rainfall, clouds) with times and "may be out of date" / "could not be checked". If a model answer claims "safe" or "no warnings", code replaces it with the composed warnings answer.
5. Offline, or when `/api/chat` cannot be reached, the browser answers forecast questions from the saved 14-day forecast (`src/resident/offlineScout.js`). The answer is built by code: it names the saved place, the retrieval time and "may be out of date", and says it is not an official warning. Other questions get a short "offline I can only answer from the saved forecast" reply. Both keep the link to the saved weather and warnings.
6. Scout's duck stays plain until Scout answers a forecast question, then dresses for that day (today when the question names no day). Day words are matched with common misspellings ("tommorow") and month dates ("October 29", "Okt 29"), because the model understands them and the duck must agree with its answer. The server adds `weather: { date, label, group }` to model forecast answers (`chatWeather`); the day is found by code (`askedDay` in `shared/forecast-day.mjs`), never by the model.

## Why code, not only prompt rules

On 2026-10-28 the local 3B model was asked six questions with the new prompt rules alone. It broke them in four answers:

- it answered "There are no official warnings for your area" when warnings could not be checked;
- it said "It's not considered safe… Stay indoors";
- it cited no source or time;
- it read the wrong forecast day for "tomorrow".

After the code safeguards and day labels, the same six questions (and the two weather questions three more times each) gave correct, cited answers. Re-run that check after changing the model or the prompt.

## Not covered

Offline, hazard answers exist only for the saved area; a pin moved within the same ~1 km saved area reuses the result saved for the earlier pin. Hazard titles, scenario meanings and reason texts stay in English in Filipino mode. Answers that come from code are in English or Filipino, following the interface language. The model's own wording follows the language of the question.
