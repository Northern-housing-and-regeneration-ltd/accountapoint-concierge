// AccountaPoint portal: Formations desk (operators only). FL-980 slice 2. Reads GET /api/formation-desk and stages one DRAFT through POST /api/formation-desk/start.
// Nothing is filed at Companies House and nothing is charged from here: a draft waits at the price tick and a person files later. Same-origin script (the CSP has no inline script,
// style or handler); every value is written with textContent, never as markup. Registers itself with ApDesk, so no shared file lists it.
(function () {
'use strict';
var TEXT = { title: 'Formation desk', loading: 'Loading…', network: 'Could not reach the server. Check your connection and try again.', operator: 'This part of the desk is for AccountaPoint operators.',
  unavailable: 'Formations are not available right now. Try again shortly.', empty: 'No formations have been staged on the AccountaPoint door yet.', staging: 'Staging…',
  closed: 'The formation door is not open yet. It opens when AccountaPoint approves the Business in a Box offer, so a draft cannot be staged yet.',
  intro: 'Stage a new company formation for a client. This only prepares a draft: nothing is filed at Companies House and nothing is charged until a person ticks the price and then the filing.' };
var FIELDS = [
  { key: 'company_name', label: 'Company name', type: 'text', max: 160 }, { key: 'director_name', label: 'Director full name', type: 'text', max: 120 },
  { key: 'director_email', label: 'Director email', type: 'email', max: 254 }, { key: 'director_dob', label: 'Director date of birth', type: 'date', max: 10 },
  { key: 'director_nationality', label: 'Director nationality', type: 'text', max: 60 }, { key: 'director_address', label: 'Director home address', type: 'text', max: 300 },
  { key: 'sic_code', label: 'Industry code (optional, five digits)', type: 'text', max: 5 } ];
var root = null, data = null, opts = {}, status = { note: '', kind: '', busy: false }, keyNow = '', values = {};
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function newKey() {
  var a = new Uint8Array(12); if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a); else for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return 'fd-' + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
}
function call(method, path, payload) {
  var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
  var init = { method: method, credentials: 'same-origin', headers: {}, signal: ctl ? ctl.signal : undefined };
  if (payload !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(payload); }
  return fetch('/api/' + path, init).then(function (r) { if (t) clearTimeout(t); return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d || {} }; }); },
    function (e) { if (t) clearTimeout(t); throw e; });
}
function form() {
  var f = el('form', 'fd-form'); f.setAttribute('novalidate', '');
  FIELDS.forEach(function (x) {
    var p = el('p', 'fd-field'), id = 'fd-' + x.key, l = el('label', null, x.label), i = el('input'); l.setAttribute('for', id);
    i.id = id; i.name = x.key; i.type = x.type; i.maxLength = x.max; i.setAttribute('autocomplete', 'off'); i.value = values[x.key] || '';
    p.appendChild(l); p.appendChild(document.createTextNode(' ')); p.appendChild(i); f.appendChild(p);
  });
  var act = el('p', 'rt-act'), b = el('button', 'btn', 'Stage draft'); b.type = 'submit'; if (status.busy || !(data && data.door && data.door.active)) b.disabled = true;
  var s = el('span', status.kind === 'err' ? 'err' : 'note', status.busy ? TEXT.staging : status.note); s.id = 'fd-status'; s.setAttribute('role', 'status'); s.setAttribute('aria-live', 'polite');
  act.appendChild(b); act.appendChild(document.createTextNode(' ')); act.appendChild(s); f.appendChild(act); return f;
}
function list() {
  var rows = (data && data.formations) || [];
  if (!rows.length) return el('p', 'note', TEXT.empty);
  var t = el('table', 'fd-table'), h = el('tr'); ['Company', 'Where it is', 'Company number', 'Staged'].forEach(function (c) { var th = el('th', null, c); th.setAttribute('scope', 'col'); h.appendChild(th); });
  var th = el('thead'); th.appendChild(h); t.appendChild(th);
  var tb = el('tbody'); rows.forEach(function (r) {
    var tr = el('tr'); tr.appendChild(el('td', null, r.company_name || 'Unnamed')); tr.appendChild(el('td', null, r.gate_label || r.status || 'Draft'));
    tr.appendChild(el('td', null, r.company_number || 'Not yet issued')); tr.appendChild(el('td', null, r.created_at ? String(r.created_at).slice(0, 10) : '')); tb.appendChild(tr);
  }); t.appendChild(tb); return t;
}
function draw() {
  var keep = document.activeElement && document.activeElement.id; root.textContent = '';
  var c = el('div', 'card'), h = el('h2', null, TEXT.title); h.tabIndex = -1; c.appendChild(h);
  if (!data) { c.appendChild(el('p', 'note', status.note || TEXT.loading)); root.appendChild(c); return; }
  c.appendChild(el('p', 'note', TEXT.intro));
  if (!data.door || !data.door.active) c.appendChild(el('p', 'err', TEXT.closed)); else if (data.door.price_gbp != null) c.appendChild(el('p', 'note', 'Formation price: £' + Number(data.door.price_gbp).toFixed(2) + '. A person ticks the price and then the filing.'));
  c.appendChild(form()); root.appendChild(c);
  var l = el('div', 'card'); l.appendChild(el('h2', null, 'Staged formations (' + (data.total || 0) + ')')); l.appendChild(list()); root.appendChild(l);
  if (keep) { var k = document.getElementById(keep); if (k && k.focus) k.focus(); }
}
function fail(r) { if (r.status === 401 && opts.onSignedOut) { opts.onSignedOut(); return true; } return false; }
function load(keepNote) {
  call('GET', 'formation-desk').then(function (r) {
    if (fail(r)) return;
    if (!r.ok) { data = null; status = { note: r.status === 403 ? (r.data.error || TEXT.operator) : r.status === 503 ? TEXT.unavailable : (r.data.error || TEXT.network), kind: 'err', busy: false }; draw(); return; }
    data = r.data; status = { note: keepNote || '', kind: '', busy: false }; draw();
  }, function () { data = null; status = { note: TEXT.network, kind: 'err', busy: false }; draw(); });
}
function submit(f) {
  if (status.busy) return;
  var body = { idempotency_key: keyNow }; FIELDS.forEach(function (x) { var i = f.querySelector('[name="' + x.key + '"]'); values[x.key] = i ? i.value : ''; body[x.key] = values[x.key]; });
  status = { note: '', kind: '', busy: true }; draw();
  call('POST', 'formation-desk/start', body).then(function (r) {
    if (fail(r)) return;
    if (r.ok && r.data.ok === true) { values = {}; keyNow = newKey(); status = { note: r.data.message || '', kind: '', busy: false }; load(r.data.message || ''); return; }
    status = { note: r.ok ? (r.data.message || TEXT.network) : (r.data.error || TEXT.network), kind: 'err', busy: false }; draw();
  }, function () { status = { note: TEXT.network, kind: 'err', busy: false }; draw(); });
}
function mount(r, o) {
  opts = o || {}; root = r; data = null; values = {}; keyNow = newKey(); status = { note: '', kind: '', busy: false }; draw();
  root.addEventListener('submit', function (e) { var f = e.target; if (f && f.classList && f.classList.contains('fd-form')) { e.preventDefault(); submit(f); } });
  load();
}
window.ApRoomFormations = { mount: mount };
if (window.ApDesk && window.ApDesk.ROOMS) window.ApDesk.ROOMS.formationdesk = 'ApRoomFormations';
})();
