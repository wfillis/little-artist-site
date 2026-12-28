// Public comments API. Comments appear immediately; there is no approval step.
// Only the name, message and time are stored. Visitor IP addresses are never stored or logged.
const ORIGIN = 'https://littleartistgallery.com';
const MAX = { name: 40, message: 500, body: 8192 };
const PAGE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CURSOR = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)_([0-9a-f-]{36})$/;

const reply = (status, body, extra = {}) =>
  new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: {
      'Access-Control-Allow-Origin': ORIGIN,
      'Cache-Control': 'no-store',
      'Content-Type': status >= 400 ? 'application/problem+json' : 'application/json',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
      ...extra,
    },
  });
const problem = (status, code, title, extra) => reply(status, { status, code, title }, extra);

// Removes control and text-direction characters that could disguise or break the page.
const tidy = (s) =>
  s.replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();

async function list(url, env) {
  const cursor = url.searchParams.get('cursor');
  const m = cursor === null ? null : CURSOR.exec(cursor);
  if (cursor !== null && !m) return problem(400, 'invalid_cursor', 'The cursor is not valid.');
  const where = m ? 'AND (created_at, id) < (?1, ?2)' : '';
  const stmt = env.DB.prepare(
    `SELECT id, name, message, created_at FROM comments WHERE hidden_at IS NULL ${where}
     ORDER BY created_at DESC, id DESC LIMIT ${PAGE + 1}`);
  const { results } = await (m ? stmt.bind(m[1], m[2]) : stmt).all();
  const comments = results.slice(0, PAGE);
  const last = comments.at(-1);
  return reply(200, {
    comments,
    next_cursor: results.length > PAGE ? `${last.created_at}_${last.id}` : null,
  });
}

// Emails the owner about one comment. notified_at is set only after the email is accepted,
// so the scheduled run below retries anything that failed.
async function notify(env, comment) {
  await env.EMAIL.send({
    to: env.OWNER_EMAIL,
    from: { email: 'messages@littleartistgallery.com', name: 'Little Artist Gallery' },
    subject: 'New message on Little Artist Gallery',
    text: `${comment.name} wrote:\n\n${comment.message}\n\nSent: ${comment.created_at}\n` +
      `See it: ${ORIGIN}/#comments\n\nTo hide it, run: comments-api/comments.sh hide ${comment.id}\n`,
  });
  await env.DB.prepare('UPDATE comments SET notified_at = ?1 WHERE id = ?2')
    .bind(new Date().toISOString(), comment.id).run();
}

async function notifyMissed(env) {
  // Skips the last minute, when the first attempt may still be running.
  const before = new Date(Date.now() - 60000).toISOString();
  const { results } = await env.DB.prepare(
    'SELECT id, name, message, created_at FROM comments WHERE notified_at IS NULL AND created_at < ?1 ORDER BY created_at LIMIT 20')
    .bind(before).all();
  for (const comment of results) {
    try { await notify(env, comment); } catch (e) { console.error('alert retry failed', comment.id, e?.message); }
  }
}

async function create(request, env, ctx) {
  if (request.headers.get('Origin') !== ORIGIN)
    return problem(403, 'origin_not_allowed', 'Comments can only be sent from the gallery website.');
  if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || ''))
    return problem(415, 'json_required', 'Send the comment as JSON.');
  // Speed limit only: nobody's comment is reviewed or filtered.
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const mine = await env.PER_VISITOR.limit({ key: ip });
  if (!mine.success || !(await env.EVERYONE.limit({ key: 'all' })).success)
    return problem(429, 'too_many_comments', 'Please wait a minute and try again.', { 'Retry-After': '60' });

  if (Number(request.headers.get('Content-Length')) > MAX.body)
    return problem(413, 'too_large', 'The comment is too long.');
  const raw = await request.text();
  if (raw.length > MAX.body) return problem(413, 'too_large', 'The comment is too long.');
  let body;
  try { body = JSON.parse(raw); } catch { return problem(400, 'invalid_json', 'The comment could not be read.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((k) => !['id', 'name', 'message'].includes(k)) ||
      typeof body.id !== 'string' || !UUID.test(body.id))
    return problem(400, 'invalid_comment', 'The comment is not in the expected format.');
  for (const field of ['name', 'message']) {
    if (typeof body[field] !== 'string' || !(body[field] = tidy(body[field])) || body[field].length > MAX[field])
      return problem(400, `invalid_${field}`, `Please enter a ${field} of up to ${MAX[field]} characters.`);
  }
  body.name = body.name.replace(/\n/g, ' ');
  const created_at = new Date().toISOString();
  // The browser supplies the id, so a retried request cannot post the same comment twice.
  const saved = await env.DB.prepare('INSERT OR IGNORE INTO comments (id, name, message, created_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(body.id, body.name, body.message, created_at).run();
  const comment = { id: body.id, name: body.name, message: body.message, created_at };
  // The visitor does not wait for the email, and an email fault never loses a comment.
  if (saved.meta.changes === 1)
    ctx.waitUntil(notify(env, comment).catch((e) => console.error('alert failed', comment.id, e?.message)));
  return reply(201, comment);
}

export default {
  async scheduled(_event, env) {
    await notifyMissed(env);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/healthz') return reply(200, { status: 'ok' });
      if (url.pathname !== '/v1/comments') return problem(404, 'not_found', 'Not found.');
      switch (request.method) {
        case 'OPTIONS':
          return reply(204, null, {
            'Access-Control-Allow-Methods': 'GET, POST',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
          });
        case 'GET': return await list(url, env);
        case 'POST': return await create(request, env, ctx);
        default: return problem(405, 'method_not_allowed', 'Method not allowed.', { Allow: 'GET, POST, OPTIONS' });
      }
    } catch (e) {
      console.error('comments request failed', request.method, e?.message);
      return problem(500, 'server_error', 'Something went wrong. Please try again.');
    }
  },
};
