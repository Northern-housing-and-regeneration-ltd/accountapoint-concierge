// Accountapoint portal: "Tax and accounts" tab. Same-origin script (the CSP has no inline script or style). It renders three tools and posts the entered
// numbers to /api/tax/ct, /api/tax/micro and /api/tax/dates. Every figure on screen comes back from the API's engines; nothing is calculated in the browser.
(function () {
'use strict';
var root = null, onSignedOut = null;
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dmy(s) { var p = String(s || '').split('-'); return p.length === 3 ? Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0] : ''; }
function gbp(n) { n = Number(n); var neg = n < 0; n = Math.abs(n); var w = Math.floor(n), p = Math.round((n - w) * 100); if (p === 100) { w += 1; p = 0; } return (neg ? '-' : '') + '£' + String(w).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p ? '.' + (p < 10 ? '0' : '') + p : ''); }
function pct(x) { return String(Math.round(Number(x) * 10000) / 100) + '%'; }
function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

// ---- markup --------------------------------------------------------------------------------------------------------------------------------
function field(id, label, hint, extra) {
  return '<div class="rt-field"><label for="' + id + '">' + esc(label) + '</label>' + (extra || '<input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" aria-describedby="' + id + '-h ' + id + '-e">') +
    '<p class="rt-hint note" id="' + id + '-h">' + esc(hint) + '</p><p class="rt-fe" id="' + id + '-e"></p></div>';
}
function results(id) { return '<div class="rt-out" id="' + id + '" role="status" aria-live="polite" aria-atomic="true"></div>'; }
function html() {
  return '<div class="room-tax">' +
    '<div class="card rt-intro"><h2>Tax and accounts</h2><p class="note">Three working tools for a practice. Each one shows its working line by line. Figures are computed from the numbers you enter; nothing is filed, saved or sent.</p></div>' +
    '<div class="rt-grid">' +
    // 1. corporation tax
    '<section class="card" aria-labelledby="rt-h-ct"><h3 id="rt-h-ct">Corporation tax calculator</h3><p class="note">Small profits rate, marginal relief and main rate for a 12-month accounting period.</p>' +
    '<form id="rt-f-ct" novalidate>' +
    field('rt-ct-profit', 'Taxable profit (£)', 'Enter 0 for a loss. Up to 2 decimal places.') +
    field('rt-ct-assoc', 'Associated companies', 'Not counting this company. Enter 0 if there are none.') +
    '<p class="rt-act"><button class="btn" type="submit">Calculate corporation tax</button></p></form>' + results('rt-r-ct') + '</section>' +
    // 2. micro-entity
    '<section class="card" aria-labelledby="rt-h-mi"><h3 id="rt-h-mi">Micro-entity check</h3><p class="note">Checks one set of figures against the three micro-entity limits.</p>' +
    '<form id="rt-f-mi" novalidate>' +
    field('rt-mi-reg', 'Financial year begins', 'The limits depend on when the financial year starts.', '<select id="rt-mi-reg" aria-describedby="rt-mi-reg-h rt-mi-reg-e"><option value="from_2025_04_06" selected>On or after 6 April 2025</option><option value="before_2025_04_06">Before 6 April 2025</option></select>') +
    field('rt-mi-turn', 'Turnover (£)', 'For the financial year. Up to 2 decimal places.') +
    field('rt-mi-bs', 'Balance sheet total (£)', 'Total assets at the year end. Up to 2 decimal places.') +
    field('rt-mi-emp', 'Average number of employees', 'A whole number.') +
    field('rt-mi-ex', 'Company type', 'Some types cannot use the micro-entity rules.', '<select id="rt-mi-ex" aria-describedby="rt-mi-ex-h rt-mi-ex-e"><option value="none">None of the types below</option><option value="charity">Charity</option><option value="investment">Investment company</option><option value="public">Public company (PLC)</option><option value="financial">Financial institution or insurance broker</option></select>') +
    '<p class="rt-act"><button class="btn" type="submit">Check micro-entity status</button></p></form>' + results('rt-r-mi') + '</section>' +
    // 3. key dates
    '<section class="card" aria-labelledby="rt-h-dt"><h3 id="rt-h-dt">Key dates</h3><p class="note">Accounts, Corporation Tax return, tax payment and confirmation statement dates, with days remaining.</p>' +
    '<form id="rt-f-dt" novalidate>' +
    field('rt-dt-end', 'Accounting period end', 'The last day of the period the accounts cover.', '<input id="rt-dt-end" type="date" aria-describedby="rt-dt-end-h rt-dt-end-e">') +
    '<div class="rt-check"><input id="rt-dt-first" type="checkbox"><label for="rt-dt-first">This is the first accounting period</label></div>' +
    field('rt-dt-inc', 'Incorporation date', 'Needed only for a first accounting period.', '<input id="rt-dt-inc" type="date" aria-describedby="rt-dt-inc-h rt-dt-inc-e">') +
    field('rt-dt-cs', 'Next confirmation statement date (optional)', 'The date shown by Companies House. The filing date is 14 days later.', '<input id="rt-dt-cs" type="date" aria-describedby="rt-dt-cs-h rt-dt-cs-e">') +
    '<p class="rt-act"><button class="btn" type="submit">Work out the dates</button></p></form>' + results('rt-r-dt') + '</section>' +
    '</div></div>';
}

