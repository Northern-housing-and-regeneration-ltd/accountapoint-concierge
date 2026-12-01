// Help room (tab key: help). Same-origin script (CSP: no inline script, style or handler). The wording and the rule for which rooms a login may see live in js/room-help-model.js,
// which reads js/rooms.js. Read-only: it explains rooms and opens them. Nothing is sent, saved or filed from here.
(function (root, factory) {
  var m = factory(root.RoomHelpModel || (typeof require === 'function' ? require('./room-help-model.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m; else root.ApRoomHelp = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Model) {
  'use strict';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function entry(e, client) {
    var open = client ? 'Open this page' : 'Open this room';
    return '<section class="card rhelp-entry" id="help-' + esc(e.id) + '" aria-labelledby="help-h-' + esc(e.id) + '">' +
      '<h3 id="help-h-' + esc(e.id) + '">' + esc(e.title) + (e.status === 'coming' ? ' <span class="pill rhelp-coming">Coming</span>' : '') + '</h3>' +
      (e.status === 'coming' && e.note ? '<p class="note">' + esc(e.note) + '</p>' : '') +
      '<dl class="rhelp-dl"><dt>What it is for</dt><dd>' + esc(e.what) + '</dd><dt>What you do there</dt><dd>' + esc(e.doHere) + '</dd>' +
      '<dt>What the bots do for you</dt><dd>' + esc(e.bots) + '</dd><dt>What still needs a person</dt><dd>' + esc(e.person) + '</dd></dl>' +
      '<p class="rhelp-go"><button type="button" class="btn g" data-go="' + esc(e.tab) + '" aria-label="' + esc(open + ': ' + e.title) + '">' + open + '</button></p></section>';
  }

  // The list part only (redrawn on every keystroke). role/ent: from /api/me. query: the search text.
  function listHtml(role, ent, query, opts) {
    var g = Model.guideFor(role, ent, opts), shown = Model.filterGuide(g.groups, query), n = 0, client = role === 'client';
    shown.forEach(function (x) { n += x.entries.length; });
    var count = (query || '').trim() ? n + (n === 1 ? ' match' : ' matches') : n + (n === 1 ? (client ? ' page' : ' room') : (client ? ' pages' : ' rooms'));
    var body = shown.length ? shown.map(function (grp) { return '<section class="rhelp-group" aria-labelledby="help-g-' + esc(grp.id) + '"><h2 id="help-g-' + esc(grp.id) + '">' + esc(grp.title) + '</h2>' + grp.entries.map(function (e) { return entry(e, client); }).join('') + '</section>'; }).join('') :
      '<div class="card"><p>Nothing matches that. Try a shorter word, such as <b>deadline</b> or <b>connect</b>.</p></div>';
    return { count: count, html: body };
  }

  function whichHtml(role, ent, opts) {
    var rows = Model.whichFor(role, ent, opts); if (!rows.length) return '';
    return '<section class="card" aria-labelledby="help-which-h"><h2 id="help-which-h">Which room for what</h2><div class="tw" tabindex="0" role="region" aria-label="Which room for what"><table><thead><tr><th scope="col">I want to</th><th scope="col">Use</th><th scope="col">Note</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td>' + esc(r.need) + '</td><td><button type="button" class="btn g" data-go="' + esc(r.tab) + '">' + esc(r.title) + '</button></td><td>' + esc(r.note) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }

  function render(role, ent, query, opts) {
    var client = role === 'client', l = listHtml(role, ent, query, opts);
    return '<div class="room-help"><div class="card rhelp-intro"><h2>Help</h2><p class="note">' + (client ? 'What each page is for, in plain words.' : 'What each room is for, what to do there, what the bots already do for you and what still needs a person. Only rooms your login can open are listed.') + '</p>' +
      '<div class="rt-field" role="search"><label for="help-q">Search the guide</label><input id="help-q" type="search" autocomplete="off" value="' + esc(query || '') + '" aria-describedby="help-n"></div><p class="note" id="help-n" role="status" aria-live="polite">' + esc(l.count) + '</p></div>' +
      (client ? '' : whichHtml(role, ent, opts)) + '<div id="help-list">' + l.html + '</div></div>';
  }

  // o: { role, entitlement, openTab(tab) }.
  function mount(el, o) {
    o = o || {}; var role = o.role, ent = o.entitlement || null;
    el.innerHTML = render(role, ent, '');
    var q = el.querySelector('#help-q'), list = el.querySelector('#help-list'), n = el.querySelector('#help-n');
    if (q) q.addEventListener('input', function () { var l = listHtml(role, ent, q.value); list.innerHTML = l.html; n.textContent = l.count; });
    el.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
      if (b && typeof o.openTab === 'function') o.openTab(b.getAttribute('data-go'));
    });
  }
  return { render: render, listHtml: listHtml, whichHtml: whichHtml, mount: mount };
});
