// AccountaPoint portal: Setup (operators only). Reads GET /api/setup; a step with details to fill in saves through POST /api/setup/save, and the database's
// check then decides whether the step is complete. Same-origin script (the CSP has no inline script, style or handler). Words and drawing: js/room-setup-model.js.
// Registers itself with ApDesk, so no shared file lists it.
(function () {
'use strict';
var M = window.RoomSetupModel, el = null, opts = {}, data = null, state = {}, focusSel = '';
function call(method, path, payload) {
  var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
  var init = { method: method, credentials: 'same-origin', headers: {}, signal: ctl ? ctl.signal : undefined };
  if (payload !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(payload); }
  return fetch('/api/' + path, init).then(function (r) { if (t) clearTimeout(t); return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' ? d : {} }; }); },
    function (e) { if (t) clearTimeout(t); throw e; });
}
// What is typed in every form right now: { item key: { field key: text } }. Kept across a redraw so saving one step never discards another step's unsaved text.
function typed() {
  var out = {};
  Array.prototype.forEach.call(el.querySelectorAll('form[data-su-form]'), function (f) {
    var k = f.getAttribute('data-su-form'); out[k] = {};
    Array.prototype.forEach.call(f.querySelectorAll('input[name]'), function (i) { out[k][i.name] = i.value; });
  });
  return out;
}
function draw() {
  el.innerHTML = data ? M.html(data, state) : '<div class="card"><h2 tabindex="-1">' + M.esc(M.TEXT.title) + '</h2><p class="note" role="status">' + M.esc(M.TEXT.loading) + '</p></div>';
  if (focusSel) { var f = el.querySelector(focusSel); if (f && f.focus) f.focus(); focusSel = ''; }
}
function fail(r) {
  if (r.status === 401 && opts.onSignedOut) { opts.onSignedOut(); return true; }
  return false;
}
function load() {
  call('GET', 'setup').then(function (r) {
    if (fail(r)) return;
    if (!r.ok) { el.innerHTML = '<div class="card"><p class="err" role="alert">' + M.esc(r.status === 403 ? (r.data.error || M.TEXT.operator) : r.status === 503 ? M.TEXT.unavailable : (r.data.error || M.TEXT.unavailable)) + '</p></div>'; return; }
    data = r.data; draw();
  }, function () { el.innerHTML = '<div class="card"><p class="err" role="alert">' + M.esc(M.TEXT.network) + '</p></div>'; });
}
function save(form) {
  var key = form.getAttribute('data-su-form'); if (!key || (state[key] && state[key].busy)) return;
  var inputs = Array.prototype.slice.call(form.querySelectorAll('input[name]'));
  var payload = M.body(key, inputs.map(function (i) { return { name: i.name, value: i.value }; }));
  state[key] = { busy: true, note: M.TEXT.saving, kind: '' };
  M.carry(data, typed(), null);
  // keep what was typed while the button is busy: write the values back into the data before redrawing
  (data.sections || []).forEach(function (s) { s.items.forEach(function (it) { if (it.key === key) it.fields.forEach(function (f) { if (Object.prototype.hasOwnProperty.call(payload.values, f.key)) f.value = payload.values[f.key]; }); }); });
  draw();
  call('POST', 'setup/save', payload).then(function (r) {
    if (fail(r)) return;
    if (r.ok) { var t = typed(); data = M.carry(r.data, t, key); state[key] = { busy: false, note: M.savedNote(r.data, key), kind: '' }; }
    else { M.carry(data, typed(), null); state[key] = { busy: false, note: r.data.error || M.TEXT.network, kind: 'err' }; }
    focusSel = '#su-s-' + key; draw();
  }, function () { M.carry(data, typed(), null); state[key] = { busy: false, note: M.TEXT.network, kind: 'err' }; focusSel = '#su-s-' + key; draw(); });
}
function mount(root, o) {
  if (!M) { root.innerHTML = '<div class="card"><div class="err" role="alert">This view could not be loaded. Please reload the page.</div></div>'; return; }
  opts = o || {}; data = null; state = {}; focusSel = '';
  root.innerHTML = '<div id="su"></div>'; el = root.querySelector('#su'); draw();
  el.addEventListener('submit', function (e) { var f = e.target; if (f && f.getAttribute && f.getAttribute('data-su-form')) { e.preventDefault(); save(f); } });
  load();
}
window.ApRoomSetup = { mount: mount };
if (window.ApDesk && window.ApDesk.ROOMS) window.ApDesk.ROOMS.setup = 'ApRoomSetup';
})();
