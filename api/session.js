'use strict';

const {createHmac} = require('node:crypto');
const {isIP} = require('node:net');
const {credentials, codeMatches, sameOrigin, sessionCookie, clearSessionCookie, canRead} = require('../lib/admin');
const store = require('../lib/submissions');

function clientKey(req, key) {
  // Vercel overwrites this header at the edge. Off-platform use the actual peer address.
  const address = process.env.VERCEL
    ? req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for']
    : req.socket?.remoteAddress;
  const first = typeof address === 'string' ? address.split(',')[0].trim() : '';
  const ip = isIP(first) ? first : 'unknown';
  return createHmac('sha256', key).update('attempt-v1\0' + ip).digest('hex');
}

module.exports = async function session(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie, Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET') return res.status(200).json({authenticated: canRead(req)});
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({error: '此操作不適用。'});
  }
  if (!sameOrigin(req)) return res.status(403).json({error: '請從本站頁面操作。'});
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearSessionCookie());
    return res.status(200).json({authenticated: false});
  }
  const config = credentials();
  if (!config) return res.status(503).json({error: '存取碼尚未設定。'});
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    return res.status(415).json({error: '請使用 JSON 格式。'});
  }
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); }
    catch { return res.status(400).json({error: '請求格式不正確。'}); }
  }
  try {
    const bucket = clientKey(req, config.signingKey);
    if (!await store.reserveAttempt(bucket)) {
      res.setHeader('Retry-After', String(store.retrySeconds));
      return res.status(429).json({error: '嘗試次數過多，請於十分鐘後再試。'});
    }
    if (!codeMatches(body?.code, config.code)) {
      return res.status(401).json({authenticated: false, error: '存取碼不正確。'});
    }
    await store.clearAttempts(bucket);
    res.setHeader('Set-Cookie', sessionCookie(config.signingKey));
    return res.status(200).json({authenticated: true});
  } catch (error) {
    console.error('Reader access service:', error.code || 'unavailable');
    return res.status(503).json({error: '暫時無法驗證存取碼，請稍後再試。'});
  }
};
