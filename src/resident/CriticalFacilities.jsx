import { useEffect, useRef, useState } from "react";
import { Marker, Popup } from "maplibre-gl";
import { facilityRadiusKm } from "./mapFacilities";
import useCriticalFacilities from "./useCriticalFacilities";
import { renderToStaticMarkup } from "react-dom/server";
import Icon from "./Icon";
import { facilityIcons } from "./facilityIcons";
import { groupFacilities, spiderOffsets } from "./facilityClusters";

const facilityLabels = [
  ["H", "Health", "Kalusugan"],
  ["P", "Police", "Pulis"],
  ["F", "Fire Station", "Istasyon ng bumbero"],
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
  const { facilities, status, retry, selected, setMapReady, savedAt } =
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
    let clusters = [];
    let spreadGroup = null;
    let focusId = null;
    const records = new Map();
    const markers = facilities.map((facility) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "map-facility-marker";
      button.dataset.category = facility.badge;
      if (facilityIcons[facility.badge]) {
        button.innerHTML = renderToStaticMarkup(<Icon name={facilityIcons[facility.badge]} size={22} />);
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
          ? "Kumpirmahin ang serbisyo at paggamit sa LGU."
          : "Confirm services and evacuation use with the LGU.";
        const link = document.createElement("a");
        link.href = `https://www.openstreetmap.org/${facility.id}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = fil ? "Tingnan ang tala" : "View source record";
        content.append(heading, category, note, link);
        const offset = records.get(facility.id)?.marker.getOffset();
        popup = new Popup({ offset: [offset?.x ?? 0, (offset?.y ?? 0) - 20], maxWidth: "260px" })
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
          zoom: Math.max(16, map.getZoom()),
        });
        const group = groupFacilities(facilities, (coordinates) => map.project(coordinates), map.getZoom())
          .find((group) => group.some((item) => item.id === facility.id));
        if (group?.length > 1) spread(group);
        open();
        popup.getElement().querySelector("a")?.focus({ preventScroll: true });
      });
      const marker = new Marker({ element: button })
        .setLngLat(facility.coordinates)
        .addTo(map);
      records.set(facility.id, { marker, button });
      return marker;
    });
    function spread(group) {
      layout();
      spreadGroup = group;
      const offsets = spiderOffsets(group.length);
      const members = group.map((facility) => facility.id).join(",");
      clusters.forEach((marker) => { marker.getElement().hidden = marker.getElement().dataset.members === members; });
      group.forEach((facility, index) => {
        const { marker, button } = records.get(facility.id);
        marker.setOffset(offsets[index]);
        button.hidden = false;
        button.dataset.spread = "true";
      });
    }
    function layout() {
      spreadGroup = null;
      clusters.forEach((marker) => marker.remove());
      clusters = [];
      markers.forEach((marker) => {
        marker.setOffset([0, 0]);
        delete marker.getElement().dataset.spread;
        marker.getElement().hidden = true;
      });
      const groups = groupFacilities(facilities, (coordinates) => map.project(coordinates), map.getZoom());
      for (const group of groups) {
        if (group.length === 1) {
          records.get(group[0].id).button.hidden = false;
          continue;
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "map-facility-cluster";
        button.dataset.members = group.map((facility) => facility.id).join(",");
        button.textContent = String(group.length);
        const samePoint = group.every((facility) => facility.coordinates[0] === group[0].coordinates[0] && facility.coordinates[1] === group[0].coordinates[1]);
        const spreads = samePoint || map.getZoom() >= 16;
        button.title = fil
          ? `${group.length} kalapit na pasilidad. ${spreads ? "I-click para ipakita ang bawat pasilidad." : "I-click para mag-zoom in."}`
          : `${group.length} nearby facilities. ${spreads ? "Click to show individual facilities." : "Click to zoom in."}`;
        button.setAttribute("aria-label", fil ? `${group.length} pasilidad. Ipakita ang grupo.` : `${group.length} facilities. Expand cluster.`);
        button.addEventListener("click", (event) => {
          if (pinMode?.current) return;
          event.stopPropagation();
          popup?.remove();
          if (spreads) {
            spread(group);
            records.get(group[0].id).button.focus({ preventScroll: true });
          } else {
            focusId = group[0].id;
            const lngs = group.map((facility) => facility.coordinates[0]);
            const lats = group.map((facility) => facility.coordinates[1]);
            map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], {
              padding: 80,
              maxZoom: 18,
              duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1000,
              easing: (t) => t * t * (3 - 2 * t),
            });
          }
        });
        const center = group.reduce((sum, facility) => [sum[0] + facility.coordinates[0] / group.length, sum[1] + facility.coordinates[1] / group.length], [0, 0]);
        clusters.push(new Marker({ element: button }).setLngLat(center).addTo(map));
      }
      setRegional(map.getZoom() < 11);
      if (focusId) {
        const button = records.get(focusId)?.button;
        const target = button && !button.hidden ? button : clusters.find((marker) => marker.getElement().dataset.members.split(",").includes(focusId))?.getElement();
        target?.focus({ preventScroll: true });
        focusId = null;
      }
    }
    function move() {
      popup?.remove();
      layout();
      if (status === "error" && map.getZoom() >= 11) retry();
    }
    function collapse() {
      if (!spreadGroup) return;
      popup?.remove();
      layout();
    }
    function escape(event) {
      if (event.key !== "Escape" || !spreadGroup) return;
      focusId = spreadGroup[0].id;
      collapse();
    }
    map.on("moveend", move);
    map.on("click", collapse);
    map.getContainer().addEventListener("keydown", escape);
    layout();
    return () => {
      map.off("moveend", move);
      map.off("click", collapse);
      map.getContainer().removeEventListener("keydown", escape);
      clusters.forEach((marker) => marker.remove());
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
                  <Icon name={facilityIcons[badge]} size={16} />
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
        {savedAt && <small>
          {fil ? "Naka-save na tala: " : "Saved records: "}
          <time dateTime={savedAt}>{new Date(savedAt).toLocaleString(language === "fil" ? "fil-PH" : "en-PH")}</time>
        </small>}
      </div>
    </details>
  );
}
