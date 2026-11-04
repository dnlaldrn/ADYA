import { palettes, veryLowPalette } from "./mapProducts";
import { buildLegend } from "./presentation";
import { flatScenarios, pickScenario } from "../../shared/hazard-contract.mjs";

export default function HazardLegend({ release, hazardId }) {
  const legend = buildLegend(release, hazardId);
  return (
    <div className="hazard-legend-details">
      <strong>Legend</strong>
      {legend.length ? (
        <>
          <div className="legend-swatches hazard-legend">
            {legend.map((entry) => (
              <div key={entry.displayClass}>
                <span
                  style={{
                    background: entry.veryLow
                      ? veryLowPalette[hazardId]
                      : palettes[hazardId][Number(entry.paletteKey) - 1],
                  }}
                />
                <p>{entry.displayClass}</p>
              </div>
            ))}
          </div>
          <p>
            {
              pickScenario(release.hazards.find((h) => h.hazardId === hazardId))
                .scenario.meaning
            }
          </p>
          {legend[0]?.veryLow ? (
            <p>
              Very low: inside NOAH&apos;s mapped area with no hazard zone.
              Where levels overlap, the higher level is shown. Not a guarantee
              of safety.
            </p>
          ) : flatScenarios(release.hazards).some((h) =>
              h.sourceRecords.some((r) => r.usage === "demo"),
            ) ? (
            <p>
              <span className="nodata-key" /> Crosshatch: conflicting source
              classifications. Evaluated coverage is unknown.
            </p>
          ) : (
            <p>
              <span className="coverage-key" /> Diagonal hatch: verified
              coverage.
              <br />
              <span className="nodata-key" /> Crosshatch: explicit nodata.
            </p>
          )}
          {!legend[0]?.veryLow && (
            <p>
              Overlays and uncolored areas do not establish a classification or
              safety.
            </p>
          )}
        </>
      ) : (
        <p className="legend-empty">
          {release
            ? "Choose a susceptibility layer."
            : "Verified hazard map products are unavailable."}
        </p>
      )}
    </div>
  );
}
