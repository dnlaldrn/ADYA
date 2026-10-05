# Source registry

This directory intentionally contains no approved Batangas datasets. Never copy software-test records here.

Acquire file-specific original publisher metadata and reuse documents, a verified Batangas administrative boundary, original classification/scenario definitions and independent coverage/nodata evidence. Record each component using shared/hazard-contract.schema.json. Keep immutable downloaded bytes and retained documents under private var/hazards/source; record actual SHA-256, acquisition time, original publisher and mirror distributor separately.

The evidence root contains evidence.json: an array of {id,path,sha256}. Each source record references evidence IDs and a sourceFile relative to that root. The reviewer reads those documents, records approval and documented rules; the CLI verifies retained bytes and structural gates, not the truth of a human review. Unknown publisher date/version/resolution stay null with limitations. Scenario, reuse authority and coverage cannot be inferred.

Run npm run hazards:review -- --record <record.json> --evidence-root <private-source-root>. Approved records are immutable. Changes require a new datasetVersion and release. A missing source stays quarantined; no current release is fabricated.
