# Forecast window: how many days before, during and after

Research note for ADYA (Batangas pilot). Question: should the resident forecast stay at 14 days (`forecastDays = 14` in `server/live/forecast.mjs`), and should "before / during / after" day counts shape it?

All sources accessed 2026-11-17. Numbers in brackets point to the References. "Inference" marks my own reasoning, not a source.

## 1. Answer first

- **Keep fetching 14 days.** It covers the "after" phase while offline (evacuation up to 15 days [11], leptospirosis peak about 2 weeks after rain [25]). It stays inside ECMWF IFS's 15-day run, so every day still has two global models behind it [26] (inference).
- **Do not go to 16.** Day 16 is past IFS's 15 days, so only GFS remains [26] (inference). Two extra days add little.
- **Do not drop to 7.** An offline copy would run out 3–5 days into the after phase (see section 3).
- **Add a reliability label by lead time**, using WMO's ranges [28]: days 0–2 "most reliable" (short range, up to 72 h), days 3–9 "check again" (medium range, up to 240 h), days 10–13 "trend only" (extended range, "usually averaged"). PAGASA's own daily products stop at 5, 7 and 10 days [4][5][6].
- **Before:** about 2 days of firm action (Signal 1 lead time 36 h [1]; LGU actions "± 48 hours before the landfall" [10]); up to 2 weeks of early awareness from PAGASA's TC threat outlook [2].
- **During:** 1–2 days of typhoon wind at one place (inference from [3]); flash floods start within 6 h [19]; landslides peak with peak rain [20].
- **After:** at least 3 days on your own (go bag [12][13][14]); evacuation 3 to 15 days [11]; disease watch up to 30 days [24].

## 2. Findings

### 2.1 Lead time before an event

| Product or protocol | Horizon | Source |
|---|---|---|
| TC Threat Potential Forecast | "the next 2-weeks"; formation likelihood and possible track; "for guidance purposes only" | [2] |
| Tropical Cyclone Bulletin | Positions at 12, 24, 36, 48 and 60 h in the bulletin read; next bulletin 6 h later ("Valid for broadcast until the next bulletin at 5:00 PM today", issued 11:00 AM) | [3] |
| TCWS lead times | Signal 1: 36 h; Signal 2: 24 h; Signal 3: 18 h; Signals 4 and 5: 12 h. Lead time is "Time between hoisting of wind signal and the onset of the wind threat" | [1] |
| Storm surge warning | Each warning is "Valid until the next storm surge information to be issued at 8 PM today" (about 12 h cycle) | [9] |
| Weather Outlook for Selected Philippine Cities | 5 days (17–21 Nov 2026 when read). Lipa City is listed; Batangas City is not | [4] |
| Weekly Weather Outlook | 7 days ("Issued at: 12:00 PM, 13 November 2026"; "Valid until: 12:00 PM, 20 November 2026") | [5] |
| TenDay: Weather Forecast | 10 days, per municipality, from NOAA GFS, "updated every Monday and Thursday" | [6] |
| Sub-seasonal | Week 1 to weeks 3–4, probabilistic, updated every Thursday | [7] |
| Seasonal | Six rolling 3-month periods, probabilistic rainfall | [8] |
| Operation L!sto (DILG/NDRRMC) | "Actions to do upon receiving an alert from PAGASA-DOST and DILG-CODIX and/or Actions to do ± 48 hours before the landfall". Also: "The 48 hours between a typhoon's entry into the Philippine Area of Responsibility and landfall is tense and busy" | [10] |
| PDRA (NDRRMC) | No fixed hour. "Critical decision point of its commencement is when hazard is detected, tracked, monitored, and early action is required." In the plan's Lawin (2016) example, the first PDRA was held when the typhoon was "about to enter" the PAR | [11] |

Takeaway: firm, location-specific warnings start 36 h out (Signal 1). LGU actions start about 48 h out. Storm-specific tracks run 2.5 to 5 days. Beyond about 10 days, PAGASA only gives probabilities or weekly averages.

