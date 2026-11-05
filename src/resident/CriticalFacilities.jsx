import { useEffect, useRef, useState } from "react";
import { Marker, Popup } from "maplibre-gl";
import { facilityRadiusKm } from "./mapFacilities";
import useCriticalFacilities from "./useCriticalFacilities";

const facilityIcons = {
  H: "/icons/facilities/hospital.svg",
  P: "/icons/facilities/police-station.svg",
  F: "/icons/facilities/fire-station.png",
  E: "/icons/facilities/evacuation-center.png",
  G: "/icons/facilities/barangay-hall.svg",
  S: "/icons/facilities/school.svg",
};
const facilityLabels = [
  ["H", "Health", "Kalusugan"],
  ["P", "Police", "Pulis"],
  ["F", "Fire", "Bumbero"],
  ["E", "Shelter / assembly", "Shelter / assembly"],
  ["S", "School", "Paaralan"],
  ["G", "LGU", "LGU"],
];

export default function CriticalFacilities({
  mapRef,
  location,
  language = "en",
  pinMode,
  facilityState,
}) {
  const fallback = useCriticalFacilities(location, !facilityState);
  const { facilities, status, retry, selected, setMapReady } =
    facilityState ?? fallback;
  const [regional, setRegional] = useState(false);
  const [expanded, setExpanded] = useState(() => innerWidth > 760);
  const openers = useRef(new Map());
  const fil = language === "fil";
  useEffect(() => {
    const narrow = matchMedia("(max-width: 760px)");
    const resize = () => setExpanded(!narrow.matches);
    narrow.addEventListener("change", resize);
    return () => narrow.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    setMapReady(true);
    return () => setMapReady(false);
  }, [setMapReady]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const facilityOpeners = openers.current;
    let popup;
    const markers = facilities.map((facility) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-facility-marker";
      button.dataset.category = facility.badge;
      if (facilityIcons[facility.badge]) {
        const icon = document.createElement("img");
        icon.src = facilityIcons[facility.badge];
        icon.alt = "";
        icon.draggable = false;
        button.appendChild(icon);
      } else button.textContent = facility.badge;
      button.title = `${facility.name} · ${facility.category}`;
      button.setAttribute("aria-label", button.title);
      function open() {
        popup?.remove();
        const content = document.createElement("div");
        const heading = document.createElement("strong");
        heading.textContent = facility.name;
        const category = document.createElement("p");
        category.textContent = facility.category;
        const note = document.createElement("p");
        note.textContent = fil
          ? "OpenStreetMap. Kumpirmahin ang serbisyo at paggamit sa LGU."
          : "OpenStreetMap. Confirm services and evacuation use with the LGU.";
        const link = document.createElement("a");
        link.href = `https://www.openstreetmap.org/${facility.id}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = fil ? "Tingnan ang tala" : "View source record";
        content.append(heading, category, note, link);
        popup = new Popup({ offset: 20, maxWidth: "260px" })
          .setLngLat(facility.coordinates)
          .setDOMContent(content)
          .addTo(map);
        popup.on("close", () => {
          if (button.isConnected && !button.hidden)
            button.focus({ preventScroll: true });
        });
      }
      button.addEventListener("click", (event) => {
        if (pinMode?.current) return;
        event.stopPropagation();
        open();
      });
      facilityOpeners.set(facility.id, () => {
        map.jumpTo({
          center: facility.coordinates,
          zoom: Math.max(13.1, map.getZoom()),
        });
        open();
        popup.getElement().querySelector("a")?.focus({ preventScroll: true });
      });
      return new Marker({ element: button })
        .setLngLat(facility.coordinates)
        .addTo(map);
    });
    const initiallyRegional = map.getZoom() < 11;
    function move() {
      const hidden = map.getZoom() < 11;
      markers.forEach((marker) => {
        marker.getElement().hidden = hidden;
      });
      if (hidden) popup?.remove();
      setRegional(hidden);
      if (status === "error" && !hidden) retry();
    }
    map.on("moveend", move);
    markers.forEach((marker) => {
      marker.getElement().hidden = initiallyRegional;
    });
    setRegional(initiallyRegional);
    return () => {
      map.off("moveend", move);
      markers.forEach((marker) => marker.remove());
      popup?.remove();
      facilityOpeners.clear();
    };
  }, [mapRef, facilities, status, retry, fil, pinMode]);
  useEffect(() => {
    if (selected) openers.current.get(selected.id)?.();
  }, [selected, facilities]);
  if (regional) return null;
  return (
    <details
      className="map-facilities-caption"
      open={expanded}
    >
      <summary>
        {fil ? "Mga kritikal na pasilidad" : "Critical facilities"}
      </summary>
      <div role="status">
        {status === "loading" ? (
          fil ? (
            "Kinukuha ang mga pasilidad…"
          ) : (
            "Loading critical facilities…"
          )
        ) : status === "error" ? (
          fil ? (
            "Hindi makuha ang mga pasilidad. I-pan ang mapa para subukang muli."
          ) : (
            "Facilities unavailable. Pan the map to retry."
          )
        ) : status === "empty" ? (
          fil ? (
            "Walang nakatalang pasilidad malapit sa pin."
          ) : (
            "No facilities returned near your pin."
          )
        ) : (
          <span className="facility-category-key">
            {facilityLabels.map(([badge, en, translated]) => (
              <span className="facility-key-item" key={badge}>
                {facilityIcons[badge] ? (
                  <img src={facilityIcons[badge]} alt="" draggable={false} />
                ) : (
                  <span aria-hidden="true">{badge}</span>
                )}
                {fil ? translated : en}
              </span>
            ))}
          </span>
        )}
        <small>
          {fil
            ? `Sa loob ng ${facilityRadiusKm} km ng pin · OSM · Maaaring kulang.`
            : `Within ${facilityRadiusKm} km of your pin.`}
        </small>
      </div>
    </details>
  );
}
