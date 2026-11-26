'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {randomInt, randomBytes} = require('node:crypto');
const auth = require('../lib/admin');
const store = require('../lib/submissions');
const session = require('../api/session');

async function invoke(method, body, headers = {}) {
  const req = {method, body, headers: {origin:'https://index.example', host:'index.example', 'content-type':'application/json', ...headers}};
  const res = {headers:{}, setHeader(k,v){this.headers[k]=v;}, status(code){this.code=code; return this;}, json(data){this.data=data;}};
  await session(req,res);
  return res;
}

test('shared-code sessions require the code, same-origin request and independent signing key', async t => {
  const code = String(randomInt(100000,1000000));
  process.env.ACCESS_CODE = code;
  delete process.env.SESSION_SECRET;
  t.after(()=>{delete process.env.ACCESS_CODE; delete process.env.SESSION_SECRET;});
  assert.equal((await invoke('POST',{code})).code,503);
  process.env.SESSION_SECRET = randomBytes(32).toString('base64url');
  t.mock.method(store,'reserveAttempt',async()=>true);
  t.mock.method(store,'clearAttempts',async()=>{});
  assert.equal((await invoke('POST',{code},{origin:'https://another.example'})).code,403);
  assert.equal((await invoke('POST',{code},{origin:undefined})).code,403);
  assert.equal((await invoke('POST',{code},{'content-type':'text/plain'})).code,415);
  assert.equal((await invoke('POST',{code:'WRONG'})).code,401);
  const login = await invoke('POST',{code});
  assert.equal(login.code,200);
  const set = login.headers['Set-Cookie'];
  assert.match(login.headers['Cache-Control'],/no-store/);
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Max-Age=28800']) assert.ok(set.includes(flag));
  const cookie = set.split(';')[0];
  assert.equal((await invoke('GET',null,{cookie})).data.authenticated,true);
  const forged = cookie.replace(/.$/, v=>v==='A'?'B':'A');
  assert.equal(auth.canRead({headers:{cookie:forged}}),false);
  assert.equal(auth.canRead({headers:{cookie:cookie+'; '+cookie}}),false);
  const now = Date.now();
  const clock = t.mock.method(Date,'now',()=>now + 28801*1000);
  assert.equal(auth.canRead({headers:{cookie}}),false);
  clock.mock.restore();
  const logout = await invoke('DELETE',null,{cookie});
  assert.equal(logout.data.authenticated,false);
  assert.match(logout.headers['Set-Cookie'],/Max-Age=0$/);
  process.env.ACCESS_CODE = code==='999999'?'888888':'999999';
  assert.equal(auth.canRead({headers:{cookie}}),false);
});
