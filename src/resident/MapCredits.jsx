import { shortenAttribution } from './presentation';

export default function MapCredits({ release, language = 'en' }) {
  const credits = [...new Set([
    ...(release?.hazards.flatMap(hazard => hazard.products.map(product => product.attribution)) ?? []),
    release?.pilotBoundary.product.attribution,
  ].filter(Boolean))];

  return <footer className="map-credits">
    <h3>{language === 'fil' ? 'Mga kredito sa mapa at datos' : 'Map & data credits'}</h3>
    <p><a href="https://openfreemap.org/">OpenFreeMap</a> · © <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>
    {credits.map(credit => <p key={credit}>{shortenAttribution(credit)}</p>)}
    {credits.length > 0 && <details><summary>{language === 'fil' ? 'Buong pagkilala sa pinagmulan' : 'Full attribution'}</summary>{credits.map(credit => <p key={credit}>{credit}</p>)}</details>}
  </footer>;
}
