// "What your bots do" room: wording, the draft the owner is editing and the exact request body. No DOM, no network (js/room-autonomy.js draws it).
// The rules themselves (which modes each action may have, what each preset gives) come from GET /api/autonomy, so the browser never holds a second copy that could drift. The server and the database check every change again.
(function (root) {
'use strict';
var MODE_LABEL = { off: 'Off', shadow: 'Watch only', assisted: 'Ask first', autonomous: 'On its own' };
var MODE_TEXT = [
  ['off', 'Off', 'The bots do not do this at all.'],
  ['shadow', 'Watch only', 'The bots note what they would do and change nothing.'],
  ['assisted', 'Ask first', 'The bots get it ready and a person on your team approves it before it happens.'],
  ['autonomous', 'On its own', 'The bots do it themselves. Every action is logged so you can see it.']
];
var TEXT = {
  intro: 'Choose how much of your routine work the bots do on their own. You can change this at any time. Filing and payments always wait for a person, and security settings are never changed.',
  owner: 'Only the practice owner can change these settings. You can see what is chosen.',
  saved: 'Saved.', network: 'Could not reach the service. Please try again.', loading: 'Loading…',
  unavailable: 'Choosing what your bots do is not available yet.'
};
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function classes(d) { return d && Array.isArray(d.classes) ? d.classes : []; }
function presetModes(d, preset) { var o = {}; classes(d).forEach(function (c) { o[c.id] = c.presets && c.presets[preset]; }); return o; }
// The modes in force for a draft {preset, overrides}: the preset, then the owner's changes, ignoring any change to a mode the class does not allow.
function draftModes(d, preset, overrides) {
  var m = presetModes(d, preset), ov = overrides || {};
  classes(d).forEach(function (c) { var v = ov[c.id]; if (v != null && c.modes.indexOf(v) !== -1) m[c.id] = v; });
  return m;
}
// Whole percent of actions running on their own: the same sum as the server (classes counted, not weighted).
function pct(d, modes) {
  var list = classes(d); if (!list.length) return 0;
  var n = list.filter(function (c) { return modes[c.id] === 'autonomous'; }).length;
  return Math.round((100 * n) / list.length);
}
// The saved modes as a draft: the preset the saved state is closest to, and the differences. 'custom' from the server is turned back into the nearest preset plus overrides.
function draftFrom(d) {
  if (!d || !d.modes) return { preset: 'recommended', overrides: {} };
  var best = null, bestN = -1, order = ['recommended', 'hands_off', 'careful'];
  var named = d.preset && d.preset !== 'custom' ? [d.preset] : order;
  named.forEach(function (p) {
    var pm = presetModes(d, p), n = classes(d).filter(function (c) { return pm[c.id] === d.modes[c.id]; }).length;
    if (n > bestN) { best = p; bestN = n; }
  });
  var base = presetModes(d, best), ov = {};
  classes(d).forEach(function (c) { if (d.modes[c.id] !== base[c.id] && d.modes[c.id] != null) ov[c.id] = d.modes[c.id]; });
  return { preset: best, overrides: ov };
}
// Change one action in the draft. Setting it back to the preset's own mode removes the override. A mode the action does not allow is ignored.
function setOne(d, draft, id, mode) {
  var c = classes(d).filter(function (x) { return x.id === id; })[0];
  var ov = {}; Object.keys(draft.overrides || {}).forEach(function (k) { ov[k] = draft.overrides[k]; });
  if (!c || c.modes.indexOf(mode) === -1) return { preset: draft.preset, overrides: ov };
  if (c.presets[draft.preset] === mode) delete ov[id]; else ov[id] = mode;
  return { preset: draft.preset, overrides: ov };
}
// Picking a preset starts again from that preset: the owner chose a whole set, so earlier single changes are dropped.
function pickPreset(d, preset) { return { preset: preset, overrides: {} }; }
function body(draft) { return { preset: draft.preset, overrides: draft.overrides || {} }; }
function label(mode) { return MODE_LABEL[mode] || ''; }
function sameDraft(a, b) {
  if (!a || !b || a.preset !== b.preset) return false;
  var ka = Object.keys(a.overrides || {}).sort(), kb = Object.keys(b.overrides || {}).sort();
  return ka.length === kb.length && ka.every(function (k, i) { return k === kb[i] && a.overrides[k] === b.overrides[k]; });
}
var M = { MODE_LABEL: MODE_LABEL, MODE_TEXT: MODE_TEXT, TEXT: TEXT, esc: esc, classes: classes, presetModes: presetModes, draftModes: draftModes, pct: pct, draftFrom: draftFrom, setOne: setOne, pickPreset: pickPreset, body: body, label: label, sameDraft: sameDraft };
if (typeof module !== 'undefined' && module.exports) module.exports = M; else root.RoomAutonomyModel = M;
})(typeof window !== 'undefined' ? window : this);
