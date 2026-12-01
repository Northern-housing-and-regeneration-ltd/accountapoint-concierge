// Accountapoint portal: "Trading places" tab. Two read-only panels: trading places (GET /api/tradingplaces) and procurement (GET /api/procurement).
// Each says plainly when it is closed or empty. Nothing is booked, bought or charged from here. Wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0;

function trading(r) {
  if (!r.ok) return '<div class="card"><h3>Trading places</h3>' + D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load trading places.') + '</div>';
  var s = M.tradingState(r.data), d = r.data;
  return '<div class="card"><h3>' + esc(s.title) + '</h3>' + D.mockBanner(d) + (d.basis && !s.open ? '<p class="note">' + esc(d.basis) + '</p>' : '') + '<p>' + esc(s.text) + '</p>' +
    (s.open ? D.kpis([['Stages', d.stages, function (n) { return String(Number(n)); }], ['Founders', d.founders, function (n) { return String(Number(n)); }]]) : '') + '</div>';
}
function procurement(r) {
  if (!r.ok) return '<div class="card"><h3>Procurement</h3>' + D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load procurement.') + '</div>';
  var d = r.data, list = d.requests || [];
  return '<div class="card"><h3>Procurement</h3>' + D.mockBanner(d) + (d.basis ? '<p class="note">' + esc(d.basis) + '</p>' : '') +
    D.table([['Request', function (x) { return x.title; }], ['Status', function (x) { return M.words(x.status); }], ['Raised', function (x) { return M.dmy(x.created_at); }]], list, 'Purchase requests table', M.procurementEmpty(d) || 'Nothing here yet.') + '</div>';
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut; var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  Promise.all([D.api('GET', 'tradingplaces'), D.api('GET', 'procurement')]).then(function (rs) {
    if (my !== seq) return;
    if (rs[0].status === 401 || rs[1].status === 401) return onSignedOut && onSignedOut();
    root.innerHTML = '<div class="room-tax"><div class="card rt-intro"><h2>Trading places</h2><p class="note">Read-only. Nothing is booked, bought or charged from this screen.</p></div>' + trading(rs[0]) + procurement(rs[1]) + '</div>';
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
window.ApRoomTrading = { mount: mount };
})();
