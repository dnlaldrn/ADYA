import { useState } from 'react';
import { ResidentHeader } from '../ResidentAssessment';
import ResidentMap from './ResidentMap';
import AssessmentPanel from './AssessmentPanel';
import Icon from '../Icon';
import { initialLayers, setHazardLayer, getAutomaticLayers, demoLocation } from './fixtures';
export default function DemoAssessment({ language, onLanguage, onLocationChange }) {
  const location = demoLocation;
  const [layers, setLayers] = useState(initialLayers);
  const [automatic, setAutomatic] = useState(true);
  const [open, setOpen] = useState(true);
  return <div className="resident-app"><ResidentHeader location={location} language={language} onLanguage={onLanguage} onLocationChange={onLocationChange} /><main className={`resident-workspace${open ? '' : ' assessment-hidden'}`}><button className="assessment-toggle" aria-label={open ? 'Hide assessment' : 'Show assessment'} aria-expanded={open} aria-controls="assessment-panel-container" onClick={() => setOpen(value => !value)}><Icon name="chevron" size={21} className={open ? 'point-right' : 'point-left'} /></button><ResidentMap location={location} language={language} layers={layers} automatic={automatic} onLayerChange={(id, enabled) => { setAutomatic(false); setLayers(current => setHazardLayer(current, id, enabled)); }} onZoomChange={zoom => { if (automatic) setLayers(current => getAutomaticLayers(zoom, current)); }} onAutomaticChange={(enabled, zoom) => { setAutomatic(enabled); if (enabled) setLayers(current => getAutomaticLayers(zoom, current)); }} /><div className="assessment-panel-slot" id="assessment-panel-container" aria-hidden={!open} inert={!open}><div className="assessment-panel-content"><AssessmentPanel location={location} language={language} /></div></div></main></div>;
}
