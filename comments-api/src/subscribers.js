// New-picture emails. People join only after confirming, and can leave from any email.
// Pictures are grouped: an email waits for an hour with no new pictures, and at least a day
// passes between emails, however many pictures are added.
import { ORIGIN, reply, problem } from './http.js';

const MINUTE = 60_000;
const QUIET = 60 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const CONFIRMS_PER_DAY = 40; // keeps most of Resend's 100 free emails a day for picture emails
const SENDS_PER_RUN = 12;    // stays inside the Workers Free limits for one run
const EMAIL = /^[^\s@<>(),;:"\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const TOKEN = /^[0-9a-f]{64}$/;
const iso = (ms) => new Date(ms).toISOString();
const page = (action, token) => `${ORIGIN}/signup.html#${action}=${token}`;

function newToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Returns 'sent', 'refused' (this address will never work) or 'later' (try again on another run).
async function send(env, key, message) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: 'Little Artist Gallery <pictures@littleartistgallery.com>', ...message }),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return 'sent';
  console.error('resend refused an email', res.status);
  return res.status === 400 || res.status === 422 ? 'refused' : 'later';
}

async function sendConfirmation(env, sub) {
  const now = Date.now();
  // Claimed in one statement, so parallel requests cannot pass the daily cap or email twice.
  const claim = await env.DB.prepare(
    `UPDATE subscribers SET confirm_sent_at = ?1 WHERE id = ?2 AND confirmed_at IS NULL
       AND (confirm_sent_at IS NULL OR confirm_sent_at < ?3)
       AND (SELECT count(*) FROM subscribers WHERE confirm_sent_at >= ?3) < ${CONFIRMS_PER_DAY}`)
    .bind(iso(now), sub.id, iso(now - DAY)).run();
  if (claim.meta.changes !== 1) return;
  let result = 'later';
  try {
    result = await send(env, `confirm-${sub.id}-${iso(now).slice(0, 10)}`, {
      to: [sub.email],
      subject: 'Please confirm: new picture emails from Little Artist',
      text: 'Someone asked for this address to get an email when new pictures are added to Little Artist Gallery.\n\n' +
        `To say yes, open this page and press the button:\n${page('confirm', sub.token)}\n\n` +
        'If this was not you, ignore this email and you will not be added.\n',
    });
  } finally {
    if (result === 'later')
      await env.DB.prepare('UPDATE subscribers SET confirm_sent_at = NULL WHERE id = ?1').bind(sub.id).run();
  }
}

export async function subscribe(body, env, ctx) {
  if (!env.RESEND_API_KEY) return problem(503, 'not_open', 'Sign-up is not open yet. Please try again soon.');
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (Object.keys(body ?? {}).some((k) => k !== 'email') || email.length > 254 || !EMAIL.test(email))
    return problem(400, 'invalid_email', 'Please enter a full email address.');
  await env.DB.prepare('INSERT OR IGNORE INTO subscribers (id, email, token, created_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(crypto.randomUUID(), email, newToken(), iso(Date.now())).run();
  const { results } = await env.DB.prepare('SELECT id, email, token, confirmed_at FROM subscribers WHERE email = ?1').bind(email).all();
  if (results[0] && !results[0].confirmed_at)
    ctx.waitUntil(sendConfirmation(env, results[0]).catch((e) => console.error('confirmation failed', e?.name)));
  // The same answer every time, so nobody can find out who has signed up.
  return reply(202, { status: 'check_email' });
}

export async function confirm(body, env) {
  if (typeof body?.token !== 'string' || !TOKEN.test(body.token)) return problem(400, 'invalid_link', 'This link is not valid.');
  await env.DB.prepare('UPDATE subscribers SET confirmed_at = ?1 WHERE token = ?2 AND confirmed_at IS NULL')
    .bind(iso(Date.now()), body.token).run();
  const { results } = await env.DB.prepare('SELECT id FROM subscribers WHERE token = ?1').bind(body.token).all();
  return results.length ? reply(200, { status: 'confirmed' }) : problem(404, 'unknown_link', 'This link no longer works. Please sign up again.');
}

// Leaving deletes the address, as promised on the sign-up page. Repeating it is harmless.
export async function unsubscribe(token, env) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return problem(400, 'invalid_link', 'This link is not valid.');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM deliveries WHERE subscriber_id IN (SELECT id FROM subscribers WHERE token = ?1)').bind(token),
    env.DB.prepare('DELETE FROM subscribers WHERE token = ?1').bind(token),
  ]);
  return reply(200, { status: 'unsubscribed' });
}

