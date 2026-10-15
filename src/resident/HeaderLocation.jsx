import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { copy } from "./assessment";
import { fetchLocationSuggestions } from "./locationSuggestions";

export default function HeaderLocation({
  location,
  language,
  onLocationChange,
  focusOnMount = false,
}) {
  const trigger = useRef(null),
    panel = useRef(null),
    input = useRef(null),
    request = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(location.label);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [position, setPosition] = useState({});
  const filipino = language === "fil";
  const timer = useRef(null),
    lastSuggestionAt = useRef(0);
  const [edited, setEdited] = useState(false);
  const [composing, setComposing] = useState(false);
  const [activeOption, setActiveOption] = useState(-1);

  useEffect(() => {
    if (!open || !edited || composing || query.trim().length < 3) return;
    const controller = new AbortController();
    request.current = controller;
    timer.current = window.setTimeout(
      async () => {
        lastSuggestionAt.current = Date.now();
        setBusy(true);
        setStatus("");
        try {
          const places = await fetchLocationSuggestions(query.trim(), {
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          setResults(places);
          setActiveOption(-1);
          setStatus(
            places.length
              ? filipino
                ? "Pumili ng lokasyon sa ibaba."
                : "Choose a location below."
              : filipino
                ? "Walang nahanap na lokasyon. Subukan ang barangay o lungsod."
                : "No locations found. Try a barangay or city name.",
          );
        } catch {
          if (!controller.signal.aborted)
            setStatus(
              filipino
                ? "Hindi available ang mga mungkahi. Gamitin ang paghahanap."
                : "Suggestions are unavailable. Try the Search button.",
            );
        } finally {
          if (!controller.signal.aborted) setBusy(false);
        }
      },
      Math.max(400, 1000 - (Date.now() - lastSuggestionAt.current)),
    );
    return () => {
      window.clearTimeout(timer.current);
      controller.abort();
    };
  }, [open, edited, composing, query, filipino]);

  useEffect(() => {
    if (activeOption >= 0)
      document
        .getElementById(`location-option-${activeOption}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [activeOption]);

  function positionPanel() {
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(rect.width, window.innerWidth - 24);
    setPosition({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      top: rect.top,
      width,
    });
  }
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const reposition = () => positionPanel();
    const onEscape = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      panel.current.hidePopover();
      trigger.current.focus();
    };
    window.addEventListener("resize", reposition);
    document.addEventListener("keydown", onEscape, true);
    return () => {
      window.removeEventListener("resize", reposition);
      document.removeEventListener("keydown", onEscape, true);
    };
  }, [open]);

  function toggle(event) {
    const visible = event.newState === "open";
    setOpen(visible);
    request.current?.abort();
    window.clearTimeout(timer.current);
    setBusy(false);
    setEdited(false);
    setActiveOption(-1);
    if (visible) {
      positionPanel();
      setQuery(location.label);
      setResults([]);
      setStatus("");
      input.current.focus();
      input.current.select();
    }
  }

  async function search(event) {
    event.preventDefault();
    if (!query.trim()) return;
    window.clearTimeout(timer.current);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setResults([]);
    setStatus("");
    setActiveOption(-1);
    try {
      const params = new URLSearchParams({
        q: query.trim(),
        format: "json",
        countrycodes: "ph",
        limit: "5",
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params}`,
        { signal: controller.signal, cache: "no-store" },
      );
      if (!response.ok) throw new Error("Search unavailable");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid search results");
      const places = data
        .map((place) => ({
          lat: Number.parseFloat(place.lat),
          lon: Number.parseFloat(place.lon),
          label: place.display_name,
        }))
        .filter(
          (place) =>
            Number.isFinite(place.lat) &&
            Number.isFinite(place.lon) &&
            Math.abs(place.lat) <= 90 &&
            Math.abs(place.lon) <= 180 &&
            typeof place.label === "string" &&
            place.label.trim(),
        );
      if (controller.signal.aborted) return;
      setResults(places);
      setStatus(
        places.length
          ? filipino
            ? "Pumili ng lokasyon sa ibaba."
            : "Choose a location below."
          : filipino
            ? "Walang nahanap na lokasyon. Subukan ang barangay o lungsod."
            : "No locations found. Try a barangay or city name.",
      );
    } catch {
      if (!controller.signal.aborted)
        setStatus(
          filipino
            ? "Hindi available ang paghahanap. Subukan muli."
            : "Search is unavailable. Check your connection and try again.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function clear() {
    request.current?.abort();
    window.clearTimeout(timer.current);
    setBusy(false);
    setQuery("");
    setResults([]);
    setStatus("");
    setActiveOption(-1);
    input.current.focus();
  }

  function choose(place) {
    panel.current.hidePopover();
    onLocationChange(place);
  }

  function edit(value) {
    request.current?.abort();
    window.clearTimeout(timer.current);
    setBusy(false);
    setQuery(value);
    setEdited(true);
    setResults([]);
    setStatus("");
    setActiveOption(-1);
  }

  function navigate(event) {
    if (event.nativeEvent.isComposing || composing) return;
    if (
      (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      results.length
    ) {
      event.preventDefault();
      setActiveOption((index) =>
        event.key === "ArrowDown"
          ? (index + 1) % results.length
          : index <= 0
            ? results.length - 1
            : index - 1,
      );
    } else if (
      event.key === "Enter" &&
      activeOption >= 0 &&
      results[activeOption]
    ) {
      event.preventDefault();
      choose(results[activeOption]);
    }
  }

  return (
    <>
      <button
        ref={trigger}
        autoFocus={focusOnMount}
        className="header-location-control"
        popoverTarget="header-location-search"
        aria-label={copy[language].another}
        aria-describedby="header-current-location"
        aria-expanded={open}
        aria-controls="header-location-search"
        title={location.label}
      >
        <Icon name="pin" size={21} />
        <strong id="header-current-location" title={location.label}>
          {location.label}
        </strong>
        <Icon name="search" size={19} />
      </button>
      <section
        ref={panel}
        id="header-location-search"
        className="header-location-search"
        popover="auto"
        role="search"
        aria-label={filipino ? "Palitan ang lokasyon" : "Change location"}
        onToggle={toggle}
        style={{
          ...position,
          "--location-search-top": `${position.top ?? 0}px`,
        }}
      >
        <form onSubmit={search}>
          <label className="sr-only" htmlFor="header-location-query">
            {filipino ? "Maghanap ng lokasyon" : "Search for a location"}
          </label>
          <div className="location-search-input">
            <Icon name="pin" size={22} />
            <input
              ref={input}
              id="header-location-query"
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={results.length > 0}
              aria-controls="location-suggestions"
              aria-activedescendant={
                activeOption >= 0
                  ? `location-option-${activeOption}`
                  : undefined
              }
              autoComplete="off"
              onKeyDown={navigate}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              placeholder={
                filipino
                  ? "Address, barangay, o lungsod"
                  : "Address, barangay, or city"
              }
              value={query}
              required
              onChange={(event) => edit(event.target.value)}
            />
            {query && (
              <button
                className="location-search-clear"
                type="button"
                onClick={clear}
                aria-label={
                  filipino ? "Burahin ang paghahanap" : "Clear search"
                }
              >
                <Icon name="close" size={18} />
              </button>
            )}
            <button
              className="location-search-submit"
              type="submit"
              disabled={busy || !query.trim()}
              aria-label={
                busy
                  ? filipino
                    ? "Naghahanap…"
                    : "Searching…"
                  : filipino
                    ? "Hanapin"
                    : "Search"
              }
            >
              <Icon name="search" size={21} />
            </button>
          </div>
        </form>
        <div className="location-search-dropdown">
          {busy && (
            <p className="location-search-status" role="status">
              {filipino
                ? "Naghahanap ng lokasyon…"
                : "Searching for locations…"}
            </p>
          )}
          {status && (
            <p className="location-search-status" role="status">
              {status}
            </p>
          )}
          {results.length > 0 && (
            <ul
              id="location-suggestions"
              role="listbox"
              aria-label={
                filipino ? "Mga mungkahing lokasyon" : "Location suggestions"
              }
              className="location-search-results"
            >
              {results.map((place, index) => {
                const [name, ...address] = place.label.split(",");
                return (
                  <li
                    role="presentation"
                    key={`${place.lat}:${place.lon}:${index}`}
                  >
                    <button
                      type="button"
                      role="option"
                      id={`location-option-${index}`}
                      aria-selected={activeOption === index}
                      tabIndex={-1}
                      onPointerDown={(event) => event.preventDefault()}
                      aria-label={place.label}
                      onClick={() => choose(place)}
                    >
                      <Icon name="pin" size={20} />
                      <span className="location-result-label">
                        <strong>{name}</strong>
                        {address.length > 0 && (
                          <small>{address.join(",").trim()}</small>
                        )}
                      </span>
                      <Icon name="arrow" size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!busy && !status && (
            <p className="location-search-prompt">
              {filipino
                ? "Maghanap gamit ang address, barangay, o lungsod."
                : "Find a place by address, barangay, or city."}
            </p>
          )}
          <p className="location-search-hint">
            {filipino
              ? "Mananatili ang kasalukuyang assessment hanggang pumili ka ng lokasyon."
              : "Your current assessment stays open until you choose a location."}
          </p>
          <p className="location-search-attribution">
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap
            </a>
            <span aria-hidden="true"> · </span>
            <a
              href="https://github.com/komoot/photon"
              target="_blank"
              rel="noreferrer"
            >
              Photon
            </a>
          </p>
        </div>
      </section>
    </>
  );
}
