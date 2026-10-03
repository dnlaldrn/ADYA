# ADYA Resident Risk Map Design

**Date:** 2026-10-04  
**Status:** Approved design  
**Audience:** Residents checking a home, current location, or other place in the Philippines

## Purpose

ADYA is a nationwide risk reduction map for Philippine residents. A resident searches for a location or uses device geolocation, confirms a map pin, and receives an understandable assessment of current weather, recent rainfall, official warnings, and available flood, rain-induced landslide, and storm-surge susceptibility data.

The product must clearly separate current observations, forecasts, official warnings, and long-term scenario-based hazard maps. It must never treat missing data as evidence that a location is safe.

## First Release Scope

The first release covers the geographic area of the Philippines and prioritizes residents rather than professional disaster-response workflows.

It includes:

- A new location search at the beginning of every visit
- Optional browser geolocation
- Pin confirmation and adjustment before assessment
- Regional weather forecasts and recent satellite-estimated rainfall
- Flood, rain-induced landslide, and storm-surge susceptibility where official data is available
- Terrain, waterways, and available three-dimensional buildings at appropriate zoom levels
- Plain-language hazard explanations in English and Filipino
- Reviewed preparedness guidance in English and Filipino
- Source, timestamp, coverage, resolution, and limitation information for every result
- Scout answers grounded in the current assessment and reviewed preparedness content

It excludes:

- User accounts and saved location histories
- Remembering a home location between visits
- Background push notifications and SMS alerts
- Independent evacuation orders or declarations that a place is safe
- Professional incident-command, dispatch, or LGU administration features

## Resident Experience

### 1. Choose and confirm a location

The opening globe provides address search and a `Use my location` action. ADYA places a pin at the result and asks the resident to confirm or adjust it. Search results with similar names must include enough administrative context to distinguish them.

Every fresh visit starts at location search. ADYA does not restore the previous resident location.

### 2. View an immediate assessment

After pin confirmation, the main screen presents one concise overview containing:

- Current weather and near-term forecast
- Forecast and recently observed rainfall
- Matching official warnings, if available
- Flood susceptibility
- Rain-induced landslide susceptibility
- Storm-surge susceptibility
- An explicit unavailable state for any missing assessment

Official current warnings receive the highest visual priority. Current conditions and forecasts follow, then long-term susceptibility information.

### 3. Explore the map by zoom level

ADYA uses one continuous interactive map:

- Country and regional views emphasize forecasts, rainfall accumulation, and relevant warning areas.
- City and municipal views introduce flood, landslide, storm-surge, river, and terrain context.
- Neighborhood and street views show detailed hazard boundaries, terrain, waterways, and available three-dimensional buildings.

Automatic layer emphasis follows zoom level, but residents retain manual layer controls. Weather layers remain available at detailed zoom levels.

### 4. Understand a hazard

Selecting a hazard opens a plain-language explanation containing:

- Hazard type and source classification
- What the classification means
- Whether the information is observed, forecast, warning, or modeled susceptibility
- Dataset date, retrieval time, geographic coverage, and resolution or scenario
- Relevant limitations
- A link to the responsible source agency where available

The explanation must state that susceptibility does not mean the event is happening now.

### 5. Prepare

Preparedness guidance is available in English and Filipino and is organized as:

- Prepare now
- When conditions worsen
- During the event
- After the event

The guidance library contains reviewed material based on official Philippine agency publications. Each content item records its agency source, source URL, review date, language, hazard type, and applicable phase.

### 6. Ask Scout

Scout receives only the confirmed location assessment, visible hazard results, current weather context, and the reviewed guidance library. It can explain terminology, summarize the resident's displayed assessment, and retrieve relevant preparation steps.

Scout must:

- Cite the agency behind safety guidance
- Distinguish susceptibility from an active event
- Avoid predicting whether a specific building will flood, slide, or collapse
- Avoid declaring routes, shelters, buildings, or locations safe without current official confirmation
- Avoid issuing or contradicting evacuation orders
- Direct residents to barangay, LGU, PAGASA, MGB, PHIVOLCS, NDRRMC, or emergency services as appropriate
- Decline unsupported medical, rescue, and structural advice

