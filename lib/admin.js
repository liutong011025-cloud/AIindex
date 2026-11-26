'use strict';

const { createHash, createHmac, randomBytes, timingSafeEqual } = require('node:crypto');

const cookieName = '__Host-aiindex_reader';
const sessionSeconds = 8 * 60 * 60;

function credentials() {
  const code = process.env.ACCESS_CODE;
  const secret = process.env.SESSION_SECRET;
  if (!/^\d{6}$/.test(code || '') || !secret || Buffer.byteLength(secret) < 32) return null;
  // A distinct high-entropy signing secret keeps the shared code out of cookies.
  // Binding that secret to the configured code invalidates sessions on code changes.
  const signingKey = createHmac('sha256', secret).update('aiindex-reader-v1\0' + code).digest();
  return {code, signingKey};
}

function codeMatches(candidate, code) {
  if (typeof candidate !== 'string' || !/^\d{6}$/.test(candidate)) return false;
  const digest = value => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(candidate), digest(code));
}

function sign(payload, secret) {
  return createHmac('sha256', secret).update('aiindex/reader/session/v1\0').update(payload).digest();
}

function sessionCookie(secret) {
  const expires = Math.floor(Date.now() / 1000) + sessionSeconds;
  const payload = '1.' + expires + '.' + randomBytes(18).toString('base64url');
  const signature = sign(payload, secret).toString('base64url');
  return serializeCookie(payload + '.' + signature, sessionSeconds);
}

function serializeCookie(value, maxAge) {
  return cookieName + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
}

function canRead(req) {
  const config = credentials();
  if (!config) return false;
  const cookies = String(req.headers.cookie || '').split(';').map(value => value.trim());
  const matching = cookies.filter(part => part.startsWith(cookieName + '='));
  if (matching.length !== 1) return false;
  const token = matching[0].slice(cookieName.length + 1);
  const parts = /^(1\.(\d{10})\.[A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!parts) return false;
  const now = Math.floor(Date.now() / 1000);
  const expires = Number(parts[2]);
  if (expires <= now || expires > now + sessionSeconds) return false;
  const expected = sign(parts[1], config.signingKey).toString('base64url');
  return timingSafeEqual(Buffer.from(parts[3], 'ascii'), Buffer.from(expected, 'ascii'));
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || typeof req.headers.host !== 'string') return false;
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite && fetchSite !== 'same-origin') return false;
  try {
    const url = new URL(origin);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const allowedProtocol = url.protocol === 'https:' || (local && !process.env.VERCEL && url.protocol === 'http:');
    return allowedProtocol && url.origin === origin && url.host.toLowerCase() === req.headers.host.toLowerCase();
  } catch {
    return false;
  }
}

module.exports = {
  credentials,
  codeMatches,
  sessionCookie,
  clearSessionCookie: () => serializeCookie('', 0),
  canRead,
  sameOrigin
};
