import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFacilities } from '../../src/resident/loadFacilities.js';
import { facilityQuery } from '../../src/resident/mapFacilities.js';

const location = { lat: 14, lon: 121 };
const hospital = { type: 'node', id: 1, ...location, tags: { amenity: 'hospital' } };
const success = () => Response.json({ elements: [hospital] });

test('facility connection uses the working browser GET endpoint with the full query', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => success());
  await loadFacilities(location, new AbortController().signal);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(options.method ?? 'GET', 'GET');
  assert.equal(new URL(url).origin, 'https://maps.mail.ru');
  assert.equal(new URL(url).searchParams.get('data'), facilityQuery(location));
});

test('valid primary result needs one request; an empty result is not an outage', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ elements: [] }));
  assert.deepEqual(await loadFacilities(location, new AbortController().signal), []);
  assert.equal(fetch.mock.callCount(), 1);
});

for (const failure of [
  () => new Response('', { status: 406 }),
  () => { throw new TypeError('Failed to fetch'); },
  () => Response.json({ elements: [], remark: 'runtime error: timeout' }),
  () => new Response('<html>upstream error</html>'),
]) {
  test(`fallback recovers from ${failure.toString()}`, async t => {
    let requests = 0;
    const fetch = t.mock.method(globalThis, 'fetch', async () => ++requests === 1 ? failure() : success());
    const facilities = await loadFacilities(location, new AbortController().signal);
    assert.equal(facilities[0].id, 'node/1');
    assert.equal(fetch.mock.callCount(), 2);
    assert.notEqual(fetch.mock.calls[0].arguments[0], fetch.mock.calls[1].arguments[0]);
    assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get('data'), new URL(fetch.mock.calls[1].arguments[0]).searchParams.get('data'));
  });
}

test('a primary timeout leaves the fallback with a fresh timeout', async t => {
  let deadlines = 0;
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    assert.equal(milliseconds, 25000);
    return ++deadlines === 1
      ? AbortSignal.abort(new DOMException('Timed out', 'TimeoutError'))
      : new AbortController().signal;
  });
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    signal.throwIfAborted();
    return success();
  });
  assert.equal((await loadFacilities(location, new AbortController().signal))[0].id, 'node/1');
  assert.equal(deadlines, 2);
});

test('both providers failing rejects instead of returning an empty directory', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  await assert.rejects(loadFacilities(location, new AbortController().signal), /unavailable/);
  assert.equal(fetch.mock.callCount(), 2);
});

test('changing location cancels the request without contacting another provider', async t => {
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    controller.abort();
    signal.throwIfAborted();
  });
  await assert.rejects(loadFacilities(location, controller.signal), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 1);
});
