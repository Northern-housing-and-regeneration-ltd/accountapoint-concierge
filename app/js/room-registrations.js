// Accountapoint portal: "Practice registrations" room (practice desk). Reads GET /api/practice/registrations and saves the whole form with POST /api/practice/registrations.
// Optional and never a gate: nothing else in the portal waits on it. Company facts (number, registered office, directors, industry codes) come from Companies House and are not asked here.
// What is entered here is shown to clients and on the website only after our team has checked it against the register. Wording and checks: js/room-registrations-model.js. No inline script, style or handler.
(function () {
'use strict';
var M = window.RoomRegistrationsModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0, data = null, rows = [], draft = null;

function opts(list, v) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === (v || '') ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
function bodyField(id, label, hint, list, value, dl) {
  return '<div class="rt-field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" data-f="' + dl + '" type="text" maxlength="' + M.LIMIT.body + '" list="' + id + '-l" value="' + esc(value) + '" autocomplete="off" aria-describedby="' + id + '-h ' + id + '-e">' +
    '<datalist id="' + id + '-l">' + list.map(function (b) { return '<option value="' + esc(b) + '">'; }).join('') + '</datalist><p class="rt-hint note" id="' + id + '-h">' + esc(hint) + '</p><p class="rt-fe" id="' + id + '-e" data-e="' + dl + '"></p></div>';
}
function textField(id, name, label, hint, value, extra) {
  return '<div class="rt-field"><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" data-f="' + name + '" type="text" maxlength="40" value="' + esc(value) + '" autocomplete="off" ' + (extra || '') + ' aria-describedby="' + id + '-h ' + id + '-e">' +
    '<p class="rt-hint note" id="' + id + '-h">' + esc(hint) + '</p><p class="rt-fe" id="' + id + '-e" data-e="' + name + '"></p></div>';
}
function selectField(id, name, label, list, value) {
  return '<div class="rt-field"><label for="' + id + '">' + esc(label) + '</label><select id="' + id + '" data-f="' + name + '" aria-describedby="' + id + '-e">' + opts(list, value) + '</select><p class="rt-fe" id="' + id + '-e" data-e="' + name + '"></p></div>';
}
function provRow(p, i) {
  return '<fieldset class="rg-prov" data-prov="' + i + '"><legend>Provider ' + (i + 1) + '</legend>' +
    '<div class="rt-field"><label for="rg-pn-' + i + '">Name</label><input id="rg-pn-' + i + '" data-p="name" type="text" maxlength="' + M.LIMIT.body + '" value="' + esc(p.name) + '" autocomplete="off"></div>' +
    '<div class="rt-field"><label for="rg-pp-' + i + '">What it is used for</label><input id="rg-pp-' + i + '" data-p="purpose" type="text" maxlength="' + M.LIMIT.purpose + '" value="' + esc(p.purpose) + '" autocomplete="off"></div>' +
    '<div class="rt-field"><label for="rg-pl-' + i + '">Where it is based (optional)</label><input id="rg-pl-' + i + '" data-p="location" type="text" maxlength="' + M.LIMIT.location + '" value="' + esc(p.location || '') + '" autocomplete="off"></div>' +
    '<p class="rt-act"><button type="button" class="btn g" data-rm="' + i + '">Remove provider ' + (i + 1) + '</button></p></fieldset>';
}
function draw(flash) {
  var d = data, r = draft || d.registration || {}, hist = d.history || [];
  var chk = d.checked_at ? D.notice('ok', 'Checked by our team on ' + M.dmy(d.checked_at) + '. It can now be shown to your clients and on the website.') : (d.filled ? D.notice('warn', 'Saved, not yet checked. Our team checks these against the registers before they are shown to your clients or on the website.') : '');
  root.innerHTML = '<div class="room-tax room-reg">' + D.mockBanner(d) +
    '<div class="card rt-intro"><h2>Practice registrations</h2><p class="note">Your supervision, membership and registration numbers, and the providers your privacy notice names. Everything here is optional and you can come back to it at any time. ' +
    'Company facts such as your company number, registered office and directors are filled from Companies House, so we do not ask for them.</p>' +
    (d.updated_at ? '<p class="note">Last saved ' + esc(M.dmy(d.updated_at)) + (d.updated_by ? ' by ' + esc(d.updated_by) : '') + '.</p>' : '') + chk + '</div>' +
    '<form id="rg-form" class="card" novalidate aria-label="Practice registrations">' +
    '<h3>Anti-money laundering supervision</h3>' +
    bodyField('rg-ab', 'Supervisory body', 'The body that supervises your practice for anti-money laundering. Pick one or type it.', M.AML_BODIES, r.aml_body || '', 'aml_body') +
    textField('rg-an', 'aml_number', 'Supervision registration number', 'Exactly as the body gives it.', r.aml_number || '') +
    '<h3>Professional body</h3>' +
    bodyField('rg-pb', 'Professional body', 'If you or the practice belong to one.', M.PROF_BODIES, r.prof_body || '', 'prof_body') +
    textField('rg-pn', 'prof_number', 'Membership number', 'Exactly as the body gives it.', r.prof_number || '') +
    '<h3>Data protection</h3>' +
    textField('rg-ico', 'ico_number', 'ICO registration number', 'For example ZA123456. It is on your data protection fee certificate.', r.ico_number || '', 'inputmode="text" autocapitalize="characters"') +
    '<h3>Companies House authorised corporate service provider (ACSP)</h3>' +
    selectField('rg-as', 'acsp_status', 'Status', M.ACSP_STATUS, r.acsp_status) + selectField('rg-ar', 'acsp_route', 'How it is held', M.ACSP_ROUTE, r.acsp_route) +
    textField('rg-ac', 'acsp_number', 'ACSP number (optional)', 'Letters and digits only.', r.acsp_number || '') +
    '<h3>Providers named in your privacy notice</h3><p class="note">The services you use that handle personal data, for example your accounting software, email or payroll provider. Once checked, these appear on the website privacy notice.</p>' +
    '<div id="rg-provs">' + rows.map(provRow).join('') + '</div><p class="rt-fe" data-e="processors"></p>' +
    '<p class="rt-act"><button type="button" class="btn g" id="rg-add"' + (rows.length >= M.LIMIT.providers ? ' disabled' : '') + '>Add a provider</button></p>' +
    '<p class="rt-act"><button class="btn" type="submit">Save registrations</button> <span class="note" id="rg-saved" role="status" aria-live="polite">' + esc(flash || '') + '</span></p></form>' +
    '<div class="card"><h3>Recent changes</h3>' + (hist.length ? '<ul class="oi-hist">' + hist.map(function (h) { return '<li><span class="note">' + esc(M.dmy(h.at)) + ' · ' + esc(h.who || 'our team') + '</span> ' + (h.action === 'check' ? 'Checked' : 'Saved') + '</li>'; }).join('') + '</ul>' : '<p class="note">No changes yet.</p>') + '</div></div>';
}
function formVals() {
  var o = {}; Array.prototype.forEach.call(root.querySelectorAll('#rg-form [data-f]'), function (n) { o[n.getAttribute('data-f')] = n.value; });
  o.processors = Array.prototype.map.call(root.querySelectorAll('#rg-form [data-prov]'), function (f) { var p = {}; Array.prototype.forEach.call(f.querySelectorAll('[data-p]'), function (n) { p[n.getAttribute('data-p')] = n.value; }); return p; });
  return o;
}
function showErr(field, msg) {
  Array.prototype.forEach.call(root.querySelectorAll('[data-e]'), function (e) { e.textContent = ''; });
  Array.prototype.forEach.call(root.querySelectorAll('[aria-invalid]'), function (n) { n.removeAttribute('aria-invalid'); });
  var e = field && root.querySelector('[data-e="' + field + '"]'), i = field && root.querySelector('[data-f="' + field + '"]');
  if (e) e.textContent = msg; else { var s = root.querySelector('#rg-saved'); if (s) s.textContent = msg; }
  if (i) { i.setAttribute('aria-invalid', 'true'); i.focus(); }
}
function load(flash) {
  var my = ++seq; if (!data) root.innerHTML = '<p class="note">Loading…</p>';
  return D.api('GET', 'practice/registrations').then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', r.status === 503 ? 'Practice registrations are not switched on yet. Nothing is wrong with your account.' : m); return; }
    data = r.data; draft = null; rows = ((data.registration && data.registration.processors) || []).map(function (p) { return { name: p.name, purpose: p.purpose, location: p.location }; }); draw(flash);
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function onSubmit(e) {
  if (!e.target.matches || !e.target.matches('#rg-form')) return; e.preventDefault();
  var c = M.check(formVals()); if (c.error) return showErr(c.field, c.error);
  var btn = root.querySelector('#rg-form button[type=submit]'), s = root.querySelector('#rg-saved'); btn.disabled = true; if (s) s.textContent = 'Saving…'; showErr('', '');
  D.api('POST', 'practice/registrations', c.body).then(function (r) {
    btn.disabled = false;
    if (r.status === 401) return onSignedOut && onSignedOut();
    if (!r.ok) return showErr(r.data && r.data.field, (r.data && r.data.error) || 'Could not save. Please try again.');
    load(r.data && r.data.changed === false ? 'Nothing changed.' : 'Saved.');
  }, function () { btn.disabled = false; showErr('', 'Network problem. Nothing was saved.'); });
}
function onClick(e) {
  var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
  if (t.id === 'rg-add') { draft = formVals(); rows = draft.processors; if (rows.length < M.LIMIT.providers) rows.push({ name: '', purpose: '', location: '' }); draw(); var last = root.querySelector('[data-prov="' + (rows.length - 1) + '"] input'); if (last) last.focus(); }
  else if (t.hasAttribute('data-rm')) { draft = formVals(); rows = draft.processors; rows.splice(Number(t.getAttribute('data-rm')), 1); draw(); }
}
function mount(el, o) {
  if (root) { root.removeEventListener('submit', onSubmit); root.removeEventListener('click', onClick); }
  root = el; onSignedOut = o && o.onSignedOut; data = null; rows = []; draft = null;
  root.addEventListener('submit', onSubmit); root.addEventListener('click', onClick);
  load();
}
window.ApRoomRegistrations = { mount: mount };
})();
