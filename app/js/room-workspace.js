// Accountapoint portal: "Connect your workspace" card inside the Connections tab. Reads GET /api/workspace and writes one change at a time with POST /api/workspace.
// Same-origin script (the CSP has no inline script, style or handler). Wording and checks: js/room-workspace-model.js. Only the practice owner (or a client, for its own business) sees the change controls.
(function () {
'use strict';
var M = window.RoomWorkspaceModel, esc = M && M.esc, el = null, opts = {}, data = null, busy = false, note = '';
function call(method, body) {
  var init = { method: method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch('/api/workspace', init).then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' ? d : {} }; }); });
}
function opt(list, v) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
function connection(c, edit) {
  var steps = c.status === 'pending' || c.status === 'failed' ? '<ol class="note">' + M.adminSteps(c).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
    (c.provider === 'google' ? '<p class="note">Scopes to paste (comma separated):</p><textarea class="ws-scopes" readonly rows="4" aria-label="Google scopes">' + esc(M.GOOGLE_SCOPES.join(',')) + '</textarea>' : '') : '';
  var rows = M.CLASSES.map(function (k) { var cur = (c.policy || {})[k[0]] || 'off';
    return '<div class="rt-field"><label for="ws-' + esc(c.id) + '-' + esc(k[0]) + '">' + esc(k[1]) + '</label><select id="ws-' + esc(c.id) + '-' + esc(k[0]) + '" data-ws-class="' + esc(k[0]) + '" data-ws-id="' + esc(c.id) + '"' + (edit && c.status !== 'revoked' ? '' : ' disabled') + '>' + opt(M.modesFor(k[0]), cur) + '</select></div>'; }).join('');
  return '<section class="card ws-conn" aria-label="' + esc(c.provider === 'google' ? 'Google Workspace' : 'Microsoft 365') + '"><h3>' + (c.provider === 'google' ? 'Google Workspace' : 'Microsoft 365') + ': ' + esc(c.domain) + '</h3>' +
    '<p class="' + (c.status === 'verified' ? 'ok' : 'note') + '" role="status">' + esc(M.statusText(c.status)) + (c.kill_switch ? ' Everything is stopped.' : '') + '</p>' +
    (c.bot_identity ? '<p class="note">Assistant identity: ' + esc(c.bot_identity) + '</p>' : '') + '<p class="note">Terms accepted by ' + esc(c.consent_by || 'unknown') + ' on ' + esc(String(c.consent_at || '').slice(0, 10)) + '.</p>' + steps +
    '<h4>What we may do</h4>' + rows +
    (edit && c.status !== 'revoked' ? '<p class="rt-act"><button class="btn" type="button" data-ws-kill="' + esc(c.id) + '" data-ws-on="' + (c.kill_switch ? 'false' : 'true') + '">' + (c.kill_switch ? 'Switch back on' : 'Stop everything') + '</button> <button class="btn g" type="button" data-ws-revoke="' + esc(c.id) + '">Disconnect</button></p>' : '') + '</section>';
}
function history(h) {
  if (!h || !h.length) return '';
  return '<section class="card"><h3>Recent activity</h3><ul class="note">' + h.map(function (x) { return '<li>' + esc(String(x.at || '').slice(0, 16).replace('T', ' ')) + ' ' + esc(x.agent || 'you') + ': ' + esc(x.verb || '') + ' (' + esc(x.decision) + ')</li>'; }).join('') + '</ul></section>';
}
function form(edit) {
  if (!edit) return '<p class="note">' + esc(M.TEXT.owner) + '</p>';
  return '<form class="card ws-form" data-ws-consent novalidate><h3>Connect a workspace</h3><p class="note">' + esc(M.TEXT.access) + '</p><p class="note">' + esc(M.TEXT.never) + '</p>' +
    '<div class="rt-field"><label for="ws-provider">Where is your email?</label><select id="ws-provider" data-f="provider"><option value="google">Google Workspace</option><option value="microsoft">Microsoft 365</option></select></div>' +
    '<div class="rt-field"><label for="ws-domain">Your email domain</label><input id="ws-domain" data-f="domain" type="text" autocomplete="off" placeholder="yourcompany.co.uk"><p class="err" data-err="domain" hidden></p></div>' +
    '<div class="rt-field"><label for="ws-tenant">Microsoft tenant ID (Microsoft only, optional)</label><input id="ws-tenant" data-f="tenant_ref" type="text" autocomplete="off"><p class="err" data-err="tenant_ref" hidden></p></div>' +
    '<div class="rt-check"><input id="ws-dpa" data-f="accept_dpa" type="checkbox"><label for="ws-dpa">' + esc(M.TEXT.terms) + '</label><p class="err" data-err="accept_dpa" hidden></p></div>' +
    '<p class="rt-act"><button class="btn" type="submit">Continue</button> <span class="note" id="ws-s" role="status" aria-live="polite">' + esc(note) + '</span></p></form>';
}
function draw() {
  var d = data, edit = !!(d && d.can_edit);
  el.innerHTML = '<div class="room-workspace"><div class="card"><h2 tabindex="-1">Connect your workspace</h2><p class="note">' + esc(M.TEXT.access) + '</p></div>' +
    (d ? (d.connections || []).map(function (c) { return connection(c, edit); }).join('') + form(edit) + history(d.history) : '<p class="note" role="status">Loading…</p>') + '</div>';
}
function load() {
  call('GET').then(function (r) {
    if (r.status === 401 && opts.onSignedOut) { opts.onSignedOut(); return; }
    if (!r.ok) { el.innerHTML = '<div class="card"><p class="note" role="status">' + esc(r.status === 503 ? 'Workspace connections are not available yet.' : r.status === 403 ? 'This is for the practice team or an active client login.' : M.TEXT.network) + '</p></div>'; return; }
    data = r.data; draw();
  }, function () { el.innerHTML = '<div class="card"><p class="note" role="status">' + esc(M.TEXT.network) + '</p></div>'; });
}
function send(body, after) {
  if (busy) return; busy = true;
  call('POST', body).then(function (r) { busy = false; if (r.status === 401 && opts.onSignedOut) { opts.onSignedOut(); return; } note = r.ok ? M.TEXT.saved : (r.data && r.data.error) || M.TEXT.network; load(); if (after) after(r); }, function () { busy = false; note = M.TEXT.network; draw(); });
}
function mount(root, o) {
  if (!M) { root.innerHTML = '<div class="card"><div class="err" role="alert">This view could not be loaded. Please reload the page.</div></div>'; return; }
  opts = o || {}; data = null; busy = false; note = ''; root.innerHTML = '<div id="ws"></div>'; el = root.querySelector('#ws'); draw();
  el.addEventListener('submit', function (e) {
    var f = e.target; if (!f || !f.getAttribute || f.getAttribute('data-ws-consent') === null) return; e.preventDefault();
    var v = {}; Array.prototype.forEach.call(f.querySelectorAll('[data-f]'), function (n) { v[n.getAttribute('data-f')] = n.type === 'checkbox' ? n.checked : n.value; });
    Array.prototype.forEach.call(f.querySelectorAll('[data-err]'), function (n) { n.hidden = true; n.textContent = ''; });
    var c = M.checkConsent(v);
    if (c.error) { var n = f.querySelector('[data-err="' + c.field + '"]'); if (n) { n.textContent = c.error; n.hidden = false; } else { note = c.error; var s = f.querySelector('#ws-s'); if (s) s.textContent = c.error; } return; }
    send(c.body);
  });
  el.addEventListener('change', function (e) { var t = e.target; if (!t || !t.getAttribute || !t.getAttribute('data-ws-class')) return; send(M.policyBody(t.getAttribute('data-ws-id'), t.getAttribute('data-ws-class'), t.value)); });
  el.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var k = t.closest('[data-ws-kill]'); if (k) { send(M.killBody(k.getAttribute('data-ws-kill'), k.getAttribute('data-ws-on') === 'true')); return; }
    var r = t.closest('[data-ws-revoke]'); if (r) { send(M.revokeBody(r.getAttribute('data-ws-revoke'))); }
  });
  load();
}
window.ApRoomWorkspace = { mount: mount };
})();
