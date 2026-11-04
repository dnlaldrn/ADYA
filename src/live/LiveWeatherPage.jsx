import { useState } from "react";
import Icon from "../resident/Icon";
import { ResidentHeader } from "../resident/ResidentAssessment";
import { useLiveFeed } from "./useLiveFeed";
import LiveCloudMap from "./LiveCloudMap";
import RainfallPanel from "./RainfallPanel";
import WarningsPanel from "./WarningsPanel";
import { useWarnings } from "./useWarnings";
import "../resident/resident.css";

const text = {
  en: {
    title: "Live weather",
    chooseLocation:
      "Choose a location in the header search to see its 14-day forecast.",
    back: "Back",
  },
  fil: {
    title: "Live na panahon",
    chooseLocation:
      "Pumili ng lokasyon sa paghahanap sa header para makita ang 14 araw na forecast.",
    back: "Bumalik",
  },
};

// Only for a ?live link opened before a location exists; otherwise the live map sits inside the assessment.
export default function LiveWeatherPage({ language, onLanguage, onBack }) {
  const t = text[language] ?? text.en;
  const warnings = useWarnings(null);
  const rain = useLiveFeed("rainfall");
  const [showRain, setShowRain] = useState(false);
  const [rainFailed, setRainFailed] = useState(false);
  return (
    <div className="resident-app live-page">
      <ResidentHeader language={language} onLanguage={onLanguage} />
      <main className="live-main" id="live-weather">
        <div className="live-heading">
          <button type="button" className="live-back" onClick={onBack}>
            <Icon name="back" size={18} />
            {t.back}
          </button>
          <h1>{t.title}</h1>
        </div>
        <WarningsPanel warnings={warnings} language={language} />
        <LiveCloudMap
          language={language}
          rainEnvelope={rain.envelope}
          showRain={showRain}
          onRainFailed={setRainFailed}
        />
        <div className="live-details">
          <RainfallPanel
            feed={rain}
            area={null}
            showRain={showRain}
            onToggle={setShowRain}
            tilesFailed={rainFailed}
            language={language}
          />
          <p className="live-note">{t.chooseLocation}</p>
        </div>
      </main>
    </div>
  );
}