### 2.2 Household self-sufficiency

| Source | Days | Exact wording |
|---|---|---|
| Philippine Red Cross, 2024 [12] | 3 days | "prepare your Go Bag now with essentials to sustain you and your family for three days" |
| IFRC First Aid Guidelines 2020 [13] | 3 days | "to meet their basic needs for the first three days after a disaster" |
| Ready.gov, updated 07/01/2026 [14] | "several days" | "one gallon per person per day for several days, for drinking and sanitation"; "at least a several-day supply of non-perishable food" |
| FEMA 477, 2004 [15] | 3 days kit; 2 weeks water at home | "Three-day supply of water (one gallon of water per person, per day)"; "Consider storing at least a two-week supply of water for each member of your family." |
| Japan, Disaster Management Agency, 2 Nov 2026 [16] | 3 days minimum, 1 week preferred | 「最低３日間、できれば１週間分の水や食料を備蓄してください。」 ("at least three days, ideally one week"); water 「一人あたり一日３リットル」 (3 L per person per day) |
| Japan Cabinet Office, 2013 [17] | 3 days → "1 week or more" | 「これまで、備蓄は3日分あれば十分と言われていましたが」…「「1週間以上」の備蓄が望ましいとの指摘もあります。」 |
| OCD / NDRRMC [18] | 3 days (not confirmed) | Page blocked; see section 4 |

ADYA's Prepare guide already says "at least 3 days" (`src/resident/PrepareGuide.jsx`). That matches PRC, IFRC and FEMA. Japan's 2026 request now adds "ideally one week".

### 2.3 During the event

- **Typhoon wind at one place: about 1–1.5 days (inference).** The Samuel bulletin gives winds "up to 300 km from the center" and movement "at 20 km/h" [3]. A 600 km wide wind field moving at 20 km/h takes about 30 h to pass one point. Slower or larger storms take longer.
- **A real multi-day example.** DSWD's Kristine report: signals raised 22 October 2024; landfall in Isabela; storm out of the PAR by 25 October, with heavy rain still affecting parts of Luzon [23].
- **Flash floods: hours.** "Flooding that begins within 6 hours, and often within 3 hours, of the heavy rainfall" (US NWS) [19]. A WMO wording was not confirmed (section 4).
- **Lake and river floods: weeks to months.** After Ondoy (2009), LLDA's general manager said "it will take at least 144 days for the water to move back to the lake" around Laguna de Bay [22] (secondary). Relevant to Taal Lake towns by analogy (inference).
- **Landslides: during peak rain, after days of rain.** Typhoon Mangkhut (2018): "landslides occurred during high-intensity rainfall that coincided with the highest soil moisture values"; the fatal Ucab landslide came about 34 h into the typhoon's rain; "Antecedent rainfall in the 2 weeks leading up to the typhoon" explained the pattern better than intensity [20]. MGB-7: "Five days of incessant downpour" caused the Boljoon landslide [21]. The same paper notes rainfall thresholds are used for early warning in many regions, "although not in the Philippines to date" [20].
- **No agency figure found** for how many days landslide risk stays high after rain stops (section 4).

### 2.4 After the event

- **Evacuation centers: 3 to 15 days.** NDRP (DepEd role): "Provide safe emergency shelter to affected populations (3 days for short-term up to 15 days for medium- to long-term)" [11].
- **Response operations: 3 to 7 days, then rotation.** Rapid teams are deployed "on the 12th hour of no communication"; assess resources "to sustain a 3-7 days of operations"; augmentation teams replace them "after 7 days of operations" [11].
- **Early recovery signs.** "diminishing number of evacuees" and "markets, banks, stores, gas stations are starting to function" [11].
- **Displacement can last weeks.** On 11 November 2024, about 2.5 weeks after Kristine and 10 days after Leon, "19,184 families or 77,417 persons" were still in 485 evacuation centers, including CALABARZON, and "513,619 persons" were still displaced overall [23].
- **Leptospirosis: 2 to 30 days, peak about 2 weeks.** CDC: "It generally takes 2-30 days to get sick" [24]. Metro Manila 2001–2012: "The risk of post-rainfall leptospirosis peaked at a lag of 2 weeks" [25].
- **Power and water restoration times:** not researched to a primary figure (section 4).

