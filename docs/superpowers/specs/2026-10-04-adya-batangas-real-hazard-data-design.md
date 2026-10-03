# ADYA Batangas Real Hazard Data Design

**Date:** 2026-10-04 (Asia/Taipei)  
**Status:** Draft for written-spec review; conversational design approved  
**Audience:** Residents assessing a selected location in Batangas province

## Intent and agreed scope

Replace demonstration hazard results and invented hazard geometry with verified NOAH-origin flood, landslide, and storm-surge datasets for Batangas province. All three hazard integrations belong to the first pilot release. A successful release gives the resident an independent, traceable result for each hazard and a map depicting the corresponding source dataset and scenario.

The user explicitly chose:

- Batangas province as the pilot, rather than Metro Manila or Batangas City alone.
- Flood, landslide, and storm surge together, rather than a flood-only release.
- ADYA's existing interface and hazard palette. The NOAH image illustrates assessment behavior, not a requested visual redesign.
- The original location search, globe zoom, and cloud transition, with direct entry to assessment and no separate location-confirmation step.
- Automatic building detail as the user zooms, top-down by default with manual tilt.
- The existing animated Scout character and collapsible assessment panel with its attached arrow and smooth motion.

This spec narrows the initial data release from the nationwide ambition in `2026-10-04-adya-resident-risk-map-design.md`. The user's direct-entry preference supersedes that document's mandatory pin-confirmation steps. Other source, accessibility, privacy, and uncertainty requirements remain applicable. The resident UI design continues to govern presentation where it does not conflict with these explicit follow-ups.

No application implementation is authorized by this draft alone. Written-spec review and an implementation plan follow the brainstorming workflow.

## Included and deferred work

Included: source verification, versioned ingestion, Batangas eligibility, geographic coverage checks, hazard map delivery, server-side point assessment, provenance, independent failure states, replacement of production fixtures, and grounding the existing Scout explanation behavior in actual results.

Deferred: live weather, satellite rainfall, official warning feeds, additional provinces, new terrain datasets, accounts, saved locations, alerts, building vulnerability prediction, custom hazard modeling, scenario comparison controls, and a new generative Scout service. These remain separate integrations from the broader resident architecture.

The existing weather, warning, forecast, and satellite-rainfall sections stay in their current positions. Until connected to verified providers, they say Unavailable and identify the missing integration. They must not retain demonstration readings on the real-data route. Unavailable warnings must never be phrased as no active warnings.

The pilot does not include volcanic or earthquake assessment. Its all-three-hazards scope refers specifically to flood, landslide, and storm surge; the UI must not imply comprehensive coverage of every hazard affecting Batangas.

## Source selection and evidence

ADYA will import verified source datasets and host its own versioned products. It will not depend on copied website credentials or assume permission to reuse NOAH's hosted Mapbox services.

NOAH's public frontend establishes the layer families used by its overview:

| Hazard | Source-selection target | Required interpretation |
| --- | --- | --- |
| Flood | Batangas 100-year rainfall-return flood dataset corresponding to the overview's `ph_fh_100yr` family | Modeled scenario; not a current flood observation |
| Landslide | Batangas shallow/structurally controlled landslide and applicable debris-flow/alluvial-fan layers corresponding to the overview's landslide families | Preserve documented subtypes and original classification attributes |
| Storm surge | Batangas dataset corresponding to the overview's `ph_ssh_ssa4` family | Preserve the exact scenario definition supplied with the verified source; an advisory identifier is not an active warning |

The storm-surge layer identifier alone does not establish a height definition. Do not publish a guessed conversion from SSA identifiers to meters. Conflicting descriptions in websites, mirrors, or metadata require reconciliation before enabling that dataset.

Research identified Batangas archive entries for flood/100yr, landslide hazards, and storm-surge advisory 4 in a community mirror. This is discovery evidence only: archive presence does not prove full coverage, valid geometry, reuse permission, currentness, or equivalence to NOAH's production tiles. No Batangas debris-flow coverage has been established by that listing.

For each hazard, release requires a source record containing:

