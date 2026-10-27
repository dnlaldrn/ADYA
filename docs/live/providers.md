# Live data providers

All providers below were chosen for a free, non-commercial deployment. Before any commercial or paid deployment, each row marked "non-commercial" must be replaced or licensed.

| Feed | Provider | Endpoint | License / terms | Commercial use | Verified |
|---|---|---|---|---|---|
| Satellite basemap | EOX Sentinel-2 Cloudless 2024 | `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg` | CC BY-NC-SA 4.0; credit "Sentinel-2 cloudless 2024 by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)" | Non-commercial only | 2026-10-27: z10–z16 tiles 200, CORS `*` |
| Forecast | Open-Meteo, 14-day daily forecast | `https://api.open-meteo.com/v1/forecast` (rounded 2-decimal point, `forecast_days=14`, `timezone=Asia/Manila`) | CC BY 4.0; free API for non-commercial use | Paid plan required | 2026-10-27: 14 days returned; `precipitation_probability_max` can be null on later days; no model run time is published, so ADYA shows the retrieval time |
| Live clouds | NASA GIBS, Himawari AHI Band 13 Clean Infrared (JMA) | `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Himawari_AHI_Band13_Clean_Infrared/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png` | NASA open data, attribution requested | Allowed | 2026-10-27: Web Mercator, z0–z6, 10-minute frames with recurring gaps near 02:40 and 14:40 UTC, newest frame 25–55 min behind, CORS `*` |

Frame times come from the GIBS Domains endpoint (`.../1.0.0/<layer>/default/GoogleMapsCompatible_Level6/all/<start>--<end>.xml`), not the 5.6 MB capabilities document.

Run `npm run live:check` to re-verify both providers against the real services. Default tests never call them.
