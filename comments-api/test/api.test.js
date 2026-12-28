import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';

const SITE = 'https://littleartistgallery.com';
const URL_ = 'https://api.test/v1/comments';
// Runs the real migration and queries on SQLite, the engine D1 uses.
function setup({ perVisitor = 1000 } = {}) {
  const db = new DatabaseSync(':memory:');
  for (const f of ['0001_comments', '0002_notifications'])
    db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8'));
  const seen = {};
  const limiter = (max) => ({ limit: async ({ key }) => ({ success: (seen[key] = (seen[key] || 0) + 1) <= max }) });
  const DB = { prepare(sql) {
    let args = [];
    return { bind(...a) { args = a; return this; },
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => ({ meta: { changes: db.prepare(sql).run(...args).changes } }) };
  } };
  const sent = []; const mail = { down: false };
  const EMAIL = { send: async (m) => { if (mail.down) throw new Error('down'); sent.push(m); } };
  const jobs = []; const ctx = { waitUntil: (p) => jobs.push(p) };
  const env = { EMAIL, OWNER_EMAIL: 'owner@example.com', DB, PER_VISITOR: limiter(perVisitor), EVERYONE: limiter(1000) };
  const call = (method, { url = URL_, body, headers = {} } = {}) => worker.fetch(new Request(url, {
    method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { Origin: SITE, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', ...headers } }), env, ctx);
  return { db, call, sent, mail, settle: () => Promise.all(jobs), cron: () => worker.scheduled({}, env) };
}
const c = (o = {}) => ({ id: crypto.randomUUID(), name: 'Gran', message: 'Lovely!', ...o });

test('a comment appears immediately', async () => {
  const { call } = setup();
  assert.equal((await call('POST', { body: c() })).status, 201);
  const r = await (await call('GET')).json();
  assert.deepEqual(Object.keys(r.comments[0]).sort(), ['created_at', 'id', 'message', 'name']);
  assert.equal(r.comments[0].message, 'Lovely!');
});
test('hostile text is stored as plain data', async () => {
  const { call } = setup();
  const message = `<script>x</script>'); DROP TABLE comments;--`;
  await call('POST', { body: c({ message }) });
  assert.equal((await (await call('GET')).json()).comments[0].message, message);
});
test('a retry does not post twice', async () => {
  const { call, db } = setup(); const body = c();
  await call('POST', { body }); await call('POST', { body });
  assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n, 1);
});
test('bad input is refused', async () => {
  const { call, db } = setup();
  for (const body of ['{', 'null', '[]', c({ name: '  ' }), c({ name: 'x'.repeat(41) }), c({ message: 'x'.repeat(501) }),
    c({ message: 5 }), c({ id: '1' }), c({ hidden_at: 'x' })]) assert.equal((await call('POST', { body })).status, 400);
  assert.equal((await call('POST', { body: 'x'.repeat(9000) })).status, 413);
  assert.equal((await call('POST', { body: c(), headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call('POST', { body: c(), headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await call('GET', { url: URL_ + '?cursor=zzz' })).status, 400);
  assert.equal((await call('DELETE')).status, 405);
  assert.equal(db.prepare('SELECT count(*) n FROM comments').get().n, 0);
});
test('posting too fast is slowed down', async () => {
  const { call } = setup({ perVisitor: 2 });
  await call('POST', { body: c() }); await call('POST', { body: c() });
  const r = await call('POST', { body: c() });
  assert.equal(r.status, 429); assert.equal(r.headers.get('Retry-After'), '60');
});
test('hidden comments disappear and paging covers the rest once', async () => {
  const { call, db } = setup();
  const ins = db.prepare('INSERT INTO comments (id, name, message, created_at, hidden_at) VALUES (?,?,?,?,?)');
  for (let i = 0; i < 46; i++) ins.run(crypto.randomUUID(), 'n', String(i), `2026-12-28T00:00:0${i % 3}.000Z`, i === 45 ? 'x' : null);
  const got = []; let cur = null;
  do { const r = await (await call('GET', { url: URL_ + (cur ? '?cursor=' + encodeURIComponent(cur) : '') })).json(); got.push(...r.comments); cur = r.next_cursor; } while (cur);
  assert.equal(got.length, 45); assert.equal(new Set(got.map((x) => x.id)).size, 45);
  assert.ok(!got.some((x) => x.message === '45'));
});
test('each comment emails the owner once', async () => {
  const { call, sent, settle, cron, db } = setup(); const body = c();
  await call('POST', { body }); await call('POST', { body }); await settle();
  db.exec("UPDATE comments SET created_at = '2026-01-01T00:00:00.000Z'"); await cron();
  assert.equal(sent.length, 1); assert.equal(sent[0].to, 'owner@example.com'); assert.match(sent[0].text, /Gran wrote:\n\nLovely!/);
});
test('a failed email keeps the comment and is retried', async () => {
  const { call, sent, mail, settle, cron, db } = setup(); mail.down = true;
  assert.equal((await call('POST', { body: c() })).status, 201); await settle();
  db.exec("UPDATE comments SET created_at = '2026-01-01T00:00:00.000Z'"); await cron(); assert.equal(sent.length, 0);
  mail.down = false; await cron(); await cron(); assert.equal(sent.length, 1);
});
