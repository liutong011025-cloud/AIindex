(() => {
  'use strict';

  const draftsKey = 'fieldnotes.talent.drafts.v4';
  const openDraftsKey = 'fieldnotes.talent.drafts.v3';
  const privateDraftsKey = 'fieldnotes.talent.drafts.v2';
  const previousKey = 'fieldnotes.talent.records.v1';
  const maxBytes = 3.5 * 1024 * 1024;
  const draftError = '無法儲存本機草稿。請檢查瀏覽器儲存權限或減少圖片。';

  function readDrafts() {
    const raw = localStorage.getItem(draftsKey);
    if (raw !== null) {
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) throw new Error(draftError);
      return list;
    }
    const previous = JSON.parse(localStorage.getItem(openDraftsKey) ?? localStorage.getItem(privateDraftsKey) ?? localStorage.getItem(previousKey) ?? '[]');
    if (!Array.isArray(previous)) throw new Error(draftError);
    // Both drafts and "submitted" rows from the local-only version stayed on this device.
    // Renewal of consent is required before sending either to the new database.
    const drafts = previous.filter(record => record && !record.isDemo &&
      typeof record.id === 'string' && !record.id.startsWith('demo-') &&
      Array.isArray(record.cases) && Array.isArray(record.pains)).map(record => ({
        ...record,
        status: 'draft',
        consents: {storage: false, seminar: false, public: false}
      }));
    localStorage.setItem(draftsKey, JSON.stringify(drafts));
    return drafts;
  }

  function changeDraft(record, remove = false) {
    const next = readDrafts().filter(entry => entry.id !== record.id);
    if (!remove) {
      const draft = {...record, status: 'draft'};
      delete draft.accessNoticeVersion;
      next.unshift(draft);
    }
    try {
      localStorage.setItem(draftsKey, JSON.stringify(next));
    } catch {
      throw new Error(draftError);
    }
  }

  async function request(path, method = 'GET', body) {
    const options = {method, credentials: 'same-origin', cache: 'no-store',
      headers: {Accept: 'application/json'}};
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await fetch(path, options);
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      const message = response.status === 413 ? '整份紀錄太大，請減少圖片或改用材料連結。'
        : typeof payload?.error === 'string' ? payload.error : '未能連接服務，請稍後重試。';
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async function submit(record) {
    let draftSaved = true;
    try { changeDraft(record); } catch { draftSaved = false; }
    try {
      if (new Blob([JSON.stringify(record)]).size > maxBytes) {
        throw new Error('整份紀錄上限為 3.5 MiB，請減少圖片或改用材料連結。');
      }
      const receipt = await request('/api/submissions', 'POST', record);
      if (!receipt.ok || receipt.id !== record.id) throw new Error('未收到有效回執，請重試。');
    } catch (error) {
      const message = error instanceof TypeError ? '網絡連線中斷。' : error.message;
      throw new Error(message + (draftSaved ? ' 草稿已保留在本機。' : ' 請保留此視窗，本機空間不足或儲存權限受限。'));
    }
    try { changeDraft(record, true); return {draftCleared: true}; }
    catch { return {draftCleared: false}; }
  }

  async function getSubmissions() {
    const records = [];
    const cursors = new Set();
    let cursor;
    do {
      const page = await request('/api/submissions' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
      if (!Array.isArray(page.records)) throw new Error('無法讀取人才紀錄，請重新整理。');
      records.push(...page.records);
      cursor = page.nextCursor;
      if (cursor && cursors.has(cursor)) throw new Error('紀錄分頁異常，請重新整理。');
      if (cursor) cursors.add(cursor);
    } while (cursor);
    return records;
  }

  window.FieldnotesCloud = {readDrafts, changeDraft, draftsKey, submit, request, getSubmissions};
})();
