// Accountapoint portal: "Importing clients" tab. Reads GET /api/clients/importers: the practice's own clients that import goods, with suggested duty actions.
// It shows import activity only; it never says duty was over or underpaid. Wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc, PAGE = 50;
var root = null, onSignedOut = null, offset = 0, seq = 0;

function card(r) {
  var months = M.importMonths(r), plays = Array.isArray(r.plays) ? r.plays : [];
  return '<div class="card"><h3>' + esc(r.name) + ' <span class="note">' + esc(r.crn) + '</span></h3><p><span class="pill">' + esc(M.urgencyLabel(r.urgency)) + '</span>' + (r.score != null ? ' <span class="note">Priority score ' + esc(r.score) + '</span>' : '') + '</p>' +
    (r.buy_signal ? '<p>' + esc(r.buy_signal) + '</p>' : '') + (months.length ? '<p class="note">' + esc(months.join(' · ')) + (r.also_exports ? ' · Also exports' : '') + '</p>' : (r.also_exports ? '<p class="note">Also exports</p>' : '')) +
    '<h4 class="rt-wh">Suggested actions</h4>' + (plays.length ? '<ul>' + plays.map(function (p) { return '<li>' + esc(M.playLabel(p)) + '</li>'; }).join('') + '</ul>' : '<p class="note">No action is suggested yet.</p>') + '</div>';
}
function draw(d) {
  var rows = d.importers || [], total = Number(d.total) || 0;
  if (!rows.length && offset === 0) { var e = M.importersEmpty(d); root.innerHTML = '<div class="room-tax">' + D.mockBanner(d) + '<div class="card rt-intro"><h2>Importing clients</h2><h3>' + esc(e.title) + '</h3><p>' + esc(e.text) + '</p></div></div>'; return; }
  root.innerHTML = '<div class="room-tax">' + D.mockBanner(d) + '<div class="card rt-intro"><h2>Importing clients</h2><p class="note">' + esc(d.basis || 'Your clients that import goods, matched by company number.') + '</p>' +
    D.kpis([['Clients on your list', d.clients, function (n) { return String(Number(n)); }], ['Importing clients', total, function (n) { return String(Number(n)); }]]) +
    '<p class="note">Suggested actions are places to look, not findings. Nothing here is sent to a client.</p></div>' + rows.map(card).join('') +
    '<p class="rt-act"><button type="button" class="btn g" data-im-page="-1"' + (offset <= 0 ? ' disabled' : '') + '>Previous</button><button type="button" class="btn g" data-im-page="1"' + (offset + PAGE >= total ? ' disabled' : '') + '>Next</button> <span class="note">' + esc(total ? 'Showing ' + (offset + 1) + ' to ' + Math.min(offset + PAGE, total) + ' of ' + total : '') + '</span></p></div>';
}
function load() {
  var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'clients/importers?limit=' + PAGE + '&offset=' + offset).then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', m); return; }
    draw(r.data);
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function onClick(e) { var t = e.target.closest ? e.target.closest('button[data-im-page]') : null; if (!t) return; offset = Math.max(0, offset + Number(t.getAttribute('data-im-page')) * PAGE); load(); }
function mount(el, o) { if (root) root.removeEventListener('click', onClick); root = el; onSignedOut = o && o.onSignedOut; offset = 0; root.addEventListener('click', onClick); load(); }
window.ApRoomImporters = { mount: mount };
})();
