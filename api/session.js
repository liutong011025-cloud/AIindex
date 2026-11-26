'use strict';

const {
  configuredPassword, passwordMatches, sessionCookie, clearSessionCookie, isAdmin, sameOrigin
} = require('../lib/admin');

// Each warm function instance bounds its failed attempts and stored client keys.
const failures = new Map();
const attemptWindow = 10 * 60 * 1000;
const maxClients = 1024;
const maxAttempts = 12;

function login(req, res) {
  const secret = configuredPassword();
  if (!secret) return res.status(503).json({ error: '管理員登入尚未設定，請聯絡網站管理員。' });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    return res.status(415).json({ error: '請以 JSON 格式登入。' });
  }

  const ip = (process.env.VERCEL && req.headers['x-vercel-forwarded-for']) || req.socket?.remoteAddress || 'local';
  const now = Date.now();
  let attempt = failures.get(ip);
  if (attempt && attempt.until <= now) {
    failures.delete(ip);
    attempt = null;
  }
  if (attempt && attempt.count >= maxAttempts) {
    res.setHeader('Retry-After', String(Math.ceil((attempt.until - now) / 1000)));
    return res.status(429).json({ error: '登入嘗試次數過多，請稍後再試。' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: '無法讀取登入請求。' }); }
  }
  if (!passwordMatches(body?.password, secret)) {
    if (!attempt) {
      if (failures.size >= maxClients) failures.delete(failures.keys().next().value);
      attempt = { count: 0, until: now + attemptWindow };
      failures.set(ip, attempt);
    }
    attempt.count++;
    return res.status(401).json({ authenticated: false, error: '管理員密碼不正確。' });
  }

  failures.delete(ip);
  res.setHeader('Set-Cookie', sessionCookie(secret));
  return res.status(200).json({ authenticated: true });
}

module.exports = function session(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie, Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'GET') return res.status(200).json({ authenticated: isAdmin(req) });
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: '此操作不適用。' });
  }
  if (!sameOrigin(req)) return res.status(403).json({ error: '請從本站的管理員頁面操作。' });
  if (req.method === 'POST') return login(req, res);
  res.setHeader('Set-Cookie', clearSessionCookie());
  return res.status(200).json({ authenticated: false });
};
