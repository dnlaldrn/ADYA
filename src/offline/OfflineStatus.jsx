import "./offline.css";
import { useEffect, useState } from "react";

const time = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const text = {
  en: {
    unsupported: import.meta.env.DEV
      ? "Offline saving is unavailable in development"
      : "Offline mode not supported on this browser",
    syncing: "Saving for offline…",
    ready: (t) => `Offline-ready · saved ${t}`,
    offline: (t) => `Offline · using copy from ${t}`,
    offlineNone: "Offline · no saved copy",
    failed: (t) => `Couldn't update · still using copy from ${t}`,
    failedNone: "Couldn't save for offline",
    notYet: "Not saved for offline yet",
    back: (t) => `Back online · updated ${t}`,
    explain: (place) =>
      `This device keeps maps and weather for the area around ${place} so it works without signal. Your exact pin is saved too; your searches are not.`,
    noMaps: "Saved without maps · low storage.",
    facilities: "Nearby facility records are included in this saved copy.",
    noFacilities: "Facility records are not saved yet. Connect to the internet to load them.",
    remove: "Delete saved area data",
    guides: "General preparation guides remain in the cached app after deleting saved area data.",
    install: "Add ADYA to home screen",
    menu: "Offline status",
  },
  fil: {
    unsupported: import.meta.env.DEV
      ? "Hindi available ang offline saving sa development"
      : "Hindi suportado ang offline mode sa browser na ito",
    syncing: "Sine-save para sa offline…",
    ready: (t) => `Handa offline · na-save ${t}`,
    offline: (t) => `Offline · gamit ang kopya mula ${t}`,
    offlineNone: "Offline · walang naka-save na kopya",
    failed: (t) => `Hindi ma-update · gamit pa rin ang kopya mula ${t}`,
    failedNone: "Hindi ma-save para sa offline",
    notYet: "Hindi pa naka-save para sa offline",
    back: (t) => `Online na muli · na-update ${t}`,
    explain: (place) =>
      `Nag-iimbak ang device na ito ng mapa at panahon para sa paligid ng ${place} para gumana kahit walang signal. Sine-save rin ang eksaktong pin mo, pero hindi ang mga hinanap mo.`,
    noMaps: "Na-save nang walang mapa · kulang ang storage.",
    facilities: "Kasama sa kopyang ito ang mga tala ng kalapit na pasilidad.",
    noFacilities: "Wala pang naka-save na mga pasilidad. Kumonekta sa internet para makuha ang mga ito.",
    remove: "Burahin ang naka-save na datos ng lugar",
    guides: "Mananatili ang mga pangkalahatang gabay sa paghahanda sa naka-cache na app matapos burahin ang datos ng lugar.",
    install: "Idagdag ang ADYA sa home screen",
    menu: "Status ng offline",
  },
};

export default function OfflineStatus({ offline, language = "en" }) {
  const t = text[language] ?? text.en;
  const [installPrompt, setInstallPrompt] = useState(null);
  useEffect(() => {
    const capture = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    addEventListener("beforeinstallprompt", capture);
    return () => removeEventListener("beforeinstallprompt", capture);
  }, []);
  const { supported, online, bundle, syncing, failed, justReconnected } =
    offline;
  const saved = bundle && time(bundle.savedAt);
  const [icon, label, tone] = !supported
    ? ["○", t.unsupported, "muted"]
    : !online
      ? ["○", saved ? t.offline(saved) : t.offlineNone, "offline"]
      : syncing
        ? ["◌", t.syncing, "muted"]
        : failed
          ? ["!", saved ? t.failed(saved) : t.failedNone, "warning"]
          : saved
            ? ["●", justReconnected ? t.back(saved) : t.ready(saved), "ok"]
            : ["○", t.notYet, "muted"];
  return (
    <details className="offline-status" data-tone={tone}>
      <summary aria-label={`${t.menu}: ${label}`} title={label}>
        <span className="offline-status-icon" aria-hidden="true">{icon}</span>
        <span role="status">{label}</span>
      </summary>
      <div className="offline-status-menu">
        <p>{label}</p>
        {bundle && <p>{t.explain(bundle.area.placeName)}</p>}
        {bundle && <p>{bundle.facilities ? t.facilities : t.noFacilities}</p>}
        {bundle && <p>{t.guides}</p>}
        {bundle && !bundle.mapsSaved && <p>{t.noMaps}</p>}
        {installPrompt && (
          <button
            type="button"
            onClick={() => {
              installPrompt.prompt();
              setInstallPrompt(null);
            }}
          >
            {t.install}
          </button>
        )}
        {supported && bundle && (
          <button
            type="button"
            className="offline-delete"
            onClick={offline.clear}
          >
            {t.remove}
          </button>
        )}
      </div>
    </details>
  );
}
