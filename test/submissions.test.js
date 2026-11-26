'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const handler = require('../api/submissions');
const {normalizeSubmission} = require('../lib/submission-validation');

function entry() {
  return {
    id: randomUUID(), name: '測試人才', contact:'contact@example.com', industry: '教育', status: 'submitted', accessNoticeVersion:'domain-open-v1',
    consents: {storage: true, public: false, seminar: true},
    cases: [{id:'practice-1', title:'課程設計', before:0, tools:[{name:'課程助手',source:'自研'}], materials:[]}],
    pains: [{id:'pain-1',title:'校對',caseId:'practice-1'}, {id:'pain-2',title:'排程',caseId:''}]
  };
}

async function request(method, body, headers = {}) {
  const response = {headers: {}, setHeader(k,v){this.headers[k] = v;}, status(n){this.code=n;return this;}, json(data){this.data=data;return this;}};
  await handler({method,body,headers:{'content-type':'application/json', ...headers}},response);
  return response;
}

test('captures linked/independent pains, zero baselines, tool sources and separate authorizations', () => {
  const row = normalizeSubmission(entry());
  assert.equal(row.pains[0].caseId, row.cases[0].id);
  assert.equal(row.pains[1].caseId, '');
  assert.equal(row.cases[0].before, '0');
  assert.equal(row.cases[0].tools[0].source, '自研');
  assert.equal(row.accessNoticeVersion, 'domain-open-v1');
  assert.deepEqual(row.consents, {storage:true, public:false, seminar:true});
});

test('server checks consent, mode, linked IDs, uploaded material and copied demos', () => {
  for (const change of [
    r => {delete r.accessNoticeVersion;}, r => {r.accessNoticeVersion = 'old';},
    r => {r.consents.storage = false;}, r => {r.consents.public = 'false';},
    r => {r.status = 'draft';}, r => {r.isDemo = true;},
    r => {r.cases.push(r.cases[0]);}, r => {r.pains[0].caseId = 'missing';},
    r => {r.cases[0].materials = [{name:'file',url:'data:text/html;base64,QQ=='}];}
  ]) {
    const row = entry();
    change(row);
    assert.throws(() => normalizeSubmission(row), err => err.status === 400);
  }
});

test('submissions cannot be removed through the public API', async () => {
  const unsupported = await request('DELETE');
  assert.equal(unsupported.code,405);
  assert.equal(unsupported.headers.Allow,'GET, POST');
});

test('public endpoint rejects unsupported content types, malformed JSON and oversized requests', async () => {
  assert.equal((await request('POST', entry(), {'content-type':'text/plain'})).code,415);
  assert.equal((await request('POST','{')).code,400);
  assert.equal((await request('POST',entry(),{'content-length':4*1024*1024})).code,413);
});

// Use a fresh, disposable loopback database for the SQL/concurrency test.
test('Postgres deduplicates retries and anonymous requests only return rows submitted under the public notice', {skip:!process.env.AIINDEX_TEST_DATABASE_URL}, async () => {
  const url = new URL(process.env.AIINDEX_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
  assert.equal(url.pathname, '/aiindex_test');
  process.env.DATABASE_URL = url.toString();
  const store = require('../lib/submissions');
  const r = entry();
  const row = normalizeSubmission(r);
  const oldRow = {...row, id: randomUUID(), name: '舊版內部測試'};
  delete oldRow.accessNoticeVersion;
  const {Client} = require('pg');
  const client = new Client({connectionString: url.toString()});
  await client.connect();
  try {
    const results = await Promise.all([store.submit(row),store.submit(row)]);
    assert.deepEqual(results.sort(),[false,true]);
    await assert.rejects(store.submit({...row,job:'不同內容'}), e => e.status === 409);
    const legacy = JSON.stringify(oldRow);
    await client.query('INSERT INTO aiindex_private.submissions(id,payload,payload_bytes) VALUES ($1,$2::jsonb,$3)',[oldRow.id,legacy,Buffer.byteLength(legacy)]);
    const page = await request('GET');
    assert.equal(page.code,200);
    assert.match(page.headers['Cache-Control'],/no-store/);
    assert.ok(!page.data.records.some(item=>item.id===oldRow.id));
    const saved = page.data.records.find(item=>item.id===r.id);
    assert.equal(saved.contact,row.contact);
    assert.ok(saved.createdAt);
    assert.deepEqual(saved.cases,row.cases);
    assert.deepEqual(saved.consents,row.consents);
    assert.deepEqual(saved.pains,row.pains);
    assert.deepEqual((await store.list('1')).records,[]);
  } finally {
    try {
      await client.query('DELETE FROM aiindex_private.submissions WHERE id = ANY($1::text[])',[[r.id,oldRow.id]]);
    } finally {
      await client.end();
    }
  }
});