async function findNewPictures(env) {
  const res = await fetch(`${ORIGIN}/`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`site answered ${res.status}`);
  const files = [...new Set([...(await res.text()).matchAll(/href="assets\/art\/(picture-\d+\.jpg)"/g)].map((m) => m[1]))];
  // One statement for any number of pictures.
  await env.DB.prepare('INSERT OR IGNORE INTO pictures (file, first_seen_at) SELECT value, ?1 FROM json_each(?2)')
    .bind(iso(Date.now()), JSON.stringify(files)).run();
}

async function startDigest(env) {
  const now = Date.now();
  const { results: [s] } = await env.DB.prepare(
    `SELECT (SELECT count(*) FROM pictures WHERE digest_id IS NULL) AS waiting,
            (SELECT max(first_seen_at) FROM pictures WHERE digest_id IS NULL) AS newest,
            (SELECT max(created_at) FROM digests) AS last_digest,
            (SELECT count(*) FROM deliveries WHERE sent_at IS NULL) AS unsent,
            (SELECT max(sent_at) FROM deliveries) AS last_sent`).all();
  if (!s.waiting || s.newest > iso(now - QUIET) || s.unsent) return;
  if ([s.last_digest, s.last_sent].some((t) => t && t > iso(now - DAY))) return;
  const id = crypto.randomUUID();
  await env.DB.batch([ // all or nothing
    env.DB.prepare('INSERT INTO digests (id, created_at, picture_count) SELECT ?1, ?2, count(*) FROM pictures WHERE digest_id IS NULL').bind(id, iso(now)),
    env.DB.prepare('UPDATE pictures SET digest_id = ?1 WHERE digest_id IS NULL').bind(id),
    env.DB.prepare('INSERT INTO deliveries (digest_id, subscriber_id) SELECT ?1, id FROM subscribers WHERE confirmed_at IS NOT NULL').bind(id),
  ]);
}

async function sendDigest(env, api, pause) {
  const { results } = await env.DB.prepare(
    `SELECT d.digest_id, d.subscriber_id, s.email, s.token, g.picture_count FROM deliveries d
     JOIN subscribers s ON s.id = d.subscriber_id JOIN digests g ON g.id = d.digest_id
     WHERE d.sent_at IS NULL ORDER BY s.created_at LIMIT ${SENDS_PER_RUN}`).all();
  for (const d of results) {
    const what = d.picture_count === 1 ? 'a new picture' : `${d.picture_count} new pictures`;
    const outcome = await send(env, `digest-${d.digest_id}-${d.subscriber_id}`, {
      to: [d.email],
      subject: `Little Artist has added ${what}`,
      text: `Hello,\n\nThere ${d.picture_count === 1 ? 'is' : 'are'} ${what} in the gallery:\n${ORIGIN}/\n\n` +
        `You asked for these emails. To stop them:\n${page('unsubscribe', d.token)}\n`,
      headers: { 'List-Unsubscribe': `<${api}/v1/unsubscribe?token=${d.token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
    if (outcome === 'later') return; // the daily allowance is used up or Resend is down
    await env.DB.prepare('UPDATE deliveries SET sent_at = ?1, outcome = ?2 WHERE digest_id = ?3 AND subscriber_id = ?4')
      .bind(iso(Date.now()), outcome, d.digest_id, d.subscriber_id).run();
    await pause();
  }
}

export async function runPictureEmails(env, api, pause = () => new Promise((r) => setTimeout(r, 600))) {
  await findNewPictures(env);
  if (!env.RESEND_API_KEY) return;
  await startDigest(env);
  await sendDigest(env, api, pause);
  const { results } = await env.DB.prepare(
    'SELECT id, email, token FROM subscribers WHERE confirm_sent_at IS NULL AND confirmed_at IS NULL ORDER BY created_at LIMIT 3').all();
  for (const sub of results) await sendConfirmation(env, sub);
}
