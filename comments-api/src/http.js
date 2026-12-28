export const ORIGIN = 'https://littleartistgallery.com';
export const reply = (status, body, extra = {}) =>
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
export const problem = (status, code, title, extra) => reply(status, { status, code, title }, extra);
