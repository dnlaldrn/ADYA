import useCriticalFacilities from "../useCriticalFacilities";
import { useState } from "react";
import { ResidentHeader } from "../ResidentAssessment";
import DemoMap from "./DemoMap";
import DemoAssessmentPanel from "./DemoAssessmentPanel";
import Icon from "../Icon";
import { initialLayers, setHazardLayer, demoLocation } from "./fixtures";
export default function DemoAssessment({
  language,
  onLanguage,
  onLocationChange,
}) {
  const location = demoLocation;
  const facilityState = useCriticalFacilities(location);
  const [layers, setLayers] = useState(initialLayers);
  const [open, setOpen] = useState(true);
  return (
    <div className="resident-app">
      <ResidentHeader
        location={location}
        language={language}
        onLanguage={onLanguage}
        onLocationChange={onLocationChange}
      />
      <main className={`resident-workspace${open ? "" : " assessment-hidden"}`}>
        <button
          className="assessment-toggle"
          aria-label={open ? "Hide assessment" : "Show assessment"}
          aria-expanded={open}
          aria-controls="assessment-panel-container"
          onClick={() => setOpen((value) => !value)}
        >
          <Icon
            name="chevron"
            size={21}
            className={open ? "point-right" : "point-left"}
          />
        </button>
        <DemoMap
          facilityState={facilityState}
          location={location}
          language={language}
          layers={layers}
          onLayerChange={(id, enabled) =>
            setLayers((current) => setHazardLayer(current, id, enabled))
          }
        />
        <div
          className="assessment-panel-slot"
          id="assessment-panel-container"
          aria-hidden={!open}
          inert={!open}
        >
          <div className="assessment-panel-content">
            <DemoAssessmentPanel
              facilityState={facilityState}
              location={location}
              language={language}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
