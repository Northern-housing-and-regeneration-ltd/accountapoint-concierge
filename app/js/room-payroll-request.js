// Accountapoint portal: "Request payroll switch" on the Payroll tab. The Payroll view itself is drawn by js/portal.js; this script adds one card under it
// when it appears (it watches #main), so portal.js needs no change. Sends POST /api/payroll/request. Nothing is switched or charged. Wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var HOST = 'dk-payroll-req', IDS = ['pr-staff', 'pr-freq', 'pr-prov', 'pr-start', 'pr-note'], FIELD_ID = { staff: 'pr-staff', freq: 'pr-freq', current_provider: 'pr-prov', start_month: 'pr-start', note: 'pr-note' };

// The Payroll view is drawn twice (the Money card fills in after it), which clears this card. What was typed, and whether the form was open, is kept here and put back.
var mem = { open: false, vals: {} };
function remember(host) { mem.open = !!host.querySelector('#pr-form'); IDS.forEach(function (id) { var n = host.querySelector('#' + id); if (n) mem.vals[id] = n.value; }); }
function restore(host) { if (!mem.open) return; open(host); IDS.forEach(function (id) { var n = host.querySelector('#' + id); if (n && mem.vals[id] != null) n.value = mem.vals[id]; }); }
function intro() {
  return '<div class="card room-tax" id="' + HOST + '"><h3>Switch your payroll to us</h3><p class="note">Tell us about your pay run and your adviser will take it from there.</p>' +
    '<p class="rt-act"><button type="button" class="btn" data-pr-open="1" aria-expanded="false" aria-controls="pr-panel">Request payroll switch</button></p><div id="pr-panel" hidden></div></div>';
}
function formHtml() {
  var today = M.ukToday(), months = M.nextMonths(today, 12);
  return '<form id="pr-form" novalidate aria-label="Request a payroll switch">' +
    D.field('pr-staff', 'How many people do you pay?', 'A whole number, from 1 to 100,000.', '<input id="pr-staff" type="text" inputmode="numeric" autocomplete="off" aria-describedby="pr-staff-h pr-staff-e">') +
    D.select('pr-freq', 'How often?', '', [['', 'Choose how often']].concat(M.FREQS), '') +
    D.field('pr-prov', 'Current provider (optional)', 'Up to 80 characters.') +
    D.select('pr-start', 'Start month (optional)', 'Within the next 24 months.', [['', 'No preference']].concat(months.map(function (m) { return [m, m]; })), '') +
    D.field('pr-note', 'Note (optional)', 'Up to 500 characters.') +
    '<div class="warn" role="note">' + esc(M.PAYROLL_CONFIRM) + '</div>' +
    '<p class="rt-act"><button class="btn" type="submit">Send request</button> <button class="btn g" type="button" data-pr-cancel="1">Cancel</button></p><div id="pr-out" role="status" aria-live="polite"></div></form>';
}
function open(host) { var p = host.querySelector('#pr-panel'); p.innerHTML = formHtml(); p.hidden = false; host.querySelector('[data-pr-open]').setAttribute('aria-expanded', 'true'); var f = p.querySelector('#pr-staff'); if (f) f.focus(); }
function close(host) { var p = host.querySelector('#pr-panel'); p.innerHTML = ''; p.hidden = true; host.querySelector('[data-pr-open]').setAttribute('aria-expanded', 'false'); }
function submit(host, e) {
  e.preventDefault(); var out = host.querySelector('#pr-out'), btn = e.target.querySelector('button[type=submit]');
  var c = M.checkPayroll({ staff: D.val(host, 'pr-staff'), freq: D.val(host, 'pr-freq'), current_provider: D.val(host, 'pr-prov'), start_month: D.val(host, 'pr-start'), note: D.val(host, 'pr-note') });
  D.clearErrors(host, IDS);
  if (c.error) { D.fieldError(host, FIELD_ID[c.field], c.error); host.querySelector('#' + FIELD_ID[c.field]).focus(); return; }
  btn.disabled = true; out.innerHTML = '<p class="note">Sending…</p>';
  D.api('POST', 'payroll/request', c.body).then(function (r) {
    if (r.status === 401) { btn.disabled = false; out.innerHTML = D.notice('err', 'You have been signed out. Reload the page and sign in again.'); return; }
    if (!r.ok) { btn.disabled = false; var f = FIELD_ID[r.data.field]; out.innerHTML = ''; if (f) D.fieldError(host, f, r.data.error); else out.innerHTML = D.notice('err', D.failure(r, null, 'Could not record your request. Please try again.')); return; }
    host.querySelector('#pr-panel').innerHTML = '<div class="warn" role="status">' + esc(M.payrollDone(r.data.request)) + '</div>';
    host.querySelector('[data-pr-open]').setAttribute('aria-expanded', 'false'); mem = { open: false, vals: {} };
  }, function () { btn.disabled = false; out.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
// Adds the card once, after the Payroll card, when the Payroll view is on screen. The Payroll view is recognised by its heading, so no other tab gets the button.
function attach(main) {
  if (!main || !main.querySelector) return;
  var h = main.querySelector('.card h2'), isPayroll = h && /^Payroll$/.test(String(h.textContent).trim());
  var has = main.querySelector('#' + HOST);
  if (!isPayroll) return;
  if (has) return;
  main.insertAdjacentHTML('beforeend', intro());
  var host = main.querySelector('#' + HOST);
  host.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
    if (t.hasAttribute('data-pr-open')) { if (host.querySelector('#pr-form')) close(host); else open(host); }
    if (t.hasAttribute('data-pr-cancel')) { close(host); host.querySelector('[data-pr-open]').focus(); mem = { open: false, vals: {} }; return; }
    remember(host);
  });
  host.addEventListener('input', function () { remember(host); });
  restore(host);
  host.addEventListener('submit', function (e) { if (e.target && e.target.id === 'pr-form') submit(host, e); });
}
function watch() {
  var main = document.getElementById('main'); if (!main || typeof MutationObserver === 'undefined') return;
  new MutationObserver(function () { attach(main); }).observe(main, { childList: true });
  attach(main);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
window.ApRoomPayrollRequest = { attach: attach };
})();
