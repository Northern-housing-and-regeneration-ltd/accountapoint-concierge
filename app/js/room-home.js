// Practice home (tab key: home). Same-origin script (CSP: no inline script or style). All numbers and statuses come from js/room-home-model.js;
// the room list comes from js/rooms.js. Read-only: it shows the board's headline and opens other tabs. Nothing is sent, saved or filed from here.
(function (root, factory) {
  var m = factory(root.RoomHomeModel || (typeof require === 'function' ? require('./room-home-model.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomHome = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Model) {
  'use strict';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // The one emphasis element: the triangle and the words always travel together; colour is never the only signal.
  function flag(label) { return '<span class="rh-needs"><span aria-hidden="true">▲</span> ' + esc(label) + '</span>'; }

  var SAMPLE_BANNER = 'Sample data: the portal is running in demo mode, so these companies and dates are examples. Your own clients appear once your data is connected.';

  function tile(r) {
    var needs = r.needs ? '<span class="rh-flag">' + flag(r.needs) + '</span>' : '';
    return '<li><button type="button" class="rh-tile" data-go="' + esc(r.tab) + '">' +
      '<span class="rh-name">' + esc(r.title) + '</span>' +
      '<span class="rh-purpose">' + esc(r.purpose) + '</span>' + needs +
      '<span class="rh-chips">' + r.chips.map(function (c) { return '<span class="rh-chip rh-chip-' + esc(c.key) + '">' + esc(c.text) + '</span>'; }).join('') + '</span></button></li>';
  }

  function todayCard(t, fetched) {
    var body;
    if (!fetched.ok) body = '<p class="rh-headline">' + esc(fetched.text) + '</p>';
    else if (t.total === 0) body = '<p class="rh-headline">No dated deadlines on file yet.</p><p class="note">Nothing to chase. Add your clients in the Clients tab and their dates appear here the same day.</p>';
    else if (t.count === 0) body = '<p class="rh-headline">Nothing is overdue or due in the next 14 days.</p><p class="note">The next deadlines are in the 30-day and later columns of Clients and compliance.</p>';
    else body = '<p class="rh-headline rh-big">' + flag(t.count + (t.count === 1 ? ' deadline needs you' : ' deadlines need you')) + '</p>' +
      '<p class="note">' + t.overdue + ' overdue and ' + t.due14 + ' due in the next 14 days. Action: chase the client.</p>' +
      '<p class="rh-first"><span class="rh-k">Most urgent first</span> <strong>' + esc(t.top.name) + '</strong>' + (t.top.crn ? ' <span class="rh-crn">' + esc(t.top.crn) + '</span>' : '') + ': ' + esc(t.top.typeLabel) + ' due ' + esc(t.top.dueText) + ', ' + esc(t.top.daysText) + '.</p>';
    return '<section class="card rh-today" aria-labelledby="rh-today-h"><h2 id="rh-today-h">What needs doing today</h2>' +
      (fetched.ok ? '<p class="asof">Today is ' + esc(t.todayText) + ' (UK date)</p>' : '') + body +
      '<p class="rh-act"><button type="button" class="btn" data-go="board">Open Clients and compliance</button></p></section>';
  }

  // d: the deadlines payload as RoomBoardModel.fromPractice shapes it, or { failed: true, status } when it could not be read. opts.now is for tests; the browser uses the current time.
  function render(d, opts) {
    d = d || {}; opts = opts || {};
    var fetched = d.failed ? { ok: false, text: d.status === 403 ? (d.reason === 'desk' ? Model.DESK_TEXT : 'Your application is being checked. These views open once your account is active.') : 'The deadlines could not be read just now. The rooms below still open.' } : { ok: true };
    var demo = Model.isDemo(d), t = fetched.ok ? Model.today(Array.isArray(d.deadlines) ? d.deadlines : [], opts.now) : { total: 0, count: 0, overdue: 0, due14: 0, top: null, todayText: '' };
    var rooms = Array.isArray(opts.allowedTabs) ? Model.ROOMS.filter(function (r) { return opts.allowedTabs.indexOf(r.tab) !== -1; }) : Model.ROOMS;
    var gs = Model.groups(rooms, Model.GROUPS, { demo: demo, today: t }).filter(function (g) { return g.rooms.length > 0; });
    var banner = demo ? '<div class="warn" role="status">' + esc(SAMPLE_BANNER) + '</div>' : '';
    // The home screen shows only counts and the room list, none of the data wording the gateway can hold back, so it carries no 'held back' notice (the rooms that show that wording still do).
    return '<div class="room-home">' + banner + (Array.isArray(opts.allowedTabs) ? '<div id="rh-firstrun" hidden></div>' : '') + todayCard(t, fetched) +
      gs.map(function (g) {
        var hid = 'rh-g-' + g.id;
        return '<section class="rh-group" aria-labelledby="' + hid + '"><h2 id="' + hid + '">' + esc(g.title) + '</h2><ul class="rh-tiles">' + g.rooms.map(tile).join('') + '</ul></section>';
      }).join('') + '</div>';
  }

  // go(tab) is the portal's tab switcher. Tiles and the action button are real buttons, so Enter and Space work without extra code.
  function bind(rootEl, go, o) {
    var el = rootEl && rootEl.querySelector ? rootEl.querySelector('.room-home') : null; if (!el || typeof go !== 'function') return;
    el.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
      if (b && !(b.closest && b.closest('#rh-firstrun'))) go(b.getAttribute('data-go'));
    });
    var fr = el.querySelector('#rh-firstrun');
    if (fr && o && typeof RoomFirstRun !== 'undefined') RoomFirstRun.mount(fr, o);
  }
  return { render: render, bind: bind, flag: flag, SAMPLE_BANNER: SAMPLE_BANNER };
});
