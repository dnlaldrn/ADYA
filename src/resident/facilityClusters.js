export function groupFacilities(facilities, project, zoom) {
  const groups = [];
  const radius = zoom < 16 ? 48 : 1;
  for (const facility of facilities) {
    const point = project(facility.coordinates);
    const group = groups.find((group) => Math.hypot(point.x - group.x, point.y - group.y) < radius);
    if (group) group.items.push(facility);
    else groups.push({ ...point, items: [facility] });
  }
  return groups.map((group) => group.items);
}

export function spiderOffsets(count) {
  const offsets = [];
  for (let ring = 1; offsets.length < count; ring++) {
    const slots = Math.min(8 * ring, count - offsets.length);
    for (let i = 0; i < slots; i++) {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / slots;
      offsets.push([Math.cos(angle) * 48 * ring, Math.sin(angle) * 48 * ring]);
    }
  }
  return offsets;
}
