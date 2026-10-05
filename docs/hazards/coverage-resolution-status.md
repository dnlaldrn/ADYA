# Batangas verified coverage: source acquisition status

2026-10-05 (Asia/Taipei). Target: source-backed hazard levels in the private assessment demo. This investigation acquired an independent flood footprint, but no newly acquired source yet meets the existing evaluated-coverage requirements. The current assessment release is unchanged.

Subsequent demo amendment: the user authorized removing the coverage guard for matching source polygons in the private demo. Demo API results can now supply mapped classifications while retaining unverified coverage and an explicit `demo_source_map` basis. This changes the demo assessment policy, not the evidence status in the table below. Empty intersections remain Unknown, and public assessments still require verified coverage.

| Hazard | Concrete evidence acquired | Remaining activation dependency |
| --- | --- | --- |
| Flood | Complete official LiPAD `geonode:fhm_coverage` GeoJSON: 274 features, 138,290,110 bytes. Calumpang feature 1156/UID 80 names `Calumpang_Hazard_100yr`; its original geometry is valid and intersects the existing Batangas City example point. Lian and Rosario-Lobo originals are also valid. | Confirm that the footprint denotes evaluated model cells; obtain the matching hazard-file/version and nodata conventions, plus applicable interactive-use terms. The Calumpang name alone does not bind this polygon to the retained NOAH archive. |
| Landslide | Original MGB Dalig sheet 3228-IV-22 contour and hillshade map attachments, published December 2015; official service metadata and point query responses. | The example falls in flood-priority map areas without a landslide classification. Obtain a separate hazard-specific assessment or valid-data mask and omission semantics. Map-sheet coverage does not supply the missing landslide value. |
| Storm surge | Hosted SSA1–4 service metadata, primary NOAH methodology paper and official GeoRiskPH example report. | Obtain the exact Batangas terrestrial inundation-model domain, dry/nodata conventions and matching hazard product. Reconcile different SSA4 scenario definitions. The official example report currently supplies no surge class. |

## Flood candidate integrity

The complete, unchanged public publisher response has SHA-256 `7df6b1940e2fce645309b8e8662e179b82a4df89d2b4d16a54c9d5a8773e6095`. Retrieval used the exact GeoJSON distribution URL in the publisher's public ISO metadata; no credentials or private endpoint were used. Native GDAL/GEOS inspection verified the original geometries and the Calumpang point intersection. Pansipit and Malaking Ilog/Bolbok have self-intersections and are excluded from usable candidates; no repairs were applied.

Evidence is private under `var/hazards/coverage-resolution/flood/`, including `coverage-download-acquisition.json`, `coverage-native-inspection.json` and `proposed-coverage-record.json`. The candidate explicitly records `releaseEligible: false`, unverified evaluated-domain meaning and unknown correspondence to the retained NOAH file. Public access establishes acquisition, not the interpretation or licence of the data.

The other source investigations retain originals, retrieval records and hashes under `var/hazards/coverage-resolution/landslide/` and `var/hazards/coverage-resolution/surge/`. Each directory contains its own findings and source URLs.

## Exact next dependency

The [publisher request drafts](coverage-publisher-requests.md) identify the needed files, version bindings, interpretation and local-use terms for each hazard. They are complete but unsent. No agency or other person has been contacted.

Once source evidence supplies these dependencies, prepare a new immutable source component and candidate release, import original coverage/nodata geometries, rebuild maps from the matching hazard source and run the existing assessment, geometry and browser checks before changing the private demo pointer. Flood can be verified independently if only its dependencies are supplied; landslide and surge retain their own unknown status until supported.

No application code, source record, database or active-release pointer changed during this acquisition. Removing the unverified-coverage guard now would assign a claim that the retained sources do not yet support.
