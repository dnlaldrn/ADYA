import { useEffect, useRef, useState } from 'react';
import ResidentMap from './ResidentMap';
import AssessmentPanel from './AssessmentPanel';
import Icon from './Icon';
import { initialLayers, setHazardLayer, getAutomaticLayers } from './assessment';
import HeaderLocation from './HeaderLocation';
import './resident.css';
import { useHazardAssessment } from './useHazardAssessment';

export function ResidentHeader({ location, language, onLanguage, onLocationChange, focusLocation = false }) {
  const information = useRef(null);
  const [informationPage, setInformationPage] = useState('about');
  const labels = language === 'fil' ? { about: 'Tungkol', contact: 'Kontak', close: 'Isara' } : { about: 'About', contact: 'Contact', close: 'Close' };
  useEffect(() => { document.documentElement.lang = language === 'fil' ? 'fil' : 'en'; }, [language]);
  return <header className="resident-header"><div className="resident-brand"><span className="adya-wordmark">ADYA</span><span className="brand-description">Disaster insights<br />for safer communities</span></div><div className="header-location">{location && <HeaderLocation location={location} language={language} onLocationChange={onLocationChange} focusOnMount={focusLocation} />}</div>
    <nav className="header-information" aria-label={language === 'fil' ? 'Impormasyon' : 'Information'}>{['about', 'contact'].map(page => <button key={page} type="button" aria-haspopup="dialog" aria-controls="header-information-dialog" onClick={() => { setInformationPage(page); information.current.showModal(); }}>{labels[page]}</button>)}</nav>
    <nav className="language-switch" aria-label="Interface language"><button lang="en" aria-pressed={language === 'en'} onClick={() => onLanguage('en')}>English</button><span aria-hidden="true">|</span><button lang="fil" aria-pressed={language === 'fil'} onClick={() => onLanguage('fil')}>Filipino</button></nav>
    <dialog ref={information} id="header-information-dialog" className="header-information-dialog" aria-labelledby="header-information-title"><h2 id="header-information-title">{labels[informationPage]}</h2><form method="dialog"><button autoFocus>{labels.close}</button></form></dialog>
  </header>;
}

export default function ResidentAssessment({ location, language, onLanguage, onLocationChange, focusLocation }) {
  const { session, retry, refresh } = useHazardAssessment(location);
  const availability = Object.fromEntries(['flood','landslide','surge'].map(id => [id, Boolean(session.release?.hazards.find(hazard => hazard.hazardId === id)?.products.length)]));
  const [layers, setLayers] = useState(initialLayers);
  const [automatic, setAutomatic] = useState(true);
  const [assessmentOpen, setAssessmentOpen] = useState(true);
  const assessmentToggleLabel = language === 'fil' ? (assessmentOpen ? 'Itago ang assessment' : 'Ipakita ang assessment') : (assessmentOpen ? 'Hide assessment' : 'Show assessment');
  function onLayerChange(id, enabled) { setAutomatic(false); setLayers(current => setHazardLayer(current, id, enabled)); }
  function onZoomChange(zoom) { if (automatic) setLayers(current => getAutomaticLayers(zoom, current, availability)); }
  function onAutomaticChange(enabled, zoom) { setAutomatic(enabled); if (enabled) setLayers(current => getAutomaticLayers(zoom, current, availability)); }
  return <div className="resident-app">
    <a href="#resident-assessment" className="skip-link">Skip to assessment</a>
    <ResidentHeader location={location} language={language} onLanguage={onLanguage} onLocationChange={onLocationChange} focusLocation={focusLocation} />
    {session.release?.hazards.some(h=>h.sourceRecords.some(r=>r.usage==='demo'))&&<p className="private-demo-notice" role="status">Private Batangas demo</p>}
    <main className={`resident-workspace${assessmentOpen ? '' : ' assessment-hidden'}`} id="resident-assessment">
      <button className="assessment-toggle" aria-label={assessmentToggleLabel} title={assessmentToggleLabel} aria-expanded={assessmentOpen} aria-controls="assessment-panel-container" onClick={() => setAssessmentOpen(open => !open)}>
        <Icon name="chevron" size={21} className={assessmentOpen ? 'point-right' : 'point-left'} />
      </button>
      <ResidentMap location={location} onLocationChange={onLocationChange} release={session.release} assessment={session.assessment} layers={layers} onLayerChange={onLayerChange} language={language} automatic={automatic} onAutomaticChange={onAutomaticChange} onZoomChange={onZoomChange} />
      <div className="assessment-panel-slot" id="assessment-panel-container" aria-hidden={!assessmentOpen} inert={!assessmentOpen}>
        <div className="assessment-panel-content"><AssessmentPanel language={language} location={location} session={session} onRetry={retry} onRefresh={refresh} /></div>
      </div>
    </main>
  </div>;
}
