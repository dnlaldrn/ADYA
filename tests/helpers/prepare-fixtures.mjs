// Synthetic text exercises rendering only. It supplies no safety guidance or real approval.
export function syntheticGuideCatalog() {
  const sources = [{ id: 'synthetic-section', agency: 'Synthetic test agency', title: 'Synthetic test document', url: 'https://www.pagasa.dost.gov.ph/learning-tools/floods', section: 'Synthetic test section', accessedAt: '2026-11-17', publishedAt: null }];
  const guides = [];
  for (const hazardId of ['flood', 'landslide', 'surge']) {
    for (const phase of ['prepare', 'worsening', 'during', 'after']) {
      for (const language of ['en', 'fil']) {
        guides.push({ hazardId, phase, language, revision: `synthetic-${hazardId}-${phase}-${language}`, adaptation: language === 'fil' ? 'adya-translation' : 'adya-summary', review: { reviewedBy: 'Synthetic test reviewer', reviewedAt: phase === 'after' ? '2026-11-16' : '2026-11-15', evidenceRef: 'synthetic-only' }, steps: [1, 2, 3].map(number => ({ text: `Synthetic ${hazardId} ${phase} ${language} step ${number}.`, sourceIds: ['synthetic-section'] })) });
      }
    }
  }
  return { version: 'synthetic-test-only', sources, guides };
}
