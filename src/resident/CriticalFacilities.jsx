import { useEffect, useState } from 'react';
import { Marker, Popup } from 'maplibre-gl';
import { facilityQuery, readFacilities, facilityRadiusKm } from './mapFacilities';

export default function CriticalFacilities({ mapRef, location, language = 'en', pinMode }) {
  const [status, setStatus] = useState('loading');
  const fil = language === 'fil';
  const { lat, lon } = location;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let controller, timer, disposed = false, loaded = false, markers = [], popup;
    const clearMarkers = () => { markers.forEach(marker => marker.remove()); markers = []; popup?.remove(); };
    async function load() {
      if (map.getZoom() < 11) {
        controller?.abort(); controller = null;
        markers.forEach(marker => { marker.getElement().hidden = true; });
        popup?.remove();
        setStatus('regional');
        return;
      }
      if (loaded) {
        markers.forEach(marker => { marker.getElement().hidden = false; });
        setStatus(markers.length ? 'available' : 'empty');
        return;
      }
      markers.forEach(marker => { marker.getElement().hidden = false; });
      if (controller) return;
      setStatus('loading');
      const request = new AbortController();
      controller = request;
      const timeout = setTimeout(() => request.abort(), 25000);
      try {
        const response = await fetch('https://overpass-api.de/api/interpreter', {
          method: 'POST', body: new URLSearchParams({ data: facilityQuery({ lat, lon }) }), signal: request.signal,
        });
        if (!response.ok) throw new Error('Facility service unavailable');
        const facilities = readFacilities(await response.json(), { lat, lon });
        if (disposed || controller !== request) return;
        clearMarkers();
        loaded = true;
        for (const facility of facilities) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'map-facility-marker';
          button.dataset.category = facility.badge;
          button.textContent = facility.badge;
          button.title = `${facility.name} · ${facility.category}`;
          button.setAttribute('aria-label', button.title);
          button.addEventListener('click', event => {
            if (pinMode?.current) return;
            event.stopPropagation();
            popup?.remove();
            const content = document.createElement('div');
            const heading = document.createElement('strong');
            heading.textContent = facility.name;
            const category = document.createElement('p');
            category.textContent = facility.category;
            const note = document.createElement('p');
            note.textContent = fil ? 'OpenStreetMap. Kumpirmahin ang serbisyo at paggamit sa LGU.' : 'OpenStreetMap. Confirm services and evacuation use with the LGU.';
            const link = document.createElement('a');
            link.href = `https://www.openstreetmap.org/${facility.id}`;
            link.target = '_blank'; link.rel = 'noopener noreferrer';
            link.textContent = fil ? 'Tingnan ang tala' : 'View source record';
            content.append(heading, category, note, link);
            popup = new Popup({ offset: 20, maxWidth: '260px' }).setLngLat(facility.coordinates).setDOMContent(content).addTo(map);
            popup.on('close', () => { if (button.isConnected && !button.hidden) button.focus({ preventScroll: true }); });
          });
          markers.push(new Marker({ element: button }).setLngLat(facility.coordinates).addTo(map));
        }
        setStatus(facilities.length ? 'available' : 'empty');
      } catch {
        if (!disposed && controller === request) setStatus('error');
      } finally { clearTimeout(timeout); if (controller === request) controller = null; }
    }
    function move() {
      clearTimeout(timer);
      if (map.getZoom() < 11) load();
      else timer = setTimeout(load, 350);
    }
    map.on('moveend', move);
    load();
    return () => { disposed = true; controller?.abort(); clearTimeout(timer); map.off('moveend', move); clearMarkers(); };
  }, [mapRef, lat, lon, fil, pinMode]);
  if (status === 'regional') return null;
  return <div className="map-facilities-caption" role="status">
    {status === 'loading' ? (fil ? 'Kinukuha ang mga pasilidad…' : 'Loading critical facilities…') : status === 'error' ? (fil ? 'Hindi makuha ang mga pasilidad. I-pan ang mapa para subukang muli.' : 'Facilities unavailable. Pan the map to retry.') : status === 'empty' ? (fil ? 'Walang nakatalang pasilidad malapit sa pin.' : 'No facilities returned near your pin.') : <><span className="facility-category-key">{fil ? 'H Kalusugan · P Pulis · F Bumbero · E Shelter / assembly · S Paaralan · G LGU · C Komunidad' : 'H Health · P Police · F Fire · E Shelter / assembly · S School · G LGU · C Community'}</span><span className="facility-mobile-label">{fil ? 'Mga kalapit na pasilidad' : 'Nearby critical facilities'}</span></>}
    <small>{fil ? `Sa loob ng ${facilityRadiusKm} km ng pin · OSM · Maaaring kulang.` : `Within ${facilityRadiusKm} km of your pin.`}</small>
  </div>;
}
