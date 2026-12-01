// Clients and compliance board (tab key: board). Same-origin script (CSP: no inline script or style). Pure grouping lives in room-board-model.js.
// Read-only: it draws the client book's deadlines (portal.js reads /api/practice/deadlines and RoomBoardModel.fromPractice shapes the rows). "Draft a chase" shows template text to copy; nothing is sent, saved or called from here.
(function (root, factory) {
  var m = factory(root.RoomBoardModel || (typeof require === 'function' ? require('./room-board-model.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomBoard = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Model) {
  'use strict';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var state = { type: 'all', query: '', active: '' }, last = null, lastRows = [], opener = '';

  // The one emphasis element. The triangle and the words are always present together; colour is never the only signal.
  function flag(label) { return '<span class="rb-needs"><span aria-hidden="true">▲</span> ' + esc(label) + '</span>'; }

  function card(it, activeId) {
    var spoken = (it.flag ? it.flag + '. ' : '') + it.name + (it.crn ? ', company number ' + it.crn : '') + ', ' + it.typeLabel + ', due ' + it.dueText + ', ' + it.daysText + '. Next action: ' + it.action;
    return '<li><div class="rb-card' + (it.needsYou ? ' is-needs' : '') + '" role="group" tabindex="' + (it.id === activeId ? 0 : -1) + '" data-id="' + esc(it.id) + '" aria-label="' + esc(spoken) + '">' +
      (it.flag ? '<p class="rb-flag">' + flag(it.flag) + '</p>' : '') +
      '<p class="rb-name">' + esc(it.name) + '</p>' + (it.crn ? '<p class="rb-crn">' + esc(it.crn) + '</p>' : '') +
      '<p class="rb-type">' + esc(it.typeLabel) + ' due ' + esc(it.dueText) + '</p>' +
      '<p class="rb-days">' + esc(it.daysText) + '</p>' +
      '<p class="rb-action"><span class="rb-k">Next action</span> ' + esc(it.action) + '</p>' +
      '<button type="button" class="btn g rb-draft-btn" data-draft="' + esc(it.id) + '" tabindex="' + (it.id === activeId ? 0 : -1) + '">Draft a chase</button></div></li>';
  }

  function columnsHtml(b) {
    var first = '';
    b.columns.some(function (c) { if (c.items.length) { first = c.items[0].id; return true; } return false; });
    var active = state.active && b.columns.some(function (c) { return c.items.some(function (x) { return x.id === state.active; }); }) ? state.active : first;
    return '<div class="rb-cols">' + b.columns.map(function (c) {
      var hid = 'rb-h-' + c.key;
      return '<section class="rb-col rb-col-' + c.key + '" aria-labelledby="' + hid + '" data-col="' + c.key + '"><h3 id="' + hid + '">' + esc(c.label) + ' <span class="rb-count">' + c.items.length + '</span></h3>' +
        (c.items.length ? '<ul class="rb-list" aria-label="' + esc(c.label) + ' deadlines">' + c.items.map(function (it) { return card(it, active); }).join('') + '</ul>' : '<p class="note rb-empty">' + (b.filtered ? 'Nothing matches the filter.' : 'Nothing here.') + '</p>') + '</section>';
    }).join('') + '</div>' +
      (b.undated.length ? '<div class="rb-undated"><h3>No date held</h3><p class="note">The Companies House snapshot holds no accounts or confirmation statement date for these companies, so they cannot be placed on the board.</p><ul>' +
        b.undated.map(function (u) { return '<li>' + esc(u.name) + (u.crn ? ' <span class="rb-crn">' + esc(u.crn) + '</span>' : '') + '</li>'; }).join('') + '</ul></div>' : '');
  }

  function typeOptions() {
    return '<option value="all">All obligations</option>' + Model.OBLIGATIONS.map(function (o) { return '<option value="' + o.key + '"' + (state.type === o.key ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('');
  }

  // d: the deadlines payload as RoomBoardModel.fromPractice shapes it. opts.now is for tests; the browser uses the current time.
  function render(d, opts) {
    d = d || {}; opts = opts || {};
    lastRows = Array.isArray(d.deadlines) ? d.deadlines : [];
    var now = opts.now;
    var full = Model.buildBoard(lastRows, { now: now }), b = Model.buildBoard(lastRows, { now: now, type: state.type, query: state.query });
    last = { now: now, b: b };
    var h = full.headline, top = h.top;
    var banner = d.mock ? '<div class="warn" role="status">Sample data: the portal is running in demo mode, so these companies and dates are examples. Your own clients appear once your data is connected.</div>' : '';
    var held = d.withheld_text ? '<div class="warn" role="status">Some wording in this view is held back while we review it.</div>' : '';
    var today = '<div class="card rb-today"><h2 id="rb-today-h">What needs doing today</h2><p class="asof">Today is ' + esc(full.todayText) + ' (UK date)</p>' +
      (full.total === 0 ? '<p class="rb-headline">No dated deadlines on file yet.</p><p class="note">Nothing to chase. Add your clients in the Clients tab and their dates appear here the same day.</p>' :
        h.count === 0 ? '<p class="rb-headline">Nothing is overdue or due in the next 14 days.</p><p class="note">The next deadlines are in the 30-day and later columns below.</p>' :
        '<p class="rb-headline"><span class="rb-big">' + flag(h.count + (h.count === 1 ? ' deadline needs you' : ' deadlines need you')) + '</span></p>' +
        '<p class="note">' + h.overdue + ' overdue and ' + h.due14 + ' due in the next 14 days. Action: chase the client.</p>' +
        '<div class="rb-first"><p class="rb-k">Most urgent first</p><p class="rb-first-t"><strong>' + esc(top.name) + '</strong>' + (top.crn ? ' <span class="rb-crn">' + esc(top.crn) + '</span>' : '') + ': ' + esc(top.typeLabel) + ' due ' + esc(top.dueText) + ', ' + esc(top.daysText) + '.</p>' +
        '<button type="button" class="btn rb-draft-btn" data-draft="' + esc(top.id) + '">Draft a chase</button></div>') + '</div>';
    var controls = '<div class="rb-controls"><div><label for="rb-type">Obligation</label><select id="rb-type">' + typeOptions() + '</select></div>' +
      '<div><label for="rb-q">Search company name or number</label><input id="rb-q" type="search" value="' + esc(state.query) + '" autocomplete="off" spellcheck="false"></div></div>';
    var board = '<div class="card"><h2>Clients and compliance</h2><p class="asof">' + (d.as_of ? 'Companies House snapshot as of ' + esc(Model.formatDay(Model.parseDay(d.as_of))) : 'Snapshot date not held') + '</p>' +
      '<p class="note">' + esc(d.basis || 'Deadlines for the companies you have added.') + ' Dates come from the Companies House record. Accounts and confirmation statement dates are shown; other obligations appear when their dates are held. Nothing is filed or sent from this screen.' + (d.not_active > 0 ? ' ' + d.not_active + (d.not_active === 1 ? ' client has' : ' clients have') + ' no deadline held, because the company is not active at Companies House or is not in the snapshot yet.' : '') + '</p>' +
      controls + '<p class="note" id="rb-status" role="status" aria-live="polite">' + esc(statusText(b)) + '</p><p class="note">Use the arrow keys to move between cards, Home and End to jump within a column, and Enter to draft a chase.</p>' +
      '<div id="rb-board">' + columnsHtml(b) + '</div></div>' +
      '<section class="card rb-draft" id="rb-draft" tabindex="-1" aria-labelledby="rb-draft-h" hidden><h2 id="rb-draft-h">Drafted chase (preview only)</h2>' +
      '<p class="note">This is template text. Nothing has been sent, saved or filed. Sending to a client needs approval first. Copy it and check names and details before using it.</p>' +
      '<div class="rb-draft-text" id="rb-draft-text" role="region" aria-label="Drafted message text" tabindex="0"></div>' +
      '<div class="rb-draft-actions"><button type="button" class="btn" id="rb-copy">Copy</button><button type="button" class="btn g" id="rb-close">Close preview</button><span class="note" id="rb-copied" role="status" aria-live="polite"></span></div></section>';
    return '<div class="room-board">' + banner + held + today + board + '</div>';
  }
  function statusText(b) { return b.shown + (b.shown === 1 ? ' deadline' : ' deadlines') + ' shown' + (b.filtered ? ' (filtered)' : '') + '.'; }

  function findItem(id) { var f = null; if (last) last.b.columns.forEach(function (c) { c.items.forEach(function (x) { if (x.id === id) f = x; }); });
    if (!f) { var all = Model.buildBoard(lastRows, { now: last && last.now }); all.columns.forEach(function (c) { c.items.forEach(function (x) { if (x.id === id) f = x; }); }); } return f; }

  function bind(rootEl) {
    var el = rootEl.querySelector('.room-board'); if (!el) return;
    function cards() { return [].slice.call(el.querySelectorAll('.rb-card')); }
    function setActive(c) { cards().forEach(function (x) { var on = x === c; x.tabIndex = on ? 0 : -1; var b = x.querySelector('.rb-draft-btn'); if (b) b.tabIndex = on ? 0 : -1; }); state.active = c ? c.getAttribute('data-id') : ''; }
    function repaint() {
      last.b = Model.buildBoard(lastRows, { now: last.now, type: state.type, query: state.query });
      el.querySelector('#rb-board').innerHTML = columnsHtml(last.b); el.querySelector('#rb-status').textContent = statusText(last.b);
    }
    function openDraft(id, from) {
      var it = findItem(id); if (!it) return; opener = from || id;
      var p = el.querySelector('#rb-draft'); el.querySelector('#rb-draft-text').textContent = Model.draftChase(it); el.querySelector('#rb-copied').textContent = '';
      p.hidden = false; p.focus(); if (p.scrollIntoView) p.scrollIntoView({ block: 'nearest' });
    }
    el.addEventListener('change', function (e) { if (e.target.id === 'rb-type') { state.type = e.target.value; repaint(); } });
    el.addEventListener('input', function (e) { if (e.target.id === 'rb-q') { state.query = e.target.value; repaint(); } });
    el.addEventListener('click', function (e) {
      var d = e.target.closest && e.target.closest('[data-draft]');
      if (d) { openDraft(d.getAttribute('data-draft'), d.getAttribute('data-draft')); return; }
      if (e.target.id === 'rb-close') { el.querySelector('#rb-draft').hidden = true; var c = cards().filter(function (x) { return x.getAttribute('data-id') === opener; })[0] || cards()[0]; if (c) { setActive(c); c.focus(); } else { var q = el.querySelector('#rb-q'); if (q) q.focus(); } }
      if (e.target.id === 'rb-copy') {
        var txt = el.querySelector('#rb-draft-text').textContent, out = el.querySelector('#rb-copied');
        var done = function (ok) { out.textContent = ok ? 'Copied. Nothing has been sent.' : 'Could not copy automatically. Select the text and copy it.'; };
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, function () { done(false); }); else done(false);
      }
      var cd = e.target.closest && e.target.closest('.rb-card'); if (cd) setActive(cd);
    });
    el.addEventListener('keydown', function (e) {
      var c = e.target.classList && e.target.classList.contains('rb-card') ? e.target : null; if (!c) return;
      var col = c.closest('.rb-col'), cols = [].slice.call(el.querySelectorAll('.rb-col')).filter(function (x) { return x.querySelector('.rb-card'); });
      var list = [].slice.call(col.querySelectorAll('.rb-card')), i = list.indexOf(c), ci = cols.indexOf(col), to = null, k = e.key;
      if (k === 'ArrowDown') to = list[Math.min(i + 1, list.length - 1)];
      else if (k === 'ArrowUp') to = list[Math.max(i - 1, 0)];
      else if (k === 'Home') to = list[0];
      else if (k === 'End') to = list[list.length - 1];
      else if (k === 'ArrowRight' || k === 'ArrowLeft') { var nc = cols[ci + (k === 'ArrowRight' ? 1 : -1)]; if (nc) { var l2 = nc.querySelectorAll('.rb-card'); to = l2[Math.min(i, l2.length - 1)]; } else to = c; }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); openDraft(c.getAttribute('data-id'), c.getAttribute('data-id')); return; }
      if (to) { e.preventDefault(); setActive(to); to.focus(); }
    });
  }
  return { render: render, bind: bind, flag: flag, reset: function () { state = { type: 'all', query: '', active: '' }; last = null; lastRows = []; } };
});
