// Accountapoint portal: "Alerts" tab. Reads GET /api/alerts: what changed overnight across your own client book, ranked by urgency, each alert with its source, the date of the event, when we detected it and a link to the client's briefing.
// POST /api/alerts/ack marks one as dealt with, by whom and when. Nothing is calculated here except wording, grouping and layout; nothing is sent from this room (no email, SMS or push exists). A line with an amount never arrives: the database and the API both refuse one.
// The unread count is drawn on the nav button by js/portal.js, from opts.onUnread (also called by js/portal.js itself on sign-in through ApRoomAlerts.count). Same-origin script, no inline style or handler.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, onUnread = null, seq = 0, data = null, window_ = '7d', onlyUnread = false, failedAck = '';
var WINDOWS = [['1d', 'Last 24 hours', 1], ['7d', 'Last 7 days', 7], ['30d', 'Last 30 days', 30]];
var GROUPS = [[1, 'Act now', 'Insolvency, strike-off, status and disqualified-director alerts.'], [2, 'Act soon', 'Overdue filings, new charges and a worse late-filing band.'], [3, 'For information', 'Filings falling due soon and officer changes.']];

// ---- pure wording (exported for the tests) ----
function sinceIso(key, now) { var w = WINDOWS.filter(function (x) { return x[0] === key; })[0] || WINDOWS[1]; return new Date((now || Date.now()) - w[2] * 864e5).toISOString(); }
function when(t) { var d = t ? new Date(t) : null; return d && !isNaN(d) && d.getFullYear() > 2000 ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : ''; }
function visible(d, only) { return ((d && d.alerts) || []).filter(function (a) { return !only || !a.acknowledged; }); }
function grouped(d, only) { var rows = visible(d, only); return GROUPS.map(function (g) { return { urgency: g[0], title: g[1], note: g[2], alerts: rows.filter(function (a) { return a.urgency === g[0]; }) }; }); }
function countLine(d, only) { var n = visible(d, only).length, all = ((d && d.alerts) || []).length; return only ? 'Showing ' + n + ' unread of ' + all + ' alerts' : 'Showing ' + n + ' of ' + all + ' alerts'; }
function one(a) {
  var src = a.source_label ? esc(a.source_label) : '', ev = M.dmy(a.event_date) ? 'Event date ' + esc(M.dmy(a.event_date)) : '', det = when(a.detected_at) ? 'Detected ' + esc(when(a.detected_at)) : '';
  var who = a.acknowledged ? '<p class="al-done">Acknowledged' + (a.acknowledged_by ? ' by ' + esc(a.acknowledged_by) : '') + (when(a.acknowledged_at) ? ' on ' + esc(when(a.acknowledged_at)) : '') + '</p>'
    : '<button type="button" class="btn g" data-al-ack="' + esc(a.id) + '">Acknowledge</button>';
  return '<li class="al-item al-u' + esc(a.urgency) + (a.acknowledged ? ' is-done' : '') + '" id="al-' + esc(a.id) + '"><div class="al-head"><span class="pill">' + esc(a.kind_label || a.kind) + '</span> <b class="al-co">' + esc(a.name || a.crn) + '</b> <span class="note">' + esc(a.crn) + '</span></div>' +
    '<p class="al-what">' + esc(a.what) + '</p><p class="note">' + ['Source: ' + src, ev, det].filter(function (x) { return x && x !== 'Source: '; }).join(' · ') + '</p>' +
    '<div class="al-act"><button type="button" class="btn" data-al-brief="' + esc(a.crn) + '">Open briefing</button> ' + who + '</div></li>';
}
function list(d, only) {
  var gs = grouped(d, only), any = gs.some(function (g) { return g.alerts.length; });
  if (!any) return '<p class="note">' + esc(only ? 'No unread alerts in this period.' : 'No alerts in this period. That means none were raised from the data we hold, not that nothing happened: a filing made today shows only once the data arrives.') + '</p>';
  return gs.filter(function (g) { return g.alerts.length; }).map(function (g) { return '<section class="al-grp" aria-labelledby="al-g' + g.urgency + '"><h3 id="al-g' + g.urgency + '" class="rt-wh">' + esc(g.title) + ' <span class="note">' + esc(g.note) + '</span></h3><ul class="al-list">' + g.alerts.map(one).join('') + '</ul></section>'; }).join('');
}
function page(d) {
  var opts = WINDOWS.map(function (w) { return '<option value="' + esc(w[0]) + '"' + (w[0] === window_ ? ' selected' : '') + '>' + esc(w[1]) + '</option>'; }).join('');
  return '<div class="card rt-intro"><h2>Alerts</h2><p class="note">What changed across your client book, from Companies House, the Gazette and the filing data we hold. Each alert shows where it came from and the date of the event. Nothing is sent from here.</p>' +
    (M.dmy(d.as_of) ? '<p class="asof">' + esc('As of ' + when(d.as_of)) + '</p>' : '') +
    D.kpis([['Unread', d.unread], ['In this period', d.total]]) +
    '<div class="al-filters al-noprint"><div class="rt-field"><label for="al-since">Show alerts from</label><select id="al-since" aria-describedby="al-since-h">' + opts + '</select><p class="rt-hint note" id="al-since-h">Alerts are ranked by urgency. At most 90 days are kept in view.</p></div>' +
    '<p class="rt-check"><input id="al-only" type="checkbox"' + (onlyUnread ? ' checked' : '') + '><label for="al-only">Only unread alerts</label></p></div></div>' +
    '<div class="card"><div id="al-fail" role="alert">' + (failedAck ? D.notice('err', failedAck) : '') + '</div><p class="note" id="al-count" role="status" aria-live="polite">' + esc(countLine(d, onlyUnread)) + '</p><div id="al-list">' + list(d, onlyUnread) + '</div><p class="note">' + esc(d.basis || '') + '</p></div>';
}
function draw() { if (!data) return; root.innerHTML = '<div class="room-tax room-alerts">' + D.mockBanner(data) + page(data) + '</div>'; }
function refresh() {
  var l = root.querySelector('#al-list'), c = root.querySelector('#al-count'); if (!l || !data) return;
  l.innerHTML = list(data, onlyUnread); if (c) c.textContent = countLine(data, onlyUnread);
}
function tell() { if (onUnread && data) onUnread(data.unread); }
function load() {
  var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'alerts?since=' + encodeURIComponent(sinceIso(window_))).then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut, 'Could not load your alerts. Please try again.'); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', m); return; }
    data = r.data; failedAck = ''; draw(); tell();
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function ack(id, btn) {
  if (btn) btn.disabled = true;
  D.api('POST', 'alerts/ack', { id: Number(id) }).then(function (r) {
    if (r.status === 401) { if (onSignedOut) onSignedOut(); return; }
    if (!r.ok || !r.data || r.data.acknowledged !== true) { failedAck = r.status === 404 ? 'That alert is no longer on your list. Reload to see the current list.' : ((r.data && r.data.error) || 'Could not record this. Please try again.'); if (btn) btn.disabled = false; draw(); return; }
    failedAck = '';
    (data.alerts || []).forEach(function (a) { if (String(a.id) === String(id)) { a.acknowledged = true; a.acknowledged_by = a.acknowledged_by || 'you'; a.acknowledged_at = new Date().toISOString(); } });
    data.unread = (data.alerts || []).filter(function (a) { return !a.acknowledged; }).length; draw(); tell();
    var el = root.querySelector('#al-' + id); var b = el && el.querySelector('[data-al-brief]'); if (b && b.focus) b.focus();
  }, function () { failedAck = 'Network problem. Please try again.'; if (btn) btn.disabled = false; draw(); });
}
// "Open briefing" opens the Clients room with that company's one-page briefing (js/room-clients.js reads ApPendingBrief when it mounts).
function openBriefing(crn) {
  window.ApPendingBrief = crn;
  var b = document.querySelector && document.querySelector('#tabs button[data-t="clients"]'); if (b && b.click) b.click();
}
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest('button[data-al-ack], button[data-al-brief]') : null; if (!t) return;
  if (t.getAttribute('data-al-ack')) ack(t.getAttribute('data-al-ack'), t); else openBriefing(t.getAttribute('data-al-brief'));
}
function onChange(e) {
  var t = e.target; if (!t) return;
  if (t.id === 'al-since') { window_ = String(t.value || '7d'); load(); }
  else if (t.id === 'al-only') { onlyUnread = !!t.checked; refresh(); }
}
function mount(el, o) {
  if (root) { root.removeEventListener('click', onClick); root.removeEventListener('change', onChange); }
  root = el; onSignedOut = o && o.onSignedOut; onUnread = o && o.onUnread; data = null; window_ = '7d'; onlyUnread = false; failedAck = '';
  root.addEventListener('click', onClick); root.addEventListener('change', onChange); load();
}
// The unread count for the nav button: one small read at sign-in. cb(n) is called with the count, or not at all when it cannot be read.
function count(cb) {
  D.api('GET', 'alerts?since=' + encodeURIComponent(sinceIso('7d'))).then(function (r) { if (r.ok && r.data && typeof r.data.unread === 'number') cb(r.data.unread); }, function () { /* the badge is a convenience */ });
}
window.ApRoomAlerts = { mount: mount, count: count, model: { sinceIso: sinceIso, visible: visible, grouped: grouped, one: one, list: list, page: page, countLine: countLine, WINDOWS: WINDOWS, GROUPS: GROUPS } };
})();
