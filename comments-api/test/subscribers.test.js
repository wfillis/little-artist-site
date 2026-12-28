import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helper.js';
import { runPictureEmails } from '../src/subscribers.js';

const S = 'https://api.test/v1/subscribers';
function site() {
  const t = setup(); t.env.RESEND_API_KEY = 'test';
  const mail = []; const state = { files: 11, status: 200 };
  globalThis.fetch = async (url, o) => {
    if (String(url).includes('resend.com')) {
      if (state.status !== 200) return new Response('{}', { status: state.status });
      mail.push({ ...JSON.parse(o.body), key: o.headers['Idempotency-Key'] }); return new Response('{}');
    }
    return new Response(Array.from({ length: state.files }, (_, i) => `<a href="assets/art/picture-${String(i + 1).padStart(2, '0')}.jpg">`).join(''));
  };
  const run = () => runPictureEmails(t.env, 'https://api.test', async () => {});
  // Moves every stored time back, which is the same as time passing.
  const pass = (minutes) => {
    const sql = (col) => `${col} = strftime('%Y-%m-%dT%H:%M:%fZ', ${col}, '-${minutes} minutes')`;
    t.db.exec(`UPDATE pictures SET ${sql('first_seen_at')}; UPDATE digests SET ${sql('created_at')}; UPDATE deliveries SET ${sql('sent_at')}; UPDATE subscribers SET ${sql('confirm_sent_at')}`);
  };
  const post = async (path, body) => { const r = await t.call('POST', { url: S + path, body }); await t.settle(); return r; };
  const join = async (email) => {
    await post('', { email });
    const token = /#confirm=([0-9a-f]{64})/.exec(mail.at(-1).text)[1];
    assert.equal((await post('/confirm', { token })).status, 200); mail.length = 0; return token;
  };
  return { ...t, mail, state, run, pass, post, join };
}
const hours = (n) => n * 60;

test('ten pictures over ten minutes make one email', async () => {
  const s = site(); await s.join('gran@example.com');
  for (let i = 0; i < 10; i++) { s.state.files++; await s.run(); s.pass(1); }
  assert.equal(s.mail.length, 0, 'nothing is sent while pictures are still arriving');
  s.pass(61); await s.run(); await s.run();
  assert.equal(s.mail.length, 1); assert.match(s.mail[0].subject, /10 new pictures/);
});
test('never more than one email a day', async () => {
  const s = site(); await s.join('gran@example.com');
  s.state.files++; await s.run(); s.pass(61); await s.run(); assert.equal(s.mail.length, 1);
  s.state.files += 2; await s.run();
  for (let h = 0; h < 22; h++) { s.pass(hours(1)); await s.run(); }
  assert.equal(s.mail.length, 1);
  s.pass(hours(3)); await s.run(); assert.equal(s.mail.length, 2); assert.match(s.mail[1].subject, /2 new pictures/);
});
test('existing pictures and unconfirmed people get nothing', async () => {
  const s = site(); await s.post('', { email: 'a@example.com' }); s.mail.length = 0;
  await s.run(); s.pass(61); await s.run(); s.state.files++; await s.run(); s.pass(61); await s.run();
  assert.equal(s.mail.length, 0);
});
test('signing up twice sends one confirmation and gives nothing away', async () => {
  const s = site();
  const a = await s.post('', { email: ' Gran@Example.com ' }); const b = await s.post('', { email: 'gran@example.com' });
  assert.equal(s.mail.length, 1); assert.deepEqual([a.status, await a.json()], [b.status, await b.json()]);
});
test('unsubscribing deletes the address and stops emails', async () => {
  const s = site(); const token = await s.join('gran@example.com');
  s.state.files++; await s.run(); s.pass(61); await s.run();
  assert.equal(s.mail[0].headers['List-Unsubscribe'], `<https://api.test/v1/unsubscribe?token=${token}>`);
  const r = await s.call('POST', { url: `https://api.test/v1/unsubscribe?token=${token}`, headers: { Origin: '', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  assert.equal(r.status, 200);
  assert.equal(s.db.prepare('SELECT count(*) n FROM subscribers').get().n, 0);
  assert.equal(s.db.prepare('SELECT count(*) n FROM deliveries').get().n, 0);
  assert.equal((await s.call('GET', { url: `https://api.test/v1/unsubscribe?token=${token}` })).status, 404, 'opening a link must not unsubscribe');
});
test('when the daily allowance runs out, sending resumes without repeats', async () => {
  const s = site(); await s.join('a@example.com'); await s.join('b@example.com');
  s.state.files++; await s.run(); s.pass(61); s.state.status = 429; await s.run(); assert.equal(s.mail.length, 0);
  s.state.status = 200; await s.run(); await s.run();
  assert.deepEqual(s.mail.map((m) => m.to[0]).sort(), ['a@example.com', 'b@example.com']);
});
test('confirmations stop at the daily cap and continue later', async () => {
  const s = site();
  for (let i = 0; i < 43; i++) await s.post('', { email: `p${i}@example.com` });
  assert.equal(s.mail.length, 40); s.pass(hours(25)); await s.run(); assert.equal(s.mail.length, 43);
});
test('bad addresses, links and origins are refused', async () => {
  const s = site();
  for (const body of [{ email: 'x' }, { email: 'a@b' }, { email: 'a@b.com\nBcc: c@d.com' }, { email: 5 }, {}, null, { email: 'a@b.com', confirmed_at: 'x' }])
    assert.equal((await s.post('', body)).status, 400);
  assert.equal((await s.post('/confirm', { token: 'x' })).status, 400);
  assert.equal((await s.post('/confirm', { token: 'a'.repeat(64) })).status, 404);
  assert.equal((await s.call('POST', { url: S, body: { email: 'a@b.com' }, headers: { Origin: 'https://evil.example' } })).status, 403);
  delete s.env.RESEND_API_KEY; assert.equal((await s.post('', { email: 'a@b.com' })).status, 503);
});
