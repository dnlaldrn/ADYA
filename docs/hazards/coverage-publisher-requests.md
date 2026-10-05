# Batangas coverage data requests

Prepared 2026-10-05 (Asia/Taipei). These are unsent drafts for obtaining the precise inputs needed to complete coverage verification. No publisher has been contacted. The intended application is ADYA's private, localhost-only Batangas demonstration; public publication is outside this request.

## Flood: LiPAD/Phil-LiDAR data custodian

Routing: the public ISO metadata for `geonode:fhm_coverage` lists a point of contact. Confirm that the listed contact is current through the publisher before sending; do not guess a recipient or treat a metadata contact as an authorized rights representative.

Subject: Calumpang 100-year flood coverage, nodata and permitted local demo use

Hello,

We are preparing a private local demonstration that displays source-based flood susceptibility at selected points in Batangas. We found your Flood Hazard Map Coverage dataset (`geonode:fhm_coverage`, UUID `b1e9ae3a-8193-11e7-9e53-02d36c200355`). Its public point query identifies feature `fhm_coverage.1156`, UID 80, `FHM_SHP=Calumpang_Hazard_100yr`, `RBFP=Calumpang`, resolution 10 m, processor Phil-LiDAR 1 and SUC MIT.

Could you provide or confirm:

1. The original evaluated computational-domain/valid-data polygon or FLO-2D grid for that exact 100-year product, with CRS, assessment vintage and source file identity. Please distinguish the FLO-2D computational area from the HEC-HMS catchment.
2. The accompanying 100-year classified hazard file and any nodata/unmodelled mask, including the interpretation of dry cells and points with no classified polygon.
3. Whether this product corresponds to the NOAH Flood/100yr/Batangas distribution archived as Batangas.zip, SHA-256 `af412a6817e376c7c77c2ced24d10dce07491082fcbee7dae748d5409a0b56d7`. If it does not, we will keep the products separate and use the matching hazard file you identify.
4. The applicable terms and attribution for storing the coverage/hazard data privately and using it in a local interactive browser demonstration and point queries. The LiPAD page's website-display clause describes static JPEGs; please clarify whether the proposed local interactive use is permitted, or identify a suitable openly licensed product.

We will keep missing data unknown and will not infer a low classification from polygon absence. We are requesting source data and interpretation, not an independent GIS certification or approval for a public launch.

Thank you.

## Landslide: DENR-MGB

Routing lead: `central@mgb.gov.ph`, identified in the official GeoRiskPH report for geohazard data/certification requests. The data custodian is MGB Regional Office IV-A/Lands Geological Survey Division. Confirm routing for a data request before sending.

Subject: Batangas rain-induced landslide evaluated area and flood-priority omissions

Hello,

We are preparing a private local Batangas hazard demonstration using official source data. We found the MGB Detailed Rain-induced Landslide Susceptibility service (item `e3f77c6d744e41c5befae841c43e7116`) and its public map counterpart (item `b475b63d63c24e6b80971369fdd07c5a`).

At the predetermined demonstration point 121.0583 E, 13.7565 N, these services return no landslide feature. The point lies on Dalig sheet `3228-IV-22`, MGB inventory OBJECTID 3700. The original composite map, published December 2015, shows flood-priority areas; it does not give a landslide classification beneath those colors.

Could you provide or identify:

1. A hazard-specific rain-induced landslide evaluated-area/valid-data footprint or separate landslide source package for Batangas, starting with the Dalig sheet, with CRS and assessment/version identifiers.
2. The meaning of an empty landslide result in flood-priority areas, including whether it is an omitted assessment, nodata or an explicitly assessed class. If a separate point assessment exists for the public example coordinate, please identify it.
3. The treatment and applicability of the service's `DF` debris-flow path/possible accumulation zone class, separately from the four susceptibility levels.
4. Source attribution and terms permitting private local interactive display, point queries and any derived map geometry. The downloaded original map is marked All Rights Reserved.

We will preserve the original values and will not classify omitted areas as low susceptibility. We do not request independent GIS sign-off or permission for public publication.

Thank you.

## Storm surge: PAGASA/NOAH model custodian

Routing lead: `piias@pagasa.dost.gov.ph`, identified in the official GeoRiskPH storm-surge report. Ask the publisher to route the data request to the storm-surge/NOAH model custodian; this is not a request for an official site certification.

Subject: Batangas SSA4 evaluated model cells, nodata and scenario identity

Hello,

We are preparing a private local Batangas hazard demonstration. We retained the NOAH Storm Surge/StormSurgeAdvisory4/Batangas.zip distribution, SHA-256 `c9a640c80d4a63d67acce611aacd6d482be387f2e01cb09b5e6c46dabc5af46f`. Its readme describes SSA4 as greater than 4 m peak storm tide using 721 tropical cyclones from 1951–2013 and a NAMRIA 1:20,000 terrain source. Other hosted descriptions use a different SSA4 meaning and elevation source, so we have not assumed equivalence.

Could you provide or identify:

1. The original Batangas FLO-2D evaluated cells/computational-domain polygons or certified evaluation mask for the selected product, with CRS and resolution. Nationwide coastal station calculations should be distinguished from terrestrial inundation-model coverage.
2. Dry/evaluated versus nodata/unmodelled cells and their exact value conventions, plus the meaning of no classified polygon intersection and any omitted depth thresholds.
3. The matching hazard geometry and scenario/time-series/version definition, including the selected SSA4 storm-tide threshold. A newer replacement product is acceptable if its coverage and semantics are documented separately.
4. The applicable local derivative-use terms, source attribution and exact file/version linkage for all supplied artifacts.

The current GeoRiskPH report for our public Batangas City example says storm-surge data are being updated. We will keep that result unknown until an explicit source-backed assessment is available. We are not requesting reviewer recruitment, independent GIS sign-off or public launch approval.

Thank you.
