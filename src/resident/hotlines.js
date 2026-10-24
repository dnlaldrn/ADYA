function normalizePlace(value) {
  return typeof value === "string"
    ? value
        .toLowerCase()
        .replace(/\bsta\.?\s/g, "santa ")
        .replace(/\bsto\.?\s/g, "santo ")
        .replace(/\b(city of|municipality of|province of|city|province)\b/g, "")
        .replace(/[^a-z]/g, "")
    : "";
}

export function resolveHotlineArea(fields, municipalities) {
  const philippines =
    typeof fields?.countrycode === "string" &&
    fields.countrycode.toUpperCase() === "PH";
  const batangas =
    philippines &&
    [fields.state, fields.county].some(
      (value) => normalizePlace(value) === "batangas",
    );
  const isTownOrCity =
    fields?.osm_key === "place" && ["town", "city"].includes(fields.osm_value);
  const municipalityNames = [
    fields?.city,
    ...(isTownOrCity ? [fields.name] : []),
  ];
  const municipality = batangas
    ? municipalityNames
        .map((name) =>
          municipalities.find(
            (item) => normalizePlace(item.name) === normalizePlace(name),
          ),
        )
        .find(Boolean)
    : null;
  return { philippines, batangas, municipalityId: municipality?.id ?? null };
}

export function selectHotlines(directory, area, query = "") {
  const rank = (hotline) =>
    hotline.scope === "national"
      ? 3
      : hotline.scope === "province"
        ? 2
        : hotline.municipalityId === area.municipalityId
          ? 0
          : 1;
  const search = query.trim().toLowerCase();
  const digits = search.replace(/\D/g, "");
  return directory.hotlines
    .filter((hotline) => {
      if (!area.philippines) return false;
      if (
        hotline.scope !== "national" &&
        (!area.batangas ||
          (hotline.scope === "municipality" &&
            hotline.municipalityId !== area.municipalityId &&
            !hotline.listedForMunicipalityIds?.includes(area.municipalityId)))
      )
        return false;
      const municipality =
        directory.municipalities.find(
          (item) => item.id === hotline.municipalityId,
        )?.name ?? "";
      const text =
        `${hotline.name} ${hotline.agency} ${municipality}`.toLowerCase();
      const phoneQuery = digits && /^[\d\s+().-]+$/.test(search);
      return (
        !search ||
        text.includes(search) ||
        (phoneQuery &&
          hotline.phones.some((phone) =>
            [
              phone.number,
              phone.sourceNumber,
              `0${phone.number.replace(/^\+63/, "")}`,
            ].some((value) => value.replace(/\D/g, "").includes(digits)),
          ))
      );
    })
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
