// Accountapoint portal: "Connect your sources" tab. Read-only (GET /api/sources). Lists the subscriptions and accounts the practice brings, what each one unlocks,
// whether it is connected, and how to connect it (a Connect button to the connect page). It takes nothing: no login details, no codes and no files are entered here. Wording comes from the API (lib/sources.js).
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0;
var NEED = [['required', 'Required'], ['recommended', 'Recommended'], ['optional', 'Optional'], ['included', 'Included, nothing to connect']];
var STATUS = { connected: 'Connected', not_connected: 'Not connected', not_needed: 'Not needed' };
var WIRING = { wired: 'Shown in the portal now', needs_wiring: 'Built, not yet switched on in the portal', not_used_yet: 'Not used by the portal yet' };
function link(u) { return typeof u === 'string' && /^https:\/\/[A-Za-z0-9.\/_%?=&#:-]+$/.test(u) ? '<p><b>Official page:</b> <a href="' + esc(u) + '" rel="noopener noreferrer" target="_blank">' + esc(u) + '</a></p>' : ''; }
// The Connect button is a plain link to the same-origin connect page for this source (/connect.html?source=<id>, from the API). No login, key or code is typed or sent from this screen.
function connect(s) { return (s.status === 'not_connected' || s.status === 'connected') && typeof s.connect_url === 'string' && /^\/connect\.html\?source=[a-z0-9-]{1,40}$/.test(s.connect_url) ? '<p><a class="btn" data-connect="' + esc(s.id) + '" href="' + esc(s.connect_url) + '">' + (s.status === 'connected' ? 'Replace or remove' : 'Connect') + '</a></p>' : ''; }
function card(s) {
  return '<div class="card" data-source="' + esc(s.id) + '"><h3>' + esc(s.name) + '</h3>' +
    '<p><b>Status:</b> ' + esc(STATUS[s.status] || 'Not connected') + ' <span class="note">(' + esc(WIRING[s.wiring] || '') + ')</span></p>' +
    '<p>' + esc(s.what) + '</p>' +
    '<p><b>What it unlocks:</b> ' + esc(s.unlocks) + '</p>' +
    (s.need === 'included' ? '' : '<p><b>How to connect:</b> ' + esc(s.how) + '</p><p><b>Licence:</b> ' + esc(s.licence) + '</p><p><b>Who does it:</b> ' + esc(s.who) + '</p>') +
    (s.need === 'included' ? '<p class="note">' + esc(s.how) + '</p>' : '') + connect(s) + link(s.url) + '</div>';
}
function draw(d) {
  var list = Array.isArray(d.sources) ? d.sources : [];
  var head = '<div class="card rt-intro"><h2>Connect your sources</h2><p class="note">What to bring and connect so the portal can do more. Nothing is typed into this screen. Never send a login, key or code by email or chat: each is entered once on the connect page, which the Connect button opens and which passes it straight to the secure store.</p>' +
    (d.basis ? '<p class="note">' + esc(d.basis) + '</p>' : '') + '</div>';
  var body = NEED.map(function (n) {
    var rows = list.filter(function (s) { return s.need === n[0]; });
    return rows.length ? '<h3 class="rt-group">' + esc(n[1]) + '</h3>' + rows.map(card).join('') : '';
  }).join('');
  return '<div class="room-tax">' + D.mockBanner(d) + head + (body || '<p class="note">No sources are listed.</p>') + '</div>';
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut; var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'sources').then(function (r) {
    if (my !== seq) return;
    if (r.status === 401) return onSignedOut && onSignedOut();
    root.innerHTML = r.ok ? draw(r.data) : D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load your sources.');
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
window.ApRoomSources = { mount: mount };
})();