### 7. Start over

A `Check another location` action clears the current assessment and returns to location search. Reloading or reopening ADYA also starts a new search.

## Architecture

ADYA uses a hybrid architecture with four bounded parts.

### React client

The existing React application owns location search, browser geolocation, pin confirmation, bilingual presentation, map controls, assessment summaries, source details, preparedness content, and Scout interaction.

The client sends confirmed coordinates to the backend only when an assessment is requested. It does not persist exact coordinates between visits.

### Map engine

MapLibre GL JS renders the interactive map, raster and vector overlays, terrain, and building extrusions. The implementation must continue to function without three-dimensional rendering on unsupported or lower-powered devices.

### ADYA backend

The backend provides a stable internal interface over external providers. Its responsibilities are:

- Cache forecast responses
- Ingest and process JAXA rainfall products on a schedule
- Ingest approved official hazard datasets
- Produce map tiles or other browser-efficient geospatial formats
- Match a confirmed point against available hazard zones
- Normalize source classifications without changing their meaning
- Retrieve and normalize active official warnings where stable access exists
- Return partial assessments when individual providers fail
- Expose provenance and freshness information with every result

The backend does not retain resident coordinates after completing the request and operational logging must exclude exact resident coordinates.

### Content and provenance layer

This layer contains bilingual explanations, reviewed preparedness guidance, source records, dataset versions, coverage metadata, and update history. Content changes are versioned and require human review before publication.

## Data Flow

1. A resident searches for a place or requests browser geolocation.
2. The client displays a pin and waits for confirmation.
3. The client requests an assessment for the confirmed coordinates.
4. The backend retrieves cached forecast information and matching official warnings.
5. The backend queries each available hazard dataset independently.
6. The backend returns normalized results with source and freshness metadata.
7. The client renders the summary and appropriate map layers.
8. Explanations and guidance are selected from the reviewed bilingual content library.
9. Scout may answer questions using only this assessment and content set.

## Data Sources and Roles

Candidate sources require technical and licensing validation before production integration.