### 2.5 Forecast skill

- **WMO ranges** [28] (Manual on GDPFS, 2010 edition, Appendix I-4):
  - Short range: "Beyond 12 hours' and up to 72 hours'".
  - Medium range: "Beyond 72 hours' and up to 240 hours'".
  - Extended range: "Beyond 10 days' and up to 30 days' description of weather parameters, usually averaged and expressed as a departure from climate values".
- **ECMWF skill horizon** [29]: ensembles beat climatology for "instantaneous, grid-point fields" out to 16–23 days. This is for large-scale fields (500 hPa height, 850 hPa temperature, wind), and "the tropics have forecast skill horizons similar to the extra-tropics" for those. It does not cover rainfall. "Beats climatology" is a low bar, not "useful daily detail" (inference).
- **ECMWF 2024** [30]: the 850 hPa temperature headline score over Europe "exceeded 10 days for the first time"; precipitation forecasts "improved by about a quarter of a day" in lead time.
- **Tropical rainfall is hard even at 1–5 days** [31]: "Both models predict rainfall occurrence better than the reference only over about half of all land points". Also: "Skill of 5-day accumulated forecasts often exceeds that of shorter ranges, as timing errors matter less."
- **Open-Meteo** [26]:
  - "Per default, only 7 days are returned. Up to 16 days of forecast are possible."
  - Best match: "Every forecast is built on a global backbone of DWD ICON, NOAA GFS and ECMWF IFS." Outside its listed regions (the Philippines is not listed), only global models are used. "the highest-resolution model takes precedence".
  - Model lengths: ECMWF IFS 15 days, NOAA GFS 16 days, DWD ICON 7.5 days.
  - Inference: for Batangas, ICON drops out after day 7.5, and only GFS covers day 16.
  - Open-Meteo states nothing about accuracy at longer lead times, in either the forecast or ensemble docs [26][27].
  - `docs/live/providers.md` already records that `precipitation_probability_max` "can be null on later days".
- **PAGASA's own horizons**: 5, 7 and 10 days for daily or local products; probabilistic beyond that [4][5][6][7].

## 3. What this means for ADYA

The window has two jobs:

- **(a) Planning.** How far ahead is worth showing.
- **(b) Offline life.** `remainingForecastDays` hides past days, and the card shows "Forecast expired" after the last one. So N fetched days last N days offline, counting the save day.

Note: on offline day k, "today" is a forecast made k days earlier. Reliability falls with offline age even when the day count looks fine (inference).

**Offline coverage.** The device syncs every 30 minutes while open. So "save day" means the last moment it was online.

- Day 0 = landfall. During = days 0–1. After = day 2 onward.
- Scenario A: last sync 2 days before landfall, around Signal 1 and the L!sto 48 h mark [1][10].
- Scenario B: last sync on landfall day.

| `forecastDays` | Last usable day (A / B) | After-phase days covered (A / B) | Planning fit | Notes |
|---|---|---|---|---|
| 7 (Open-Meteo default) | day 4 / day 6 | 3 / 5 | Matches PAGASA weekly outlook [5] | Expires inside the 3–15 day evacuation window [11] and before the 2-week leptospirosis peak [25] |
| 10 | day 7 / day 9 | 6 / 8 | Matches PAGASA TenDay and WMO medium range [6][28] | Covers short evacuations; not the 2-week peak |
| **14 (current)** | day 11 / day 13 | 10 / 12 | Days 10–13 are extended range, "usually averaged" [28] | Covers most of the 15-day evacuation range and about reaches the 2-week peak. Within IFS's 15 days [26] |
| 16 (max) | day 13 / day 15 | 12 / 14 | Days 15–16 are GFS only [26] (inference) | 2 more days, weakest data |

