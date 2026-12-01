// Accountapoint portal: "Industry" tab. Reads GET /api/industry: a monthly snapshot per industry division (company counts, insolvency notices, late filing, turnover, regions, trade links), each figure with the
// number of companies behind it, its source and its "as at" date, plus how many of YOUR clients sit in the sector. Nothing is calculated here except wording and layout: a figure under its floor arrives with a reason
// and is shown as withheld, never as zero. Print: the browser's own print (css/portal.css, @media print) shows one sector on a clean page; there is no print button. Same-origin script, no inline style or handler.
(function () {
'use strict';
var M = window.RoomDeskModel, D = window.ApDesk, esc = M.esc;
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var root = null, onSignedOut = null, seq = 0, data = null, query = '', onlyClients = false, open = null;

// ---- pure wording (exported for the tests) ----
function num(n) { return n == null || isNaN(Number(n)) ? '' : Number(n).toLocaleString('en-GB', { maximumFractionDigits: 0 }); }
function dec(n, d) { return n == null || isNaN(Number(n)) ? '' : Number(n).toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function monthLabel(iso) { var m = /^(\d{4})-(\d{2})/.exec(String(iso || '')); return m && MONTHS[+m[2] - 1] ? MONTHS[+m[2] - 1] + ' ' + m[1] : ''; }
function hasValue(f) { return !!f && f.value != null; }
// How each figure reads: label, how the value is written, how a change is written, and how the sample is described.
var FIGURES = {
  active_companies: { label: 'Active companies', fmt: function (v) { return num(v); }, chg: function (c) { return signed(num(Math.abs(c)), c); }, basis: function () { return 'Counted from the register'; } },
  incorporations_12m: { label: 'New companies in the last 12 months', fmt: function (v) { return num(v); }, chg: function (c) { return signed(num(Math.abs(c)), c); }, basis: function () { return 'Counted from the register'; } },
  dissolutions_12m: { label: 'Companies closed in the last 12 months', fmt: function (v) { return num(v); }, chg: function (c) { return signed(num(Math.abs(c)), c); }, basis: function () { return 'Counted from the register'; } },
  net_change_12m: { label: 'Net change in the last 12 months', fmt: function (v) { return (v > 0 ? '+' : v < 0 ? '-' : '') + num(Math.abs(v)); }, chg: function (c) { return signed(num(Math.abs(c)), c); },
    basis: function (f) { var d = f.detail || {}; return d.incorporations != null ? num(d.incorporations) + ' new less ' + num(d.dissolutions) + ' closed' : 'New less closed'; } },
  failure_per_1000: { label: 'Insolvency notices per 1,000 companies', fmt: function (v) { return dec(v, 2); }, chg: function (c) { return signed(dec(Math.abs(c), 2), c) + ' per 1,000'; },
    basis: function (f) { var d = f.detail || {}; return 'Based on ' + num(f.n) + ' companies, ' + num(d.failures) + ' with a Gazette insolvency notice in 12 months'; } },
  late_filing_rate: { label: 'Accounts overdue', fmt: function (v) { return dec(v, 1) + '%'; }, chg: function (c) { return signed(dec(Math.abs(c), 1), c) + ' points'; }, basis: function (f) { return 'Share of ' + num(f.n) + ' active companies that owe accounts'; } },
  terminal_late_rate: { label: 'Accounts 12 months or more overdue', fmt: function (v) { return dec(v, 1) + '%'; }, chg: function (c) { return signed(dec(Math.abs(c), 1), c) + ' points'; }, basis: function (f) { return 'Share of ' + num(f.n) + ' active companies that owe accounts'; } },
  turnover_to_assets: { label: 'Median turnover for each £1 of assets', fmt: function (v) { return dec(v, 2) + ' times'; }, chg: function (c) { return signed(dec(Math.abs(c), 2), c); }, basis: function (f) { return 'Median of ' + num(f.n) + ' filed accounts'; } },
  trade_exposure_share: { label: 'Linked to an HMRC trader record', fmt: function (v) { return dec(v, 2) + '%'; }, chg: function (c) { return signed(dec(Math.abs(c), 2), c) + ' points'; },
    basis: function (f) { return 'Share of ' + num(f.n) + ' active companies. A link is inferred from name and postcode, so treat it as a lead'; } }
};
function signed(text, c) { return (c > 0 ? '+' : c < 0 ? '-' : '') + text; }
var SECTIONS = [
  ['How many companies', ['active_companies', 'incorporations_12m', 'dissolutions_12m', 'net_change_12m']],
  ['How they are doing', ['failure_per_1000', 'late_filing_rate', 'terminal_late_rate']],
  ['What they earn', ['turnover_to_assets']],
  ['Trade', ['trade_exposure_share']]
];
// One figure, as a card: value (or the reason it is withheld), the sample behind it, its source, its date and any change since last month.
function figure(key, f, all) {
  var spec = FIGURES[key]; if (!spec) return '';
  var src = f && f.source ? esc(f.source) : '', as = f && M.dmy(f.as_of) ? 'As at ' + esc(M.dmy(f.as_of)) : '';
  if (!f) return '<div class="in-fig"><h4>' + esc(spec.label) + '</h4><p class="in-why">Not yet written for this month.</p></div>';
  if (!hasValue(f)) return '<div class="in-fig in-withheld"><h4>' + esc(spec.label) + '</h4><p class="in-why">' + esc(f.reason || 'Withheld.') + '</p><p class="note">' + [src, as].filter(Boolean).join(' · ') + '</p></div>';
  var cmp = '', a = all && all[key];
  if (key === 'failure_per_1000' && f.detail && f.detail.baseline_per_1000 != null) cmp = '<p class="in-cmp">' + esc(dec(f.detail.baseline_per_1000, 2) + ' across all sectors' + (f.detail.multiple != null ? ' (this sector is ' + dec(f.detail.multiple, 2) + ' times that)' : '')) + '</p>';
  else if (a && hasValue(a) && key !== 'net_change_12m' && key !== 'active_companies' && key !== 'incorporations_12m' && key !== 'dissolutions_12m') cmp = '<p class="in-cmp">' + esc(spec.fmt(a.value) + ' across all sectors') + '</p>';
  var chg = f.previous && f.change != null && f.previous.month ? '<p class="in-chg">' + esc(spec.chg(Number(f.change)) + ' since ' + monthLabel(f.previous.month)) + '</p>' : '';
  return '<div class="in-fig"><h4>' + esc(spec.label) + '</h4><p class="in-val">' + esc(spec.fmt(Number(f.value))) + '</p>' + cmp + chg + '<p class="note">' + esc(spec.basis(f)) + '</p><p class="note">' + [src, as].filter(Boolean).join(' · ') + '</p></div>';
}
function regions(f) {
  if (!f) return '<div class="in-fig in-wide"><h4>Where the companies are</h4><p class="in-why">Not yet written for this month.</p></div>';
  if (!hasValue(f)) return '<div class="in-fig in-wide in-withheld"><h4>Where the companies are</h4><p class="in-why">' + esc(f.reason || 'Withheld.') + '</p></div>';
  var areas = (f.detail && f.detail.areas) || [];
  return '<div class="in-fig in-wide"><h4>Where the companies are: the largest postcode areas</h4>' +
    D.table([['Postcode area', function (r) { return r.area; }], ['Active companies', function (r) { return num(r.count); }, true], ['Share', function (r) { return dec(r.share_pct, 1) + '%'; }, true]], areas, 'Largest postcode areas', 'No area has 10 or more companies.') +
    '<p class="note">Share of the ' + esc(num(f.n)) + ' active companies that have a postcode area. Areas under 10 companies are left out. ' + esc([f.source, M.dmy(f.as_of) ? 'As at ' + M.dmy(f.as_of) : ''].filter(Boolean).join(' · ')) + '</p></div>';
}
// What the page covers and leaves out, in words.
function coverage(d) {
  var c = d.coverage || {}; if (c.active_total == null) return '';
  return '<h3 class="rt-wh">What this covers and leaves out</h3><ul class="in-notes"><li>' + esc(num(c.active_total) + ' active companies are on the register. ' + num(c.active_classified) + ' are placed in a sector.') + '</li>' +
    (c.sector_rule ? '<li>' + esc(c.sector_rule) + '</li>' : '') + (c.left_out ? '<li>Left out: ' + esc(String(c.left_out).replace(/^[A-Z]/, function (x) { return x.toLowerCase(); })) + '</li>' : '') +
    '<li>' + esc(num(c.active_unclassified) + ' active companies have no usable industry code and ' + num(c.active_non_trading) + ' carry the dormant code, so they are in no sector.') + '</li>' +
    '<li>Turnover figures come only from companies that file full accounts. Those are larger and healthier than most, so read them as a guide to filers, not to every company.</li>' +
    '<li>County court judgments are not held, so no figure here covers them. Closed companies are not in the register file we read, so closures and net change are not shown. Figures are company-level counts: no person is named.</li></ul>';
}
function sectorPage(d, sic) {
  var v = null, i; for (i = 0; i < (d.divisions || []).length; i++) if (d.divisions[i].sic === sic) v = d.divisions[i];
  if (!v) return '<div class="card"><p>That sector is not in this month\'s snapshot.</p><p><button type="button" class="btn g in-noprint" data-in-back="1">Back to all sectors</button></p></div>';
  var f = v.figures || {}, all = d.all_sectors || {}, as = (f.active_companies && f.active_companies.as_of) || d.as_of, mo = monthLabel(d.snapshot_month);
  var body = SECTIONS.map(function (s) { return '<h3 class="rt-wh">' + esc(s[0]) + '</h3><div class="in-grid">' + s[1].map(function (k) { return figure(k, f[k], all); }).join('') + '</div>'; });
  body.splice(3, 0, '<h3 class="rt-wh">Where they are</h3><div class="in-grid">' + regions(f.regional_top5) + '</div>');
  return '<div class="card in-sector"><div class="in-printhead"><b>Accountapoint</b> · Industry intelligence · ' + esc(v.sic + ' ' + v.label) + ' · ' + esc(mo ? mo + ' snapshot' : 'Snapshot not yet written') + (M.dmy(as) ? ' · Register as at ' + esc(M.dmy(as)) : '') + ' · Printed ' + esc(M.dmy(M.ukToday())) + '</div>' +
    '<p class="in-noprint"><button type="button" class="btn g" data-in-back="1">Back to all sectors</button></p>' +
    '<h2 id="in-title" tabindex="-1">' + esc(v.sic) + ' ' + esc(v.label) + '</h2>' + (v.note ? '<p class="note">' + esc(v.note) + '</p>' : '') +
    '<p class="note">' + esc(mo ? mo + ' snapshot' : 'Snapshot not yet written') + (M.dmy(as) ? '. Register as at ' + esc(M.dmy(as)) : '') + '. Every figure shows how many companies stand behind it. A figure that is too thin to publish is withheld with the reason, never shown as zero.</p>' +
    '<div class="in-clients"><b>' + esc(num(v.clients)) + '</b><span>' + esc(v.clients === 1 ? 'of your clients is in this sector' : 'of your clients are in this sector') + '</span></div>' +
    (v.clients ? '<p class="note in-noprint">Open Clients to see which ones.</p>' : '<p class="note">None of the companies on your client list has this sector as its first industry code.</p>') +
    body.join('') + coverage(d) + '<p class="note">' + esc(d.basis || '') + '</p></div>';
}
// The sector list. q filters by code or words in the name; only keeps sectors where the practice has clients.
function visible(d, q, only) {
  var t = String(q || '').trim().toLowerCase();
  return (d.divisions || []).filter(function (v) { return (!only || v.clients > 0) && (!t || v.sic.indexOf(t) === 0 || String(v.label).toLowerCase().indexOf(t) !== -1); });
}
function cell(f, key, extra) { if (!f) return 'Not yet written'; if (!hasValue(f)) return 'Withheld'; return FIGURES[key].fmt(Number(f.value)) + (extra || ''); }
function listTable(d, q, only) {
  var rows = visible(d, q, only);
  return D.table([
    ['Sector', function (v) { return '<button type="button" class="in-link" data-in-sic="' + esc(v.sic) + '">' + esc(v.sic) + ' ' + esc(v.label) + '</button>'; }, false, true],
    ['Active companies', function (v) { return cell((v.figures || {}).active_companies, 'active_companies'); }, true],
    ['Insolvency notices per 1,000', function (v) { var f = (v.figures || {}).failure_per_1000; return cell(f, 'failure_per_1000', hasValue(f) && f.detail && f.detail.multiple != null ? ' (' + dec(f.detail.multiple, 2) + ' times all sectors)' : ''); }, true],
    ['Accounts overdue', function (v) { return cell((v.figures || {}).late_filing_rate, 'late_filing_rate'); }, true],
    ['Your clients', function (v) { return num(v.clients); }, true]
  ], rows, 'Industry sectors', 'No sector matches that search.');
}
function count(d, q, only) { var n = visible(d, q, only).length, all = (d.divisions || []).length; return 'Showing ' + n + ' of ' + all + ' sectors'; }
function listPage(d) {
  var mo = monthLabel(d.snapshot_month), c = d.clients || {};
  return '<div class="card rt-intro"><h2>Industry</h2><p class="note">How each industry is doing, from the Companies House register, the Gazette, filed accounts and HMRC trader records. Open a sector for the full page and your clients in it.</p>' +
    (mo ? '<p class="asof">' + esc(mo + ' snapshot' + (M.dmy(d.as_of) ? '. Register as at ' + M.dmy(d.as_of) : '')) + '</p>' : D.notice('warn', 'The first monthly snapshot has not been written yet. Sector figures appear here once it has; your client counts are shown meanwhile.')) +
    D.kpis([['Clients on your list', c.total, num], ['In a sector', c.in_sectors, num]]) +
    '<div class="in-search in-noprint">' + D.field('in-search', 'Find a sector', 'Type a code (for example 56) or a word (for example care).', '<input id="in-search" type="text" autocomplete="off" aria-describedby="in-search-h in-search-e" aria-controls="in-list" value="' + esc(query) + '">') +
    '<p class="rt-check"><input id="in-only" type="checkbox"' + (onlyClients ? ' checked' : '') + '><label for="in-only">Only sectors where I have clients</label></p></div></div>' +
    '<div class="card"><p class="note" id="in-count" role="status" aria-live="polite">' + esc(count(d, query, onlyClients)) + '</p><div id="in-list">' + listTable(d, query, onlyClients) + '</div><p class="note">' + esc(d.basis || '') + '</p></div>';
}
function draw() {
  if (!data) return;
  root.innerHTML = '<div class="room-tax room-industry">' + D.mockBanner(data) + (open ? sectorPage(data, open) : listPage(data)) + '</div>';
  if (open) { var t = root.querySelector('#in-title'); if (t && t.focus) t.focus(); }
}
function refresh() {
  var l = root.querySelector('#in-list'), c = root.querySelector('#in-count'); if (!l || !data) return;
  l.innerHTML = listTable(data, query, onlyClients); if (c) c.textContent = count(data, query, onlyClients);
}
function onClick(e) {
  var t = e.target && e.target.closest ? e.target.closest('button[data-in-sic], button[data-in-back]') : null; if (!t) return;
  if (t.getAttribute('data-in-sic')) { open = t.getAttribute('data-in-sic'); draw(); } else { open = null; draw(); }
}
function onInput(e) {
  var t = e.target; if (!t) return;
  if (t.id === 'in-search') { query = String(t.value || '').slice(0, 60); refresh(); }
  else if (t.id === 'in-only') { onlyClients = !!t.checked; refresh(); }
}
function load() {
  var my = ++seq; root.innerHTML = '<p class="note">Loading…</p>';
  D.api('GET', 'industry').then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut, 'Could not load the industry figures. Please try again.'); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', m); return; }
    data = r.data; draw();
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function mount(el, o) {
  if (root) { root.removeEventListener('click', onClick); root.removeEventListener('input', onInput); root.removeEventListener('change', onInput); }
  root = el; onSignedOut = o && o.onSignedOut; data = null; query = ''; onlyClients = false; open = null;
  root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onInput); load();
}
window.ApRoomIndustry = { mount: mount, model: { figure: figure, sectorPage: sectorPage, listPage: listPage, listTable: listTable, visible: visible, monthLabel: monthLabel, FIGURES: FIGURES } };
})();
