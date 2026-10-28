import { validateSourceRecord } from "../../shared/hazard-contract.mjs";

const layerFamilies = {
  "flood-5yr": "ph_fh_5yr",
  "flood-25yr": "ph_fh_25yr",
  "flood-100yr": "ph_fh_100yr",
  landslide: "ph_lh",
  ssa1: "ph_ssh_ssa1",
  ssa2: "ph_ssh_ssa2",
  ssa3: "ph_ssh_ssa3",
  ssa4: "ph_ssh_ssa4",
};
// Undefined for scenario ids outside the NOAH set, which keep the legacy 100-yr / SSA4 rule.
export function layerFamilyFor(hazardId, scenarioId) {
  const family = layerFamilies[scenarioId];
  return family && scenarioId.startsWith(hazardId === "surge" ? "ssa" : hazardId)
    ? family
    : undefined;
}

export function reviewSource(record, evidence) {
  const blockers = [];
  try {
    validateSourceRecord(record);
  } catch (error) {
    return { approved: false, blockers: [error.message] };
  }
  const verified = new Set(
    evidence
      .filter((item) => item.verified && /^[a-f0-9]{64}$/.test(item.sha256))
      .map((item) => item.id),
  );
  function requireRefs(refs, label) {
    if (!refs?.length || refs.some((ref) => !verified.has(ref)))
      blockers.push(`${label}: retained verified evidence required`);
  }
  requireRefs(record.metadataDocuments, "metadata/license documents");
  requireRefs(record.evidenceRefs, "source provenance");
  requireRefs(record.reuseTerms.evidenceRefs, "reuse permission");
  if (record.usage !== "demo")
    requireRefs(record.applicability.evidenceRefs, "subtype applicability");
  if (record.kind === "hazard") {
    if (!record.scenario?.meaning) blockers.push("scenario meaning required");
    else requireRefs([record.scenario.evidenceRef], "scenario");
    requireRefs(record.comparisonEvidence, "NOAH family comparison");
    if (!record.layerFamily) blockers.push("NOAH layer family required");
    const family = layerFamilyFor(record.hazardId, record.scenario?.id);
    if (family && record.hazardId !== "landslide" && record.layerFamily !== family)
      blockers.push("layer family must match scenario");
    if (!family && record.hazardId === "flood" && record.layerFamily !== "ph_fh_100yr")
      blockers.push("flood must align with ph_fh_100yr");
    if (!family && record.hazardId === "surge" && record.layerFamily !== "ph_ssh_ssa4")
      blockers.push("storm surge must align with ph_ssh_ssa4");
    if (!record.coverage && record.usage !== "demo")
      blockers.push("independent coverage evidence required");
    if (record.coverage) requireRefs(record.coverage.evidenceRefs, "coverage");
    if (record.nodata) requireRefs(record.nodata.evidenceRefs, "nodata");
    if (!record.nodataConventions) blockers.push("nodata convention required");
    if (record.applicability.status !== "verified" && record.usage !== "demo")
      blockers.push("included subtype applicability unverified");
    if (!record.classMapping.length)
      blockers.push("documented class mapping required");
    const values = new Set();
    for (const mapping of record.classMapping) {
      requireRefs(mapping.evidenceRefs, "class mapping");
      const key = JSON.stringify(Object.entries(mapping.values).sort());
      if (values.has(key)) blockers.push("duplicate original class mapping");
      values.add(key);
    }
    const classes = new Set(
      record.classMapping.map((mapping) => mapping.displayClass),
    );
    for (let index = 0; index < record.classMapping.length; index++)
      for (const other of record.classMapping.slice(index + 1)) {
        const mapping = record.classMapping[index];
        const overlap = Object.entries(mapping.values).every(
          ([field, value]) =>
            !Object.hasOwn(other.values, field) ||
            Object.is(other.values[field], value),
        );
        if (overlap && mapping.displayClass !== other.displayClass)
          blockers.push("Conflicting overlapping original class predicates");
        if (
          mapping.displayClass === other.displayClass &&
          (mapping.paletteKey !== other.paletteKey ||
            mapping.order !== other.order)
        )
          blockers.push(
            "Display class requires consistent documented palette and order",
          );
      }
    for (const rule of Object.values(record.rules))
      if (rule) requireRefs(rule.evidenceRefs, "classification rule");
    if (
      record.rules.overlapResolution?.priority.some(
        (label) => !classes.has(label),
      )
    )
      blockers.push("overlap rule uses undocumented class");
  }
  return { approved: blockers.length === 0, blockers };
}
