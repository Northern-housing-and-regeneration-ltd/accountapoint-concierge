// Practice desk rooms: small shared helpers for the browser (js/room-expenses.js, room-valuation.js, room-importers.js, room-agents.js, room-trading.js,
// room-payroll-request.js, room-filing.js). Same-origin script; the CSP has no inline script or style. Wording and checks live in js/room-desk-model.js.
(function () {
'use strict';
var M = window.RoomDeskModel, esc = M.esc;

function api(method, path, body) {
  var o = { method: method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  return fetch('/api/' + path, o).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' && !Array.isArray(d) ? d : {} }; }); });
}
function notice(cls, msg) { return '<div class="' + cls + '" role="' + (cls === 'err' ? 'alert' : 'status') + '">' + esc(msg) + '</div>'; }
function mockBanner(d) { return d && d.mock ? notice('warn', 'Example data: the portal is running in demo mode. Live figures appear once the portal is connected.') : ''; }
// One answer for every failed call. Returns the message to show, or null after handing a 401 back to sign-in.
function failure(r, onSignedOut, fallback) {
  if (r.status === 401) { if (onSignedOut) onSignedOut(); return null; }
  if (r.status === 403) return r.data && r.data.error && !/being checked/i.test(r.data.error) ? r.data.error : 'This part of the desk is for the practice team, and opens once your account is active.';
  return (r.data && r.data.error) || fallback || 'Could not load this view. Please try again.';
}
function field(id, label, hint, control) {
  return '<div class="rt-field"><label for="' + id + '">' + esc(label) + '</label>' + (control || '<input id="' + id + '" type="text" autocomplete="off" aria-describedby="' + id + '-h ' + id + '-e">') +
    '<p class="rt-hint note" id="' + id + '-h">' + esc(hint || '') + '</p><p class="rt-fe" id="' + id + '-e"></p></div>';
}
function select(id, label, hint, options, value) {
  return field(id, label, hint, '<select id="' + id + '" aria-describedby="' + id + '-h ' + id + '-e">' + options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === value ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>');
}
function table(cols, rows, label, empty) {
  return '<div class="tw" tabindex="0" role="region" aria-label="' + esc(label) + '"><table><thead><tr>' + cols.map(function (c) { return '<th scope="col"' + (c[2] ? ' class="n"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    (rows.length ? rows.map(function (r) { return '<tr>' + cols.map(function (c) { var v = c[1](r); return '<td' + (c[2] ? ' class="n"' : '') + '>' + (c[3] ? v : esc(v)) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + cols.length + '" class="note">' + esc(empty || 'Nothing here yet.') + '</td></tr>') + '</tbody></table></div>';
}
function kpis(list) { return '<div class="grid rt-kpis">' + list.map(function (k) { return '<div class="kpi"><b>' + esc(k[2] ? k[2](k[1]) : (k[1] == null ? '' : k[1])) + '</b><span>' + esc(k[0]) + '</span></div>'; }).join('') + '</div>'; }
function asOf(t) { var s = M.dmy(t); return s ? '<p class="asof">' + esc('As of ' + s) + '</p>' : ''; }
// Field-level error: shows the message under the field, marks it invalid and returns focus to it.
function fieldError(root, id, msg) {
  var i = root.querySelector('#' + id), e = root.querySelector('#' + id + '-e'); if (!i || !e) return;
  e.textContent = msg || ''; if (msg) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
}
function clearErrors(root, ids) { ids.forEach(function (id) { fieldError(root, id, ''); }); }
function val(root, id) { var n = root.querySelector('#' + id); return n ? n.value : ''; }

// Which script draws which desk tab. js/portal.js calls ApDesk.mount(tab, main, opts) before its own loader; it returns true when the tab is a desk room (drawn here, or an error shown if its script did not load).
var ROOMS = { expenses: 'ApRoomExpenses', valuation: 'ApRoomValuation', industry: 'ApRoomIndustry', importers: 'ApRoomImporters', agents: 'ApRoomAgents', trading: 'ApRoomTrading', filing: 'ApRoomFiling', filingapprove: 'ApRoomFilingapprove', sources: 'ApRoomSources', offer: 'ApRoomOffer', accounts: 'ApRoomAccounts', registrations: 'ApRoomRegistrations', regreview: 'ApRoomRegistrationsReview', terms: 'ApRoomTerms', alerts: 'ApRoomAlerts', account: 'ApRoomAccount' };
function mount(tab, el, opts) {
  if (!Object.prototype.hasOwnProperty.call(ROOMS, tab)) return false;
  var room = window[ROOMS[tab]];
  if (room && room.mount) room.mount(el, opts); else el.innerHTML = notice('err', 'Could not load this view. Please try again.');
  return true;
}

window.ApDesk = { mount: mount, ROOMS: ROOMS, api: api, notice: notice, mockBanner: mockBanner, failure: failure, field: field, select: select, table: table, kpis: kpis, asOf: asOf, fieldError: fieldError, clearErrors: clearErrors, val: val };
})();
