// Accountapoint portal: Payroll calculator room (payslip and small pay run). Same-origin script: the page CSP allows no inline script or style.
// Every figure shown comes from POST /api/payroll/calc or /api/payroll/run, which call the payroll engine on the figures entered here.
// Nothing is pre-filled with results, names never leave the browser (rows are matched by position), and nothing is stored.
(function () {
'use strict';
var FREQ = [['monthly', 'Monthly'], ['weekly', 'Weekly'], ['fortnightly', 'Fortnightly'], ['4weekly', 'Four-weekly'], ['annual', 'Annual']];
var NI = [['A', 'A: standard'], ['B', 'B: married women\'s reduced rate'], ['C', 'C: over State Pension age'], ['H', 'H: apprentice under 25'], ['J', 'J: deferment'], ['M', 'M: under 21'], ['V', 'V: veteran, first 12 months'], ['Z', 'Z: under 21 deferment']];
var LOAN = [['none', 'None'], ['plan1', 'Plan 1'], ['plan2', 'Plan 2'], ['plan4', 'Plan 4 (Scotland)'], ['plan5', 'Plan 5'], ['postgrad', 'Postgraduate loan']];
var MAX_ROWS = 25;
var AE_LABEL = { eligible_jobholder: 'Eligible jobholder', non_eligible_jobholder: 'Non-eligible jobholder', entitled_worker: 'Entitled worker' };

function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function gbp(n) { var v = Number(n); if (!isFinite(v)) return ''; return (v < 0 ? '-£' : '£') + Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function opts(list, sel) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === sel ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
function codeKey(v) { var k = String(v).trim().toLowerCase(); return k === '4-weekly' || k === 'four-weekly' ? '4weekly' : k; }

// ---- Entry parsing: strict. A value that is not clearly a number or a listed choice is refused, never guessed. --------------------------
var MONEY_RE = /^\d{1,7}(\.\d{1,2})?$/;
function parseMoney(s) { var t = String(s == null ? '' : s).replace(/[£\s]/g, '').replace(/^(\d{1,3}(,\d{3})+)(\.\d+)?$/, function (m) { return m.replace(/,/g, ''); }); return MONEY_RE.test(t) ? Number(t) : null; }
function parsePct(s) { var t = String(s == null ? '' : s).trim().replace(/%$/, ''); if (t === '') return ''; return /^\d{1,3}(\.\d{1,2})?$/.test(t) && Number(t) <= 100 ? Number(t) : null; }
function parseCode(s) { var t = String(s == null ? '' : s).replace(/\s+/g, '').toUpperCase(); return /^[A-Z0-9]{1,10}$/.test(t) ? t : null; }
function parseNi(s) { var t = String(s == null ? '' : s).trim().toUpperCase(); return NI.some(function (o) { return o[0] === t; }) ? t : null; }
function parseLoan(s) { var t = codeKey(s || 'none').replace(/\s+/g, ''); if (t === 'plan' || t === '') t = 'none'; return LOAN.some(function (o) { return o[0] === t; }) ? t : null; }

// CSV / pasted rows: name,gross,tax code,NI category[,student loan[,employee pension %]]. Tab or comma separated. Nothing is imported unless every line is valid.
function parseCsv(text) {
  var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; });
  var errors = [], rows = [];
  if (lines.length && /^name\b/i.test(lines[0]) && /gross/i.test(lines[0])) lines.shift();
  if (!lines.length) return { rows: [], errors: ['Paste at least one line.'] };
  if (lines.length > MAX_ROWS) return { rows: [], errors: ['A run holds up to ' + MAX_ROWS + ' employees; this has ' + lines.length + '.'] };
  lines.forEach(function (l, i) {
    var c = l.split(/\t|,/).map(function (x) { return x.trim(); }), n = i + 1;
    if (c.length < 4 || c.length > 6) { errors.push('Line ' + n + ': expected name, gross, tax code, NI category (and optionally student loan, employee pension %), found ' + c.length + ' columns.'); return; }
    var gross = parseMoney(c[1]), code = parseCode(c[2]), ni = parseNi(c[3]), loan = parseLoan(c[4]), pen = c.length > 5 ? parsePct(c[5]) : '';
    var bad = [];
    if (c[0].length > 40) bad.push('name is over 40 characters');
    if (gross == null) bad.push('gross must be a plain amount such as 2500 or 2500.50');
    if (code == null) bad.push('tax code is not valid');
    if (ni == null) bad.push('NI category must be one of ' + NI.map(function (o) { return o[0]; }).join(', '));
    if (loan == null) bad.push('student loan must be none, plan1, plan2, plan4, plan5 or postgrad');
    if (pen == null) bad.push('pension % must be 0 to 100');
    if (bad.length) errors.push('Line ' + n + ': ' + bad.join('; ') + '.'); else rows.push({ name: c[0], gross: String(gross), code: code, ni: ni, loan: loan, pension: pen === '' ? '' : String(pen) });
  });
  return { rows: errors.length ? [] : rows, errors: errors.slice(0, 8).concat(errors.length > 8 ? ['And ' + (errors.length - 8) + ' more lines need fixing.'] : []) };
}
// Result export. A text cell that could be read as a formula by a spreadsheet is prefixed with an apostrophe.
function csvCell(v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function toCsv(names, data) {
  var head = ['Employee', 'Gross pay', 'PAYE', 'Employee NI', 'Student loan', 'Employee pension', 'Net pay', 'Employer NI', 'Employer pension', 'Employer cost'];
  var row = function (label, r) { return [label, r.gross, r.paye, r.ni_employee, r.student_loan, r.pension_employee, r.net, r.ni_employer, r.pension_employer, r.employer_cost].map(function (x, i) { return i === 0 ? csvCell(x) : Number(x).toFixed(2); }).join(','); };
  var out = ['Tax year ' + data.tax_year + ' (' + data.period + '). Estimates from the figures entered; not submitted to HMRC.', head.join(',')];
  data.rows.forEach(function (r, i) { out.push(row(names[i] || 'Employee ' + (i + 1), r)); });
  out.push(row('Totals', data.totals));
  return out.join('\r\n') + '\r\n';
}

// ---- Markup ----------------------------------------------------------------------------------------------------------------------------
function field(id, label, control, hint) { return '<div class="pc-f"><label for="' + id + '">' + esc(label) + '</label>' + control + (hint ? '<span class="pc-hint" id="' + id + '-h">' + esc(hint) + '</span>' : '') + '</div>'; }
function input(id, type, extra, hint) { return '<input id="' + id + '" type="' + type + '" ' + (extra || '') + (hint ? ' aria-describedby="' + id + '-h"' : '') + '>'; }
var HONEST = 'These are estimates worked out from the figures you enter, using the tax year shown. They are not submitted to HMRC and are not a payroll filing. National Insurance is worked out from the annual thresholds divided by the pay periods, so it can differ by a few pence from payroll software that uses HMRC\'s rounded per-period thresholds.';

function singleForm() {
  return '<form id="pc-form" class="pc-form" novalidate aria-label="Single payslip">' +
    '<div class="pc-grid">' +
    field('pc-gross', 'Gross pay for the period (£)', input('pc-gross', 'text', 'inputmode="decimal" autocomplete="off" required', 'For example 2500 or 2500.50'), '') +
    field('pc-freq', 'Pay period', '<select id="pc-freq">' + opts(FREQ, 'monthly') + '</select>') +
    field('pc-code', 'Tax code', input('pc-code', 'text', 'value="1257L" autocomplete="off" spellcheck="false" maxlength="12" required', 'For example 1257L, BR, D0, D1, K475, S1257L, SBR, NT')) +
    field('pc-ni', 'NI category letter', '<select id="pc-ni">' + opts(NI, 'A') + '</select>') +
    field('pc-loan', 'Student loan plan', '<select id="pc-loan">' + opts(LOAN, 'none') + '</select>') +
    field('pc-pen', 'Employee pension (% of qualifying earnings)', input('pc-pen', 'text', 'inputmode="decimal" autocomplete="off"', 'Leave blank for none')) +
    field('pc-penr', 'Employer pension (% of qualifying earnings)', input('pc-penr', 'text', 'inputmode="decimal" autocomplete="off"', 'Blank means 3% if an employee % is entered')) +
    field('pc-age', 'Age (optional, for the auto-enrolment check)', input('pc-age', 'text', 'inputmode="numeric" autocomplete="off"', '')) +
    '</div><p><button class="btn" type="submit">Work out payslip</button></p></form>' +
    '<div id="pc-err" class="err" role="alert" hidden></div><div id="pc-out" class="pc-out" role="status" aria-live="polite"></div>';
}
function rowHtml(r, i) {
  var n = i + 1, p = 'pr' + i + '-';
  return '<div class="pc-row" role="group" aria-label="Employee ' + n + '"><div class="pc-grid pc-grid-row">' +
    field(p + 'name', 'Name or initials', input(p + 'name', 'text', 'maxlength="40" autocomplete="off" value="' + esc(r.name) + '"')) +
    field(p + 'gross', 'Gross pay (£)', input(p + 'gross', 'text', 'inputmode="decimal" autocomplete="off" value="' + esc(r.gross) + '"')) +
    field(p + 'code', 'Tax code', input(p + 'code', 'text', 'maxlength="12" autocomplete="off" spellcheck="false" value="' + esc(r.code) + '"')) +
    field(p + 'ni', 'NI category', '<select id="' + p + 'ni">' + opts(NI, r.ni) + '</select>') +
    field(p + 'loan', 'Student loan', '<select id="' + p + 'loan">' + opts(LOAN, r.loan) + '</select>') +
    field(p + 'pen', 'Employee pension %', input(p + 'pen', 'text', 'inputmode="decimal" autocomplete="off" value="' + esc(r.pension) + '"')) +
    '</div><button class="btn g pc-rm" type="button" data-rm="' + i + '" aria-label="Remove employee ' + n + '">Remove</button></div>';
}
function runShell() {
  return '<form id="pr-form" class="pc-form" novalidate aria-label="Small pay run">' +
    '<div class="pc-grid pc-grid-top">' + field('pr-freq', 'Pay period for every employee', '<select id="pr-freq">' + opts(FREQ, 'monthly') + '</select>') + '</div>' +
    '<div id="pr-rows"></div>' +
    '<p class="pc-actions"><button class="btn g" type="button" id="pr-add">Add employee</button> <span class="note" id="pr-count"></span></p>' +
    '<details class="pc-paste"><summary>Paste rows from a spreadsheet or CSV</summary>' +
    '<label for="pr-csv">One employee per line: name, gross, tax code, NI category, then optionally student loan and employee pension %</label>' +
    '<textarea id="pr-csv" rows="5" spellcheck="false" aria-describedby="pr-csv-h"></textarea>' +
    '<span class="pc-hint" id="pr-csv-h">Format example, sample values only and not a result: Sample A,2500,1257L,A,none,5. Up to ' + MAX_ROWS + ' lines. Nothing is imported unless every line is valid, and importing replaces the rows above.</span>' +
    '<p><button class="btn g" type="button" id="pr-import">Import pasted rows</button></p><div id="pr-cerr" class="err" role="alert" hidden></div></details>' +
    '<p><button class="btn" type="submit">Work out pay run</button></p></form>' +
    '<div id="pr-err" class="err" role="alert" hidden></div><div id="pr-out" class="pc-out" role="status" aria-live="polite"></div>';
}
function lineHtml(l, cls) { return '<div class="pc-line' + (cls ? ' ' + cls : '') + '"><span class="pc-lbl">' + esc(l.label) + '</span><span class="pc-amt">' + esc(gbp(l.amount)) + '</span>' + (l.rule ? '<span class="pc-rule">' + esc(l.rule) + '</span>' : '') + '</div>'; }
function statement(d) {
  var h = '<h3 class="pc-h">Payslip estimate</h3><p class="asof">Tax year ' + esc(d.tax_year) + ' · ' + esc((FREQ.filter(function (f) { return f[0] === d.period; })[0] || [0, d.period])[1].toLowerCase()) + ' pay period</p>';
  h += '<div class="pc-stmt"><div class="pc-line pc-gross"><span class="pc-lbl">Gross pay</span><span class="pc-amt">' + esc(gbp(d.gross)) + '</span></div>';
  h += '<h4 class="pc-sub">Deductions</h4>' + (d.lines || []).map(function (l) { return lineHtml(l); }).join('');
  h += '<div class="pc-line pc-net"><span class="pc-lbl">Net pay</span><span class="pc-amt">' + esc(gbp(d.net)) + '</span></div>';
  h += '<h4 class="pc-sub">Employer cost</h4>' + (d.employer_lines || []).map(function (l) { return lineHtml(l); }).join('');
  h += '<div class="pc-line pc-total"><span class="pc-lbl">Total employer cost (gross pay plus employer NI and pension)</span><span class="pc-amt">' + esc(gbp(d.employer_cost)) + '</span></div></div>';
  if (d.auto_enrolment) {
    var a = d.auto_enrolment;
    h += '<div class="pc-ae"><h4 class="pc-sub">Auto-enrolment status</h4><p><span class="pill">' + esc(AE_LABEL[a.category] || a.category) + '</span> at age ' + esc(a.age) + ' on annualised pay of ' + esc(gbp(a.annualised_earnings)) + '.</p><p class="note">' + esc(a.basis) + '</p></div>';
  }
  return h + (d.notes || []).map(function (n) { return '<p class="note">' + esc(n) + '</p>'; }).join('') + '<p class="note">' + esc(HONEST) + '</p>';
}
function runResult(d, names) {
  var cols = [['Employee'], ['Gross pay', 1], ['PAYE', 1], ['Employee NI', 1], ['Student loan', 1], ['Employee pension', 1], ['Net pay', 1], ['Employer NI', 1], ['Employer pension', 1], ['Employer cost', 1]];
  var tr = function (label, r, tot) { return '<tr' + (tot ? ' class="pc-tot"' : '') + '><th scope="row">' + esc(label) + '</th>' + [r.gross, r.paye, r.ni_employee, r.student_loan, r.pension_employee, r.net, r.ni_employer, r.pension_employer, r.employer_cost].map(function (x) { return '<td class="n">' + esc(gbp(x)) + '</td>'; }).join('') + '</tr>'; };
  var h = '<h3 class="pc-h">Pay run estimate</h3><p class="asof">Tax year ' + esc(d.tax_year) + ' · ' + esc(d.count) + (d.count === 1 ? ' employee' : ' employees') + ' · ' + esc(d.period) + '</p>';
  h += '<div class="tw" tabindex="0" role="region" aria-label="Pay run results table"><table><caption class="pc-cap">Per employee and run totals</caption><thead><tr>' + cols.map(function (c) { return '<th scope="col"' + (c[1] ? ' class="n"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    d.rows.map(function (r, i) { return tr(names[i] || 'Employee ' + (i + 1), r); }).join('') + tr('Totals', d.totals, true) + '</tbody></table></div>';
  h += '<p><button class="btn g" type="button" id="pr-csvout">Download results as CSV</button></p>';
  return h + (d.notes || []).map(function (n) { return '<p class="note">' + esc(n) + '</p>'; }).join('') + '<p class="note">' + esc(HONEST) + '</p>';
}

// ---- Behaviour -------------------------------------------------------------------------------------------------------------------------
function post(path, body) {
  return fetch('/api/payroll/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' ? d : {} }; }); });
}
function problem(r) {
  if (r.status === 401) return 'Your session has ended. Sign in again to use the calculator.';
  if (r.status === 403) { var held = 'Your account is not active yet, so the calculator is not available.'; return typeof window !== 'undefined' && window.RoomsRegistry ? window.RoomsRegistry.forbiddenText(r.data, held) : held; }
  if (r.status === 429) return 'Too many calculations in a short time. Wait a moment and try again.';
  if (r.status === 400 && r.data.error) return r.data.error;
  return 'The calculation could not be completed. Please try again.';
}
function show(el, msg) { el.textContent = msg || ''; el.hidden = !msg; }

function mount(host) {
  var rows = [blankRow()], names = [], lastRun = null, mode = 'single';
  function blankRow() { return { name: '', gross: '', code: '1257L', ni: 'A', loan: 'none', pension: '' }; }
  host.innerHTML = '<div class="room-paycalc"><div class="card"><h2>Payroll calculator</h2>' +
    '<p class="note">Work out a payslip or a small pay run using our payroll rules for the tax year shown. ' + esc(HONEST) + '</p>' +
    '<div class="pc-tabs" role="tablist" aria-label="Calculator type"><button type="button" role="tab" id="pc-t-single" data-m="single" aria-selected="true" aria-controls="pc-p-single">Single payslip</button><button type="button" role="tab" id="pc-t-run" data-m="run" aria-selected="false" aria-controls="pc-p-run" tabindex="-1">Pay run (up to ' + MAX_ROWS + ')</button></div>' +
    '<div id="pc-p-single" role="tabpanel" aria-labelledby="pc-t-single">' + singleForm() + '</div>' +
    '<div id="pc-p-run" role="tabpanel" aria-labelledby="pc-t-run" hidden>' + runShell() + '</div></div></div>';
  var $ = function (id) { return document.getElementById(id); };

  function setMode(m, focus) {
    mode = m; $('pc-p-single').hidden = m !== 'single'; $('pc-p-run').hidden = m !== 'run';
    [['single', 'pc-t-single'], ['run', 'pc-t-run']].forEach(function (p) { var b = $(p[1]); b.setAttribute('aria-selected', String(p[0] === m)); b.tabIndex = p[0] === m ? 0 : -1; if (focus && p[0] === m) b.focus(); });
  }
  var tabs = host.querySelector('.pc-tabs');
  tabs.onclick = function (e) { var b = e.target.closest && e.target.closest('button'); if (b) setMode(b.dataset.m); };
  tabs.onkeydown = function (e) { if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(e.key) < 0) return; e.preventDefault(); setMode(e.key === 'ArrowLeft' || e.key === 'Home' ? 'single' : 'run', true); };

  // Single payslip
  $('pc-form').onsubmit = function (e) {
    e.preventDefault(); var err = $('pc-err'), out = $('pc-out'); show(err, '');
    var gross = parseMoney($('pc-gross').value), code = parseCode($('pc-code').value), pen = parsePct($('pc-pen').value), penr = parsePct($('pc-penr').value), ageRaw = $('pc-age').value.trim();
    var age = ageRaw === '' ? null : (/^\d{2,3}$/.test(ageRaw) && +ageRaw >= 16 && +ageRaw <= 100 ? Number(ageRaw) : NaN);
    var bad = gross == null ? ['pc-gross', 'Enter gross pay as a plain amount, such as 2500 or 2500.50.'] : code == null ? ['pc-code', 'Enter a tax code such as 1257L.'] : pen == null ? ['pc-pen', 'Employee pension must be a percentage from 0 to 100.'] : penr == null ? ['pc-penr', 'Employer pension must be a percentage from 0 to 100.'] : age !== age ? ['pc-age', 'Age must be a whole number from 16 to 100.'] : null;
    if (bad) { show(err, bad[1]); $(bad[0]).focus(); return; }
    var body = { gross: gross, frequency: $('pc-freq').value, taxCode: code, niCategory: $('pc-ni').value, studentLoan: $('pc-loan').value };
    if (pen !== '') body.pensionEmployeePct = pen; if (penr !== '') body.pensionEmployerPct = penr; if (age !== null) body.age = age;
    var btn = e.target.querySelector('button[type=submit]'); btn.disabled = true; out.innerHTML = '<p class="note">Working it out…</p>';
    post('calc', body).then(function (r) { btn.disabled = false; if (!r.ok) { out.innerHTML = ''; show(err, problem(r)); return; } out.innerHTML = statement(r.data); }, function () { btn.disabled = false; out.innerHTML = ''; show(err, 'Network problem. Please try again.'); });
  };

  // Pay run
  function readRows() { rows.forEach(function (r, i) { var p = 'pr' + i + '-'; if (!$(p + 'gross')) return; r.name = $(p + 'name').value; r.gross = $(p + 'gross').value; r.code = $(p + 'code').value; r.ni = $(p + 'ni').value; r.loan = $(p + 'loan').value; r.pension = $(p + 'pen').value; }); }
  function paintRows(focusIdx) {
    $('pr-rows').innerHTML = rows.map(rowHtml).join(''); $('pr-count').textContent = rows.length + ' of ' + MAX_ROWS + ' employees';
    $('pr-add').disabled = rows.length >= MAX_ROWS; var rm = $('pr-rows').querySelectorAll('[data-rm]'); [].forEach.call(rm, function (b) { b.hidden = rows.length === 1; });
    if (focusIdx != null && $('pr' + focusIdx + '-name')) $('pr' + focusIdx + '-name').focus();
  }
  paintRows();
  $('pr-add').onclick = function () { readRows(); if (rows.length < MAX_ROWS) { rows.push(blankRow()); paintRows(rows.length - 1); } };
  $('pr-rows').onclick = function (e) { var b = e.target.closest && e.target.closest('[data-rm]'); if (!b) return; readRows(); rows.splice(Number(b.dataset.rm), 1); if (!rows.length) rows.push(blankRow()); paintRows(Math.min(Number(b.dataset.rm), rows.length - 1)); };
  $('pr-import').onclick = function () {
    var res = parseCsv($('pr-csv').value), er = $('pr-cerr');
    if (res.errors.length) { show(er, res.errors.join(' ')); er.focus && er.focus(); return; }
    show(er, ''); rows = res.rows; paintRows(); $('pr-count').textContent = rows.length + ' of ' + MAX_ROWS + ' employees imported';
  };
  $('pr-form').onsubmit = function (e) {
    e.preventDefault(); var err = $('pr-err'), out = $('pr-out'); show(err, ''); readRows();
    var payload = [], problems = [];
    rows.forEach(function (r, i) {
      var gross = parseMoney(r.gross), code = parseCode(r.code), pen = parsePct(r.pension), n = i + 1;
      if (gross == null) problems.push(['pr' + i + '-gross', 'Employee ' + n + ': enter gross pay as a plain amount.']); else if (code == null) problems.push(['pr' + i + '-code', 'Employee ' + n + ': enter a valid tax code.']); else if (pen == null) problems.push(['pr' + i + '-pen', 'Employee ' + n + ': pension must be 0 to 100.']);
      else { var o = { gross: gross, taxCode: code, niCategory: r.ni, studentLoan: r.loan }; if (pen !== '') o.pensionEmployeePct = pen; payload.push(o); }
    });
    if (problems.length) { show(err, problems[0][1] + (problems.length > 1 ? ' (' + (problems.length - 1) + ' more to fix.)' : '')); $(problems[0][0]).focus(); return; }
    var btn = e.target.querySelector('button[type=submit]'); btn.disabled = true; out.innerHTML = '<p class="note">Working it out…</p>';
    var snapshot = rows.map(function (r) { return r.name.trim(); });
    post('run', { frequency: $('pr-freq').value, rows: payload }).then(function (r) {
      btn.disabled = false; if (!r.ok) { out.innerHTML = ''; show(err, problem(r)); return; }
      names = snapshot; lastRun = r.data; out.innerHTML = runResult(r.data, names);
      $('pr-csvout').onclick = function () { download(toCsv(names, lastRun)); };
    }, function () { btn.disabled = false; out.innerHTML = ''; show(err, 'Network problem. Please try again.'); });
  };
  function download(text) {
    try { var a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.href = u; a.download = 'pay-run-estimate.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); }
    catch (x) { show($('pr-err'), 'The download could not be started in this browser.'); }
  }
}
var api = { mount: mount, parseCsv: parseCsv, toCsv: toCsv, parseMoney: parseMoney, statement: statement, runResult: runResult };
if (typeof window !== 'undefined') window.AP_PAYCALC = api;
if (typeof globalThis !== 'undefined') globalThis.AP_PAYCALC = api;
})();
