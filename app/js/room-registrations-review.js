// AccountaPoint portal: "Registration checks" tab (operators only). Lists every practice's declared registrations (GET /api/registrations/review) with whether our team has checked them,
// and records the check (POST /api/registrations/check), which is what ap_registration_operator_check does in the database: only a checked set is shown to clients and on the website.
// The tab is drawn only for an operator (js/rooms.js) and both routes refuse anyone else, so this screen holds no rule of its own. The checker named in the record is the operator's own sign-in.
// No inline script, style or handler; every value from the server goes through esc().
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0;
function when(t) { var s = M.dmy ? M.dmy(t) : ''; return s || ''; }
function pair(body, num) { return body || num ? esc(body || '') + (num ? ' ' + esc(num) : '') : ''; }
function state(p) { return p.checked_at ? 'Checked ' + when(p.checked_at) + (p.checked_by ? ' by ' + p.checked_by : '') : 'Not checked: not shown to clients or on the website'; }
function acsp(p) { return p.acsp_status === 'registered' ? 'Registered' + (p.acsp_number ? ' ' + p.acsp_number : '') + (p.acsp_route ? ' (' + String(p.acsp_route).replace('_', ' ') + ')' : '') : p.acsp_status === 'applying' ? 'Applying' : p.acsp_status === 'not_registered' ? 'Not registered' : ''; }
function draw(d) {
  var list = Array.isArray(d.practices) ? d.practices : [];
  var head = '<div class="card rt-intro"><h2>Registration checks</h2><p class="note">What each practice has declared about its supervision, membership and registrations. Read each against the public register (the supervisory body, the professional body, the ICO register and Companies House) ' +
    'and then record the check. Only a checked set is shown to clients and on the website privacy notice, and any later edit by the practice clears the check. The check is recorded with your own sign-in and the time.</p><p class="note" id="rc-msg" role="status" aria-live="polite"></p></div>';
  var rows = D.table([
    ['Practice', function (p) { return p.company || ''; }],
    ['Supervisory body', function (p) { return pair(p.aml_body, p.aml_number); }],
    ['Professional body', function (p) { return pair(p.prof_body, p.prof_number); }],
    ['ICO', function (p) { return p.ico_number || ''; }],
    ['ACSP', acsp],
    ['Providers', function (p) { return p.providers ? String(p.providers) : ''; }],
    ['Last edited', function (p) { return p.updated_at ? when(p.updated_at) + (p.updated_by ? ' by ' + p.updated_by : '') : ''; }],
    ['DPA accepted', function (p) { return p.dpa_accepted_at ? when(p.dpa_accepted_at) + (p.dpa_version ? ' (' + p.dpa_version + ')' : '') : 'Not yet'; }],
    ['Check', state],
    ['', function (p) { return '<button type="button" class="btn' + (p.checked_at ? ' g' : '') + '" data-act="check" data-id="' + esc(p.account_id) + '">' + (p.checked_at ? 'Check again' : 'Record check') + '</button>'; }, false, true]
  ], list, 'Practice registrations', 'No practice has recorded any registrations yet.');
  return '<div class="room-tax">' + D.mockBanner(d) + head + rows + '</div>';
}
function load() {
  var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'registrations/review').then(function (r) {
    if (my !== seq) return;
    if (r.status === 401) return onSignedOut && onSignedOut();
    root.innerHTML = r.ok ? draw(r.data) : D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || (r.status === 503 ? 'Registration checks are not switched on yet.' : 'Could not load the registrations.'));
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function check(btn) {
  var id = btn.getAttribute('data-id'), msg = root.querySelector('#rc-msg'); btn.disabled = true;
  D.api('POST', 'registrations/check', { account_id: id }).then(function (r) {
    if (r.status === 401) return onSignedOut && onSignedOut();
    if (!r.ok) { btn.disabled = false; if (msg) msg.textContent = D.failure(r, null, 'Could not record the check.') || 'Could not record the check.'; return; }
    load();
  }, function () { btn.disabled = false; if (msg) msg.textContent = 'Network problem. Please try again.'; });
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut;
  root.onclick = function (e) { var b = e.target && e.target.closest ? e.target.closest('button[data-act="check"]') : null; if (b && root.contains(b)) check(b); };
  load();
}
window.ApRoomRegistrationsReview = { mount: mount };
})();
