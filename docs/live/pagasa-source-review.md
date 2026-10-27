# PAGASA warnings: source review

Status: **Approved 2026-10-28** with matching option 1 (Batangas pilot only).
Reviewed: 2026-10-28, from the live feed and three sample messages.

## Recommendation

Use PAGASA's official **CAP feed** (Common Alerting Protocol), not scraped web pages or PDF bulletins. It is the only machine-readable, openly licensed PAGASA warning source found. It is the same feed PAGASA provides to Google Public Alerts and the WMO Alert Hub.

## Source

| Item | Finding |
|---|---|
| Feed | `https://publicalert.pagasa.dost.gov.ph/feeds/` (HTTP also answers) |
| Format | Atom 1.0 index; each entry links to one CAP 1.2 XML message (`application/cap+xml`) under `/output/<type>/<uuid>.cap` |
| Size | About 19 KB index (51 entries at review time); messages 7–8 KB each |
| License | Feed `<rights>`: "Copyright, Philippine Atmospheric Geophysical and Astronomical Services Administration. Licensed under CC BY 4.0." Commercial use allowed with attribution |
| Attribution shown in ADYA | "Source: PAGASA-DOST public alerts (CAP), CC BY 4.0", linking each alert to its CAP message and to pagasa.dost.gov.ph |
| Push | Declares a WebSub hub (`alert-hub.appspot.com`). ADYA polls instead (simpler, no public callback URL needed) |
| Access | No key, no account. Server-side only; no resident location is sent to PAGASA |
| Service level | None published. Apache server; availability is not guaranteed |

## Products seen in the feed

| Type path | Event | Area encoding | Notes |
|---|---|---|---|
| `gfa` | General Flood Advisory (incl. "(Final)" and "Cancellation of GFA") | Province `<polygon>` **and** `SAME` geocode (9-digit PSGC, e.g. `082600000` Eastern Samar) | River basins named in the description. Final advisories carry `responseType` AllClear and `urgency` Past |
| `wcp` | Tropical Cyclone Warning | **Geocode only, no polygon** (e.g. `020900000` Batanes) | Parameter `Public Storm Warning Signal Level` = 1–5. One message per province and signal |
| `acp` | Tropical Cyclone Alert (cyclone inside PAR, no signal on land yet) | Polygon of the Philippine Area of Responsibility | Applies to the whole country |

**Not observed** during review: heavy rainfall warnings (yellow/orange/red), thunderstorm advisories, gale warnings, storm surge warnings. They may be published elsewhere or not as CAP. ADYA must not imply it covers them.

## CAP fields ADYA would use

`identifier`, `sent`, `status` (only `Actual`), `msgType` (`Alert`, `Update`, `Cancel`), `references` (the messages this one replaces), and from `info`: `event`, `headline`, `description`, `instruction`, `urgency`, `severity`, `certainty`, `expires`, `responseType`, `web`, the parameter `Public Storm Warning Signal Level`, and `area` (`areaDesc`, `polygon`, geocode `SAME`).

Text quirks to handle: descriptions contain `&#xD;` carriage returns and `**bold**` markdown-style markers. Text is English only; ADYA's interface labels are bilingual, but the alert text itself is shown as PAGASA wrote it.

## Update behavior and how ADYA would treat it

- **Polling:** every 5 minutes, through the existing server live cache (shared by all residents).
- **Active set:** an alert is active when `status` is Actual, `expires` is in the future, it is not a `Cancel`, and no later message `references` it. An AllClear "(Final)" message is shown as ended, not as active danger.
- **Feed window:** the index is the latest ~50 entries, not an archive (entries at review time went back 4 days). In a busy event, a still-valid alert could drop off the index. The server therefore keeps every message it has seen until that message expires. A server restart loses that memory, so in that case ADYA shows what the index still lists.
- **Freshness:** a quiet feed is normal (no new entries for days). Status is based on when ADYA last *successfully checked* the feed, not on the age of the newest alert. Checked within 15 min: ok. 15–60 min: stale. Over 1 h without a successful check: **"Warnings could not be checked"**. This is never shown as "no warnings".
- **Offline:** saved alerts show their issued time and "Saved warnings, newer ones may exist. Listen to radio/PAGASA." Past their own `expires` they read "expired".

## Matching alerts to the resident (decided: option 1)

Polygons (flood advisories, the PAR alert) can be matched with a point-in-polygon test on the ~1 km rounded point. Tropical cyclone **signals have only a province code**, so ADYA has to know the resident's province. Options:

1. **Batangas pilot only (recommended for now).** Inside the pilot, a match on Batangas' code `041000000` or on a polygon counts as "Your area". Every other active alert in the Philippines is listed under "Elsewhere in the Philippines" without claiming it does or does not apply. This matches the pilot scope and needs no new data.
2. **Province from the existing reverse geocoder (Photon).** Compare the returned province name with the CAP `areaDesc` across the whole country. No new data, but name differences (renamed provinces, spelling) could cause a missed match, and a missed signal is the worst failure for this feature.
3. **A reviewed province boundary dataset (PSGC codes).** Point-in-polygon gives an exact code match nationwide. This is the most reliable option, but it needs a source and license review like the hazard data, and adds about 1–2 MB to the offline copy.

Whatever is chosen, when nothing matches ADYA says: "No PAGASA public alert currently lists your area. Other advisories may not appear in this feed. Listen to PAGASA and local officials." It never says "no warnings" or "safe".

## Display rules

- Warnings are shown first, above the forecast, rainfall and clouds (`PRODUCT.md` order). Labels: "Official warning · PAGASA".
- Storm signals show the signal number in text ("Signal No. 2"), not by colour alone.
- Each alert shows its event, area, issued time, expiry and a link to the original CAP message.
- The header badge appears only when an active alert matches the resident's area.

## Risks

- No service level, so the feed can be down during the event it matters most for. This is mitigated by the 1-hour "could not be checked" rule and by keeping seen alerts until they expire.
- Coverage gaps (rainfall and thunderstorm advisories). These are stated plainly in the interface.
- Province polygons in flood advisories are simplified, so points near a provincial border may match the neighbouring province.
- Tests use recorded CAP samples. A live check (`npm run live:check`) confirms the feed format against the real service.

## Evidence

- Live feed fetched 2026-10-28: 51 entries (37 `gfa`, 13 `wcp`, 1 `acp`), newest 2026-10-26T05:26+08:00.
- Samples: `output/gfa/bc03a078-80b2-4f2c-9bfd-b4ea606cdcdf.cap` (final flood advisory, Eastern Visayas), `output/wcp/21b29a06-e297-47bd-a79d-20826e724a2c.cap` (Signal No. 1, Batanes), `output/acp/a431156f-570f-403a-8391-b384d23fc11c.cap` (Tropical Cyclone Alert, PAR).
- Background: PAGASA has published CAP since a 2014 partnership with Google; see the CAP workshop slides at preparecenter.org and the Sahana/PAGASA SAMBRO write-up.
