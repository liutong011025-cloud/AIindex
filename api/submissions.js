'use strict';

const {isAdmin, sameOrigin} = require('../lib/admin');
const {MAX_DOCUMENT_BYTES, normalizeSubmission, SubmissionError} = require('../lib/submission-validation');
const store = require('../lib/submissions');

function jsonBody(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new SubmissionError(415, '請使用 JSON 格式提交。');
  }
  let raw = req.body;
  const declared = Number(req.headers['content-length']);
  if (declared > MAX_DOCUMENT_BYTES) throw tooLarge();
  if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw) > MAX_DOCUMENT_BYTES) throw tooLarge();
    try { return JSON.parse(raw); }
    catch { throw new SubmissionError(400, 'JSON 資料格式不正確。'); }
  }
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') throw new SubmissionError(400, '請提供一份完整紀錄。');
  if (Buffer.byteLength(JSON.stringify(raw)) > MAX_DOCUMENT_BYTES) throw tooLarge();
  return raw;
}

function tooLarge() {
  return new SubmissionError(413, '整份紀錄上限為 3.5 MB，請以材料連結替代較大圖片。');
}

module.exports = async function submissions(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Cookie');
  try {
    if (req.method === 'POST') {
      const record = normalizeSubmission(jsonBody(req));
      const created = await store.submit(record);
      return res.status(created ? 201 : 200).json({ok: true, id: record.id});
    }
    if (!['GET', 'DELETE'].includes(req.method)) {
      res.setHeader('Allow', 'GET, POST, DELETE');
      throw new SubmissionError(405, '此端點不支援目前的操作。');
    }
    if (!await isAdmin(req)) throw new SubmissionError(401, '請先登入管理後台。');
    if (req.method === 'GET') return res.status(200).json(await store.list(req.query?.cursor));
    if (!sameOrigin(req)) throw new SubmissionError(403, '請從本站執行操作。');
    await store.removeVerification(jsonBody(req)?.id);
    return res.status(200).json({ok: true});
  } catch (error) {
    if (error instanceof SubmissionError) return res.status(error.status).json({error: error.message});
    console.error('Submission database operation:', error.code || 'unavailable');
    return res.status(503).json({error: '暫時無法連線資料庫。請稍後重試，或將表單儲存為草稿。'});
  }
};
