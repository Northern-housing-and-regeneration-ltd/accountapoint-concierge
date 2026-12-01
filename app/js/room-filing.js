// Accountapoint portal: "Filing drafts" tab. A form that asks our team to prepare a draft confirmation statement, set of accounts or company formation
// (POST /api/filing). Nothing is filed and nothing is charged: the request lands as a draft for our team to approve. Checks and wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null;
var IDS = ['fl-kind', 'fl-ch', 'fl-name', 'fl-cd', 'fl-pe', 'fl-basis'], FIELD_ID = { kind: 'fl-kind', ch_number: 'fl-ch', company_name: 'fl-name', confirmation_date: 'fl-cd', period_end: 'fl-pe', basis: 'fl-basis' };

function html() {
  return '<div class="room-tax"><div class="card rt-intro"><h2>Filing drafts</h2><p class="note">Ask for a draft confirmation statement, annual accounts or a new company. Our team reviews every draft before anything goes anywhere.</p>' +
    '<form id="fl-form" novalidate aria-label="Request a filing draft">' +
    D.select('fl-kind', 'What do you need a draft of?', '', M.FILING_KINDS, 'confirmation_statement') +
    '<div id="fl-ch-wrap">' + D.field('fl-ch', 'Companies House number', 'The 8-character company number.') + '</div>' +
    '<div id="fl-name-wrap" hidden>' + D.field('fl-name', 'Proposed company name', '2 to 160 characters.') + '</div>' +
    '<div id="fl-cd-wrap">' + D.field('fl-cd', 'Confirmation date (optional)', 'The date the statement is made up to.', '<input id="fl-cd" type="date" aria-describedby="fl-cd-h fl-cd-e">') + '</div>' +
    '<div id="fl-pe-wrap" hidden>' + D.field('fl-pe', 'Accounting period end', 'The last day of the period the accounts cover.', '<input id="fl-pe" type="date" aria-describedby="fl-pe-h fl-pe-e">') + D.select('fl-basis', 'Accounts basis', '', M.BASES, 'frs105') + '</div>' +
    '<div class="warn" role="note">' + esc(M.FILING_CONFIRM) + '</div>' +
    '<p class="rt-act"><button class="btn" type="submit">Request a filing draft</button></p></form><div class="rt-out" id="fl-out" role="status" aria-live="polite" aria-atomic="true"></div></div></div>';
}
function showKind() {
  var k = D.val(root, 'fl-kind'), set = function (id, on) { var n = root.querySelector('#' + id); if (n) n.hidden = !on; };
  set('fl-ch-wrap', k !== 'formation'); set('fl-name-wrap', k === 'formation'); set('fl-cd-wrap', k === 'confirmation_statement'); set('fl-pe-wrap', k === 'accounts');
}
function done(d) {
  var x = M.filingDone(d);
  return '<h4 class="rt-head">' + esc(x.title) + '</h4>' + x.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut; root.innerHTML = html(); showKind();
  root.querySelector('#fl-kind').addEventListener('change', showKind);
  root.querySelector('#fl-form').addEventListener('submit', function (e) {
    e.preventDefault(); var out = root.querySelector('#fl-out'), btn = e.target.querySelector('button[type=submit]');
    var c = M.checkFiling({ kind: D.val(root, 'fl-kind'), ch_number: D.val(root, 'fl-ch'), company_name: D.val(root, 'fl-name'), confirmation_date: D.val(root, 'fl-cd'), period_end: D.val(root, 'fl-pe'), basis: D.val(root, 'fl-basis') });
    D.clearErrors(root, IDS);
    if (c.error) { out.innerHTML = ''; D.fieldError(root, FIELD_ID[c.field], c.error); root.querySelector('#' + FIELD_ID[c.field]).focus(); return; }
    btn.disabled = true; out.innerHTML = '<p class="note">Sending the request…</p>';
    D.api('POST', 'filing', c.body).then(function (r) {
      btn.disabled = false;
      if (!r.ok) { var m = D.failure(r, onSignedOut, 'Could not record your request. Please try again.'); out.innerHTML = m ? D.notice(r.status === 403 ? 'warn' : 'err', m) : ''; return; }
      out.innerHTML = D.mockBanner(r.data) + done(r.data);
    }, function () { btn.disabled = false; out.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
  });
}
window.ApRoomFiling = { mount: mount };
})();
