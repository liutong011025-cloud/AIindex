'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID, randomBytes, randomInt} = require('node:crypto');
const handler = require('../api/submissions');
const session = require('../api/session');
const {normalizeSubmission} = require('../lib/submission-validation');

function entry() {
  return {
    id: randomUUID(), name: '測試人才', contact:'contact@example.com', industry: '教育', status: 'submitted', accessNoticeVersion:'code-gated-v1',
    consents: {storage: true, public: false, seminar: true},
    cases: [{id:'practice-1', title:'課程設計', before:0, tools:[{name:'課程助手',source:'自研'}], materials:[]}],
    pains: [{id:'pain-1',title:'校對',caseId:'practice-1'}, {id:'pain-2',title:'排程',caseId:''}]
  };
}

async function request(method, body, headers = {}, endpoint = handler, ip = '127.0.0.1') {
  const response = {headers: {}, setHeader(k,v){this.headers[k] = v;}, status(n){this.code=n;return this;}, json(data){this.data=data;return this;}};
  await endpoint({method,body,socket:{remoteAddress:ip},
    headers:{host:'talent.example', origin:'https://talent.example', 'content-type':'application/json', ...headers}},response);
  return response;
}

test('captures linked/independent pains, zero baselines, tool sources and separate authorizations', () => {
  const row = normalizeSubmission(entry());
  assert.equal(row.pains[0].caseId, row.cases[0].id);
  assert.equal(row.pains[1].caseId, '');
  assert.equal(row.cases[0].before, '0');
  assert.equal(row.cases[0].tools[0].source, '自研');
  assert.equal(row.accessNoticeVersion, 'code-gated-v1');
  assert.deepEqual(row.consents, {storage:true, public:false, seminar:true});
});

test('server checks consent, mode, linked IDs, uploaded material and copied demos', () => {
  for (const change of [
    r => {delete r.accessNoticeVersion;}, r => {r.accessNoticeVersion = 'domain-open-v1';},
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

test('unauthenticated clients cannot read or remove submissions', async () => {
  assert.equal((await request('GET')).code,401);
  assert.equal((await request('GET',undefined,{cookie:'bad=value'})).code,401);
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
test('Postgres preserves public submissions, gated exports, earlier consent and concurrent attempt limits', {skip:!process.env.AIINDEX_TEST_DATABASE_URL}, async () => {
  const url = new URL(process.env.AIINDEX_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
  assert.equal(url.pathname, '/aiindex_test');
  process.env.DATABASE_URL = url.toString();
  const store = require('../lib/submissions');
  const r = entry();
  const row = normalizeSubmission(r);
  const oldRow = {...row, id: randomUUID(), name: '舊版內部測試'};
  delete oldRow.accessNoticeVersion;
  const openRow = {...row, id: randomUUID(), accessNoticeVersion: 'domain-open-v1'};
  const draft = {...row, id: randomUUID(), status:'draft'};
  const unconsented = {...row, id: randomUUID(), consents:{storage:false}};
  const {Client} = require('pg');
  const client = new Client({connectionString: url.toString()});
  await client.connect();
  try {
    const results = await Promise.all([store.submit(row),store.submit(row)]);
    assert.deepEqual(results.sort(),[false,true]);
    await assert.rejects(store.submit({...row,job:'不同內容'}), e => e.status === 409);
    for (const stored of [oldRow,openRow,draft,unconsented]) {
      const json = JSON.stringify(stored);
      await client.query('INSERT INTO aiindex_private.submissions(id,payload,payload_bytes) VALUES ($1,$2::jsonb,$3)',[stored.id,json,Buffer.byteLength(json)]);
    }
    const publicWrite = await request('POST',r);
    assert.equal(publicWrite.code,200);
    assert.equal((await request('GET')).code,401);
    const code = String(randomInt(100000,1000000));
    process.env.ACCESS_CODE = code;
    process.env.SESSION_SECRET = randomBytes(32).toString('base64url');
    const failed = await Promise.all(Array.from({length:11},()=>request('POST',{code:'wrong'},{},session,'127.0.0.2')));
    assert.equal(failed.filter(res=>res.code===401).length,10);
    assert.equal(failed.filter(res=>res.code===429).length,1);
    assert.equal((await request('POST',{code},{},session,'127.0.0.2')).code,429);
    const login = await request('POST',{code},{},session);
    assert.equal(login.code,200);
    const cookie = login.headers['Set-Cookie'].split(';')[0];
    const page = await request('GET',undefined,{cookie});
    assert.equal(page.code,200);
    assert.match(page.headers['Cache-Control'],/no-store/);
    for (const stored of [oldRow,openRow]) assert.ok(page.data.records.some(item=>item.id===stored.id));
    for (const stored of [draft,unconsented]) assert.ok(!page.data.records.some(item=>item.id===stored.id));
    const saved = page.data.records.find(item=>item.id===r.id);
    assert.equal(saved.contact,row.contact);
    assert.ok(saved.createdAt);
    assert.deepEqual(saved.cases,row.cases);
    assert.deepEqual(saved.consents,row.consents);
    assert.deepEqual(saved.pains,row.pains);
    assert.deepEqual((await store.list('1')).records,[]);
  } finally {
    try {
      await client.query('DELETE FROM aiindex_private.submissions WHERE id = ANY($1::text[])',[[r.id,oldRow.id,openRow.id,draft.id,unconsented.id]]);
    } finally {
      await client.end();
    }
  }
});
