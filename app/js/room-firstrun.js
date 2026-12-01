// First-run checklist on Practice home. Same-origin script (CSP: no inline script, style or handler). Ordered setup steps, each linked to its room.
// A step is ticked for you from data the portal already reads (GET /api/terms/status, /api/connections/status, /api/workspace, /api/clients). Where there is no such data
// (choosing what the bots do, adding staff, checking deadlines) the person ticks "Mark done"; that tick is kept in this browser only (localStorage, wrapped in try/catch).
// A step whose room is not in the registry or not open to this login is left out, so the autonomy step appears only when that room exists. No backend is added or changed.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomFirstRun = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var BOOKS = ['freeagent', 'xero', 'quickbooks', 'sage'];
  // signal: the key read from the portal's own data (null = nothing to read, the person ticks it). optional: the person may skip it (not every practice uses it).
  var DEFS = [
    { id: 'terms', room: 'terms', title: 'Accept your terms', why: 'The practice owner reads and accepts the agreements.', signal: 'terms' },
    { id: 'autonomy', room: 'autonomy', title: 'Choose what your bots do', why: 'Decide how much the bots may do on their own.', signal: null },
    { id: 'connections', room: 'connections', title: 'Connect your accounting software and HMRC', why: 'Sign in at each provider yourself. We only read.', signal: 'connections', optional: true },
    { id: 'workspace', room: 'connections', title: 'Connect your workspace', why: 'Use the Connect your workspace card in Connections.', signal: 'workspace', optional: true },
    { id: 'clients', room: 'clients', title: 'Add or import your clients', why: 'Add companies one at a time, or paste or upload a list.', signal: 'clients' },
    { id: 'staff', room: 'account', title: 'Invite your staff', why: 'Staff logins are added by our team. Your account page says how.', signal: null },
    { id: 'deadlines', room: 'deadlines', title: "Check today's deadlines", why: 'Open Filing deadlines and look at what is due.', signal: null }
  ];

  // ctx: { hasRoom(id), signals: {terms, connections, workspace, clients} (true | false | null), manual: { id: 'done' | 'skipped' } }.
  // A step counts when its signal is true, or when the person ticked it (only offered where the signal is unknown, or to skip an optional step). [proof: api/tests/room-help.test.js]
  function steps(ctx) {
    ctx = ctx || {}; var has = typeof ctx.hasRoom === 'function' ? ctx.hasRoom : function () { return false; }, sig = ctx.signals || {}, man = ctx.manual || {};
    var list = DEFS.filter(function (d) { return has(d.room); }).map(function (d) {
      var s = d.signal ? sig[d.signal] : null, tick = man[d.id];
      var auto = s === true, ticked = (tick === 'done' && s == null) || (tick === 'skipped' && d.optional === true), done = auto || ticked;
      var canTick = !auto && s == null;
      return { id: d.id, room: d.room, title: d.title, why: d.why, done: done, skipped: !auto && ticked && tick === 'skipped', auto: auto, canMark: canTick && !done, canSkip: !!d.optional && !done, canUndo: !auto && ticked };
    });
    return list.map(function (x, i) { x.n = i + 1; return x; });
  }
  function summary(list) { var d = list.filter(function (s) { return s.done; }).length; return { done: d, total: list.length, all: list.length > 0 && d === list.length }; }

  function stepHtml(s) {
    var state = s.skipped ? 'Skipped' : s.done ? 'Done' : 'Not done yet';
    return '<li class="rfr-step" data-step="' + esc(s.id) + '" data-done="' + (s.done ? 'true' : 'false') + '"><span class="rfr-n" aria-hidden="true">' + s.n + '</span><div><span class="rfr-t">' + esc(s.title) + '</span> <span class="rfr-state">(' + state + ')</span><p class="note">' + esc(s.why) + '</p></div>' +
      '<div class="rfr-act"><button type="button" class="btn' + (s.done ? ' g' : '') + '" data-go="' + esc(s.room) + '" aria-label="Open ' + esc(s.title) + '">Open</button>' +
      (s.canMark ? ' <button type="button" class="btn g" data-mark="' + esc(s.id) + '">Mark done</button>' : '') + (s.canSkip ? ' <button type="button" class="btn g" data-skip="' + esc(s.id) + '">Skip this step</button>' : '') +
      (s.canUndo ? ' <button type="button" class="btn g" data-undo="' + esc(s.id) + '">Undo</button>' : '') + '</div></li>';
  }
  // loading: signals are still being read. Nothing is drawn for a login with no steps.
  function html(list, loading) {
    if (!list.length) return '';
    var sm = summary(list);
    return '<section class="card room-firstrun" aria-labelledby="rfr-h"><h2 id="rfr-h">Get set up</h2><p class="rfr-bar" role="status" aria-live="polite">' + (loading ? 'Checking your progress…' : sm.done + ' of ' + sm.total + ' steps complete') + '</p>' +
      '<p class="note">Work down the list in order. Each step opens the room where you do it.</p><ol class="rfr-list">' + list.map(stepHtml).join('') + '</ol>' +
      (sm.all && !loading ? '<p class="rfr-fin"><button type="button" class="btn" data-dismiss="1">Hide this list</button></p>' : '') + '</section>';
  }

  // ---- browser side ----
  function store(key) {
    return { read: function () { try { var v = JSON.parse(window.localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } },
      write: function (v) { try { window.localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private window: the tick lasts until the page is reloaded */ } } };
  }
  function get(path) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    return fetch('/api/' + path, { credentials: 'same-origin', signal: ctl ? ctl.signal : undefined }).then(function (r) { if (t) clearTimeout(t); return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, data: d && typeof d === 'object' && !Array.isArray(d) ? d : {} }; }); }, function () { if (t) clearTimeout(t); return { ok: false, data: {} }; });
  }
  // Each reader answers true, false, or null when the data could not be read (then the person ticks the step instead).
  var READ = {
    terms: function () { return get('terms/status').then(function (r) { var docs = r.ok && Array.isArray(r.data.documents) ? r.data.documents.filter(function (d) { return d && d.kind === 'accept' && d.ready !== false; }) : null; return !docs || !docs.length ? null : docs.every(function (d) { return d.accepted === true; }); }); },
    connections: function () { return get('connections/status').then(function (r) { if (!r.ok || !Array.isArray(r.data.connections)) return null; var on = function (k) { return r.data.connections.some(function (c) { return c && c.package === k && c.status === 'active'; }); }; return on('hmrc') && BOOKS.some(on); }); },
    workspace: function () { return get('workspace').then(function (r) { return r.ok && Array.isArray(r.data.connections) ? r.data.connections.some(function (c) { return c && c.status === 'verified'; }) : null; }); },
    clients: function () { return get('clients?limit=1&offset=0').then(function (r) { return r.ok && Number.isInteger(r.data.total) ? r.data.total > 0 : null; }); }
  };
  // el: the placeholder. o: { go(tab), hasRoom(id), who }.
  function mount(el, o) {
    o = o || {}; var st = store('ap.firstrun.v1:' + String(o.who || 'me')), state = st.read(), signals = {}, loading = true;
    if (state.dismissed === true) { el.hidden = true; return Promise.resolve(); }
    var has = function (id) { return typeof o.hasRoom === 'function' ? !!o.hasRoom(id) : false; };
    function draw(focusSel) {
      var list = steps({ hasRoom: has, signals: signals, manual: state.manual || {} });
      el.hidden = !list.length; el.innerHTML = html(list, loading);
      if (focusSel) { var f = el.querySelector(focusSel); if (f && f.focus) f.focus(); }
    }
    function setManual(id, v, focusSel) { state.manual = state.manual || {}; if (v) state.manual[id] = v; else delete state.manual[id]; st.write(state); draw(focusSel); }
    el.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b) return;
      var q = function (a) { return b.getAttribute(a); };
      if (q('data-go') != null) { if (typeof o.go === 'function') o.go(q('data-go')); }
      else if (q('data-mark')) setManual(q('data-mark'), 'done', '[data-undo="' + q('data-mark') + '"]');
      else if (q('data-skip')) setManual(q('data-skip'), 'skipped', '[data-undo="' + q('data-skip') + '"]');
      else if (q('data-undo')) setManual(q('data-undo'), null, '[data-step="' + q('data-undo') + '"] [data-go]');
      else if (q('data-dismiss')) { state.dismissed = true; st.write(state); el.hidden = true; var h = el.parentNode && el.parentNode.querySelector ? el.parentNode.querySelector('h2') : null; if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }
    });
    draw();
    var need = DEFS.filter(function (d) { return d.signal && has(d.room); }).map(function (d) { return d.signal; }).filter(function (k, i, a) { return a.indexOf(k) === i; });
    return Promise.all(need.map(function (k) { return READ[k]().then(function (v) { signals[k] = v; }, function () { signals[k] = null; }); })).then(function () { loading = false; draw(); });
  }
  return { DEFS: DEFS, steps: steps, summary: summary, html: html, mount: mount, READ: READ };
});
