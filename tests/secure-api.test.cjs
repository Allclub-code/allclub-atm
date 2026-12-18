const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const path = require('node:path');

const source = readFileSync(path.join(__dirname, '..', 'secure-api.js'), 'utf8');

function loadClient(fetch, startTimer = setTimeout) {
 const context = { window: {}, AbortController, clearTimeout, setTimeout: startTimer, fetch };
 vm.runInNewContext(source, context);
 return context.window.allclubAPI;
}

test('logout clears the local session immediately and discards an older response', async () => {
 let stateResponse;
 let revokedToken;
 const api = loadClient((_url, request) => {
  const { op } = JSON.parse(request.body);
  if (op === 'logout') {
   revokedToken = request.headers['x-allclub-session'];
   return Response.json({ ok: true });
  }
  return new Promise(resolve => { stateResponse = resolve; });
 });
 api.set('synthetic-session');
 const state = api.call('state');
 await api.logout();
 assert.equal(api.active(), false);
 assert.equal(revokedToken, 'synthetic-session');
 stateResponse(Response.json({ version: 7 }));
 await assert.rejects(state, { code: 'SESSION_CHANGED' });
});

test('a failed write is described as unconfirmed and is never retried', async () => {
 let requests = 0;
 const api = loadClient(async () => {
  requests++;
  throw Error('Connection lost');
 });
 await assert.rejects(api.call('action'), error => error.uncertain === true && /did not confirm/.test(error.message));
 assert.equal(requests, 1);
});

test('a timed-out read stops waiting', async () => {
 const api = loadClient((_url, request) => new Promise((_resolve, reject) => {
  request.signal.addEventListener('abort', () => reject(Error('Aborted')), { once: true });
 }), callback => setTimeout(callback, 0));
 await assert.rejects(api.call('state'), { message: 'The secure bank took too long to respond.' });
});

test('payload fields cannot replace the selected operation, and conflicts are reported', async () => {
 const api = loadClient(async (_url, request) => {
  assert.equal(JSON.parse(request.body).op, 'devSave');
  assert.equal(request.credentials, 'omit');
  return Response.json({ error: 'Bank state changed.' }, { status: 409 });
 });
 await assert.rejects(api.call('devSave', { op: 'logout' }), { message: 'Bank state changed.', status: 409 });
});
