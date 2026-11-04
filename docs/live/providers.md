# Live data providers

All providers below were chosen for a free, non-commercial deployment. Before any commercial or paid deployment, each row marked "non-commercial" must be replaced or licensed.

| Feed | Provider | Endpoint | License / terms | Commercial use | Verified |
|---|---|---|---|---|---|
| Satellite basemap | EOX Sentinel-2 Cloudless 2024 | `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg` | CC BY-NC-SA 4.0; credit "Sentinel-2 cloudless 2024 by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)" | Non-commercial only | 2026-10-27: z10–z16 tiles 200, CORS `*` |
| Forecast | Open-Meteo, 14-day daily forecast plus current conditions and hourly values | `https://api.open-meteo.com/v1/forecast` (rounded 2-decimal point, `forecast_days=14`, `timezone=Asia/Manila`) | CC BY 4.0; free API for non-commercial use | Paid plan required | 2026-10-27: 14 days returned; `precipitation_probability_max` can be null on later days; no model run time is published, so ADYA shows the retrieval time |
| Coastline outline | NASA GIBS, Coastlines_15m | `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Coastlines_15m/default/default/GoogleMapsCompatible_Level13/{z}/{y}/{x}.png` | NASA open data, attribution requested | Allowed | 2026-11-01: transparent PNG, shown above the live clouds |
| Live clouds | NASA GIBS, Himawari AHI Band 13 Clean Infrared (JMA) | `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Himawari_AHI_Band13_Clean_Infrared/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png` | NASA open data, attribution requested | Allowed | 2026-10-27: Web Mercator, z0–z6, 10-minute frames with recurring gaps near 02:40 and 14:40 UTC, newest frame 25–55 min behind, CORS `*` |
| Observed rainfall | NASA GPM IMERG Early Run, 30-minute precipitation rate (via GIBS) | Tiles `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/{time}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`; classes `https://gibs.earthdata.nasa.gov/colormaps/v1.3/GPM_Precipitation_Rate.xml` | NASA open data, attribution requested | Allowed | 2026-10-27: z0–z6 8-bit paletted PNG, 30-minute frames, newest about 5.8 h behind. Palette index equals colormap `ref`: 0 = no data, 1 = below 0.1 mm/h, 2–221 = rain-rate ranges up to 53+ mm/h. The reading at a point is that class's range, not an exact value, and needs no Earthdata account |
| Official warnings | PAGASA-DOST public alerts (CAP 1.2) | Index `https://publicalert.pagasa.dost.gov.ph/feeds/` (Atom); messages `/output/<type>/<uuid>.cap`, always fetched from that host | CC BY 4.0 | Allowed | 2026-10-28: General Flood Advisories (polygons + PSGC codes), Tropical Cyclone Warnings (PSGC code + signal level, no polygon), Tropical Cyclone Alerts (PAR polygon). See [source review](pagasa-source-review.md) |

Frame times come from the GIBS Domains endpoint (`.../1.0.0/<layer>/default/GoogleMapsCompatible_Level6/all/<start>--<end>.xml`), not the 5.6 MB capabilities document.

Run `npm run live:check` to re-verify all providers against the real services. Default tests never call them.