- Original publisher and download/service reference; distinguish publisher from mirror distributor.
- Source filename, downloaded-file checksum, acquisition date, and retained source metadata/license documents.
- Dataset date/version when supplied; otherwise explicitly unknown.
- Exact scenario identifier and documented meaning.
- Original classification fields, allowed values, and documented display mapping.
- Coordinate reference system, available spatial resolution, nodata conventions, and coverage evidence.
- Applicable reuse terms and required attribution recorded before redistribution.
- Comparison evidence linking the acquired files to the intended NOAH layer family.

Prefer original publisher distributions. A mirror may supply bytes only when provenance and applicable reuse terms can be verified. General LiPAD access instructions do not authorize every individual dataset; metadata and terms for the actual selected files govern their use.

If a source cannot pass these checks, the import stays quarantined and that hazard's release requirement is unsatisfied. Do not substitute another scenario silently or represent the pilot as complete.

## Architecture and ownership

Five focused units implement the integration:

1. **Source registry:** records approved datasets, scenario meanings, original classification mappings, attribution, coverage evidence, and immutable versions.
2. **Offline importer:** verifies checksums, reads source geometry and attributes, validates/reprojects geometry, and produces a candidate release. It has no resident-location input.
3. **Geospatial assessment service:** evaluates a submitted point against the pilot boundary, coverage/nodata geometry, and authoritative hazard geometry. It returns an independent result per hazard.
4. **Versioned map products:** browser-efficient vector tiles derived from the same accepted import. Tile products may simplify geometry for display; source-resolution assessment geometry remains separate.
5. **Existing React client:** fetches results, displays layers and source details, preserves current interactions, and supplies validated context to Scout.

Use a spatially indexed backend store for assessment and immutable tile artifacts for display. The implementation plan will select the concrete store, importer tooling, tile packaging, and deployment arrangement against the available runtime. The interface and correctness requirements below apply regardless of that selection; the React client must not depend on a particular database vendor.

Data flows from source registry to importer, then into both assessment geometry and map products. The service publishes a release manifest only after both outputs pass validation. A partial or failed import never replaces a valid published release.

## Release manifest and API contracts

The internal service exposes:

- `GET /api/hazard-releases/current`: returns the published release identifier, pilot eligibility boundary reference, per-hazard dataset/scenario identifiers, tile references, attribution, and source records.
- `POST /api/assessments`: accepts `{ latitude, longitude, releaseId }` and returns all three hazard results for that exact release. Coordinates belong in the request body, not URL query parameters.
- Immutable map-product URLs containing the release and dataset identifiers.

Validate finite coordinates and geographic ranges. An invalid coordinate request is an input error, not an assessment. An unknown/unavailable release returns an explicit retryable release error; the service must not silently query a different release.

Each response contains the request's assessed point and release identifier. Each hazard result contains:

| Field | Meaning |
| --- | --- |
| `hazardId` | Flood, landslide, or storm surge |
| `state` | Available, unavailable, or error; loading is a client state |
| `reason` | Machine-readable coverage, source, ambiguity, or failure reason when applicable |
| `classification` | Documented display class, or null when no supported class can be established |
| `sourceClassifications` | Original values, contributing features, and applicable subtypes |
| `datasetId` / `datasetVersion` | Immutable source identity; unknown publisher version remains explicit |
| `scenario` | Verified identifier and plain-language meaning |
| `informationType` | Modeled susceptibility |
| `coverageStatus` | Supported at point, explicit nodata, unverified at point, or outside pilot |
| `source` | Publisher, original reference, distributor if used, and attribution |
| `datasetDate` / `importedAt` / `assessedAt` | Separate source, import, and query times; never substitute one for another |
| `resolution` / `limitations` | Source-supported detail and its interpretation limits |

All three results appear even when one fails. One hazard's query failure does not discard the others. Unexpected classification values produce an unsupported-data state and an operator diagnostic, not a guessed label.

## Assessment rules

