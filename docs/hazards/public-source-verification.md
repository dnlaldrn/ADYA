# Public source verification findings

Date: 2026-10-04 (Asia/Taipei). Scope: public documents and original-file inspection only. No inquiries, registrations, contact forms or messages were sent. No source approval or public release was created.

## Download identity and provenance evidence

The [PhilRice landslide catalog](https://ricelytics.philrice.gov.ph/data_catalog/dataset/landslide-hazard-maps-with-lidar-and-high-resolution-imagery-project-noah) identifies DOST/UP as author, advertises ODbL and links the public landslide folder. The catalog is discoverable through indexed content, but direct requests currently returned 404; do not represent its full live metadata as retained evidence.

That [public landslide folder](https://drive.google.com/drive/folders/1jvEKC8BT8WW4jDKGWovYxn9z0L99_nWY) is accessible without an account. It is the same Landslide child listed in the [NOAH download root](https://drive.google.com/drive/folders/1ALE4-E9c-4AGjm1fqiPprWHrLUskeY9o). The root also contains Flood, Storm Surge and a license PDF. Accompanying readmes identify the DOST-Project NOAH program and implementing institutions. This strengthens the distribution/provenance chain; directory titles alone are not institutional ownership certification.

All three Batangas archives were downloaded from these public folders and match the previously retained mirror archives exactly:

| Original folder product | Observed SHA256 | Mirror match |
| --- | --- | --- |
| Flood / 100yr / Batangas.zip | `af412a6817e376c7c77c2ced24d10dce07491082fcbee7dae748d5409a0b56d7` | Exact |
| Landslide / LandslideHazards / Batangas.zip | `8051655528d4b396549bc20bce745403f8c246e1f14e256600f8c4e84e417a10` | Exact |
| Storm Surge / StormSurgeAdvisory4 / Batangas.zip | `c9a640c80d4a63d67acce611aacd6d482be387f2e01cb09b5e6c46dabc5af46f` | Exact |

The three metadata text files also match. The root license PDF matches the mirror-held PDF (`e3933744260e95d1dc150363eff208ade38ac3857f8396ac1269f30c1e78564d`). Its notice specifies ODbL, NOAH/contributor attribution, accompanying readme citations and share-alike for adaptations. Original notice context is now retained; final terms/attribution review remains required before redistribution. This is not a conclusion that arbitrary NOAH web services or other products are licensed identically.

## Classification and scenario evidence

NOAH's public frontend was retained at commit `c5ba01f495f8cf86129fa58330c40c7954c65c0a`. Its [assessment code](https://github.com/UPRI-NOAH/noah-frontend/blob/c5ba01f495f8cf86129fa58330c40c7954c65c0a/src/app/features/know-your-hazards/services/hazards.service.ts) reads `Var` for flood, `LH` for landslide and `HAZ` for surge, with 1/2/3 displayed as low/medium/high. It also handles `ALLUVIAL=3`. This corroborates the actual Batangas fields and supplies application-level mapping evidence, not proof that the downloaded files equal its hosted tiles.

The [official processing readme](https://github.com/UPRI-NOAH/hazard_post_processor/blob/47091d58f5aa5b90d4914959625d448f7242b654/README.md) independently specifies `LH` for landslide input. The generic metadata's `HAZ` field description therefore should not override the inspected Batangas attributes. File-specific subtype composition and aggregation still require evidence.

The [overview configuration](https://github.com/UPRI-NOAH/noah-frontend/blob/c5ba01f495f8cf86129fa58330c40c7954c65c0a/src/app/features/know-your-hazards/services/kyh.service.ts) selects the 100-year flood family plus a separate flood nodata layer, two landslide layer families, and SSA4. It does not supply downloadable nodata/coverage geometry or establish archive/tileset version equivalence. ADYA must not copy its missing-result fallback as a coverage rule.

The [flood readme](https://drive.google.com/file/d/1Z6gT7FDUCMps-qHT5Jiy7nwCdaH0rhwR/view) specifically describes 100-year rainfall inputs and flood hazard using both depth and velocity. Do not reduce its classes to guessed depth-only cutoffs or treat input elevation resolution as guaranteed hazard output resolution.

The [storm-surge readme](https://drive.google.com/file/d/1_OsJmdq3o3yV51yjz_4mNUY5swbNsmXL/view) explicitly describes SSA4 as peak storm tide greater than 4 m for this distribution, consistent with its accompanying metadata and Studio description. This is source-document evidence, not an enabled ADYA scenario. The overview [template](https://github.com/UPRI-NOAH/noah-frontend/blob/c5ba01f495f8cf86129fa58330c40c7954c65c0a/src/app/features/know-your-hazards/pages/base/base.component.html) says 5 m, and the mirror README also differs. Record the selected distribution's documented meaning while leaving intended-overview equivalence unresolved; no numeric interpretation was published.

The [landslide readme](https://drive.google.com/file/d/12ptQcluaRYK7qkF6JCjnNZAl3tI6WoQg/view) distinguishes shallow/structurally controlled landslide research from debris flow in alluvial fans and lists citations. It does not establish a per-point evaluated footprint or a complete Batangas subtype applicability matrix.

## Original geometry inspection

Actual GDAL 3.9.2/GEOS inspection of the unchanged Batangas archive geometry reported ring self-intersections in **9 of 9 features**: three flood, three landslide and three surge features. Their attributes remain `Var=1/2/3`, `LH=3/2/1`, and `HAZ=1/2/3` respectively.

The subsequently authorized [private geometry experiment](geometry-research.md) adds a separate offline candidate/comparison command. After initial concurrent attempts failed with GDAL `bad allocation`, two separate single-worker runs completed all nine features and both explicit methods. Independent verification on 2026-10-05 found identical hashes for all 112 deterministic artifacts and unchanged original archives. An intervening incomplete attempt is preserved separately. Candidate polygon topology agrees for every feature, with no added/missing boundary linework or collapsed components. Distinct raw attribute groups still have nonempty intersections: flood and surge include positive-area intersections; landslide intersections have zero area. All originals are invalid, so these findings supply no trusted original-interior or new-overlap baseline. Both packets remain unresolved/not-approved. Reproducible comparisons do not establish source correctness or accepted repair. The original inspection and all source/coverage/scenario gates remain in force; no inquiry or recruitment occurred.

The exact feature IDs and original-coordinate diagnostics are retained privately in `batangas-original-geometry-inspection.json`. No geometry was repaired, clipped, simplified or substituted. These are actual source inspections, not synthetic test results. They establish an additional import blocker under the approved invalid-geometry quarantine rule; they do not establish independent GIS sign-off or assessment correctness.

The public Landslide directory also supplies nationwide `Philippines_AlluvialFan.zip` and `Philippines_DebrisFlow.zip`. Inspection found one alluvial-fan feature with `ALLUVIAL=4`, and six debris-flow features with `ALLUVIAL=3`. The fan feature and five debris-flow features are invalid. The one valid debris-flow feature does not intersect the candidate Batangas boundary. Invalid features were not used for intersection conclusions. This does **not** prove absence of Batangas debris flow or model coverage. Value 4 has no established ADYA display mapping and must not be silently converted to high or low hazard.

## Remaining release blockers

- Corrected authoritative geometry, or a separately designed/reviewed preprocessing policy with retained originals and demonstrated classification/boundary preservation. The current approved importer quarantines invalid geometry; no automatic repair was authorized or implemented.
- Independently documented evaluated coverage and nodata conventions/geometry for each source. Neither filename, colored-zone union nor nationwide narrative is sufficient. No usable independent footprint was established in this research pass.
- Batangas landslide subtype applicability and documented interpretation of alluvial value 4; invalid nationwide geometry prevents concluding absence from the partial inspection.
- Reconciliation of the selected surge distribution with the intended overview scenario/version, without claiming website equivalence from a shared identifier.
- Final provenance/terms/attribution/source record review, administrative boundary approval and independent original-file GIS cases.

## Retained evidence

Private originals, pinned GitHub files, folder snapshots, acquisition URLs/times/hashes, readme text and rendered pages, raw subtype attributes and geometry diagnostics are under `var/hazards/research/2026-10-04/public-verification/`. Acquisition indexes record unsuccessful responses as well as successful downloads. The initial debris-flow download exceeded a conservative inspection limit; a subsequent complete 210,937,376-byte archive was retained and hashed separately. A failed partial download is not source evidence.

The old PhilRice direct routes and LiPAD layer page did not provide live file-specific metadata through the tested access paths. COARE's public catalog was inspected through its frontend and public search; no additional applicable coverage evidence was established. No login, copied credentials, API write or contact request was used.
