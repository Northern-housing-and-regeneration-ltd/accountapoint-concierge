// Practice registrations room: wording and checks, no DOM and no network (js/room-registrations.js draws it). The server (lib/registrations.js, then the database) checks every value again:
// these checks only make the form kind, and a test fails if they drift from the server's.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomRegistrationsModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var LIMIT = { body: 80, purpose: 120, location: 60, providers: 20 };
  var AML_BODIES = ['HMRC', 'FCA', 'ICAEW', 'ICAS', 'ICAI', 'ACCA', 'AAT', 'AIA', 'CIMA', 'CIPFA', 'IFA', 'IPA', 'ICPA', 'CTA (Chartered Institute of Taxation)'];
  var PROF_BODIES = ['ICAEW', 'ICAS', 'ICAI', 'ACCA', 'AAT', 'AIA', 'CIMA', 'CIPFA', 'IFA', 'IPA', 'CTA (Chartered Institute of Taxation)', 'ATT'];
  var ACSP_STATUS = [['', 'Not said'], ['registered', 'Registered'], ['applying', 'Applying'], ['not_registered', 'Not registered']];
  var ACSP_ROUTE = [['', 'Not said'], ['direct', 'Registered directly'], ['via_provider', 'Through a provider'], ['not_applicable', 'Not applicable']];
  var NUMBER_RE = /^[A-Za-z0-9][A-Za-z0-9 /._-]{1,38}[A-Za-z0-9]$/, ICO_RE = /^Z[A-Z0-9][0-9]{6}$/, BAD = /[\u0000-\u001f\u007f<>]/;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function fail(field, error) { return { error: error, field: field }; }
  // v: { aml_body, aml_number, prof_body, prof_number, ico_number, acsp_status, acsp_route, acsp_number, processors: [{name, purpose, location}] } as typed.
  // Returns { body } (what to send) or { error, field }.
  function check(v) {
    var t = {}, k, keys = ['aml_body', 'aml_number', 'prof_body', 'prof_number', 'ico_number', 'acsp_status', 'acsp_route', 'acsp_number'];
    for (var i = 0; i < keys.length; i++) { k = keys[i]; if (BAD.test(String(v[k] == null ? '' : v[k]))) return fail(k, 'That value is not accepted. Use plain letters, digits and punctuation.'); t[k] = clean(v[k]) || null; }
    if (t.aml_body && (t.aml_body.length < 2 || t.aml_body.length > LIMIT.body)) return fail('aml_body', 'Enter the supervisory body (2 to ' + LIMIT.body + ' characters).');
    if (t.aml_number && !NUMBER_RE.test(t.aml_number)) return fail('aml_number', 'Enter the registration number as the supervisory body gives it (letters, digits, spaces, / . _ - ; 3 to 40 characters).');
    if (!!t.aml_body !== !!t.aml_number) return t.aml_body ? fail('aml_number', 'Add the registration number for this supervisory body, or clear both.') : fail('aml_body', 'Add the supervisory body this number is registered with, or clear both.');
    if (t.prof_body && (t.prof_body.length < 2 || t.prof_body.length > LIMIT.body)) return fail('prof_body', 'Enter the professional body (2 to ' + LIMIT.body + ' characters).');
    if (t.prof_number && !NUMBER_RE.test(t.prof_number)) return fail('prof_number', 'Enter the membership number as the body gives it (letters, digits, spaces, / . _ - ; 3 to 40 characters).');
    if (!!t.prof_body !== !!t.prof_number) return t.prof_body ? fail('prof_number', 'Add the membership number for this body, or clear both.') : fail('prof_body', 'Add the professional body this number belongs to, or clear both.');
    if (t.ico_number) { t.ico_number = t.ico_number.replace(/\s+/g, '').toUpperCase(); if (!ICO_RE.test(t.ico_number)) return fail('ico_number', 'An ICO registration number looks like ZA123456: the letter Z, a second letter or digit, then six digits.'); }
    if (t.acsp_status === 'registered' && !t.acsp_route) return fail('acsp_route', 'Say how the registration is held (direct, or through a provider).');
    if (t.acsp_number) { t.acsp_number = t.acsp_number.replace(/\s+/g, '').toUpperCase(); if (!/^[A-Z0-9]{3,20}$/.test(t.acsp_number)) return fail('acsp_number', 'Enter the ACSP number with letters and digits only (3 to 20 characters).'); }
    var procs = [], seen = {}, list = Array.isArray(v.processors) ? v.processors : [];
    if (list.length > LIMIT.providers) return fail('processors', 'You can name up to ' + LIMIT.providers + ' providers.');
    for (var j = 0; j < list.length; j++) {
      var p = list[j] || {}, n = clean(p.name), u = clean(p.purpose), l = clean(p.location);
      if (BAD.test(String(p.name || '') + String(p.purpose || '') + String(p.location || ''))) return fail('processors', 'That value is not accepted. Use plain letters, digits and punctuation.');
      if (!n && !u && !l) continue;
      if (n.length < 2 || n.length > LIMIT.body) return fail('processors', 'Each provider needs a name (2 to ' + LIMIT.body + ' characters).');
      if (u.length < 2 || u.length > LIMIT.purpose) return fail('processors', 'Say what ' + n + ' is used for (up to ' + LIMIT.purpose + ' characters).');
      if (l.length > LIMIT.location) return fail('processors', 'Keep the location to ' + LIMIT.location + ' characters.');
      if (seen[n.toLowerCase()]) continue; seen[n.toLowerCase()] = 1; procs.push({ name: n, purpose: u, location: l || null });
    }
    t.processors = procs;
    return { body: t };
  }
  function dmy(t) { var x = t ? new Date(t) : null; return x && !isNaN(x) ? x.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }
  return { LIMIT: LIMIT, AML_BODIES: AML_BODIES, PROF_BODIES: PROF_BODIES, ACSP_STATUS: ACSP_STATUS, ACSP_ROUTE: ACSP_ROUTE, check: check, esc: esc, dmy: dmy };
});
