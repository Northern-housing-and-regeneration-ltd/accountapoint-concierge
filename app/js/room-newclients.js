// Accountapoint portal desk: "New clients". Practice staff only (the same rule as Client checks). Reads GET /api/newclients (the board) and /api/newclients/client?crn= (one checklist);
// writes POST /api/newclients/tick (a manual step), /api/newclients/intro (a partner introduction) and saves the Company Handover Sheet through the existing POST /api/company. The sheet the form shows
// is the one /api/newclients/client returns: the sheet the automatic ticks are read from (newest saved by any login of this practice).
// Wording and layout are in js/room-newclients-model.js. External file, no inline script. Registers itself with ApDesk (js/room-desk-ui.js) and the rooms registry, so no shared file lists it.
(function (root, factory) {
  var m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m; else { root.ApRoomNewClients = m; m.register(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function mount(el, o) {
    var D = window.ApDesk, M = window.RoomNewClientsModel;
    if (!D || !M) { el.innerHTML = '<div class="err" role="alert">Could not load this view. Please try again.</div>'; return; }
    var onSignedOut = o && o.onSignedOut, seq = 0, crn = null, offset = 0;
    var fail = function (r, fallback) { return D.failure(r, onSignedOut, fallback); };
    var msg = function (t) { var m = el.querySelector('[data-nc-msg]'); if (m) m.textContent = t; };
    var val = function (id) { var n = el.querySelector('#' + id); return n ? n.value : ''; };
    function board(at) {
      if (typeof at === 'number' && at >= 0) offset = at;
      var my = ++seq; crn = null; el.innerHTML = '<p class="note">Loading…</p>';
      D.api('GET', 'newclients?limit=' + M.PAGE + '&offset=' + offset).then(function (r) {
        if (my !== seq) return;
        if (!r.ok) { var t = fail(r, 'Could not load new clients.'); if (t !== null) el.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', t); return; }
        if (offset > 0 && Number(r.data.total) <= offset) return board(Math.max(0, Math.floor((Number(r.data.total) - 1) / M.PAGE) * M.PAGE)); // the page emptied (clients finished): show the last one
        el.innerHTML = '<div class="room-newclients">' + D.mockBanner(r.data) + M.boardHtml(r.data, offset, M.PAGE) + '</div>';
      }, function () { if (my === seq) el.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
    }
    function client(n, note) {
      var my = ++seq; crn = n; el.innerHTML = '<p class="note">Loading…</p>';
      D.api('GET', 'newclients/client?crn=' + encodeURIComponent(n)).then(function (r) {
        if (my !== seq) return;
        if (!r.ok) { var t = fail(r, 'Could not load this client.'); if (t !== null) el.innerHTML = D.notice(r.status === 404 || r.status === 403 ? 'warn' : 'err', t) + '<p><button type="button" class="btn g" data-nc-back="1">Back to new clients</button></p>'; return; }
        el.innerHTML = '<div class="room-newclients">' + D.mockBanner(r.data) + M.clientHtml(r.data) + '</div>';
        if (note) msg(note);
      }, function () { if (my === seq) el.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
    }
    function post(path, body, done, btn) {
      if (btn) btn.disabled = true;
      D.api('POST', path, body).then(function (r) {
        if (r.ok) return done(r);
        if (btn) btn.disabled = false;
        var t = fail(r, 'Could not save that. Please try again.'); if (t !== null) msg(r.status === 429 ? 'Too many changes in a short time. Try again shortly.' : t);
      }, function () { if (btn) btn.disabled = false; msg('Network problem. Please try again.'); });
    }
    el.onclick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return;
      if (t.hasAttribute('data-nc-open')) client(t.getAttribute('data-nc-open'));
      else if (t.hasAttribute('data-nc-back')) board();
      else if (t.hasAttribute('data-nc-page')) board(Math.max(0, parseInt(t.getAttribute('data-nc-page'), 10) || 0));
      else if (t.hasAttribute('data-nc-tick') && crn) {
        var key = t.getAttribute('data-nc-tick'), note = val('nc-n-' + key), body = { crn: crn, step: key, status: t.getAttribute('data-status') };
        if (note.trim()) body.note = note.trim();
        post('newclients/tick', body, function () { client(crn, 'Saved.'); }, t);
      }
    };
    el.onsubmit = function (e) {
      var f = e.target; if (!f || !crn) return; e.preventDefault();
      var btn = f.querySelector('button[type="submit"]');
      if (f.hasAttribute('data-nc-intro')) {
        if (!val('nc-i-consent')) { msg('Enter the date the client agreed to the introduction.'); return; }
        var b = { crn: crn, partner: val('nc-i-partner').trim(), need: val('nc-i-need').trim(), consent_on: val('nc-i-consent') };
        if (val('nc-i-intro')) b.introduced_on = val('nc-i-intro');
        if (val('nc-i-outcome')) b.outcome = val('nc-i-outcome');
        post('newclients/intro', b, function () { client(crn, 'Introduction recorded.'); }, btn);
      } else if (f.hasAttribute('data-nc-sheet')) {
        var values = {}; M.SHEET.forEach(function (x) { values[x.key] = val('nc-s-' + x.key); });
        post('company', M.sheetPayload(values, crn), function () { client(crn, 'Handover sheet saved.'); }, btn);
      }
    };
    board();
  }
  function register(root) {
    if (root.ApDesk && root.ApDesk.ROOMS) root.ApDesk.ROOMS.newclients = 'ApRoomNewClients';
    if (root.RoomsRegistry && Array.isArray(root.RoomsRegistry.ROOMS) && !root.RoomsRegistry.ROOMS.some(function (r) { return r.id === 'newclients'; })) {
      root.RoomsRegistry.ROOMS.push({ id: 'newclients', tab: 'newclients', group: 'desk', title: 'New clients', kind: 'data', purpose: 'Each new client\'s onboarding checklist, from the first day to the welcome summary, with the clients who are stuck shown first.' });
    }
  }
  return { mount: mount, register: register };
});
