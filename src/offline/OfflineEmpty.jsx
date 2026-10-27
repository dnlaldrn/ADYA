import "./offline.css";
import directory from "../../data/hotlines/batangas.json";
import { selectHotlines } from "../resident/hotlines";

const text = {
  en: {
    title: "No offline copy yet",
    body: "Connect once with a location selected. ADYA then saves the forecast, maps and hazard result for that area so they work without signal.",
    hotlines: "Emergency hotlines",
    retry: "Try again",
  },
  fil: {
    title: "Wala pang offline na kopya",
    body: "Kumonekta nang isang beses habang may napiling lokasyon. Ise-save ng ADYA ang forecast, mapa at resulta ng hazard para sa lugar na iyon para gumana kahit walang signal.",
    hotlines: "Mga emergency hotline",
    retry: "Subukan muli",
  },
};

// Hotlines ship inside the app, so they work even before anything was saved.
export default function OfflineEmpty({ language = "en" }) {
  const t = text[language] ?? text.en;
  const hotlines = selectHotlines(directory, {
    philippines: true,
    batangas: true,
    municipalityId: null,
  });
  return (
    <main className="offline-empty">
      <h1>{t.title}</h1>
      <p>{t.body}</p>
      <button
        type="button"
        className="primary-button"
        onClick={() => location.reload()}
      >
        {t.retry}
      </button>
      <h2>{t.hotlines}</h2>
      <ul>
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
    </main>
  );
}
