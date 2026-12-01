// Accountapoint portal: "Expenses" tab. Lists the practice's expense claims (GET /api/expenses), adds one (POST /api/expenses/add) and removes one after a
// confirm step (POST /api/expenses/remove). Totals come back from the API; nothing is added up in the browser. Checks and wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc, PAGE = 25;
var root = null, onSignedOut = null, offset = 0, seq = 0, flash = '', confirming = null, cats = null, keepForm = false;
var IDS = ['ex-date', 'ex-who', 'ex-cat', 'ex-amt', 'ex-note'], FIELD_ID = { spent_on: 'ex-date', merchant: 'ex-who', category: 'ex-cat', amount_gbp: 'ex-amt', note: 'ex-note' };

function form(categories) {
  var today = M.ukToday();
  return '<form id="ex-form" novalidate aria-label="Add an expense claim"><h3>Add a claim</h3>' +
    D.field('ex-date', 'Date spent', 'Not in the future, and not more than two years ago.', '<input id="ex-date" type="date" max="' + esc(today) + '" aria-describedby="ex-date-h ex-date-e">') +
    D.field('ex-who', 'Who you paid', 'Up to 120 characters.') +
    D.select('ex-cat', 'Category', '', [['', 'Choose a category']].concat(categories.map(function (c) { return [c, c]; })), '') +
    D.field('ex-amt', 'Amount (£)', 'Pounds and pence, for example 12.50. Up to £100,000.', '<input id="ex-amt" type="text" inputmode="decimal" autocomplete="off" aria-describedby="ex-amt-h ex-amt-e">') +
    D.field('ex-note', 'Note (optional)', 'Up to 500 characters.') +
    '<p class="note">Adding a claim records it against your practice. Nothing is paid out and nothing is sent to anyone.</p>' +
    '<p class="rt-act"><button class="btn" type="submit">Add claim</button></p></form>';
}
function claimRow(c) {
  var ask = confirming === c.id;
  return '<tr><td>' + esc(M.dmy(c.spent_on)) + '</td><td>' + esc(c.merchant) + (c.note ? '<br><span class="note">' + esc(c.note) + '</span>' : '') + '</td><td>' + esc(c.category) + '</td><td class="n">' + esc(M.gbp2(c.amount_gbp)) + '</td><td>' + esc(M.words(c.status)) + '</td><td>' +
    (ask ? '<span class="note" role="alert">' + esc(M.removeCopy(c)) + '</span> <button type="button" class="btn" data-ex-yes="' + esc(c.id) + '">Yes, remove</button> <button type="button" class="btn g" data-ex-no="1">Keep it</button>'
         : '<button type="button" class="btn g" data-ex-rm="' + esc(c.id) + '" aria-label="Remove the claim for ' + esc(c.merchant) + '">Remove</button>') + '</td></tr>';
}
function draw(d) {
  var kept = keepForm && root.querySelector('#ex-form') ? IDS.map(function (id) { return D.val(root, id); }) : null; keepForm = false;
  var claims = d.claims || [], total = Number(d.total) || 0;
  var rows = claims.length ? claims.map(claimRow).join('') : '<tr><td colspan="6" class="note">No expense claims yet. Add the first one above.</td></tr>';
  root.innerHTML = '<div class="room-tax">' + D.mockBanner(d) +
    '<div class="card rt-intro"><h2>Expenses</h2><p class="note">' + esc(d.basis || 'Your expense claims, newest first.') + '</p>' + D.kpis(M.expenseSummary(d).map(function (k) { return k; })) + '</div>' +
    '<div class="card">' + form(cats) + '<div id="ex-flash" role="status" aria-live="polite">' + (flash ? D.notice('warn', flash) : '') + '</div></div>' +
    '<div class="card"><h3>Your claims</h3><div class="tw" tabindex="0" role="region" aria-label="Expense claims table"><table><thead><tr><th scope="col">Date</th><th scope="col">Paid to</th><th scope="col">Category</th><th scope="col" class="n">Amount</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<p class="rt-act"><button type="button" class="btn g" data-ex-page="-1"' + (offset <= 0 ? ' disabled' : '') + '>Newer</button><button type="button" class="btn g" data-ex-page="1"' + (offset + PAGE >= total ? ' disabled' : '') + '>Older</button> <span class="note">' + esc(total ? 'Showing ' + (offset + 1) + ' to ' + Math.min(offset + PAGE, total) + ' of ' + total : '') + '</span></p></div></div>';
  if (kept) IDS.forEach(function (id, i) { var n = root.querySelector('#' + id); if (n) n.value = kept[i]; });
  bind(d);
}
function load(keep) {
  var my = ++seq; if (!keep) root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'expenses?limit=' + PAGE + '&offset=' + offset).then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', m); return; }
    cats = Array.isArray(r.data.categories) && r.data.categories.length ? r.data.categories : M.FALLBACK_CATEGORIES;
    if (offset > 0 && !(r.data.claims || []).length && r.data.total > 0) { offset = Math.max(0, offset - PAGE); return load(); } // the last claim on a page was removed
    draw(r.data);
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function bind() {
  root.querySelector('#ex-form').addEventListener('submit', function (e) {
    e.preventDefault(); var btn = e.target.querySelector('button[type=submit]');
    var c = M.checkExpense({ spent_on: D.val(root, 'ex-date'), merchant: D.val(root, 'ex-who'), category: D.val(root, 'ex-cat'), amount_gbp: D.val(root, 'ex-amt'), note: D.val(root, 'ex-note') }, cats);
    D.clearErrors(root, IDS);
    if (c.error) { D.fieldError(root, FIELD_ID[c.field], c.error); root.querySelector('#' + FIELD_ID[c.field]).focus(); return; }
    btn.disabled = true;
    D.api('POST', 'expenses/add', c.body).then(function (r) {
      if (r.status === 401) return onSignedOut && onSignedOut();
      if (!r.ok) { btn.disabled = false; var f = FIELD_ID[r.data.field]; if (f) D.fieldError(root, f, r.data.error); else root.querySelector('#ex-flash').innerHTML = D.notice('err', D.failure(r, null, 'Could not save this claim. Please try again.')); return; }
      flash = 'Claim added. Nothing has been paid or sent.'; offset = 0; confirming = null; load(true);
    }, function () { btn.disabled = false; root.querySelector('#ex-flash').innerHTML = D.notice('err', 'Network problem. Please try again.'); });
  });
  root.addEventListener('click', onClick);
}
function onClick(e) {
  var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
  if (t.hasAttribute('data-ex-page')) { offset = Math.max(0, offset + Number(t.getAttribute('data-ex-page')) * PAGE); flash = ''; confirming = null; keepForm = true; return load(true); }
  if (t.hasAttribute('data-ex-rm')) { confirming = Number(t.getAttribute('data-ex-rm')); flash = ''; keepForm = true; return load(true); }
  if (t.hasAttribute('data-ex-no')) { confirming = null; keepForm = true; return load(true); }
  if (t.hasAttribute('data-ex-yes')) {
    var id = Number(t.getAttribute('data-ex-yes')); t.disabled = true;
    D.api('POST', 'expenses/remove', { id: id }).then(function (r) {
      if (r.status === 401) return onSignedOut && onSignedOut();
      confirming = null;
      flash = r.ok ? (r.data.removed ? 'Claim removed.' : 'That claim was already gone, or can no longer be removed.') : D.failure(r, null, 'Could not remove this claim. Please try again.');
      keepForm = true; load(true);
    }, function () { t.disabled = false; flash = 'Network problem. The claim was not removed.'; keepForm = true; load(true); });
  }
}
function mount(el, o) { if (root) root.removeEventListener('click', onClick); root = el; onSignedOut = o && o.onSignedOut; offset = 0; flash = ''; confirming = null; load(); }
window.ApRoomExpenses = { mount: mount };
})();
