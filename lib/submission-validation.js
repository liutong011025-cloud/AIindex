'use strict';

const MAX_DOCUMENT_BYTES = 3584 * 1024;
const ACCESS_NOTICE_VERSION = 'domain-open-v1';
const IMAGE_LIMIT = 600 * 1024;
const TOOL_SOURCES = new Set(['官方', '第三方', '自研']);

class SubmissionError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function object(value) {
  if (!value || Array.isArray(value) || typeof value !== 'object') {
    throw new SubmissionError(400, '資料格式不正確。');
  }
  return value;
}

function text(value, max = 20000) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max || value.includes('\0') || !value.isWellFormed()) {
    throw new SubmissionError(400, '文字欄位過長或含有無法儲存的字元。');
  }
  return value;
}

function requiredText(value, label) {
  const result = text(value, 500).trim();
  if (!result) throw new SubmissionError(400, '請填寫' + label + '。');
  return result;
}

function array(value, max = 100) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > max) throw new SubmissionError(400, '清單格式或數量超出限制。');
  return value;
}

function id(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,96}$/.test(value)) {
    throw new SubmissionError(400, '紀錄識別碼格式不正確。');
  }
  return value;
}

function years(value) {
  if (value == null || value === '') return '';
  if (!['number', 'string'].includes(typeof value) || !Number.isFinite(Number(value)) || Number(value) < 0) {
    throw new SubmissionError(400, '年資必須是零或正數。');
  }
  return Number(value);
}

function material(value) {
  const item = object(value);
  const name = text(item.name, 4096);
  if (typeof item.url !== 'string') throw new SubmissionError(400, '缺少材料連結。');
  const url = item.url;
  if (url.startsWith('data:')) {
    if (url.length > Math.ceil(IMAGE_LIMIT / 3) * 4 + 48) throw new SubmissionError(413, '每張圖片上限為 600 KB。');
    const match = /^data:image\/(?:png|jpeg|gif|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
    if (!match || match[1].length % 4 !== 0 || Buffer.byteLength(match[1], 'base64') > IMAGE_LIMIT) {
      throw new SubmissionError(400, '請上傳有效的 PNG、JPEG、GIF 或 WebP 圖片。');
    }
  } else {
    let link;
    try { link = new URL(text(url, 4096)); } catch {}
    if (!link || !['https:', 'http:'].includes(link.protocol) || link.username || link.password) {
      throw new SubmissionError(400, '材料連結須為有效的 HTTP 或 HTTPS 網址。');
    }
  }
  return {name, url};
}

function practice(value) {
  const item = object(value);
  const result = {id: id(item.id), title: requiredText(item.title, '案例名稱')};
  for (const field of ['stage', 'scene', 'pain', 'workflow', 'metric', 'before', 'after', 'unit', 'effects', 'remaining', 'adaptation', 'product', 'next', 'role']) {
    const value = item[field];
    result[field] = Number.isFinite(value) && ['before', 'after'].includes(field) ? String(value) : text(value);
  }
  result.tools = array(item.tools).map(tool => {
    object(tool);
    if (!TOOL_SOURCES.has(tool.source)) throw new SubmissionError(400, '請選擇工具來源。');
    return {name: requiredText(tool.name, '工具名稱'), source: tool.source};
  });
  result.materials = array(item.materials).map(material);
  return result;
}

function uniqueIds(items) {
  const ids = new Set(items.map(item => item.id));
  if (ids.size !== items.length) throw new SubmissionError(400, '同一份紀錄內出現重複識別碼。');
  return ids;
}

function normalizeSubmission(value) {
  const input = object(value);
  if (input.status !== 'submitted' || input.isDemo === true) throw new SubmissionError(400, '只有正式提交的人才紀錄可入庫。');
  if (input.consents?.storage !== true) throw new SubmissionError(400, '請先確認同意資料入庫。');
  if (input.accessNoticeVersion !== ACCESS_NOTICE_VERSION) {
    throw new SubmissionError(400, '請重新開啟表單，閱讀並同意任何訪客可查看及匯出完整提交資料的說明。');
  }
  for (const choice of ['seminar', 'public']) {
    if (input.consents[choice] != null && typeof input.consents[choice] !== 'boolean') {
      throw new SubmissionError(400, '請確認各項授權選擇。');
    }
  }
  const result = {
    id: id(input.id),
    accessNoticeVersion: ACCESS_NOTICE_VERSION,
    status: 'submitted',
    name: requiredText(input.name, '姓名'),
    industry: requiredText(input.industry, '主要行業'),
    languages: [...new Set(array(input.languages, 50).map(v => text(v, 100)))],
    years: years(input.years),
    aiYears: years(input.aiYears),
    consents: {storage: true, seminar: input.consents.seminar === true, public: input.consents.public === true},
    cases: array(input.cases).map(practice)
  };
  for (const field of ['company', 'job', 'contact', 'secondaryIndustry', 'specialty']) result[field] = text(input[field], 2000);
  const caseIds = uniqueIds(result.cases);
  result.pains = array(input.pains, 200).map(pain => {
    object(pain);
    const caseId = text(pain.caseId, 96);
    if (caseId && !caseIds.has(caseId)) throw new SubmissionError(400, '痛點只可連結至同一位人才的案例。');
    return {id: id(pain.id), title: requiredText(pain.title, '痛點名稱'), description: text(pain.description), caseId};
  });
  uniqueIds(result.pains);
  return result;
}

module.exports = {ACCESS_NOTICE_VERSION, MAX_DOCUMENT_BYTES, normalizeSubmission, SubmissionError};
