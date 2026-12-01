// Privacy notice: shows the practice's registrations and named providers from GET /api/registrations/public, which answers only with facts our team has checked.
// When there is nothing to show (nothing entered, nothing checked, or the call fails) the section stays hidden: no placeholder and no claim. Text nodes only; no inline script or style.
(function () {
'use strict';
var sec = document.getElementById('ap-regs'), list = document.getElementById('ap-regs-list'), prov = document.getElementById('ap-prov'), plist = document.getElementById('ap-prov-list');
if (!sec || !list || !window.fetch) return;
function li(parent, text) { var n = document.createElement('li'); n.textContent = text; parent.appendChild(n); }
function lines(r) {
  var o = [];
  if (r.aml_body && r.aml_number) o.push('Anti-money laundering supervisory body: ' + r.aml_body + ', registration number ' + r.aml_number + '.');
  if (r.prof_body && r.prof_number) o.push('Professional body: ' + r.prof_body + ', membership number ' + r.prof_number + '.');
  if (r.ico_number) o.push('Information Commissioner\'s Office registration number: ' + r.ico_number + '.');
  if (r.acsp_status === 'registered') o.push('Registered with Companies House as an authorised corporate service provider' + (r.acsp_route === 'direct' ? ' directly' : r.acsp_route === 'via_provider' ? ' through a provider' : '') + (r.acsp_number ? ' (number ' + r.acsp_number + ')' : '') + '.');
  else if (r.acsp_status === 'applying') o.push('An application to register with Companies House as an authorised corporate service provider is in progress.');
  return o;
}
fetch('/api/registrations/public', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
  var r = d && d.registration; if (!r || typeof r !== 'object') return;
  var l = lines(r), p = Array.isArray(r.processors) ? r.processors : [];
  l.forEach(function (t) { li(list, t); });
  p.forEach(function (x) { if (x && x.name && x.purpose) li(plist, x.name + ': ' + x.purpose + (x.location ? ' (' + x.location + ')' : '')); });
  if (plist.children.length) prov.hidden = false;
  if (l.length || plist.children.length) sec.hidden = false;
  if (!l.length) list.hidden = true;
}).catch(function () { /* nothing to show */ });
})();
