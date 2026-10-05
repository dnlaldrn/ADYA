# Original map review packet

Date: 2026-10-04. Status: prepared for review; no source is approved.

User preference: verify sources through public documentation and available original metadata only. Do not send publisher inquiries or contact anyone. The draft below is inactive historical material, not an authorized next action. Missing evidence remains a blocker; do not infer an approval from the decision to avoid outreach.

QGIS is a free map viewer. The review means opening the original hazard files separately from ADYA and checking that ADYA shows the same places, values and boundaries. For example, a point on a polygon edge must receive the result required by the approved rules. A blank part of a map must not automatically become “low hazard.”

You do not need to become a GIS specialist to manage the release. An independent reviewer can perform the comparison using the retained originals and public source documentation. No one has been contacted or appointed by this work; this packet does not authorize outreach.

## Files prepared on this PC

All files below remain private under `var/hazards/research/2026-10-04/`. The public community mirror was pinned to revision `3820095a7e40b6bc852390d43a8c6d368d6fe081`; acquisition times, URLs and archive hashes are in `acquisition-index.json`. `original-review-inventory.json` records every extracted member's checksum. The source archives remain unchanged in `quarantine/`.

| Layer | Original file to open in QGIS | Actual attribute observations |
| --- | --- | --- |
| Flood | `original-review/flood/Batangas_Flood_100yr.shp` | `Var`, three features, raw values 1, 2, 3 |
| Landslide | `original-review/landslide/Batangas_LandslideHazards.shp` | `LH`, three features, raw values 3, 2, 1 |
| Storm surge | `original-review/surge/Batangas_StormSurge_SSA4.shp` | `HAZ`, three features, raw values 1, 2, 3 |
| Candidate administrative boundary | `boundary-batangas-inspection.geojson` | One selected feature, `adm2_name=Batangas`, `adm2_pcode=PH04010`, `version=v03`, `valid_on=2025-02-13` |

Keep each shapefile's `.dbf`, `.prj`, `.shx` and any other sidecars together. The numbers above are observed attributes, **not approved low/medium/high labels**. All three `.prj` files declare WGS 84; that does not prove coverage or scenario meaning.

The [public verification findings](public-source-verification.md) record exact matches between these archives and public NOAH collection downloads, original readmes/license and corroborating NOAH classification code. Actual GDAL/GEOS inspection found ring self-intersections in all nine Batangas features. Review these diagnostics before using the originals for point comparisons; no repair is authorized by this packet. Corrected source files or a separately reviewed preprocessing policy are required for import.

The boundary inspection export selects the named Batangas feature from the downloaded HDX administrative level 2 member. Its original archive and catalog are retained. It is not an approved pilot boundary and must never be used as hazard coverage. Catalog dates and the feature's `valid_on` differ; retain both and resolve their meaning before approval.

## How to open the originals

In QGIS, drag the `.shp` files and boundary GeoJSON into the map window. Right-click a layer to open its attribute table. Use the raw numeric values for initial inspection; do not assign hazard meanings until the publisher evidence is reconciled. See the [official QGIS instructions](https://docs.qgis.org/3.44/en/docs/user_manual/managing_data_source/opening_data.html).

There is currently no approved ADYA release to compare against. This packet prepares original-file inspection; it does not sign off the future ADYA map.

## Questions that must be answered before approval

- NOAH assessment code and processing documentation corroborate the Batangas `LH` field despite generic text naming `HAZ`. Does the final source record retain this evidence and establish file-specific class interpretation without assuming hosted-tile equivalence?
- Which landslide subtypes are represented in this exact file? How should overlapping or absent shallow, structurally controlled, debris-flow and alluvial-fan sources be treated?
- The original distribution readme documents SSA4 as greater than 4 m peak storm tide, while the overview says 5 m. How does the selected distribution relate to the intended overview scenario/version? ADYA must not publish a guessed equivalence.
- What independent footprint establishes where each model actually evaluated hazard? Are nodata areas explicitly supplied or documented absent? A province name, polygon envelope or hazard polygon union is insufficient.
- Which original publisher version, terms, attribution and redistribution permissions should the approved record retain? The license now obtained alongside public collection products improves scope evidence; final terms/citation review is still pending.
- How will invalid original geometry be resolved with retained evidence of classification and boundary preservation? Nationwide alluvial value 4 remains undocumented, and invalid debris-flow features cannot establish absence in Batangas.
- Does the candidate administrative boundary represent the approved pilot, including islands and coastal edges? What boundary version and terms should be retained?

## Independent comparison worksheet

The separately authorized [private geometry research](geometry-research.md) retains immutable originals and explicitly non-approved evidence. Two complete single-worker packets each retain all nine features, 18 full candidates, 36 point observations and 18 raw-group intersection records. Independent verification on 2026-10-05 found all 112 deterministic artifact hashes identical and originals unchanged. Candidate polygon topology agrees and boundary differences are empty for each feature. Flood/surge intersections include positive area; landslide intersections are nonempty with zero area. Invalid originals prevent an original-interior/new-overlap baseline. Both packets remain unresolved and supply no expected classes, intersection resolution, point truth or human sign-off. Earlier failed/incomplete attempts are preserved. Phase 2 acceptance/integration requires a separate reviewed design; all worksheet cases below remain pending. No reviewer was recruited or contacted by this research.

The GIS reviewer should record their name, tools/version, the exact source/member checksums, observations and retained screenshots. For each case record longitude/latitude, original contributing attributes, expected state/class/reason for all three hazards, and how the expected result was obtained independently of ADYA.

| Required case group | Review result |
| --- | --- |
| Every documented class and landslide subtype | Pending |
| Exact administrative edge and both sides | Pending |
| Exact hazard and coverage edges and both sides | Pending |
| Holes, overlaps, multipart polygons and islands | Pending |
| Coastal surge, inland point and outside pilot | Pending |
| Nodata areas or publisher evidence of their absence | Pending |
| Original geometry versus generated map archives at reviewed zooms | Pending |

The reviewer must compare the originals with the accepted import and generated products once those exist. Source resolution assessments, display clipping and browser rendering require separate checks. A declared approval flag or a screenshot alone does not satisfy the specification.

## Inactive draft publisher inquiry

Retained for historical context; not sent and not to be sent under the user's current instructions:

> We are preparing a Batangas hazard assessment pilot and need file-specific documentation before publishing results. Our retained community-mirror archives are Batangas Flood 100yr, Batangas LandslideHazards and Batangas StormSurge SSA4. Could you confirm the authoritative publisher/version, redistribution terms and attribution, original class fields and meanings, exact scenario definitions, landslide subtype applicability/aggregation, independently documented model coverage, and nodata treatment? In particular, the Batangas landslide attributes use LH while accompanying metadata says HAZ, and SSA4 descriptions differ. We can provide the archive and member checksums for confirmation. Please also advise whether newer authoritative Batangas products should be used.
