import Ajv from 'ajv';
import schema from './live-contract.schema.json' with { type: 'json' };
import { ContractError } from './hazard-contract.mjs';

const ajv = new Ajv({ allErrors: true, allowUnionTypes: true, validateFormats: false });
const check = ajv.compile(schema);
export function validateLiveEnvelope(value) {
  if (!check(value)) throw new ContractError(`Invalid live envelope: ${ajv.errorsText(check.errors)}`);
  return value;
}

// Status is decided here only; clients never infer freshness themselves.
export function liveEnvelope({ feed, kind, source }, entry, { staleMs, unavailableMs }, now = Date.now()) {
  const age = entry?.issuedAt ? now - Date.parse(entry.issuedAt) : Infinity;
  const status = age > unavailableMs ? 'unavailable' : age > staleMs ? 'stale' : 'ok';
  return validateLiveEnvelope({
    feed, kind, source,
    issuedAt: status === 'unavailable' ? null : entry.issuedAt,
    fetchedAt: entry?.fetchedAt ?? null,
    status,
    data: status === 'unavailable' ? null : entry.data,
  });
}