1. **Pilot eligibility:** use a verified Batangas administrative boundary with provenance. A bounding rectangle or matching place-name text is insufficient. Outside the pilot, return Outside pilot coverage for all three hazards without querying unrelated datasets.
2. **Coverage is independent of colored zones:** a province-wide filename, feature envelope, coastal distance, or absence of polygons is not proof of assessed coverage.
3. **Classified intersection:** evaluate original accepted geometry with boundary-inclusive intersection behavior. Preserve original attributes and contributing hazard subtypes.
4. **Explicit nodata:** return Unavailable with a nodata reason. If nodata and classified geometry overlap, apply a documented source rule; without one, report the ambiguity instead of suppressing it.
5. **No intersection:** return little to none only where documented coverage and source semantics establish that interpretation. Otherwise return Unavailable, with the known limitation.
6. **Multiple classes/boundaries:** use a documented source aggregation rule when available. Without a verified rule, retain the candidate classes, return an unavailable/ambiguous result, and explain that the classification could not be resolved. Do not average or silently select a class.
7. **Subtype integrity:** a merged NOAH landslide result uses the title Landslide susceptibility. Use Rain-induced landslide only for a verified dataset/subtype supporting that description. This is a factual label correction, not a visual redesign.
8. **Point scope:** the result applies to the selected coordinates. It is not a whole-building, barangay, evacuation-route, or structural-safety assessment.

Changing zoom or camera pitch never changes the assessed point, scenario, or classification. Map clicks inspect features and do not silently reassess another location. The resident can start a new assessment through the existing location-search flow.

## Resident experience and existing-code boundaries

The globe entry continues to accept location search or optional device geolocation. A successful location selection starts the existing zoom/cloud transition and proceeds directly to the assessment; reduced-motion behavior remains supported. The client starts its assessment request without an extra confirmation screen and may fetch during the transition.

`ResidentAssessment` owns the request/release state and passes the same release context to `ResidentMap` and `AssessmentPanel`. `assessment.js` retains generic map behavior and bilingual presentation helpers, while demonstration records move behind an explicit development-only demo mode. `demoGeometry.js` never supplies geometry to the real-data route.

`ResidentMap` replaces sample hazard sources with versioned map products. It preserves current palette, layer controls, top-down camera, manual tilt, zoom-triggered buildings, and automatic/manual layer behavior. One susceptibility fill is visible at a time; all three sidebar results remain available independently. Regional automatic mode must not display invented weather layers when those integrations are unavailable.

`AssessmentPanel` replaces fixture results with the API response, retains existing layout, and adds factual source/scenario/availability text within existing result and detail surfaces. Labels and legends preserve severity ordering without relying on color alone. Map extent may include surrounding places, but displayed ADYA pilot hazard products remain restricted to verified Batangas coverage.

The selected pin remains visible and distinguishes the assessed point from surrounding map zones. A point classification can differ from nearby zones without being a contradiction. Clicking an unclassified area must not describe it as safe.

The assessment panel remains mounted when collapsed, preserving location, layer selection, view, and Scout context. Existing map resize handling and panel animation remain intact.

For production routes, remove sample warning readings, rainfall values, hazard labels, sample boundaries, and the global demonstration banner. Show per-section unavailable explanations for disconnected providers and a concise Batangas pilot-coverage notice. Preserve attribution and honest source limitations. Development previews may retain explicitly labeled fixtures through a separate build/runtime configuration unavailable in production; `?demo` alone must not enable production fixtures.

## Scout and preparedness

The existing Scout character remains animated with its reduced-motion fallback. Its explanation function receives the current validated assessment, not module-level demonstration records.

Supported responses explain the actual displayed classification, scenario, source, and missing information. They link back to the corresponding result/source details. If assessment context is loading, missing, ambiguous, or failed, Scout describes that state without guessing a hazard level.

This pilot does not add a generative model or automatically publish new safety guidance. Existing refusals of safety guarantees, structural predictions, and unsupported evacuation advice remain. Preparedness material remains explicitly unavailable until source-reviewed content exists. The pilot must not imply that an unavailable warning feed or susceptibility result establishes safety.

## Failure, concurrency, and updates

