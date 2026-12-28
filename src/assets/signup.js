// Sign-up, confirm and unsubscribe. Links in emails open this page with the action after the #,
// and nothing happens until the visitor presses the button.
const api = document.querySelector('main').dataset.api + '/v1/subscribers';
const status = document.getElementById('status');
const join = document.getElementById('join');
const form = document.getElementById('join-form');
const link = document.getElementById('link');
const title = document.getElementById('link-title');
const button = document.getElementById('link-button');
const actions = {
  confirm: { path: '/confirm', title: 'Confirm your sign-up', button: 'Yes, send me emails', done: 'You are signed up. Thank you!' },
  unsubscribe: { path: '/remove', title: 'Stop the emails', button: 'Stop emails and delete my address', done: 'Done. Your address has been deleted and you will get no more emails.' },
};

async function post(path, body, pressed) {
  pressed.disabled = true;
  status.textContent = 'Please wait...';
  let ok = false;
  try {
    const res = await fetch(api + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    ok = res.ok;
    if (!ok) status.textContent = (await res.json()).title;
  } catch {
    status.textContent = 'That did not work. Please try again.';
  }
  pressed.disabled = false;
  return ok;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (await post('', { email: form.elements.email.value }, form.querySelector('button'))) {
    form.reset();
    status.textContent = 'Nearly done. Please check your inbox and open the link in the email to confirm.';
  }
});

const [, name, token] = /^#(confirm|unsubscribe)=([0-9a-f]{64})$/.exec(location.hash) ?? [];
if (name) {
  const action = actions[name];
  history.replaceState(null, '', location.pathname); // keeps the private link out of the address bar
  join.hidden = true;
  link.hidden = false;
  title.textContent = action.title;
  button.textContent = action.button;
  button.addEventListener('click', async () => {
    if (await post(action.path, { token }, button)) {
      button.hidden = true;
      status.textContent = action.done;
    }
  });
}
