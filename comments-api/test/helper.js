import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';

const SITE = 'https://littleartistgallery.com';
export const URL_ = 'https://api.test/v1/comments';
// Runs the real migration and queries on SQLite, the engine D1 uses.
export function setup({ perVisitor = 1000 } = {}) {
  const db = new DatabaseSync(':memory:');
  for (const f of ['0001_comments', '0002_notifications', '0003_subscribers'])
    db.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), 'utf8'));
  const seen = {};
  const limiter = (max) => ({ limit: async ({ key }) => ({ success: (seen[key] = (seen[key] || 0) + 1) <= max }) });
  const DB = { batch: async (list) => { for (const q of list) await q.run(); }, prepare(sql) {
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
  return { env, db, call, sent, mail, settle: () => Promise.all(jobs), cron: () => worker.scheduled({}, env) };
}
