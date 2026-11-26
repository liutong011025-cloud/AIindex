'use strict';

const { createHash, createHmac, randomBytes, timingSafeEqual } = require('node:crypto');

const cookieName = '__Host-aiindex_admin';
const sessionSeconds = 8 * 60 * 60;

function configuredPassword() {
  const value = process.env.ADMIN_PASSWORD;
  return typeof value === 'string' && Buffer.byteLength(value) >= 32 ? value : null;
}

function passwordMatches(candidate, secret) {
  if (!secret || typeof candidate !== 'string' || Buffer.byteLength(candidate) > 4096) return false;
  const digest = value => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(candidate), digest(secret));
}

function sign(payload, secret) {
  return createHmac('sha256', secret).update('aiindex/admin/session/v1\0').update(payload).digest();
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

function isAdmin(req) {
  const secret = configuredPassword();
  if (!secret) return false;
  const cookies = String(req.headers.cookie || '').split(';').map(value => value.trim());
  const matching = cookies.filter(part => part.startsWith(cookieName + '='));
  if (matching.length !== 1) return false;
  const token = matching[0].slice(cookieName.length + 1);
  const parts = /^(1\.(\d{10})\.[A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!parts) return false;
  const now = Math.floor(Date.now() / 1000);
  const expires = Number(parts[2]);
  if (expires <= now || expires > now + sessionSeconds) return false;
  const expected = sign(parts[1], secret).toString('base64url');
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
  configuredPassword,
  passwordMatches,
  sessionCookie,
  clearSessionCookie: () => serializeCookie('', 0),
  isAdmin,
  sameOrigin
};