// ---- results -------------------------------------------------------------------------------------------------------------------------------
function work(d, title) { // the working as an ordered list plus a copy button
  return '<h4 class="rt-wh">Working</h4><ol class="rt-work">' + (d.lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' +
    '<p class="rt-act"><button class="btn g rt-copy" type="button" data-title="' + esc(title) + '">Copy the working</button> <span class="rt-copied note"></span></p>' +
    '<ul class="rt-notes note">' + (d.notes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>';
}
function showCt(d) {
  return '<h4 class="rt-head">' + esc(d.headline) + '</h4>' +
    '<div class="grid rt-kpis"><div class="kpi"><b>' + esc(gbp(d.tax_due)) + '</b><span>Corporation tax</span></div><div class="kpi"><b>' + esc(d.effective_rate ? pct(d.effective_rate) : '0%') + '</b><span>Effective rate</span></div>' +
    (d.marginal_relief ? '<div class="kpi"><b>' + esc(gbp(d.marginal_relief)) + '</b><span>Marginal relief</span></div>' : '') + '</div>' +
    '<p class="rt-band"><span class="pill">' + esc(d.band_label || '') + '</span></p>' + work(d, 'Corporation tax working');
}
function showMi(d) {
  return '<h4 class="rt-head">' + esc(d.headline) + '</h4><p class="rt-band"><span class="pill ' + (d.eligible ? 'rt-yes' : 'rt-no') + '">' + (d.eligible ? 'Qualifies' : 'Does not qualify') + '</span> <span class="note">' + esc(d.criteria_met) + ' of 3 limits met. Standard: ' + esc(d.standard || '') + '. ' + esc(d.regime_label || '') + '.</span></p>' +
    '<ul class="rt-crit">' + (d.criteria || []).map(function (c) {
      var money = c.name !== 'Average employees';
      return '<li><span class="rt-cn">' + esc(c.name) + '</span><span class="rt-cv">' + esc(money ? gbp(c.value) : c.value) + ' of ' + esc(money ? gbp(c.limit) : c.limit) + '</span><span class="pill ' + (c.met ? 'rt-yes' : 'rt-no') + '">' + (c.met ? 'Within limit' : 'Over limit') + '</span></li>';
    }).join('') + '</ul>' + work(d, 'Micro-entity check working');
}
function when(r) {
  var n = r.days_remaining;
  if (r.status === 'overdue') return 'Overdue by ' + plural(-n, 'day');
  if (r.status === 'due_today') return 'Due today';
  return 'In ' + plural(n, 'day');
}
function showDt(d) {
  return '<h4 class="rt-head">' + esc(d.headline) + '</h4><p class="note">As at ' + esc(dmy(d.as_of)) + '. Accounting period end ' + esc(dmy(d.period_end)) + '.</p>' +
    '<ul class="rt-dates">' + (d.deadlines || []).map(function (r) {
      return '<li class="rt-' + esc(r.status) + '"><span class="rt-dl">' + esc(r.label) + '</span><span class="rt-dd">' + esc(dmy(r.due)) + '</span><span class="pill rt-st-' + esc(r.status) + '">' + esc(when(r)) + '</span>' +
        '<span class="rt-dr note">' + esc(r.rule || '') + '</span>' + (r.penalty_note ? '<span class="rt-dp note">' + esc(r.penalty_note) + '</span>' : '') + '</li>';
    }).join('') + '</ul>' + work(d, 'Key dates working');
}

// ---- forms ---------------------------------------------------------------------------------------------------------------------------------
function $(id) { return root.querySelector('#' + id); }
function clean(v) { return String(v == null ? '' : v).replace(/[£,\s]/g, ''); }
function fieldError(id, msg) {
  var i = $(id), e = $(id + '-e'); if (!i || !e) return;
  e.textContent = msg || ''; if (msg) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
}
function money(id, label, allowEmpty) {
  var v = clean($(id).value);
  if (v === '' && allowEmpty) { fieldError(id, ''); return ''; }
  if (!/^\d{1,15}(\.\d{1,2})?$/.test(v)) { fieldError(id, label + ': enter a number with at most 2 decimal places, for example 50000 or 50,000.50.'); return null; }
  fieldError(id, ''); return v;
}
function whole(id, label, blank) {
  var v = clean($(id).value);
  if (v === '' && blank !== undefined) { fieldError(id, ''); return blank; }
  if (!/^\d{1,7}$/.test(v)) { fieldError(id, label + ': enter a whole number.'); return null; }
  fieldError(id, ''); return v;
}
function dateIn(id, label, required) {
  var v = $(id).value;
  if (!v) { if (required) { fieldError(id, label + ': choose a date.'); return null; } fieldError(id, ''); return ''; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { fieldError(id, label + ': enter a real date.'); return null; }
  fieldError(id, ''); return v;
}
function post(path, body) {
  return fetch('/api/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' ? d : {} }; }); });
}
function run(form, outId, path, body, draw, btn) {
  var out = $(outId); btn.disabled = true; out.innerHTML = '<p class="note">Working it out…</p>';
  post(path, body).then(function (r) {
    btn.disabled = false;
    if (r.status === 401) { if (onSignedOut) onSignedOut(); return; }
    if (r.status === 403) { var held = 'Your application is being checked. These tools open once your account is active.'; out.innerHTML = '<div class="warn">' + esc(typeof window !== 'undefined' && window.RoomsRegistry ? window.RoomsRegistry.forbiddenText(r.data, held) : held) + '</div>'; return; }
    if (!r.ok) { out.innerHTML = '<div class="err" role="alert">' + esc(r.data.error || 'Could not work that out. Please try again.') + '</div>'; return; }
    out.innerHTML = draw(r.data);
  }, function () { btn.disabled = false; out.innerHTML = '<div class="err" role="alert">Network problem. Please try again.</div>'; });
}
function copyText(text, done) {
  function fallback() {
    var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.className = 'rt-ghost'; document.body.appendChild(t); t.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } document.body.removeChild(t); done(ok);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, fallback); else fallback();
}
function bind() {
  $('rt-f-ct').addEventListener('submit', function (e) {
    e.preventDefault(); var p = money('rt-ct-profit', 'Taxable profit'), a = whole('rt-ct-assoc', 'Associated companies', '0');
    if (p === null || a === null) { var bad = root.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
    run(e.target, 'rt-r-ct', 'tax/ct', { profit: p, associates: a }, showCt, e.target.querySelector('button[type=submit]'));
  });
  $('rt-f-mi').addEventListener('submit', function (e) {
    e.preventDefault(); var t = money('rt-mi-turn', 'Turnover'), b = money('rt-mi-bs', 'Balance sheet total'), n = whole('rt-mi-emp', 'Average employees');
    if (t === null || b === null || n === null) { var bad = root.querySelector('#rt-f-mi [aria-invalid="true"]'); if (bad) bad.focus(); return; }
    run(e.target, 'rt-r-mi', 'tax/micro', { turnover: t, balanceSheetTotal: b, employees: n, excluded: $('rt-mi-ex').value, regime: $('rt-mi-reg').value }, showMi, e.target.querySelector('button[type=submit]'));
  });
  $('rt-f-dt').addEventListener('submit', function (e) {
    e.preventDefault(); var end = dateIn('rt-dt-end', 'Accounting period end', true), first = $('rt-dt-first').checked, inc = dateIn('rt-dt-inc', 'Incorporation date', first), cs = dateIn('rt-dt-cs', 'Confirmation statement date', false);
    if (end === null || inc === null || cs === null) { var bad = root.querySelector('#rt-f-dt [aria-invalid="true"]'); if (bad) bad.focus(); return; }
    var body = { periodEnd: end, firstPeriod: first }; if (inc) body.incorporationDate = inc; if (cs) body.confirmationStatementDate = cs;
    run(e.target, 'rt-r-dt', 'tax/dates', body, showDt, e.target.querySelector('button[type=submit]'));
  });
  // one delegated handler for every "Copy the working" button
  root.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.rt-copy') : null; if (!b) return;
    var out = b.closest('.rt-out'), lines = [].map.call(out.querySelectorAll('.rt-work li'), function (li) { return li.textContent; });
    var head = out.querySelector('.rt-head'), notes = out.querySelector('.rt-notes li');
    var text = b.getAttribute('data-title') + '\n' + (head ? head.textContent + '\n' : '') + lines.map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n') + (notes ? '\n\n' + notes.textContent : '') + '\nComputed from the entered numbers; not filed.';
    var tag = b.parentNode.querySelector('.rt-copied');
    copyText(text, function (ok) { tag.textContent = ok ? 'Copied to the clipboard.' : 'Could not copy. Select the working and copy it by hand.'; });
  });
}
function mount(el, opts) { root = el; onSignedOut = opts && opts.onSignedOut; root.innerHTML = html(); bind(); }
window.ApRoomTax = { mount: mount, html: html };
})();