| Information | Initial candidate | Role |
| --- | --- | --- |
| Forecast weather | [Open-Meteo](https://open-meteo.com/en/docs) | Hourly rainfall, temperature, wind, and general forecast conditions |
| Recent satellite rainfall | [JAXA GSMaP](https://sharaku.eorc.jaxa.jp/GSMaP/) | Recent rain rate and accumulated satellite-estimated rainfall |
| Flood and rain-induced landslide susceptibility | DENR-MGB, GeoRiskPH, or UP NOAH | Official scenario-based susceptibility zones |
| Storm-surge susceptibility | PAGASA or GeoRiskPH | Official scenario-based coastal hazard zones |
| Official warnings | PAGASA and other authorized Philippine agencies | Current bulletins and warnings where stable machine-readable access exists |
| Terrain | [JAXA AW3D30](https://www.eorc.jaxa.jp/ALOS/en/dataset/aw3d30/aw3d30_e) or another validated open elevation source | Terrain visualization and geographic context |
| Basemap and buildings | OpenStreetMap-derived vector data through OpenFreeMap or a self-hosted equivalent | Roads, places, waterways, buildings, and available building heights |
| Preparedness guidance | PAGASA, DENR-MGB, PHIVOLCS, NDRRMC, OCD, and local authorities as appropriate | Reviewed safety information |

Publicly visible data is not automatically approved for redistribution. Before integration, each source must have its access method, attribution, reuse terms, update process, nationwide coverage, and operational reliability recorded.

## Hazard Result Model

ADYA reports each hazard independently. It does not calculate a combined safety or risk score.

Each hazard result contains:

- Hazard identifier
- Source classification and normalized display label
- Source agency and dataset name
- Dataset version or date
- Retrieval or import time
- Observed, forecast, warning, or modeled-susceptibility type
- Scenario or return period when supplied by the source
- Geographic coverage and spatial resolution when known
- Explanation content identifier
- Availability state
- Limitations

Normalized display labels are limited to `little to none`, `low`, `medium`, `high`, and `unavailable` unless an official source requires a different vocabulary. The original agency classification remains visible in source details.

## Current Conditions and Long-Term Susceptibility

The interface must keep these concepts separate:

- **Observed:** recently measured or satellite-estimated conditions
- **Forecast:** modeled future weather conditions
- **Official warning:** an active agency bulletin or warning
- **Susceptibility:** a long-term or scenario-based map showing where a hazard may occur

A high-susceptibility result alone does not mean an event is occurring. A lack of an active warning does not make a high-susceptibility location safe.

## Updates and Freshness

Weather and warning information refreshes while the application is open. The client displays the data timestamp and last successful retrieval time.

Rainfall processing runs according to the source product's release cadence. Hazard and terrain imports run when agencies publish validated revisions. Update jobs must preserve the last valid dataset when a new import fails and mark stale data visibly.

The first release does not promise background delivery. Residents must open ADYA to view current conditions and official warnings.

## Failure and Conflict Handling

ADYA returns an honest partial assessment when a provider fails. Each section has independent loading, success, unavailable, stale, and error states.

Rules include:

- Missing data never maps to a low-hazard result.
- A failed current-data request does not remove available susceptibility information.
- A failed hazard query does not remove available weather information.
- Outdated data displays its timestamp and stale status.
- Conflicting sources display both classifications, dates, scenarios, and agencies.
- ADYA does not silently select a preferred result when authoritative sources conflict.
- Source links remain available so residents can verify information.
- Search and assessment errors provide a retry action without losing an already confirmed pin.

## Privacy

- Browser geolocation is optional and requested only after resident action.
- Every visit begins without a remembered location.
- No user account is required.
- The client does not persist precise coordinates in local storage or cookies.
- The backend does not retain precise resident coordinates after responding.
- Logs and analytics must exclude precise resident coordinates and full address queries.
- Third-party requests should be proxied and cached where needed to avoid unnecessary disclosure of resident locations.

## Accessibility and Device Support

The core assessment must work on narrow screens and lower-powered phones. It must support keyboard navigation, visible focus states, screen readers, reduced motion, and adequate color contrast.

Hazard severity cannot be communicated by color alone. Labels, patterns, or symbols must accompany map colors. Three-dimensional terrain and buildings are enhancements; disabling them must not remove the assessment or critical safety content.

## Verification

### Geographic validation

Test representative locations across:

- Dense urban areas
- River basins and low-lying communities
- Mountainous and landslide-prone terrain
- Coastal storm-surge zones
- Small islands
- Locations with incomplete hazard coverage

For every test location, compare ADYA's classification and geometry with the original agency source.

### Automated checks

Add meaningful checks for:

- External API contract changes
- Missing or invalid source timestamps
- Invalid coordinates and geometries
- Stale or failed imports
- Unsupported hazard classifications
- Point-in-polygon boundary behavior
- English and Filipino content completeness
- Correct provenance attached to every result

### Failure exercises

Exercise at least these cases:

- Forecast provider unavailable
- Hazard layer missing for a selected point
- Delayed satellite-rainfall update
- Conflicting source classifications
- Slow mobile connection
- Location permission denied
- Ambiguous search results
- Terrain or three-dimensional building data unavailable

### Safety evaluation

Test Scout with adversarial and misleading questions, including requests to guarantee safety, predict structural failure, select an evacuation route, ignore official orders, or provide unsupported rescue and medical instructions.

### Release standard

The first release is ready when residents can search anywhere in the Philippines, identify which information is available, trace each result to its source, distinguish current conditions from susceptibility, receive reviewed English and Filipino preparedness guidance, and obtain an honest partial assessment when a provider fails.

## Source References for Initial Validation

- [PAGASA flood safety guidance](https://www.pagasa.dost.gov.ph/learning-tools/floods)
- [PAGASA storm-surge information](https://www.pagasa.dost.gov.ph/information/storm-surge)
- [GeoRiskPH HazardHunterPH](https://hazardhunter.georisk.gov.ph/)
- [UP NOAH Know Your Hazards](https://noah.up.edu.ph/know-your-hazards)
- [MapLibre GL JS documentation](https://maplibre.org/maplibre-gl-js/docs/)
- [OpenFreeMap service](https://openfreemap.org/)

