import { useState } from 'react';
import { hazardIds } from '../../shared/hazard-contract.mjs';
import { guideCatalog, getGuide, prepareCopy, preparePhases, suggestedGuides } from './prepare.js';
import './prepare.css';
import Icon from './Icon';

export default function PreparePanel({
  language,
  location = null,
  assessment = null,
  release = null,
  headingRef,
}) {
  const text = prepareCopy[language];
  const suggestions = suggestedGuides(assessment, release, language);
  const [hazard, setHazard] = useState(() => suggestions[0]?.hazardId ?? 'flood');
  const [phase, setPhase] = useState('prepare');
  const guide = getGuide(guideCatalog, hazard, phase, language);
  const sourceIds = new Set(guide?.steps.flatMap(step => step.sourceIds));
  const sources = [...new Map(guideCatalog.sources
    .filter(source => sourceIds.has(source.id))
    .map(source => [source.url, source])).values()];
  function sourceLink(source) {
    if (!source.url.startsWith('https://')) return null;
    return (
      <a
        href={source.url}
        target="_blank"
        rel="noreferrer"
        aria-label={`${source.agency} · ${source.title}. ${text.connection}`}
      >
        {source.agency} · {source.title}
      </a>
    );
  }

  return (
    <div className="prepare-view" lang={language} data-catalog-version={guideCatalog.version}>
      <h2 ref={headingRef} tabIndex={-1}>{text.title}</h2>
      {location?.label && <p className="prepare-location">{location.label}</p>}
      {suggestions.length ? (
        <section className="prepare-suggestions" aria-labelledby="prepare-suggested">
          <h3 id="prepare-suggested">{text.suggested}</h3>
          <ul>
            {suggestions.map(suggestion => (
              <li key={suggestion.hazardId}>
                <button
                  type="button"
                  onClick={() => {
                    setHazard(suggestion.hazardId);
                    setPhase('prepare');
                  }}
                >
                  <strong>{text.hazards[suggestion.hazardId]}</strong> · {suggestion.label}
                  <span>{suggestion.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : <p>{text.choose}</p>}
      <div className="prepare-controls">
        <label htmlFor="prepare-hazard">{text.hazard}</label>
        <select id="prepare-hazard" value={hazard} onChange={event => setHazard(event.target.value)}>
          {hazardIds.map(id => <option key={id} value={id}>{text.hazards[id]}</option>)}
        </select>
        <label htmlFor="prepare-phase">{text.phase}</label>
        <select id="prepare-phase" value={phase} onChange={event => setPhase(event.target.value)}>
          {preparePhases.map(id => <option key={id} value={id}>{text.phases[id]}</option>)}
        </select>
      </div>
      <section className="prepare-guide" aria-labelledby="prepare-guide-title">
        <h3 id="prepare-guide-title">{text.hazards[hazard]} · {text.phases[phase]}</h3>
        {guide ? (
          <>
            <ol className="prepare-steps" role="list">
              {guide.steps.map((step, index) => (
                <li key={index}>
                  <span className="prepare-step-icon"><Icon name={step.icon ?? 'clipboard'} size={22} /></span>
                  <div className="prepare-step-content">
                    <p className="prepare-step-title">{step.text}</p>
                    {step.detail && <p className="prepare-step-detail">{step.detail}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </>
        ) : <p className="prepare-unavailable" role="status">{text.unavailable}</p>}
      </section>
      {sources.length > 0 && (
        <footer className="prepare-guide-sources" aria-label={text.sources}>
          {sources.map(source => <div key={source.url}>{sourceLink(source)}</div>)}
        </footer>
      )}
    </div>
  );
}
