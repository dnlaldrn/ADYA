import { createServer } from 'node:http';
import { ContractError, validateRequest, validateManifest, validateAssessment } from '../../shared/hazard-contract.mjs';
import { assessPoint as defaultAssessment, ReleaseUnavailable } from '../hazards/assess.mjs';
import { createLogger } from './logging.mjs';
function reply(response, status, body, cache = 'no-store') { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' }); response.end(JSON.stringify(body)); }
async function readBody(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new ContractError('Expected JSON body');
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > 4096) throw new ContractError('Assessment body too large'); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new ContractError('Invalid JSON'); }
}
export function createApp({ store, assessPoint = defaultAssessment, logger = createLogger(), clock } = {}) {
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (request, response) => {
    let releaseId = null;
    try {
      if (request.url === '/api/hazard-releases/current' && request.method === 'GET') {
        const manifest = await store.getCurrentRelease();
        if (!manifest) throw new ReleaseUnavailable();
        return reply(response, 200, validateManifest(manifest), 'no-cache');
      }
      if (request.url?.startsWith('/api/assessments?')) throw new ContractError('Coordinates must be in request body');
      if (request.url === '/api/assessments' && request.method === 'POST') {
        const input = validateRequest(await readBody(request)); releaseId = input.releaseId;
        const assessment = validateAssessment(await assessPoint(input, { store, diagnostic: (name, fields) => logger.event(name, fields), clock }));
        if (assessment.releaseId !== input.releaseId || assessment.point.latitude !== input.latitude || assessment.point.longitude !== input.longitude) throw new Error('Inconsistent assessment context');
        return reply(response, 200, assessment);
      }
      reply(response, 404, { error: { code: 'not_found', retryable: false } });
    } catch (error) {
      if (error instanceof ContractError) { logger.event('invalid_request'); return reply(response, 400, { error: { code: 'invalid_request', retryable: false } }); }
      if (error instanceof ReleaseUnavailable) return reply(response, 503, { error: { code: 'release_unavailable', retryable: true, releaseId } });
      logger.event('service_unavailable', { releaseId });
      reply(response, 503, { error: { code: 'service_unavailable', retryable: true, releaseId } });
    }
  });
}
