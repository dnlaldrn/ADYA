import "./offline.css";
import directory from "../../data/hotlines/batangas.json";
import { selectHotlines } from "../resident/hotlines";
import { useEffect, useRef, useState } from "react";
import PreparePanel from "../resident/PreparePanel";
import { prepareCopy } from "../resident/prepare";

const text = {
  en: {
    title: "No offline copy yet",
    body: "Preparation guides are available in the cached app. Connect with a location selected to save weather, maps and the hazard result for that area.",
    hotlines: "Emergency hotlines",
    retry: "Try again",
  },
  fil: {
    title: "Wala pang offline na kopya",
    body: "Available ang mga gabay sa paghahanda sa naka-cache na app. Kumonekta habang may napiling lokasyon para i-save ang panahon, mapa at resulta ng hazard para sa lugar na iyon.",
    hotlines: "Mga emergency hotline",
    retry: "Subukan muli",
  },
};

// Hotlines ship inside the app, so they work even before anything was saved.
export default function OfflineEmpty({ language = "en", onLanguage }) {
  const [readerOpen, setReaderOpen] = useState(false);
  const heading = useRef(null);
  const entry = useRef(null);
  const previousView = useRef(false);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    if (previousView.current === readerOpen) return;
    if (readerOpen) heading.current?.focus();
    else entry.current?.focus();
    previousView.current = readerOpen;
  }, [readerOpen]);
  const t = text[language] ?? text.en;
  const guideText = prepareCopy[language];
  const hotlines = selectHotlines(directory, {
    philippines: true,
    batangas: true,
    municipalityId: null,
  });
  return (
    <main className="offline-empty">
      {readerOpen ? (
        <>
          <div className="offline-guide-navigation">
            <button type="button" onClick={() => setReaderOpen(false)}>{guideText.back}</button>
            <label htmlFor="offline-guide-language">Language / Wika</label>
            <select id="offline-guide-language" value={language} onChange={event => onLanguage(event.target.value)}>
              <option value="en">English</option>
              <option value="fil">Filipino</option>
            </select>
          </div>
          <PreparePanel language={language} headingRef={heading} />
        </>
      ) : (
        <>
          <h1>{t.title}</h1>
          <p>{t.body}</p>
          <button type="button" ref={entry} onClick={() => setReaderOpen(true)}>{guideText.open}</button>
          <button
            type="button"
            className="primary-button"
            onClick={() => location.reload()}
          >
            {t.retry}
          </button>
          <h2>{t.hotlines}</h2>
          <ul className="offline-hotlines">
            {hotlines.map((hotline) => (
              <li key={hotline.id}>
                <strong>{hotline.name}</strong> <span>{hotline.agency}</span>
                {hotline.phones
                  .filter((phone) => phone.channel === "call")
                  .map((phone) => (
                    <a
                      key={phone.number}
                      href={`tel:${phone.number.replace(/[^\d+]/g, "")}`}
                    >
                      {phone.number}
                    </a>
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
