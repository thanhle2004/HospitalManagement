import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

const source = await readFile(new URL('../public/patient-sw.js', import.meta.url), 'utf8');

function worker({ offline = false } = {}) {
  const handlers = {};
  const stores = new Map();
  const fetched = [];
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (key) => stores.delete(key),
    open: async (key) => {
      if (!stores.has(key)) stores.set(key, new Map());
      return {
        put: async (path, response) => stores.get(key).set(path, response),
        match: async (path) => stores.get(key).get(path)?.clone(),
      };
    },
  };
  vm.runInNewContext(source, {
    URL, Response, caches,
    fetch: async (request, options) => {
      fetched.push({ request, options });
      if (offline) throw new Error('offline');
      return new Response('static or network', { status: 200 });
    },
    self: {
      location: { origin: 'https://hospital.test' },
      addEventListener: (name, fn) => { handlers[name] = fn; },
      skipWaiting: async () => {}, clients: { claim: async () => {} },
    },
  });
  return {
    stores, fetched, caches,
    lifecycle: (name) => { let pending; handlers[name]({ waitUntil: (promise) => { pending = promise; } }); return pending; },
    request: (path, mode = 'cors', method = 'GET') => {
      let response;
      handlers.fetch({ request: { url: new URL(path, 'https://hospital.test').href, mode, method }, respondWith: (promise) => { response = promise; } });
      return response;
    },
    goOffline: () => { offline = true; },
  };
}

test('cache contains only five explicit public assets, fetched without credentials', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  const entries = [...sw.stores.values()][0];
  assert.equal(entries.size, 5);
  for (const path of entries.keys()) assert.match(path, /^\/patient-pwa\/v2\/(offline\.html|[a-z0-9-]+\.png)$/);
  for (const { options } of sw.fetched) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
  }
});

test('API, QR, RSC, staff and mutations are never intercepted or cached', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  for (const [path, mode, method] of [
    ['/api/patient/session', 'cors', 'GET'], ['/api/patient/backend/visits/me/private-id', 'cors', 'GET'],
    ['/api/patient/session', 'cors', 'DELETE'], ['/api/patient/backend/visits', 'cors', 'POST'],
    ['/patient/visits/private-id?_rsc=token', 'cors', 'GET'], ['/patient/qr.png?token=secret', 'cors', 'GET'],
    ['/login', 'navigate', 'GET'], ['/admin', 'navigate', 'GET'], ['/patient-other', 'navigate', 'GET'],
    ['https://backend.test/check-in', 'cors', 'POST'],
  ]) assert.equal(sw.request(path, mode, method), undefined, path);
  assert.equal([...sw.stores.values()][0].size, 5);
});

test('patient navigations are network-only; offline fallback never contains patient data', async () => {
  const sw = worker();
  await sw.lifecycle('install');
  await sw.request('/patient/visits/private-id', 'navigate');
  assert.equal(sw.fetched.at(-1).options.cache, 'no-store');
  assert.equal([...sw.stores.values()][0].size, 5);
  sw.goOffline();
  const response = await sw.request('/patient', 'navigate');
  assert.equal(await response.text(), 'static or network');
  const empty = worker({ offline: true });
  assert.equal((await empty.request('/patient/login', 'navigate')).status, 503);
});

test('activation removes only outdated caches owned by this patient worker', async () => {
  const sw = worker();
  await sw.caches.open('smart-hospital-patient-static-v0');
  await sw.caches.open('smart-hospital-patient-static-v1');
  await sw.caches.open('unrelated-app');
  await sw.lifecycle('install');
  await sw.lifecycle('activate');
  assert.deepEqual(await sw.caches.keys(), ['unrelated-app', 'smart-hospital-patient-static-v2']);
});
