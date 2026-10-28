export const batangasCode = "041000000";

// Ray casting on a CAP ring of [lat, lon] pairs.
export function pointInRing(lat, lon, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [latI, lonI] = ring[i],
      [latJ, lonJ] = ring[j];
    if (
      latI > lat !== latJ > lat &&
      lon < ((lonJ - lonI) * (lat - latI)) / (latJ - latI) + lonI
    )
      inside = !inside;
  }
  return inside;
}

// Approved rule (Batangas pilot): an alert is "yours" when one of its shapes covers the
// rounded point, or it names Batangas' code and the point is in Batangas. A Batangas-coded
// alert when the province could not be checked goes to "check"; everything else is "elsewhere".
export function matchAlerts(alerts, { area, batangas }) {
  const groups = { yours: [], check: [], elsewhere: [] };
  for (const alert of alerts) {
    const covers =
      area &&
      alert.areas.some((a) =>
        a.polygons.some((ring) => pointInRing(area.lat2, area.lon2, ring)),
      );
    const names = alert.areas.some((a) => a.codes.includes(batangasCode));
    if (covers || (names && batangas === true)) groups.yours.push(alert);
    else if (names && area && batangas == null) groups.check.push(alert);
    else groups.elsewhere.push(alert);
  }
  return groups;
}

export const isExpired = (alert, now) => Date.parse(alert.expires) <= now;
