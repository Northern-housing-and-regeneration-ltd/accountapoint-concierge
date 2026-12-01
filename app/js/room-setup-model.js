// Setup room, pure model: draws the operator's checklist from GET /api/setup (already client-safe), and builds the save body. No DOM, no network.
// Every status comes from the server: a step is ticked only when its check passes in the database, so this page offers no "Mark done" anywhere.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomSetupModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var TEXT = {
    title: 'Setup',
    intro: 'Everything only you can do, step by step. Each step says what to do and what runs after it finishes. Steps tick themselves when their check passes; nobody ticks them by hand.',
    loading: 'Loading your setup steps…',
    network: 'Could not reach the portal. Check your connection and try again.',
    unavailable: 'Setup is not available right now. Please try again shortly.',
    operator: 'This part of the desk is for AccountaPoint operators.',
    saving: 'Saving…', saved: 'Saved. The step has finished.', savedOpen: 'Saved. The step ticks itself once every detail is filled in.',
    allDone: 'Every step has finished.'
  };
  var INPUT = { text: 'text', email: 'email', url: 'url', number: 'text', date: 'date' };
  function pill(st, label) { return '<span class="pill su-' + esc(st) + '">' + esc(label) + '</span>'; }
  function fieldHtml(item, f) {
    var id = 'su-' + item.key + '-' + f.key;
    return '<p class="su-field"><label for="' + esc(id) + '">' + esc(f.label) + '</label> <input id="' + esc(id) + '" name="' + esc(f.key) + '" type="' + esc(INPUT[f.type] || 'text') + '"' +
      (f.type === 'number' ? ' inputmode="numeric" pattern="[0-9]*"' : '') + ' maxlength="200" autocomplete="off" value="' + esc(f.value || '') + '"></p>';
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // '2026-11-26T10:00:00Z' -> '26 Nov 2026' (UTC). Anything that is not a date string shows nothing.
  function day(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof s === 'string' ? s : ''); if (!m) return '';
    var y = +m[1], mo = +m[2], d = +m[3], last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return mo >= 1 && mo <= 12 && d >= 1 && d <= last ? d + ' ' + MON[mo - 1] + ' ' + y : '';
  }
  // Text typed into the forms is kept when another step saves and the page is drawn again. typed: { [item key]: { [field key]: text } }. The item just saved takes the server's answer.
  function carry(d, typed, skipKey) {
    if (!d || !Array.isArray(d.sections) || !typed) return d;
    d.sections.forEach(function (s) { (s.items || []).forEach(function (it) {
      var t = typed[it.key]; if (!t || it.key === skipKey || !Array.isArray(it.fields)) return;
      it.fields.forEach(function (f) { if (Object.prototype.hasOwnProperty.call(t, f.key)) f.value = String(t[f.key]); });
    }); });
    return d;
  }
  function itemHtml(it, state) {
    var st = state && state[it.key] || {};
    return '<li class="su-item" data-su-item="' + esc(it.key) + '" data-done="' + (it.status === 'done' ? 'true' : 'false') + '">' +
      '<h4 id="su-h-' + esc(it.key) + '">' + esc(it.title || it.key) + ' ' + pill(it.status, it.status_label) + '</h4>' +
      (it.how ? '<p><b>What to do:</b> ' + esc(it.how) + '</p>' : '') +
      (it.then ? '<p class="su-then"><b>Then:</b> ' + esc(it.then) + '</p>' : '') +
      '<p class="note">' + esc(it.check_label || '') + (it.minutes ? ' About ' + esc(it.minutes) + ' minutes.' : '') + (day(it.saved_at) ? ' <span class="su-saved">Last saved ' + esc(day(it.saved_at)) + '.</span>' : '') + '</p>' +
      (it.can_save ? '<form class="su-form" data-su-form="' + esc(it.key) + '" aria-labelledby="su-h-' + esc(it.key) + '" novalidate>' + it.fields.map(function (f) { return fieldHtml(it, f); }).join('') +
        '<p class="rt-act"><button class="btn" type="submit"' + (st.busy ? ' disabled' : '') + '>Save</button> <span class="' + (st.kind === 'err' ? 'err' : 'note') + '" id="su-s-' + esc(it.key) + '" role="status" aria-live="polite">' + esc(st.note || '') + '</span></p></form>' : '') +
      '</li>';
  }
  function sectionHtml(s, state) {
    return '<section class="card su-section" aria-labelledby="su-sec-' + esc(s.key) + '"><h3 id="su-sec-' + esc(s.key) + '">' + esc(s.label) + ' <span class="note">(' + esc(s.done) + ' of ' + esc(s.total) + ' done)</span></h3>' +
      (s.intro ? '<p class="note">' + esc(s.intro) + '</p>' : '') + '<ol class="su-list">' + s.items.map(function (it) { return itemHtml(it, state); }).join('') + '</ol>' +
      (s.then ? '<div class="su-system"><h4>Then the system takes over</h4><p>' + esc(s.then) + '</p></div>' : '') + '</section>';
  }
  // d: the GET /api/setup body. state: { [item key]: { busy, note, kind } }. Marketing is drawn first: it is where most of the open steps are.
  function html(d, state) {
    if (!d || !Array.isArray(d.sections)) return '<div class="card"><p class="err" role="alert">' + esc(TEXT.unavailable) + '</p></div>';
    var secs = d.sections.slice().sort(function (a, b) { return (b.key === 'marketing') - (a.key === 'marketing'); });
    return '<div class="room-setup"><div class="card"><h2 tabindex="-1" id="su-h">' + esc(TEXT.title) + '</h2><p class="note">' + esc(TEXT.intro) + '</p>' +
      '<p class="su-bar" role="status" aria-live="polite">' + (d.total && d.done === d.total ? esc(TEXT.allDone) : esc(d.done) + ' of ' + esc(d.total) + ' steps done') + '</p></div>' +
      secs.map(function (s) { return sectionHtml(s, state); }).join('') + '</div>';
  }
  // The save body from a form's inputs: { key, values: { name: text } }.
  function body(key, inputs) { var v = {}; (inputs || []).forEach(function (i) { if (i && i.name) v[i.name] = String(i.value == null ? '' : i.value); }); return { key: key, values: v }; }
  function savedNote(d, key) { return d && d.saved === key ? (d.passed ? TEXT.saved : TEXT.savedOpen) : ''; }
  return { TEXT: TEXT, esc: esc, html: html, body: body, savedNote: savedNote, day: day, carry: carry };
});
