// Shows and sends visitor messages. Visitor text is only ever added as plain text, never as HTML.
const section = document.getElementById('comments');
const api = section.dataset.api;
const list = document.getElementById('comment-list');
const listStatus = document.getElementById('list-status');
const form = document.getElementById('comment-form');
const formStatus = document.getElementById('form-status');
const send = form.querySelector('button');
const more = document.getElementById('more');
const shown = new Set();
let cursor = null;
let pendingId = null;

function item(comment) {
  const li = document.createElement('li');
  const name = document.createElement('strong');
  const time = document.createElement('time');
  const text = document.createElement('p');
  name.textContent = comment.name;
  time.dateTime = comment.created_at;
  time.textContent = ' - ' + new Date(comment.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  text.textContent = comment.message;
  li.append(name, time, text);
  shown.add(comment.id);
  return li;
}

async function load() {
  more.disabled = true;
  listStatus.textContent = 'Loading messages...';
  try {
    const res = await fetch(api + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''), { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(res.status);
    const page = await res.json();
    list.append(...page.comments.filter((c) => !shown.has(c.id)).map(item));
    cursor = page.next_cursor;
    more.textContent = 'Show more';
    more.hidden = !cursor;
    listStatus.textContent = shown.size ? '' : 'No messages yet. Be the first!';
  } catch {
    listStatus.textContent = 'Messages could not be loaded.';
    more.textContent = 'Try again';
    more.hidden = false;
  }
  more.disabled = false;
}

form.addEventListener('input', () => { pendingId = null; });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  send.disabled = true;
  formStatus.textContent = 'Sending...';
  pendingId ??= crypto.randomUUID(); // kept for a retry, so a message cannot be posted twice
  try {
    const res = await fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pendingId, name: form.elements.name.value, message: form.elements.message.value }),
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json();
    if (!res.ok) {
      formStatus.textContent = body.title;
    } else {
      if (!shown.has(body.id)) list.prepend(item(body));
      form.reset();
      pendingId = null;
      listStatus.textContent = '';
      formStatus.textContent = 'Thank you! Your message is on the page.';
    }
  } catch {
    formStatus.textContent = 'Your message could not be sent. Please try again.';
  }
  send.disabled = false;
});
more.addEventListener('click', load);
load();
