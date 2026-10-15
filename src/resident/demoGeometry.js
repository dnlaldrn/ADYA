// Illustrative cells follow schematic corridors; these are not agency hazard boundaries.
export function makeDemoCells() {
  const features = [];
  for (let row = 0; row < 120; row++) {
    const lat = 14.6 + row * 0.00085;
    const corridors = [
      121.027 + Math.sin(row * 0.1) * 0.008,
      121.074 + Math.sin(row * 0.055) * 0.007,
    ];
    for (const [index, center] of corridors.entries()) {
      for (let col = -4; col <= 4; col++) {
        if ((row * 7 + col * 13 + index * 3) % 5 === 0) continue;
        const lon = center + col * 0.00085;
        const extent = 0.00087;
        features.push({
          type: "Feature",
          properties: {
            severity: Math.max(1, 4 - Math.floor(Math.abs(col) / 1.5)),
            corridor: index,
          },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [lon, lat],
                [lon + extent, lat],
                [lon + extent, lat + extent],
                [lon, lat + extent],
                [lon, lat],
              ],
            ],
          },
        });
      }
    }
  }
  return { type: "FeatureCollection", features };
}

export const demoBoundary = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [121.035, 14.665],
            [121.057, 14.663],
            [121.06, 14.649],
            [121.048, 14.638],
            [121.032, 14.643],
            [121.035, 14.665],
          ],
        ],
      },
    },
  ],
};
