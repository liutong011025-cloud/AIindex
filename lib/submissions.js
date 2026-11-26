'use strict';

const {Pool} = require('pg');
const {MAX_DOCUMENT_BYTES, SubmissionError} = require('./submission-validation');

// Previously submitted records retain their consent metadata in the restricted directory.
const storedConsent = JSON.stringify({status: 'submitted', consents: {storage: true}});

let pool;
let schemaReady;

function database() {
  if (pool) return pool;
  const connectionString = [process.env.DATABASE_URL, process.env.POSTGRES_URL, process.env.POSTGRES_URL_NON_POOLING]
    .find(value => /^postgres(?:ql)?:\/\//i.test(value || ''));
  if (!connectionString) throw new SubmissionError(503, '資料庫連線尚未就緒，請暫存草稿後再試。');
  const url = new URL(connectionString);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.searchParams.set('sslmode', 'verify-full');
  }
  pool = new Pool({connectionString: url.toString(), max: 2, connectionTimeoutMillis: 10000, idleTimeoutMillis: 10000, allowExitOnIdle: true});
  pool.on('error', err => console.error('Postgres idle connection:', err.code || 'connection_error'));
  return pool;
}

async function createSchema(db) {
  const client = await db.connect();
  let broken = false;
  try {
    // The transaction lock also serializes the first requests from different Vercel instances.
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(186878852, 114923)');
    await client.query('CREATE SCHEMA IF NOT EXISTS aiindex_private');
    await client.query('CREATE TABLE IF NOT EXISTS aiindex_private.submissions (' +
      'sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, id text NOT NULL UNIQUE,' +
      'payload jsonb NOT NULL, received_at timestamptz NOT NULL DEFAULT now(), payload_bytes integer NOT NULL)');
    await client.query('CREATE TABLE IF NOT EXISTS aiindex_private.read_attempts (' +
      'client_key text PRIMARY KEY, attempts integer NOT NULL, expires_at timestamptz NOT NULL)');
    await client.query('CREATE INDEX IF NOT EXISTS read_attempts_expiry ON aiindex_private.read_attempts (expires_at)');
    await client.query('COMMIT');
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { broken = true; }
    throw error;
  } finally {
    client.release(broken);
  }
}

async function ready() {
  const db = database();
  if (!schemaReady) {
    schemaReady = createSchema(db).catch(error => {schemaReady = undefined; throw error;});
  }
  await schemaReady;
  return db;
}

async function submit(record) {
  const json = JSON.stringify(record);
  const bytes = Buffer.byteLength(json);
  if (bytes > MAX_DOCUMENT_BYTES) throw new SubmissionError(413, '整份紀錄上限為 3.5 MB，請以材料連結替代較大圖片。');
  const db = await ready();
  const inserted = await db.query('INSERT INTO aiindex_private.submissions (id,payload,payload_bytes) VALUES ($1,$2::jsonb,$3) ON CONFLICT (id) DO NOTHING RETURNING id', [record.id, json, bytes]);
  if (inserted.rowCount) return true;
  // A separate statement can see the winning transaction after a concurrent insert.
  const existing = await db.query('SELECT payload = $2::jsonb AS identical FROM aiindex_private.submissions WHERE id = $1', [record.id, json]);
  if (existing.rows[0]?.identical) return false;
  throw new SubmissionError(409, '此識別碼已提交。如需提供其他內容，請新增一份紀錄。');
}

async function list(cursor) {
  if (cursor != null && (typeof cursor !== 'string' || !/^[1-9][0-9]{0,18}$/.test(cursor) || BigInt(cursor) > 9223372036854775807n)) {
    throw new SubmissionError(400, '分頁位置不正確。');
  }
  const db = await ready();
  const candidates = await db.query('SELECT sequence,payload_bytes FROM aiindex_private.submissions WHERE payload @> $2::jsonb AND ($1::bigint IS NULL OR sequence < $1) ORDER BY sequence DESC LIMIT 51', [cursor ?? null, storedConsent]);
  const page = [];
  let size = 0;
  for (const row of candidates.rows) {
    // Leave room for the response envelope, timestamps and JSON escaping.
    if (page.length >= 50 || (page.length && size + row.payload_bytes > MAX_DOCUMENT_BYTES)) break;
    size += row.payload_bytes + 180;
    page.push(row.sequence);
  }
  if (!page.length) return {records: [], nextCursor: null};
  const result = await db.query('SELECT payload,received_at FROM aiindex_private.submissions WHERE sequence = ANY($1::bigint[]) AND payload @> $2::jsonb ORDER BY sequence DESC', [page, storedConsent]);
  const records = result.rows.map(row => {
    const received = row.received_at.toISOString();
    return {...row.payload, createdAt: received, updatedAt: received};
  });
  return {records, nextCursor: page.length < candidates.rowCount ? String(page.at(-1)) : null};
}

const retrySeconds = 600;
const attemptLimit = 10;

async function reserveAttempt(clientKey) {
  const db = await ready();
  await db.query('DELETE FROM aiindex_private.read_attempts WHERE expires_at <= now()');
  // Reserving before comparison enforces the limit even for simultaneous guesses.
  const result = await db.query(`
    INSERT INTO aiindex_private.read_attempts AS prior (client_key, attempts, expires_at)
    VALUES ($1, 1, now() + $2 * interval '1 second')
    ON CONFLICT (client_key) DO UPDATE SET attempts = prior.attempts + 1
    WHERE prior.attempts < $3
    RETURNING attempts`, [clientKey, retrySeconds, attemptLimit]);
  return result.rowCount === 1;
}

async function clearAttempts(clientKey) {
  const db = await ready();
  await db.query('DELETE FROM aiindex_private.read_attempts WHERE client_key = $1', [clientKey]);
}

module.exports = {submit, list, reserveAttempt, clearAttempts, retrySeconds};
