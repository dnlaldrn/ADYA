import catalog from '../../data/preparedness/guides.json' with { type: 'json' };
import { hazardIds, pickScenario } from '../../shared/hazard-contract.mjs';
import { presentHazard } from './presentation.js';

export const guideCatalog = catalog;
export const preparePhases = ['prepare', 'worsening', 'during', 'after'];
export const prepareCopy = {
  en: {
    title: 'Prepare', browse: 'Browse preparation guides for each hazard.',
    hazard: 'Hazard', phase: 'Preparation phase',
    hazards: { flood: 'Flood', landslide: 'Landslide', surge: 'Storm surge' },
    phases: { prepare: 'Prepare now', worsening: 'When conditions worsen', during: 'During the event', after: 'After the event' },
    suggested: 'Suggested from your assessment', choose: 'Choose a hazard to browse preparation guides.',
    unavailable: 'Reviewed guidance is not yet available for this hazard, phase and language.',
    sources: 'Official references', connection: 'Opens another tab. Connection required.',
    reviewed: 'Content reviewed', version: 'App guide catalog', revision: 'Guide revision', language: 'Language',
    languages: { en: 'English', fil: 'Filipino' },
    adaptations: { 'agency-text': 'Agency-issued wording', 'adya-summary': 'ADYA summary of agency guidance', 'adya-translation': 'ADYA translation of agency guidance' },
    back: 'Back', open: 'Open preparation guides',
  },
  fil: {
    title: 'Maghanda', browse: 'Basahin ang mga gabay sa paghahanda para sa bawat hazard.',
    hazard: 'Hazard', phase: 'Yugto ng paghahanda',
    hazards: { flood: 'Baha', landslide: 'Pagguho ng lupa', surge: 'Daluyong ng bagyo' },
    phases: { prepare: 'Maghanda ngayon', worsening: 'Kapag lumalala ang sitwasyon', during: 'Habang may sakuna', after: 'Pagkatapos ng sakuna' },
    suggested: 'Mga mungkahi mula sa inyong assessment', choose: 'Pumili ng hazard para basahin ang mga gabay sa paghahanda.',
    unavailable: 'Wala pang nasuring gabay para sa hazard, yugto at wikang ito.',
    sources: 'Mga opisyal na sanggunian', connection: 'Magbubukas sa ibang tab. Kailangan ng koneksyon.',
    reviewed: 'Petsa ng pagsusuri', version: 'Katalogo ng gabay ng app', revision: 'Rebisyon ng gabay', language: 'Wika',
    languages: { en: 'English', fil: 'Filipino' },
    adaptations: { 'agency-text': 'Teksto mula sa ahensya', 'adya-summary': 'Buod ng ADYA mula sa gabay ng ahensya', 'adya-translation': 'Salin ng ADYA mula sa gabay ng ahensya' },
    back: 'Bumalik', open: 'Buksan ang mga gabay sa paghahanda',
  },
};

export function getGuide(catalog, hazardId, phase, language) {
  return catalog.guides.find(guide => guide.hazardId === hazardId && guide.phase === phase && guide.language === language) ?? null;
}

export function suggestedGuides(assessment, release, language = 'en') {
  if (!assessment?.releaseId || assessment.releaseId !== release?.releaseId ||
      !Array.isArray(assessment.hazards) || !Array.isArray(release.hazards)) return [];
  try {
    return hazardIds.flatMap(hazardId => {
      const entry = assessment.hazards.find(item => item.hazardId === hazardId);
      const packages = release.hazards.find(item => item.hazardId === hazardId);
      if (!entry || !packages) return [];
      const result = pickScenario(entry);
      const pkg = result && pickScenario(packages, result.scenario.id);
      if (!result || !pkg || result.hazardId !== hazardId || pkg.hazardId !== hazardId ||
          !result.datasetId || result.datasetId !== pkg.datasetId ||
          !result.datasetVersion || result.datasetVersion !== pkg.datasetVersion ||
          JSON.stringify(result.scenario) !== JSON.stringify(pkg.scenario)) return [];
      const view = presentHazard(result, language, pkg);
      return ['available', 'source'].includes(view.indicator)
        ? [{ hazardId, label: view.label, description: view.description }] : [];
    });
  } catch {
    return [];
  }
}