- Pin a client assessment session to one release. A later server release does not mix new tiles with old results. An explicit refresh can load the new manifest and reassess together.
- Abort requests on reset/location change and reject late responses whose request identity no longer matches the selected location.
- Each hazard has its own result/failure state. Retry retains the selected point and release context.
- A basemap or tile-delivery outage leaves available text assessment usable. Do not calculate point classifications from rendered features or visible pixels.
- If hazard tiles fail, show a layer error rather than an empty map implying no zones. If assessment fails, map visibility does not stand in for a point result.
- A failed new import preserves the last accepted release and records the failure for operators. Display source age and any recorded update warning; do not invent a universal expiry interval for historical scenario maps.
- Logs exclude precise coordinates, addresses, and request bodies. The service processes coordinates transiently and does not persist resident location history. Existing public geocoding remains a separate prototype dependency requiring production access/privacy validation.

## Verification and release criteria

The pilot ships only after all three hazard pipelines have passed source validation, ingestion, map delivery, and assessment checks. This does not promise a classification at every point in the province: verified partial coverage remains an explicit result.

Maintain a versioned validation set with source geometry/attribute expectations and provenance. It includes:

- Interior points for every class actually present in each accepted Batangas dataset.
- Exact boundaries, points on either side, overlaps, polygon holes, and multipart geometry.
- Explicit nodata and points lacking coverage evidence.
- Coastal and inland locations; inland location alone is not evidence of no storm-surge hazard.
- Locations outside Batangas and geographic-boundary cases.
- Landslide subtypes and ambiguous/unrecognized classification fields.

Compare expected results against original files in an independent GIS inspection. Compare against NOAH's website only when dataset version and scenario alignment are established; unexplained mismatches prevent claiming equivalence.

Automated checks cover coordinate order/ranges, geometry validity, classification mappings, coverage logic, release consistency, source metadata, independent failures, late-response rejection, import rollback, and no production fixture fallback. Browser checks cover the original landing transition, all three real result rows, layer switching, legends and source details, reset, map outage, Scout context, keyboard access, narrow screens, panel motion, and reduced motion.

Inspect screenshots at representative Batangas locations to verify that geometry and labels remain readable in the current palette. The reference image does not set a pixel-matching requirement.

Acceptance requires a documented source/coverage report for all three hazards, a passing validation set, consistent versioned map and assessment products, honest unavailable/error states, and preservation of the agreed resident interactions. If any dataset fails source validation, report the precise blocker and retain the pilot's incomplete status rather than quietly reducing its scope.

## Research references

- [UP NOAH overview](https://noah.up.edu.ph/know-your-hazards): scenario-based point assessment and its limitations.
- [NOAH assessment configuration](https://github.com/UPRI-NOAH/noah-frontend/blob/main/src/app/features/know-your-hazards/services/kyh.service.ts): overview layer-family selection.
- [NOAH coordinate-query implementation](https://github.com/UPRI-NOAH/noah-frontend/blob/main/src/app/features/know-your-hazards/services/hazards.service.ts): source attribute handling; ADYA's missing-data behavior follows this spec rather than copying fallback classifications.
- [NOAH map implementation](https://github.com/UPRI-NOAH/noah-frontend/blob/main/src/app/features/know-your-hazards/components/map-kyh/map-kyh.component.ts): separation of map layers and point context.
- [NOAH data processing tools](https://github.com/UPRI-NOAH/mapbox-processor): source-to-map processing approach.
- [LiPAD access guide](https://lipad-fmc.dream.upd.edu.ph/help/): download workflow; actual dataset terms require separate inspection.
- [Nasugbu 100-year flood layer](https://lipad-fmc.dream.upd.edu.ph/layers/geonode%3Aph041019000_fh100yr_10m): an example of published Batangas flood metadata, not proof of equivalence to the selected NOAH province dataset.
- [PhilRice RDAC NOAH dataset catalog](https://ricelytics.philrice.gov.ph/data_catalog/dataset/?_organization_limit=0&license_id=odc-odbl): a government discovery catalog for flood, landslide, and storm-surge products.
- [Community NOAH archive mirror](https://huggingface.co/datasets/bettergovph/project-noah-hazard-maps): candidate file discovery only; not an original publisher certification.
