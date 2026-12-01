// Accountapoint portal: "Practice valuation" tab. A Companies House number goes to GET /api/valuation?crn= and the modelled range comes back with its basis.
// The figures are the API's; nothing is calculated here. Checks and wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0;

function result(d) {
  var f = d.firm;
  if (!f) return D.mockBanner(d) + '<div class="warn" role="status">' + esc(d.basis || 'We hold no modelled valuation for that company. Valuations cover UK accountancy practices only.') + '</div>';
  var range = M.rangeText(f), T = window.RoomTargetsModel, cl = T && T.checkLabel ? T.checkLabel(f.check) : null;
  return D.mockBanner(d) + '<h4 class="rt-head">' + esc(f.name) + ' <span class="note">' + esc(f.crn) + '</span></h4>' +
    (cl ? '<p class="note rt-check rt-check-' + esc(cl.kind) + '" role="status">' + esc(cl.text) + '</p>' : '') +
    D.kpis([['Low', f.value_low, M.gbp], ['Mid', f.value_mid, M.gbp], ['High', f.value_high, M.gbp]]) +
    '<p class="rt-band"><span class="pill">Confidence: ' + esc(M.confidenceLabel(f.confidence)) + '</span>' + (f.verdict ? ' <span class="pill">' + esc(M.words(f.verdict)) + '</span>' : '') + '</p>' +
    (range ? '<p>Modelled range: ' + esc(range) + '.</p>' : '') +
    (M.dmy(f.valued_at) ? '<p class="note">Valued ' + esc(M.dmy(f.valued_at)) + '.</p>' : '<p class="note">The valuation carries no date.</p>') +
    '<h4 class="rt-wh">What this rests on</h4><p>' + esc(d.basis || '') + '</p><p class="note">' + esc(M.VALUATION_CAVEAT) + '</p>';
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut; seq++;
  root.innerHTML = '<div class="room-tax"><div class="card rt-intro"><h2>Practice valuation</h2><p class="note">Look up the modelled value of an accountancy practice by its Companies House number. Nothing is saved or sent.</p>' +
    '<form id="va-form" novalidate aria-label="Look up a practice valuation">' + D.field('va-crn', 'Companies House number', '8 digits, or 2 letters then 6 digits. Spaces are fine.', '<input id="va-crn" type="text" autocomplete="off" autocapitalize="characters" aria-describedby="va-crn-h va-crn-e">') +
    '<p class="rt-act"><button class="btn" type="submit">Look up valuation</button></p></form><div class="rt-out" id="va-out" role="status" aria-live="polite" aria-atomic="true"></div></div></div>';
  root.querySelector('#va-form').addEventListener('submit', function (e) {
    e.preventDefault(); var out = root.querySelector('#va-out'), btn = e.target.querySelector('button[type=submit]'), c = M.checkCrn(D.val(root, 'va-crn'));
    D.fieldError(root, 'va-crn', c.error || '');
    if (c.error) { out.innerHTML = ''; root.querySelector('#va-crn').focus(); return; }
    var my = ++seq; btn.disabled = true; out.innerHTML = '<p class="note">Looking it up…</p>';
    D.api('GET', 'valuation?crn=' + encodeURIComponent(c.crn)).then(function (r) {
      if (my !== seq) return; btn.disabled = false;
      if (!r.ok) { var m = D.failure(r, onSignedOut, 'Could not look that up. Please try again.'); out.innerHTML = m ? D.notice(r.status === 403 ? 'warn' : 'err', m) : ''; return; }
      out.innerHTML = result(r.data);
    }, function () { if (my === seq) { btn.disabled = false; out.innerHTML = D.notice('err', 'Network problem. Please try again.'); } });
  });
}
window.ApRoomValuation = { mount: mount };
})();
