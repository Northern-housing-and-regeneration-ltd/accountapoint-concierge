// Accountapoint portal: "What your bots do". Reads GET /api/autonomy; the practice owner saves with PUT /api/autonomy. Staff see the same page read-only.
// Same-origin script (the CSP has no inline script, style or handler). Wording, draft and request body: js/room-autonomy-model.js. Registers itself with ApDesk, so no shared file lists it.
(function () {
'use strict';
var M = window.RoomAutonomyModel, esc = M && M.esc, el = null, opts = {}, data = null, saved = null, draft = null, busy = false, note = '', noteKind = '', focusId = '';
function call(method, body) {
  var init = { method: method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch('/api/autonomy', init).then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' ? d : {} }; }); });
}
function presetCards(edit) {
  var cur = M.pct(data, M.draftModes(data, draft.preset, draft.overrides));
  return '<fieldset class="au-presets"><legend>Pick a starting point</legend><div class="au-cards">' + data.presets.map(function (p) {
    var on = draft.preset === p.id;
    return '<div class="au-card' + (on ? ' on' : '') + '"><input type="radio" name="au-preset" id="au-p-' + esc(p.id) + '" value="' + esc(p.id) + '"' + (on ? ' checked' : '') + (edit ? '' : ' disabled') + ' data-au-preset="' + esc(p.id) + '">' +
      '<label for="au-p-' + esc(p.id) + '"><span class="au-pname">' + esc(p.label) + '</span><span class="au-ppct">' + esc(p.pct) + '%</span><span class="au-pnote">' + esc(p.note) + '</span></label></div>';
  }).join('') + '</div></fieldset><p class="au-now" role="status" aria-live="polite" id="au-now">With these choices ' + esc(cur) + '% of the list below runs on its own.' + (Object.keys(draft.overrides).length ? ' You have changed ' + esc(Object.keys(draft.overrides).length) + ' from the starting point.' : '') + '</p>';
}
function modeSelect(c, mode, edit) {
  var id = 'au-c-' + c.id;
  if (!edit) return '<span class="au-mode">' + esc(M.label(mode)) + '</span>';
  return '<select id="' + esc(id) + '" data-au-class="' + esc(c.id) + '" aria-describedby="' + esc(id) + '-w">' + M.MODE_TEXT.map(function (m) {
    return '<option value="' + esc(m[0]) + '"' + (m[0] === mode ? ' selected' : '') + (c.modes.indexOf(m[0]) === -1 ? ' disabled' : '') + '>' + esc(m[1]) + '</option>';
  }).join('') + '</select>';
}
function classRows(edit) {
  var modes = M.draftModes(data, draft.preset, draft.overrides);
  return data.areas.map(function (a) {
    var rows = data.classes.filter(function (c) { return c.area === a.id; });
    if (!rows.length) return '';
    return '<section class="card au-area" aria-labelledby="au-a-' + esc(a.id) + '"><h3 id="au-a-' + esc(a.id) + '">' + esc(a.title) + '</h3><p class="note">' + esc(a.note) + '</p><ul class="au-list">' + rows.map(function (c) {
      var id = 'au-c-' + c.id, ch = draft.overrides[c.id] != null;
      return '<li class="au-row"><label for="' + esc(id) + '">' + esc(c.label) + (ch ? ' <span class="pill">Changed</span>' : '') + '</label>' + modeSelect(c, modes[c.id], edit) +
        '<p class="note au-why" id="' + esc(id) + '-w">' + esc(c.why || '') + '</p></li>';
    }).join('') + '</ul></section>';
  }).join('');
}
function explain() {
  return '<section class="card"><h3>What the choices mean</h3><dl class="au-dl">' + M.MODE_TEXT.map(function (m) { return '<dt>' + esc(m[1]) + '</dt><dd>' + esc(m[2]) + '</dd>'; }).join('') + '</dl></section>';
}
function draw() {
  if (!data) { el.innerHTML = '<div class="room-autonomy"><div class="card"><h2 tabindex="-1">What your bots do</h2><p class="note" role="status">' + esc(M.TEXT.loading) + '</p></div></div>'; return; }
  var edit = data.can_edit === true, dirty = !M.sameDraft(draft, saved);
  el.innerHTML = '<div class="room-autonomy"><div class="card"><h2 tabindex="-1" id="au-h">What your bots do</h2><p class="note">' + esc(M.TEXT.intro) + '</p>' + (edit ? '' : '<p class="note"><b>' + esc(M.TEXT.owner) + '</b></p>') + '</div>' +
    presetCards(edit) + classRows(edit) + explain() +
    (edit ? '<p class="rt-act au-act"><button class="btn" type="button" data-au-save' + (busy || !dirty ? ' disabled' : '') + '>Save</button> <span class="' + (noteKind === 'err' ? 'err' : 'note') + '" id="au-s" role="status" aria-live="polite">' + esc(note) + '</span></p>' : '') + '</div>';
  var f = focusId && el.querySelector('#' + focusId); if (f && f.focus) f.focus(); focusId = '';
}
function load() {
  call('GET').then(function (r) {
    if (r.status === 401 && opts.onSignedOut) { opts.onSignedOut(); return; }
    if (!r.ok) { el.innerHTML = '<div class="card"><p class="err" role="alert">' + esc(r.status === 503 ? M.TEXT.unavailable : (r.data && r.data.error) || 'Could not load this page. Please try again.') + '</p></div>'; return; }
    data = r.data; saved = M.draftFrom(data); draft = { preset: saved.preset, overrides: JSON.parse(JSON.stringify(saved.overrides)) }; draw();
  }, function () { el.innerHTML = '<div class="card"><p class="err" role="alert">' + esc(M.TEXT.network) + '</p></div>'; });
}
function save() {
  if (busy || !data || !data.can_edit || M.sameDraft(draft, saved)) return;
  busy = true; note = 'Saving…'; noteKind = ''; draw();
  call('PUT', M.body(draft)).then(function (r) {
    busy = false;
    if (r.status === 401 && opts.onSignedOut) { opts.onSignedOut(); return; }
    if (r.ok) { data = r.data; saved = M.draftFrom(data); draft = { preset: saved.preset, overrides: JSON.parse(JSON.stringify(saved.overrides)) }; note = M.TEXT.saved; noteKind = ''; focusId = 'au-s'; }
    else { note = (r.data && r.data.error) || M.TEXT.network; noteKind = 'err'; }
    draw();
  }, function () { busy = false; note = M.TEXT.network; noteKind = 'err'; draw(); });
}
function mount(root, o) {
  if (!M) { root.innerHTML = '<div class="card"><div class="err" role="alert">This view could not be loaded. Please reload the page.</div></div>'; return; }
  opts = o || {}; data = null; saved = null; draft = null; busy = false; note = ''; noteKind = '';
  root.innerHTML = '<div id="au"></div>'; el = root.querySelector('#au'); draw();
  el.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.getAttribute || !data || !data.can_edit) return;
    var p = t.getAttribute('data-au-preset'), c = t.getAttribute('data-au-class');
    if (p) { draft = M.pickPreset(data, p); note = ''; noteKind = ''; focusId = 'au-p-' + p; draw(); }
    else if (c) { draft = M.setOne(data, draft, c, t.value); note = ''; noteKind = ''; focusId = 'au-c-' + c; draw(); }
  });
  el.addEventListener('click', function (e) { var t = e.target; if (t && t.closest && t.closest('[data-au-save]')) save(); });
  load();
}
window.ApRoomAutonomy = { mount: mount };
if (window.ApDesk && window.ApDesk.ROOMS) window.ApDesk.ROOMS.autonomy = 'ApRoomAutonomy';
})();
