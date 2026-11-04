import Icon from "../resident/Icon";
import { isExpired } from "../../shared/warnings-match.mjs";
import { minutesAgo } from "./useLiveFeed";

const text = {
  en: {
    title: "Official warnings · PAGASA",
    loading: "Checking PAGASA alerts…",
    unavailable:
      "Warnings could not be checked. This does not mean there are none. Listen to PAGASA and local radio.",
    checked: (m) => `Checked ${m} min ago`,
    stale: (t) => `Stale · last checked ${t}`,
    offline: (t) =>
      `Saved warnings from ${t} · newer ones may exist. Listen to radio/PAGASA.`,
    incomplete: "Some PAGASA alerts could not be loaded.",
    yours: "Your area",
    noMatch:
      "No PAGASA public alert currently lists your area. Other advisories may not appear in this feed. Listen to PAGASA and local officials.",
    check: "May apply to your area",
    checkNote:
      "Your province could not be confirmed. These alerts name Batangas.",
    elsewhere: (n) => `Elsewhere in the Philippines (${n})`,
    all: "Active alerts in the Philippines",
    none: "No active PAGASA public alerts right now. Other advisories may not appear in this feed.",
    pilot:
      "Alerts are matched to your area only within the Batangas pilot or when an alert's map shape covers your area.",
    signal: (n) => `Signal No. ${n}`,
    ended: "Ended (final advisory)",
    expired: "Expired",
    issued: "Issued",
    until: "Until",
    details: "Details",
    todo: "What to do",
    original: "Original PAGASA alert",
    more: (n) => `and ${n} more`,
    credit: "Source: PAGASA-DOST public alerts (CAP), CC BY 4.0",
  },
  fil: {
    title: "Opisyal na babala · PAGASA",
    loading: "Sinusuri ang mga alerto ng PAGASA…",
    unavailable:
      "Hindi masuri ang mga babala. Hindi ibig sabihin na wala. Makinig sa PAGASA at lokal na radyo.",
    checked: (m) => `Nasuri ${m} min ang nakalipas`,
    stale: (t) => `Luma na · huling nasuri ${t}`,
    offline: (t) =>
      `Naka-save na babala mula ${t} · maaaring may mas bago. Makinig sa radyo/PAGASA.`,
    incomplete: "May ilang alerto ng PAGASA na hindi ma-load.",
    yours: "Iyong lugar",
    noMatch:
      "Walang pampublikong alerto ng PAGASA na kasalukuyang naglilista ng iyong lugar. Maaaring wala sa feed na ito ang ibang advisory. Makinig sa PAGASA at lokal na opisyal.",
    check: "Maaaring para sa iyong lugar",
    checkNote:
      "Hindi makumpirma ang iyong probinsya. Binabanggit ng mga alertong ito ang Batangas.",
    elsewhere: (n) => `Iba pang lugar sa Pilipinas (${n})`,
    all: "Mga aktibong alerto sa Pilipinas",
    none: "Walang aktibong pampublikong alerto ng PAGASA ngayon. Maaaring wala sa feed na ito ang ibang advisory.",
    pilot:
      "Itinutugma ang alerto sa iyong lugar sa loob lamang ng Batangas pilot o kapag sakop ng mapa ng alerto ang iyong lugar.",
    signal: (n) => `Signal No. ${n}`,
    ended: "Tapos na (huling advisory)",
    expired: "Lipas na",
    issued: "Inilabas",
    until: "Hanggang",
    details: "Detalye",
    todo: "Ano ang gagawin",
    original: "Orihinal na alerto ng PAGASA",
    more: (n) => `at ${n} pa`,
    credit: "Pinagmulan: PAGASA-DOST public alerts (CAP), CC BY 4.0",
  },
};
const stamp = (iso, language) =>
  new Date(iso).toLocaleString(language === "fil" ? "fil-PH" : "en-PH", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function AlertCard({ alert, now, t, language, compact }) {
  const expired = isExpired(alert, now);
  const names = alert.areas.map((area) => area.description).filter(Boolean);
  return (
    <article
      className="warning-card"
      data-ended={alert.ended}
      data-expired={expired}
      data-signal={alert.signal ?? ""}
    >
      <strong>
        {alert.signal && `${t.signal(alert.signal)} · `}
        {alert.event}
        {alert.ended && <span className="warning-tag"> {t.ended}</span>}
        {expired && <span className="warning-tag"> {t.expired}</span>}
      </strong>
      {!compact && alert.headline !== alert.event && <p>{alert.headline}</p>}
      <p>
        {names.slice(0, 8).join(", ")}
        {names.length > 8 && ` ${t.more(names.length - 8)}`}
      </p>
      <p className="warning-times">
        {!compact && `${t.issued} ${stamp(alert.sent, language)} · `}
        {t.until} {stamp(alert.expires, language)}
      </p>
      {!compact && (alert.description || alert.instruction) && (
        <details>
          <summary>{t.details}</summary>
          {alert.description && (
            <p className="warning-text">{alert.description}</p>
          )}
          {alert.instruction && (
            <p className="warning-text">
              <strong>{t.todo}: </strong>
              {alert.instruction}
            </p>
          )}
        </details>
      )}
      <a href={alert.url} target="_blank" rel="noopener">
        {t.original}
      </a>
    </article>
  );
}

export default function WarningsPanel({ warnings, language, heading = true }) {
  const t = text[language] ?? text.en;
  const { envelope, loading, now, offline, area, groups } = warnings;
  const usable = envelope && envelope.status !== "unavailable";
  const card = (alert, compact) => (
    <AlertCard
      key={alert.identifier}
      alert={alert}
      now={now}
      t={t}
      language={language}
      compact={compact}
    />
  );
  return (
    <section
      className="live-warnings"
      aria-labelledby="live-warnings-title"
      data-status={
        loading
          ? "loading"
          : usable
            ? offline
              ? "offline"
              : envelope.status
            : "unavailable"
      }
    >
      {heading && (
        <h2 id="live-warnings-title">
          <Icon name="warning" size={20} /> {t.title}
        </h2>
      )}
      {loading && <p role="status">{t.loading}</p>}
      {!loading && !usable && (
        <p className="warning-unavailable" role="status">
          {t.unavailable}
        </p>
      )}
      {usable && (
        <>
          <p className="warning-status" role="status">
            {offline
              ? t.offline(stamp(envelope.issuedAt, language))
              : envelope.status === "stale"
                ? t.stale(stamp(envelope.issuedAt, language))
                : t.checked(minutesAgo(envelope.issuedAt, now))}
          </p>
          {envelope.data.incomplete > 0 && (
            <p className="warning-unavailable">{t.incomplete}</p>
          )}
          {area ? (
            <>
              <h3>{t.yours}</h3>
              {groups.yours.length ? (
                groups.yours.map((alert) => card(alert, false))
              ) : (
                <p className="warning-none">{t.noMatch}</p>
              )}
              {groups.check.length > 0 && (
                <>
                  <h3>{t.check}</h3>
                  <p className="warning-none">{t.checkNote}</p>
                  {groups.check.map((alert) => card(alert, false))}
                </>
              )}
              {groups.elsewhere.length > 0 && (
                <details className="warning-elsewhere">
                  <summary>{t.elsewhere(groups.elsewhere.length)}</summary>
                  {groups.elsewhere.map((alert) => card(alert, true))}
                </details>
              )}
            </>
          ) : (
            <>
              <h3>{t.all}</h3>
              {groups.elsewhere.length ? (
                groups.elsewhere.map((alert) => card(alert, true))
              ) : (
                <p className="warning-none">{t.none}</p>
              )}
            </>
          )}
          <p className="live-note">
            {t.pilot}{" "}
            <a
              href="https://publicalert.pagasa.dost.gov.ph/feeds/"
              target="_blank"
              rel="noopener"
            >
              {t.credit}
            </a>
          </p>
        </>
      )}
    </section>
  );
}
