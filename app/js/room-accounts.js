// AccountaPoint portal: "Client accounts" tab (operators only). Lists applicants and clients (GET /api/entitlement/accounts) and activates or suspends one
// (POST /api/entitlement/activate, /suspend). The server records who did it and when. Nothing is sent to the client from here: no email, no message.
// The tab is drawn only for an operator (js/rooms.js) and every route refuses anyone else, so this screen holds no rule of its own.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0, filter = 'all';
var FILTERS = [['all', 'All'], ['held', 'Held'], ['active', 'Active'], ['suspended', 'Suspended']];
var STATE = { held: 'Held: documents and progress only', active: 'Active: client services open', suspended: 'Suspended' };
function when(t) { var s = M.dmy ? M.dmy(t) : ''; return s || ''; }
function actions(a) {
  if (a.state === 'active') return '<button type="button" class="btn" data-act="suspend" data-id="' + esc(a.id) + '">Suspend</button>';
  return '<button type="button" class="btn" data-act="activate" data-id="' + esc(a.id) + '">' + (a.state === 'suspended' ? 'Reactivate' : 'Activate') + '</button>';
}
function draw(d) {
  var list = Array.isArray(d.accounts) ? d.accounts : [];
  var head = '<div class="card rt-intro"><h2>Client accounts</h2><p class="note">Activating an account opens the client services listed for clients (documents and filing drafts) and nothing else: a client never sees the desk, other clients or the acquisition rooms. ' +
    'Check the identity and company documents first. The change is recorded with your name and the time.</p>' +
    D.field('acc-note', 'Note (optional)', 'Kept with the change, up to 500 characters. For example: identity and company checks passed.') +
    D.field('acc-override', 'Override reason (only to activate over failing checks)', 'An account is activated only when its identity, company, sanctions and PEP checks are clear. To activate anyway, write why (10 to 500 characters). It is kept in the log with the checks it overrode.') +
    '<p><label for="acc-filter" class="inline-label">Show</label> <select id="acc-filter">' + FILTERS.map(function (f) { return '<option value="' + f[0] + '"' + (f[0] === filter ? ' selected' : '') + '>' + esc(f[1]) + '</option>'; }).join('') + '</select></p><p id="acc-msg" class="note" role="status"></p></div>';
  var rows = D.table([
    ['Company', function (a) { return a.company || ''; }],
    ['Email', function (a) { return a.email || ''; }],
    ['State', function (a) { return STATE[a.state] || a.state || ''; }],
    ['Activated', function (a) { return a.activated_at ? when(a.activated_at) + (a.activated_by ? ' by ' + a.activated_by : '') : ''; }],
    ['', actions, false, true]
  ], list, 'Client accounts', 'No accounts match.');
  return '<div class="room-tax">' + D.mockBanner(d) + head + rows + '</div>';
}
function load() {
  var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'entitlement/accounts?status=' + encodeURIComponent(filter)).then(function (r) {
    if (my !== seq) return;
    if (r.status === 401) return onSignedOut && onSignedOut();
    root.innerHTML = r.ok ? draw(r.data) : D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load the accounts.');
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function act(btn) {
  var action = btn.getAttribute('data-act'), id = btn.getAttribute('data-id'), note = D.val(root, 'acc-note').trim(), over = action === 'activate' ? D.val(root, 'acc-override').trim() : '', msg = root.querySelector('#acc-msg');
  if (note.length > 500) return D.fieldError(root, 'acc-note', 'Keep the note to 500 characters.');
  D.fieldError(root, 'acc-note', ''); D.fieldError(root, 'acc-override', '');
  if (over && (over.length < 10 || over.length > 500)) return D.fieldError(root, 'acc-override', 'Give a reason of 10 to 500 characters, or leave it empty.');
  btn.disabled = true;
  var body = { account_id: id, note: note || null }; if (over) body.override_reason = over;
  D.api('POST', 'entitlement/' + action, body).then(function (r) {
    if (r.status === 401) return onSignedOut && onSignedOut();
    if (r.status === 409 && r.data && r.data.refused === 'kyc_not_clear') { btn.disabled = false; if (msg) msg.textContent = r.data.error || 'Not activated: the checks are not clear.'; return; }   // the server says which checks are in the way
    if (!r.ok) { btn.disabled = false; if (msg) msg.textContent = D.failure(r, null, 'Could not change this account.') || ''; return; }
    load();
  }, function () { btn.disabled = false; if (msg) msg.textContent = 'Network problem. Please try again.'; });
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut;
  root.onclick = function (e) { var b = e.target && e.target.closest ? e.target.closest('button[data-act]') : null; if (b && root.contains(b)) act(b); };
  root.onchange = function (e) { if (e.target && e.target.id === 'acc-filter') { filter = e.target.value; load(); } };
  load();
}
window.ApRoomAccounts = { mount: mount };
})();
