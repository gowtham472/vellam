// Run the exact inline browser code with simulated form controls and transport.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('phone.html', import.meta.url), 'utf8');
const form = { code: { value: '0123456789ab' }, check: {}, send: {}, status: {}, note: {} };
let tick, state = 1, count = 0;
const actions = [];
runInNewContext(html.split('<script>')[1].split('</script>')[0], {
  document: { getElementById: id => form[id] },
  setInterval: fn => { tick = fn; }, setTimeout, clearTimeout, AbortController,
  fetch: async (path, { method, body }) => {
    assert.equal(path, '/case');
    assert.equal(method, 'POST');
    assert.match(body, /^[QS1-4]0123456789AB[a-f0-9]{6}$/);
    actions.push(body[0]);
    count++;
    return { ok: true, text: async () => body.slice(-6) + 'H001' + state };
  },
});
assert.equal(count, 0);
await form.send.onclick();
assert.match(form.status.textContent, /Ward unconfirmed/);
async function poll() {
  tick();
  await new Promise(resolve => setImmediate(resolve));
}
state = 2;
await poll();
assert.match(form.status.textContent, /Awaiting operator/);
state = 3;
await poll();
assert.match(form.status.textContent, /Operator acknowledged/);
await poll();
assert.deepEqual(actions, ['S', 'Q', '1', '2']);
form.code.oninput();
await poll();
assert.equal(count, 4);
console.log('PASS: Wi-Fi page sends only on request, distinguishes ward states and echoes displayed replies.');
