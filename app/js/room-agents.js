// Accountapoint portal: "Agent drafts" tab. Read-only. Shows what the practice agents have drafted (GET /api/agentdrafts) and what they ran today (GET /api/agentactivity).
// Both are empty until the agent runner has run, and the screen says so. Nothing is sent from a draft. Wording: js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0;

function drafts(r) {
  if (!r.ok) return '<div class="card"><h3>Drafts</h3>' + D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load the drafts.') + '</div>';
  var d = r.data, list = d.drafts || [];
  return '<div class="card"><h3>Drafts</h3>' + D.mockBanner(d) + (list.length ? '<p class="note">' + esc(d.basis || 'Drafts filed by the practice agents. Nothing is sent from a draft.') + '</p>' + list.map(function (x) {
    return '<details><summary><b>' + esc(x.title) + '</b> <span class="note">' + esc(x.agent) + (M.dmy(x.created_at) ? ' · ' + esc(M.dmy(x.created_at)) : '') + '</span> <span class="pill">' + esc(M.words(x.status)) + '</span></summary>' + String(x.body == null ? '' : x.body).split(/\r?\n+/).filter(Boolean).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</details>';
  }).join('') + '<p class="note">' + esc(Number(d.total) > list.length ? 'Showing the latest ' + list.length + ' of ' + d.total + ' drafts.' : (d.total + (d.total === 1 ? ' draft.' : ' drafts.'))) + '</p>' : '<p>' + esc(M.DRAFTS_EMPTY) + '</p>') + '</div>';
}
function activity(r) {
  if (!r.ok) return '<div class="card"><h3>Activity today</h3>' + D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load the activity.') + '</div>';
  var d = r.data, list = d.agents || [];
  return '<div class="card"><h3>Activity today</h3>' + D.mockBanner(d) + (list.length ? '<p class="note">' + esc(d.basis || 'Runs recorded today (UK time).') + '</p>' + D.table([['Agent', function (a) { return a.agent; }], ['Runs today', function (a) { return a.runs_today == null ? '' : String(a.runs_today); }, 1], ['Last run', function (a) { return M.dmy(a.last_run_at) || 'Not recorded'; }]], list, 'Agent activity table') : '<p>' + esc(M.ACTIVITY_EMPTY) + '</p>') + '</div>';
}
function mount(el, o) {
  root = el; onSignedOut = o && o.onSignedOut; var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  Promise.all([D.api('GET', 'agentdrafts?limit=25'), D.api('GET', 'agentactivity')]).then(function (rs) {
    if (my !== seq) return;
    if (rs[0].status === 401 || rs[1].status === 401) return onSignedOut && onSignedOut();
    root.innerHTML = '<div class="room-tax"><div class="card rt-intro"><h2>Agent drafts</h2><p class="note">A read-only view of what the practice agents have drafted and run. You cannot send, approve or change anything from here.</p></div>' + drafts(rs[0]) + activity(rs[1]) + '</div>';
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
window.ApRoomAgents = { mount: mount };
})();