**Recommendation.**

1. Keep `forecastDays = 14`. Do not change the fetch.
2. Label days by lead time, counted from `issuedAt` (the retrieval time) and not from list position, so offline copies age correctly:
   - Days 0–2: no label, or "most reliable".
   - Days 3–9: "less certain, check again".
   - Days 10–13: "trend only".

   Use the same three bands in offline Scout answers. Optional: show days 10–13 as a rainy/dry trend instead of exact numbers.
3. Before / during / after should shape the labels and the Prepare steps, not the fetch length. The fetch only needs to reach the end of the after window, about 2 weeks.

If the team still changes N, these places name 14:

- `server/live/forecast.mjs` (`forecastDays`, dataset label "Open-Meteo 14-day forecast").
- `src/live/ForecastPanel.jsx` titles ("14-day forecast", "14 araw na forecast").
- `tests/live/offline.test.mjs` (asserts `forecast_days=14`).
- `docs/live/providers.md`.
- The 2026-10-27 spec.

The spec does not state why 14 was picked.

Side notes:

- `savedHours = 72` (hourly detail for 3 days) already matches WMO's short range [28] and the 3-day go bag [12][13].
- Japan's 2026 request ("ideally one week" [16]) is a possible addition to the go-bag line. That is a content decision, not part of this window.

## 4. Open questions / not confirmed

