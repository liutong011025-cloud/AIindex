'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const session = require('../api/session');
const { isAdmin } = require('../lib/admin');

function request(method, overrides = {}) {
  const { headers, ...rest } = overrides;
  const req = {
    method, headers: { host: 'talent.example', origin: 'https://talent.example', 'content-type': 'application/json', ...headers },
    socket: { remoteAddress: '127.0.0.1' }, ...rest
  };
  const res = {
    headers: {}, setHeader(name, value) { this.headers[name] = value; },
    status(value) { this.code = value; return this; }, json(value) { this.body = value; }
  };
  session(req, res);
  return res;
}

test('Admin session enforces origin, cookie signature, expiry and server configuration', t => {
  const existing = process.env.ADMIN_PASSWORD;
  const secret = randomBytes(32).toString('base64url');
  process.env.ADMIN_PASSWORD = secret;
  t.after(() => {
    if (existing === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = existing;
  });

  assert.equal(request('GET').body.authenticated, false);
  const login = headers => request('POST', { headers, body: { password: secret } });
  assert.equal(login({ origin: 'https://unrelated.example' }).code, 403);
  assert.equal(login({ origin: undefined }).code, 403);
  assert.equal(login({ 'sec-fetch-site': 'cross-site' }).code, 403);
  assert.equal(login({ 'content-type': 'text/plain' }).code, 415);
  assert.equal(request('POST', { body: { password: 'wrong' } }).code, 401);

  const ok = login();
  assert.equal(ok.code, 200);
  assert.equal(ok.body.authenticated, true);
  assert.match(ok.headers['Cache-Control'], /no-store/);
  const set = ok.headers['Set-Cookie'];
  for (const attr of ['Path=/', 'Secure', 'HttpOnly', 'SameSite=Strict', 'Max-Age=28800']) assert.ok(set.includes(attr));
  const cookie = set.split(';')[0];
  assert.equal(cookie.includes(secret), false);
  assert.equal(isAdmin({ headers: { cookie } }), true);
  assert.equal(request('GET', { headers: { cookie } }).body.authenticated, true);
  const tampered = cookie.replace(/.$/, c => c === 'A' ? 'B' : 'A');
  assert.equal(isAdmin({ headers: { cookie: tampered } }), false);
  assert.equal(isAdmin({ headers: { cookie: cookie + '; ' + cookie } }), false);

  const now = Date.now();
  const clock = t.mock.method(Date, 'now', () => now + 8 * 60 * 60 * 1000 + 1000);
  assert.equal(isAdmin({ headers: { cookie } }), false);
  clock.mock.restore();

  const logout = request('DELETE', { headers: { cookie } });
  assert.equal(logout.body.authenticated, false);
  assert.match(logout.headers['Set-Cookie'], /Max-Age=0$/);
  assert.equal(isAdmin({ headers: { cookie: logout.headers['Set-Cookie'].split(';')[0] } }), false);
  process.env.ADMIN_PASSWORD = randomBytes(32).toString('base64url');
  assert.equal(isAdmin({ headers: { cookie } }), false);
  delete process.env.ADMIN_PASSWORD;
  assert.equal(login().code, 503);
  assert.equal(isAdmin({ headers: { cookie } }), false);
});

test('Repeated invalid logins are limited per client in the current instance', t => {
  const existing = process.env.ADMIN_PASSWORD;
  process.env.ADMIN_PASSWORD = randomBytes(32).toString('base64url');
  t.after(() => {
    if (existing === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = existing;
  });
  const options = { socket: { remoteAddress: '127.0.0.2' }, body: { password: 'wrong' } };
  for (let i = 0; i < 12; i++) assert.equal(request('POST', options).code, 401);
  const blocked = request('POST', options);
  assert.equal(blocked.code, 429);
  assert.ok(Number(blocked.headers['Retry-After']) > 0);
});