- **OCD "3 days" go bag.** Search results attribute "three days" of food and water to OCD and OCD-CALABARZON via PIA articles. Both PIA pages returned HTTP 403: https://pia.gov.ph/disaster-information-service/civil-defense-promotes-go-bag-for-emergencies/ and https://pia.gov.ph/news/luzon/calabarzon/ocd-urges-calabarzon-families-to-prepare-go-bags-conserve-water. Not confirmed.
- **DOH leptospirosis figures.** "2 to 30 days" incubation and prophylaxis timing (search snippets said 24–48 h). DOH pages returned 403 (e.g. https://doh.gov.ph/Health-Advisory/Leptospirosis). Not confirmed. The WHO fact sheet did not render, and the WHO IRIS copy returned 403. The 2–30 days figure is confirmed only via CDC [24].
- **PAGASA 120-hour (5-day) track positions.** Not confirmed. The one bulletin read stopped at 60 h because the storm was leaving [3]. Older bulletin PDFs return 404 (PAGASA reuses file names).
- **Storm surge "within 48 hours".** Repeated in news, not found in the PAGASA warning text read [9]. Not confirmed.
- **PAGASA Heavy Rainfall Warning thresholds and time windows.** The learning-tools page returned 404, and no warning was active. Not confirmed.
- **WMO flash flood definition (under 6 h).** The WMO article URL returned 404. Only the US NWS wording is confirmed [19].
- **How long landslide risk persists after rain stops.** No MGB, PHIVOLCS or PAGASA figure found. Only "after days of rain" evidence [20][21].
- **Typical power and water restoration times** after Batangas events. Not researched to a primary source.
- **NDRRMC situation-report cadence.** Not stated in NDRP v2 [11]. Not confirmed.
- **NDRP version.** Version 2 (2016 review) [11] was read. NDRP 2024 exists on ndrrmc.gov.ph but was not checked for changed timings.
- **Open-Meteo per-day model mix for the Philippines.** The day 7.5 and day 15 cut-offs are inferred from the docs [26], not tested with the API.
- **Batangas evacuee counts for Kristine.** The DROMIC annex table did not extract cleanly, so only regional totals are cited [23].

## 5. References

1. "DOST-PAGASA modifies Tropical Cyclone Wind Signal (TCWS) system", press release, 23 March 2022. PAGASA. https://bagong.pagasa.dost.gov.ph/press-release/108. Accessed 2026-11-17. Primary.
2. "TC-Threat Potential Forecast". PAGASA. https://www.pagasa.dost.gov.ph/tropical-cyclone/tc-threat-potential-forecast. Accessed 2026-11-17. Primary.
3. "Tropical Cyclone Bulletin Nr. 1, Typhoon Samuel (Cempaka)", issued 11:00 AM, 9 November 2026. PAGASA. https://pubfiles.pagasa.dost.gov.ph/tamss/weather/bulletin/TCB%231_samuel.pdf. Accessed 2026-11-17. Primary. PAGASA may overwrite this file.
4. "Weather Outlook for Selected Philippine Cities", issued 8:00 AM, 17 November 2026. PAGASA. https://www.pagasa.dost.gov.ph/weather/weather-outlook-selected-philippine-cities. Accessed 2026-11-17. Primary.
5. "Weekly Weather Outlook", issued 12:00 PM, 13 November 2026. PAGASA. https://www.pagasa.dost.gov.ph/weather/weather-outlook-weekly. Accessed 2026-11-17. Primary.
6. "TenDay: Weather Forecast". PAGASA Climate Monitoring and Prediction Section. https://pagasa.dost.gov.ph/climate/climate-prediction/10-day-climate-forecast. Accessed 2026-11-17. Primary.
7. "Sub-seasonal forecast". PAGASA. https://pagasa.dost.gov.ph/climate/climate-prediction/sub-seasonal2. Accessed 2026-11-17. Primary.
8. "Seasonal Forecast". PAGASA. https://pagasa.dost.gov.ph/climate/climate-prediction/seasonal-forecast. Accessed 2026-11-17. Primary.
9. "Storm Surge Information: Warning #12 for TC Uwan", 10 November 2025. PAGASA. https://pubfiles.pagasa.dost.gov.ph/pagasaweb/files/tamss/weather/stormsurge/02_Warning_TC_UWAN_2025111000.pdf. Accessed 2026-11-17. Primary.
10. "LGU Disaster Preparedness Manual: Checklist of Early Preparations for Mayors" (Operation L!sto, Typhoon Edition v2), c. 2014. DILG and NDRRMC, hosted by DILG Caraga. https://downloads.caraga.dilg.gov.ph/LISTO/E-arly%20Preparedness%20Nov%2028%202014.pdf. Accessed 2026-11-17. Primary.
11. "National Disaster Response Plan (NDRP) for Hydro-Meteorological Hazards, Version 2" (reviewed September 2016). NDRRMC, hosted by DSWD DReAMB. https://dreamb.dswd.gov.ph/wp-content/uploads/2017/03/NDRP-Hydro-Meteorological-Hazards.pdf. Accessed 2026-11-17. Primary.
12. "Red Cross on full alert for La Niña and upcoming typhoons", 27 September 2024. Philippine Red Cross. https://redcross.org.ph/?p=7349. Accessed 2026-11-17. Primary.
13. "International First Aid, Resuscitation, and Education Guidelines 2020". IFRC. https://www.ifrc.org/sites/default/files/2022-02/EN_GFARC_GUIDELINES_2020.pdf. Accessed 2026-11-17. Primary.
14. "Build A Kit", updated 07/01/2026. Ready.gov (FEMA). https://www.ready.gov/kit. Accessed 2026-11-17. Primary.
15. "Food and Water in an Emergency" (FEMA 477), August 2004. FEMA. https://www.fema.gov/txt/library/f&web.txt. Accessed 2026-11-17. Primary (old).
16. 「事前防災徹底のための緊急要請」 (Urgent Request for Stronger Pre-Disaster Preparedness), 2 November 2026. Japan National Disaster Management Agency (防災庁). https://www.bousai.go.jp/juyou/emergency_request.html. Accessed 2026-11-17. Primary.
17. 「できることから始めよう！防災対策 第3回」, 広報誌「ぼうさい」 No. 73, Winter 2013. Cabinet Office Japan (内閣府防災). https://www.bousai.go.jp/kohou/kouhoubousai/h25/73/bousaitaisaku.html. Accessed 2026-11-17. Primary.
18. "OCD urges CALABARZON families to prepare go bags, conserve water". Philippine Information Agency (relaying OCD CALABARZON). https://pia.gov.ph/news/luzon/calabarzon/ocd-urges-calabarzon-families-to-prepare-go-bags-conserve-water. Accessed 2026-11-17: HTTP 403, content not read. Secondary, not confirmed.
19. "Flash Flooding Definition". US National Weather Service, Mount Holly. https://www.weather.gov/phi/FlashFloodingDefinition. Accessed 2026-11-17. Primary (US definition).
20. Abancó, C., Bennett, G. L., Matthews, A. J., Matera, M. A. M., Tan, F. J. (2021). "The role of geomorphology, rainfall and soil moisture in the occurrence of landslides triggered by 2018 Typhoon Mangkhut in the Philippines". Natural Hazards and Earth System Sciences 21, 1531–1550. https://doi.org/10.5194/nhess-21-1531-2021. Accessed 2026-11-17. Primary (peer-reviewed).
21. "Rains caused Boljoon landslide; MGB-7 recommends declaration of permanent danger zone" (year not stated on page, likely 2017). MGB Region 7. https://r7.mgb.gov.ph/rains-caused-boljoon-landslide/. Accessed 2026-11-17. Primary.
22. "Laguna de Bay flooding to recede in 5 months", 10 October 2009. The Philippine Star. https://www.philstar.com/headlines/2009/10/10/512548/laguna-de-bay-flooding-recede-5-months. Accessed 2026-11-17. Secondary (quotes LLDA).
23. "DSWD DROMIC Report #43 on Severe Tropical Storm Kristine and Super Typhoon Leon as of 11 November 2024, 6PM". DSWD. https://dromic.dswd.gov.ph/wp-content/uploads/2024/11/DSWD-DROMIC-Report-43-on-Severe-Tropical-Storm-Kristine-and-Super-Typhoon-Leon-as-of-11-November-2024-6PM.pdf. Accessed 2026-11-17. Primary.
24. "About Leptospirosis", page dated 10 February 2026. US CDC. https://www.cdc.gov/leptospirosis/about/index.html. Accessed 2026-11-17. Primary.
25. Matsushita, N., et al. (2018). "The non-linear and lagged short-term relationship between rainfall and leptospirosis and the intermediate role of floods in the Philippines". PLoS Neglected Tropical Diseases 12(4): e0006331. https://doi.org/10.1371/journal.pntd.0006331. Accessed 2026-11-17. Primary (peer-reviewed).
26. "Weather Forecast API" documentation. Open-Meteo. https://open-meteo.com/en/docs. Accessed 2026-11-17. Primary.
27. "Ensemble API" documentation. Open-Meteo. https://open-meteo.com/en/docs/ensemble-api. Accessed 2026-11-17. Primary.
28. "Manual on the Global Data-processing and Forecasting System" (WMO-No. 485), Volume I, 2010 edition, Appendix I-4. WMO. https://old.wmo.int/extranet/pages/prog/www/DPFS/documents/485_Vol_I_en.pdf. Accessed 2026-11-17. Primary.
29. Buizza, R., Leutbecher, M. (2015). "The Forecast Skill Horizon", ECMWF Technical Memorandum 754. ECMWF. https://www.ecmwf.int/sites/default/files/elibrary/2015/8450-forecast-skill-horizon.pdf. Accessed 2026-11-17. Primary.
30. Haiden, T., Chevallier, M. "Forecast performance 2024", ECMWF Newsletter 182, January 2025. ECMWF. https://www.ecmwf.int/en/newsletter/182/news/forecast-performance-2024. Accessed 2026-11-17. Primary.
31. Vogel, P., Knippertz, P., Fink, A. H., Schlueter, A., Gneiting, T. (2020). "Skill of Global Raw and Postprocessed Ensemble Predictions of Rainfall in the Tropics". Weather and Forecasting 35(6), 2367–2385. https://doi.org/10.1175/WAF-D-20-0082.1 (read via KITopen: https://publikationen.bibliothek.kit.edu/1000124265). Accessed 2026-11-17. Primary (peer-reviewed).
