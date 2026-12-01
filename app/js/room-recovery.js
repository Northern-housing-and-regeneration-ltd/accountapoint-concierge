// Accountapoint portal desk: "Recovery check". Practice staff only. The book: every client's findings from the filed accounts we hold (corporation tax, capital allowances, VAT, import duty),
// counted by type with the indicative total. One client: its findings with their working, inputs, sources and what is needed to confirm, the calculators for what is not public, then
// R&D claim preparation (GET /api/claims/prep), the grants shortlist (GET /api/claims/grants) and the Duty Recovery Audit (upload, run and results; GET/POST /api/dutyaudit*).
// Every £ here is indicative and labelled so; nothing is a repayment or a claim, and nothing is sent to HMRC, a funder or the client from this screen.
// External file, no inline script. Registers itself with ApDesk (js/room-desk-ui.js) and the rooms registry, so no shared file lists it.
(function (root, factory) {
  var m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m; else { root.ApRoomRecovery = m; m.register(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var gbp = function (n) { return n == null || !isFinite(Number(n)) ? '' : (Number(n) < 0 ? '-' : '') + '£' + Math.round(Math.abs(Number(n))).toLocaleString('en-GB'); };
  var when = function (t) { var d = t ? new Date(t) : null; return d && !isNaN(d) && d.getFullYear() > 2000 ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
  var STATUS = { possible_saving: 'Possible saving', check: 'Check', nothing_found: 'Nothing found', needs_data: 'Needs data' };
  var CALC = { ct: 'Corporation tax check', aia: 'Annual Investment Allowance value', vat_threshold: 'VAT registration threshold', frs: 'Flat Rate Scheme comparison', prereg: 'VAT on costs before registration' };
  var INDICATIVE = 'Every £ figure here is indicative: worked out from the filed accounts and the rates held, not from the client\'s tax computation. It is not a repayment or a claim. Confirm against the client\'s records first.';
  var PAGE = 50, BOOK_PAGE = 200, MAX_PAGES = 100; // PAGE: clients shown on screen at a time; BOOK_PAGE: clients a call reads (the API's default)
  var pill = function (s) { return '<span class="pill rc-st rc-' + esc(s) + '">' + esc(STATUS[s] || s) + '</span>'; };
  var list = function (title, items) { return items && items.length ? '<h4 class="rt-wh">' + esc(title) + '</h4><ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; };
  var srcLine = function (s) { return s ? '<li>' + (s.url ? '<a href="' + esc(s.url) + '" rel="noopener noreferrer" target="_blank">' + esc(s.label) + '</a>' : esc(s.label)) + (s.page_updated ? ' (page updated ' + esc(when(s.page_updated)) + ')' : '') + (s.checked_on ? ', checked ' + esc(when(s.checked_on)) : '') + '</li>' : ''; };
  function table(cols, rows, label, empty) {
    return '<div class="tw" tabindex="0" role="region" aria-label="' + esc(label) + '"><table><thead><tr>' + cols.map(function (c) { return '<th scope="col"' + (c[2] ? ' class="n"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) { return '<tr>' + cols.map(function (c) { var v = c[1](r); return '<td' + (c[2] ? ' class="n"' : '') + '>' + (c[3] ? v : esc(v)) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + cols.length + '" class="note">' + esc(empty || 'Nothing here yet.') + '</td></tr>') + '</tbody></table></div>';
  }
  function field(id, label, hint, control) {
    return '<div class="rt-field"><label for="' + id + '">' + esc(label) + '</label>' + (control || '<input id="' + id + '" type="text" inputmode="decimal" autocomplete="off">') + (hint ? '<p class="rt-hint note">' + esc(hint) + '</p>' : '') + '</div>';
  }

  // ---- The book ----
  // The API answers one page at a time (default 200) with the book's total; mergeBook adds the pages together: counts and indicative £ by check, the totals, and every client, ordered by indicative £.
  var COUNT_KEYS = ['possible_saving', 'check', 'nothing_found', 'needs_data', 'indicative_gbp'];
  function mergeBook(pages) {
    var out = { as_of: null, indicative_note: null, total: 0, indicative_gbp: 0, clients_flagged: 0, summary: [], clients: [], mock: false }, byKey = {}, seen = new Set();
    for (var p of pages) {
      if (!p) continue; out.as_of = out.as_of || p.as_of; out.indicative_note = out.indicative_note || p.indicative_note; out.total = Number(p.total) || out.total; out.mock = out.mock || !!p.mock;
      var clients = Array.isArray(p.clients) ? p.clients : [];
      for (var c of clients) { if (!c.crn || seen.has(c.crn)) return null; seen.add(c.crn); }
      out.indicative_gbp += Number(p.indicative_gbp) || 0; out.clients_flagged += Number(p.clients_flagged) || 0; out.clients = out.clients.concat(clients);
      (p.summary || []).forEach(function (s) { var t = byKey[s.key]; if (!t) { t = byKey[s.key] = { key: s.key, title: s.title }; COUNT_KEYS.forEach(function (k) { t[k] = 0; }); out.summary.push(t); } COUNT_KEYS.forEach(function (k) { t[k] += Number(s[k]) || 0; }); });
    }
    out.clients.sort(function (a, b) { return (b.indicative_gbp || 0) - (a.indicative_gbp || 0) || (b.flags || []).length - (a.flags || []).length || String(a.name || '').localeCompare(String(b.name || '')) || (a.crn < b.crn ? -1 : 1); });
    return out;
  }
  function bookHtml(d, offset) {
    var total = Array.isArray(d.clients) ? d.clients.length : 0, rows = (d.clients || []).slice(offset, offset + PAGE);
    var head = '<div class="card rt-intro"><h2>Recovery check</h2><p class="note">For each client on your list, the corporation tax, capital allowances, VAT and import duty checks we can run from its filed accounts. Open a client for the working, the calculators, R&amp;D, grants and the duty audit.</p>' +
      '<div class="warn" role="status">' + esc(d.indicative_note || INDICATIVE) + '</div>' +
      '<div class="grid rt-kpis"><div class="kpi"><b>' + esc(total) + '</b><span>Clients checked</span></div><div class="kpi"><b>' + esc(d.clients_flagged || 0) + '</b><span>With something to look at</span></div>' +
      '<div class="kpi"><b>' + esc(gbp(d.indicative_gbp || 0)) + '</b><span>Indicative possible savings, not a repayment</span></div></div></div>';
    var sum = '<div class="card"><h3>By check</h3>' + table([['Finding', function (s) { return s.title; }], ['Possible saving', function (s) { return s.possible_saving; }, 1], ['Check', function (s) { return s.check; }, 1],
      ['Nothing found', function (s) { return s.nothing_found; }, 1], ['Needs data', function (s) { return s.needs_data; }, 1], ['Indicative £', function (s) { return s.indicative_gbp ? gbp(s.indicative_gbp) : '–'; }, 1]], d.summary || [], 'Findings by check') +
      '<p class="note">"Needs data" means the public accounts do not hold the figures: open the client and use the calculator with its own records.</p></div>';
    var cl = '<div class="card"><h3>Clients</h3>' + table([['Client', function (r) { return '<button type="button" class="btn g rc-open" data-rc-crn="' + esc(r.crn) + '">' + esc(r.name || r.crn) + '</button>'; }, 0, 1], ['Company number', function (r) { return r.crn; }],
      ['Latest accounts', function (r) { return r.latest_accounts ? when(r.latest_accounts) : 'None held'; }], ['Possible savings', function (r) { return (r.counts || {}).possible_saving || 0; }, 1], ['Checks', function (r) { return (r.counts || {}).check || 0; }, 1],
      ['Needs data', function (r) { return (r.counts || {}).needs_data || 0; }, 1], ['Indicative £', function (r) { return r.indicative_gbp ? gbp(r.indicative_gbp) : '–'; }, 1]], rows, 'Clients', 'No clients on your list yet. Add them in the Clients room.') +
      '<p class="rt-act"><button type="button" class="btn g" data-rc-page="-1"' + (offset <= 0 ? ' disabled' : '') + '>Previous</button><button type="button" class="btn g" data-rc-page="1"' + (offset + PAGE >= total ? ' disabled' : '') + '>Next</button> <span class="note">' + esc(total ? 'Showing ' + (offset + 1) + ' to ' + Math.min(offset + PAGE, total) + ' of ' + total : '') + '</span></p></div>';
    return head + sum + cl;
  }

  // ---- One finding ----
  function findingHtml(f) {
    var inputs = (f.inputs || []).length ? '<h4 class="rt-wh">Figures used</h4>' + table([['What', function (x) { return x.label; }], ['Figure', function (x) { return x.value == null ? 'Not shown' : x.value; }], ['Source', function (x) { return x.source; }], ['Date', function (x) { return when(x.as_of); }]], f.inputs, f.title + ' figures') : '';
    return '<div class="rc-finding"><h4>' + esc(f.title) + ' ' + pill(f.status) + (f.indicative_gbp ? ' <span class="rc-gbp">Indicative ' + esc(gbp(f.indicative_gbp)) + '</span>' : '') + '</h4><p>' + esc(f.headline) + '</p>' +
      '<details><summary>Working, sources and what is needed to confirm</summary>' + list('Working', f.working) + inputs + list('What we assumed', f.assumed) + list('Not checked', f.not_checked) + list('Needed to confirm', f.to_confirm) + '</details>' +
      (f.calculator ? '<p><button type="button" class="btn g" data-rc-calc="' + esc(f.calculator) + '">Use the calculator: ' + esc(CALC[f.calculator] || '') + '</button></p>' : '') + '</div>';
  }
  function recoveryHtml(d) {
    var fs = Array.isArray(d.findings) ? d.findings : [];
    return '<div class="card"><h3>Recovery check</h3><div class="warn" role="status">' + esc(d.indicative_note || INDICATIVE) + '</div>' +
      '<p class="note">Latest accounts held: ' + esc(d.latest_accounts ? when(d.latest_accounts) : 'none') + '. Companies House snapshot ' + esc(when(d.register_date)) + '.</p>' + fs.map(findingHtml).join('') +
      '<div id="rc-calc" class="rc-calc" aria-live="polite"></div></div>';
  }

  // ---- Calculators ----
  function calcForm(kind, meta) {
    var m = meta || {}, sectors = Array.isArray(m.frs_sectors) ? m.frs_sectors : [];
    var num = function (id, label, hint) { return field('rc-' + id, label, hint); };
    var taxBasis = '<div class="rt-field"><label><input id="rc-period_confirmed" type="checkbox"> This is a 12-month period starting on or after 1 April 2023</label></div>' +
      field('rc-rate_basis', 'Corporation Tax rate basis', 'Use these figures only for a 12-month period starting on or after 1 April 2023.',
      '<select id="rc-rate_basis"><option value="unknown">Eligibility unconfirmed</option><option value="eligible">Eligible for small profits rate or Marginal Relief</option><option value="main">Main rate applies</option></select>') +
      num('associated_companies', 'Associated companies', 'For confirmed eligibility, enter 0 if there are none.') +
      num('distributions', 'Qualifying distributions (£)', 'For confirmed eligibility, enter the distributions included in augmented profits or 0 if there are none.');
    var body = kind === 'ct' ? num('profit_before_tax', 'Profit before tax (£)', 'A loss as a minus figure.') + num('tax_charge', 'Tax charge for the year (£)', 'From the accounts or the computation.') + taxBasis + num('additions', 'Qualifying spend on plant and machinery (£), optional', 'Gives the low end of the range, after the Annual Investment Allowance.')
      : kind === 'aia' ? num('additions', 'Qualifying spend on plant and machinery (£)', 'From the fixed-asset register. Not cars.') + num('profit_before_tax', 'Profit before tax (£), optional', 'Without profits, only an indicative range can be shown.') + taxBasis
        : kind === 'vat_threshold' ? num('turnover_12m', 'Taxable turnover in the last 12 months (£)', 'Everything sold that is not exempt, excluding VAT.')
          : kind === 'frs' ? field('rc-period_months', 'VAT return period', 'Use one actual return. Enter each quarterly return separately.',
              '<select id="rc-period_months"><option value="">Choose the period</option><option value="3">Quarterly return</option><option value="12">Annual return</option></select>') +
              num('turnover_net', 'Relevant turnover for this return, excluding VAT (£)', '') + num('output_vat', 'VAT charged on that turnover (£)', 'Leave blank only if you confirm all sales were standard-rated.') +
              '<div class="rt-field"><label><input id="rc-standard_rated_only" type="checkbox"> All sales in this return were standard-rated</label></div>' + num('vat_on_costs', 'VAT on costs you could reclaim normally (£)', '') +
              num('goods_costs', 'Spend on goods, including VAT (£)', 'Enter relevant goods for this return. Check HMRC’s exclusions for your trade.') +
              field('rc-sector', 'Type of business', 'Flat rate percentages from gov.uk.', '<select id="rc-sector">' + sectors.map(function (s) { return '<option value="' + esc(s.key) + '">' + esc(s.label + ' (' + s.rate + '%)') + '</option>'; }).join('') + '</select>') +
              '<div class="rt-field"><label><input id="rc-first_year" type="checkbox"> The whole return qualifies for the 1% first-year discount</label></div>'
            : field('rc-registration_date', 'Date of VAT registration', '', '<input id="rc-registration_date" type="date">') + '<div id="rc-items"></div><p><button type="button" class="btn g" data-rc-additem="1">Add a purchase</button></p>';
    return '<div class="card rc-calc-card"><h4>' + esc(CALC[kind]) + '</h4><p class="note">Figures you enter are used for this working only. Nothing is saved or sent.</p><form data-rc-form="' + esc(kind) + '">' + body +
      '<p><button type="submit" class="btn">Work it out</button></p></form><div data-rc-result></div></div>';
  }
  function itemRow(n) {
    var id = 'rc-i' + n;
    return '<fieldset class="rc-item" data-rc-item="' + n + '"><legend>Purchase ' + (n + 1) + '</legend>' + field(id + '-kind', 'Goods or services', '', '<select id="' + id + '-kind"><option value="goods">Goods</option><option value="services">Services</option></select>') +
      field(id + '-date', 'Date bought', '', '<input id="' + id + '-date" type="date">') + field(id + '-vat', 'VAT paid (£)', '') +
      '<div class="rt-field"><label><input id="' + id + '-held" type="checkbox" checked> Goods still held at registration</label></div></fieldset>';
  }
  function calcResultHtml(r) {
    var items = Array.isArray(r.items) && r.items.length ? table([['#', function (x) { return x.row; }, 1], ['Kind', function (x) { return x.kind === 'goods' ? 'Goods' : 'Services'; }], ['Bought', function (x) { return when(x.bought_on); }], ['VAT', function (x) { return gbp(x.vat_gbp); }, 1],
      ['Qualifies', function (x) { return x.eligible ? 'Yes' : 'No'; }], ['Why', function (x) { return x.reason; }]], r.items, 'Purchases') : '';
    return '<div class="rc-result"><p>' + pill(r.status) + (r.indicative_gbp ? ' <span class="rc-gbp">Indicative ' + esc(gbp(r.indicative_gbp)) + '</span>' : '') + '</p><p><b>' + esc(r.headline) + '</b></p>' + list('Working', r.working) + items +
      list('Not checked', r.not_checked) + list('Needed to confirm', r.to_confirm) + (r.sources && r.sources.length ? '<h4 class="rt-wh">Sources</h4><ul>' + r.sources.map(srcLine).join('') + '</ul>' : '') +
      '<p class="note">' + esc(r.inputs_source || '') + '. ' + esc(r.indicative_note || INDICATIVE) + '</p></div>';
  }
  function readCalc(form, kind) {
    var v = function (id) { var n = form.querySelector('#rc-' + id); return n ? String(n.value).replace(/[£,\s]/g, '') : ''; };
    var n = function (id, opt) { var x = v(id); if (x === '') return opt ? undefined : NaN; return Number(x); };
    if (kind === 'ct' || kind === 'aia') {
      var figures = { kind: kind, rate_basis: v('rate_basis') || 'unknown', period_confirmed: !!form.querySelector('#rc-period_confirmed')?.checked, additions: n('additions', kind === 'ct') };
      if (kind === 'ct') figures.tax_charge = n('tax_charge');
      if (kind === 'ct' || v('profit_before_tax') !== '') figures.profit_before_tax = n('profit_before_tax');
      if (figures.rate_basis === 'eligible') {
        figures.associated_companies = n('associated_companies');
        figures.distributions = n('distributions');
      }
      return figures;
    }
    if (kind === 'vat_threshold') return { kind: kind, turnover_12m: n('turnover_12m') };
    if (kind === 'frs') { var f = { kind: kind, turnover_net: n('turnover_net'), vat_on_costs: n('vat_on_costs'), goods_costs: n('goods_costs'), sector: form.querySelector('#rc-sector').value, period_months: v('period_months') === '' ? undefined : n('period_months'), standard_rated_only: !!form.querySelector('#rc-standard_rated_only')?.checked, first_year: !!form.querySelector('#rc-first_year').checked }; if (v('output_vat') !== '') f.output_vat = n('output_vat'); return f; }
    var items = [].map.call(form.querySelectorAll('[data-rc-item]'), function (fs) {
      var id = '#rc-i' + fs.getAttribute('data-rc-item'), k = fs.querySelector(id + '-kind').value, it = { kind: k, bought_on: fs.querySelector(id + '-date').value, vat: Number(String(fs.querySelector(id + '-vat').value).replace(/[£,\s]/g, '')) };
      if (k === 'goods') it.still_held = !!fs.querySelector(id + '-held').checked; return it;
    });
    return { kind: 'prereg', registration_date: form.querySelector('#rc-registration_date').value, items: items };
  }

  // ---- R&D, grants and duty ----
  function rdHtml(d) {
    var c = d.company || {}, a = d.latest_accounts, e = d.eligibility || {}, pk = d.pack, chk = Array.isArray(d.checklist_reference) ? d.checklist_reference : [];
    return '<div class="card"><h3>R&amp;D claim preparation</h3><p class="note">' + esc(d.scope_note || '') + '</p>' +
      '<p>' + (e.state === 'scored' && e.indicator ? 'Our indicator: <b>' + esc(e.indicator) + '</b> (read ' + esc(when(e.source_date)) + '). An indicator only: it does not say the company qualifies.' : 'No R&amp;D indicator is held for this company yet.') + '</p>' +
      (a && a.made_up_to ? '<p class="note">Latest filed accounts to ' + esc(when(a.made_up_to)) + ': turnover ' + esc(a.turnover_gbp == null ? 'not stated' : gbp(a.turnover_gbp)) + ', profit or loss ' + esc(a.profit_loss_gbp == null ? 'not stated' : gbp(a.profit_loss_gbp)) + '.</p>' : '<p class="note">No filed accounts are held.</p>') +
      '<p>' + (pk ? 'Pack saved: version ' + esc(pk.version) + ', ' + esc(pk.status === 'reviewed' ? 'marked reviewed' : 'draft') + ', updated ' + esc(when(pk.updated_at)) + '. <a href="/api/claims/pack/doc?crn=' + encodeURIComponent(d.crn) + '&amp;kind=rd">Download the pack</a>'
        : 'No pack saved yet. <button type="button" class="btn g" data-rc-savepack="1">Save the first draft</button>') + ' <span class="note" role="status" data-rc-packmsg></span></p>' +
      (chk.length ? '<details><summary>Evidence an R&amp;D claim needs (' + chk.length + ' items, from gov.uk)</summary><ul>' + chk.map(function (i) { return '<li><b>' + esc(i.label) + '</b>: ' + esc(i.detail) + (i.source ? ' <span class="note">Source: ' + esc(i.source.label) + (i.source.page_updated ? ', updated ' + esc(when(i.source.page_updated)) : '') + '</span>' : '') + '</li>'; }).join('') + '</ul></details>' : '') +
      '<details><summary>Estimate the R&amp;D credit from the client\'s figures</summary><form data-rc-rd="1">' + field('rc-rd-start', 'Accounting period start', 'A full 12-month period from 1 April 2024 on.', '<input id="rc-rd-start" type="date">') + field('rc-rd-end', 'Accounting period end', '', '<input id="rc-rd-end" type="date">') +
      field('rc-rd-spend', 'R&D spend (£)', '') + field('rc-rd-total', 'Total costs for the period (£)', '') + field('rc-rd-loss', 'Loss-making in the period?', '', '<select id="rc-rd-loss"><option value="no">No</option><option value="yes">Yes</option></select>') +
      field('rc-rd-profit', 'Profit chargeable to corporation tax before the credit (£)', 'Leave blank if loss-making.') + field('rc-rd-paye', 'PAYE and NIC for the period (£), optional', '') +
      '<p class="note">For subcontractor and overseas costs, use the full pack. Figures entered are not verified.</p><p><button type="submit" class="btn">Estimate</button></p></form><div data-rc-rdresult></div></details></div>';
  }
  function rdResultHtml(r) {
    return '<div class="rc-result"><p><span class="pill">' + esc(r.label || 'Estimate') + '</span> Credit ' + esc(gbp(r.credit)) + ', net benefit ' + esc(gbp(r.net_benefit)) + (r.payable_now != null ? ', payable now ' + esc(gbp(r.payable_now)) : '') + '.</p>' +
      list('Notes', r.notes) + '<p class="note">' + esc(r.basis || '') + ' ' + esc(r.inputs_source || '') + '</p></div>';
  }
  function grantsHtml(d) {
    var needsDateCheck = d.stale;
    var g = Array.isArray(d.grants) ? d.grants : [];
    return '<div class="card"><h3>Grants shortlist</h3><p><b>Grants data last updated ' + esc(when(d.source_date) || 'unknown') + '.</b> ' + esc(d.source || '') + '</p>' +
      (needsDateCheck ? '<div class="warn" role="status">Check the grant source for current closing dates and new schemes. Open each scheme\'s own page.</div>' : '') +
      '<p class="note">' + esc(d.basis || '') + '</p>' +
      table([['Scheme', function (x) { return x.url && /^https:\/\//.test(x.url) ? '<a href="' + esc(x.url) + '" rel="noopener noreferrer" target="_blank">' + esc(x.name) + '</a>' : esc(x.name); }, 0, 1], ['Funder', function (x) { return x.funder; }], ['Closes', function (x) { return x.closes_at ? when(x.closes_at) : (x.deadline || 'Open'); }],
        ['Days left', function (x) { return x.days_left == null ? '' : x.days_left; }, 1], ['Up to', function (x) { return x.max_award || ''; }], ['Why listed', function (x) { return (x.reasons || []).join(' '); }], ['Not checked', function (x) { return (x.not_checked || []).join(' '); }]], g, 'Grants shortlist', 'No open scheme covers this company\'s area and type right now.') +
      (d.truncated ? '<p class="note">Showing the ' + esc(d.shown) + ' that close soonest of ' + esc(d.total) + '.</p>' : '') + '</div>';
  }
  function dutyResultHtml(r) {
    var t = r.totals || {}, f = Array.isArray(r.findings) ? r.findings : [];
    return '<div class="rc-result"><div class="grid rt-kpis"><div class="kpi"><b>' + esc(gbp(t.recoverable_gbp || 0)) + '</b><span>May be reclaimable (indicative)</span></div><div class="kpi"><b>' + esc(gbp(t.exposure_gbp || 0)) + '</b><span>Possible underpaid duty</span></div>' +
      '<div class="kpi"><b>' + esc(gbp(t.review_candidates_gbp || 0)) + '</b><span>To review</span></div><div class="kpi"><b>' + esc(r.lines_checked == null ? '' : r.lines_checked) + '</b><span>Lines checked</span></div></div>' +
      table([['Entry', function (x) { return x.entry_ref || x.row; }], ['Date', function (x) { return when(x.entry_date); }], ['Commodity code', function (x) { return x.commodity_code || ''; }], ['Origin', function (x) { return x.origin_country || ''; }],
        ['Direction', function (x) { return { reclaim: 'May be reclaimable', exposure: 'Possible underpaid', review: 'To review', advisory: 'Advice' }[x.direction] || ''; }], ['£', function (x) { return gbp(x.amount_gbp); }, 1], ['Confidence', function (x) { return x.confidence || ''; }],
        ['Evidence needed', function (x) { return x.evidence_required || ''; }]], f, 'Duty audit findings', 'No line-level findings.') +
      (r.findings_total > f.length ? '<p class="note">Showing ' + f.length + ' of ' + esc(r.findings_total) + ' findings.</p>' : '') + (r.disclaimer ? '<p class="note">' + esc(r.disclaimer) + '</p>' : '') +
      (r.saved && r.saved.id ? '<p class="note">Report saved.</p>' : r.save_error ? '<p class="note">' + esc(r.save_error) + '</p>' : '') + '</div>';
  }
  function dutyHtml(meta, saved, crn, importFinding) {
    var on = !!meta && (meta.enabled === 'full' || meta.mock === true), mine = (saved || []).filter(function (x) { return x.crn === crn; }), intents = (meta && meta.intents) || [], ask = (meta && meta.client_request) || [];
    return '<div class="card"><h3>Duty Recovery Audit</h3>' + (importFinding ? '<p>' + pill(importFinding.status) + ' ' + esc(importFinding.headline) + '</p>' : '') +
      '<p class="note">' + esc((meta && meta.note) || '') + ' ' + esc((meta && meta.data_handling) || '') + '</p>' +
      (ask.length ? '<details><summary>What to ask the client for</summary><ul>' + ask.map(function (a) { return '<li><b>' + esc(a.ask) + '</b>: ' + esc(a.why) + ' <span class="note">' + esc(a.where) + '</span></li>'; }).join('') + '</ul></details>' : '') +
      (on ? '' : '<div class="warn" role="status">The duty audit is not switched on for this desk yet, so a file cannot be run. You can still upload C79 certificates.</div>') +
      '<form data-rc-duty="1">' + field('rc-duty-file', 'Customs export (CDS import declarations, CSV)', 'Up to 4 MB. The file is audited and returned, not stored.', '<input id="rc-duty-file" type="file" accept=".csv,text/csv"' + (on ? '' : ' disabled') + '>') +
      field('rc-duty-intent', 'What happened to the goods', '', '<select id="rc-duty-intent"><option value="">Not sure</option>' + intents.map(function (i) { return '<option value="' + esc(i.key) + '">' + esc(i.label) + '</option>'; }).join('') + '</select>') +
      '<div class="rt-field"><label><input id="rc-duty-save" type="checkbox" checked> Save the report (not the file)</label></div><p><button type="submit" class="btn"' + (on ? '' : ' disabled') + '>Run the duty audit</button> <span class="note" role="status" data-rc-dutymsg></span></p></form>' +
      '<form data-rc-c79="1">' + field('rc-c79-file', 'C79 import VAT certificates (PDF, JPG or PNG)', 'Kept with your documents as evidence for the import VAT check. The duty audit itself reads only the customs export.', '<input id="rc-c79-file" type="file" accept=".pdf,.jpg,.jpeg,.png" multiple>') +
      '<p><button type="submit" class="btn g">Upload C79s</button> <span class="note" role="status" data-rc-c79msg></span></p></form><div data-rc-dutyresult></div>' +
      '<h4 class="rt-wh">Saved audits for this client</h4>' + table([['Saved', function (x) { return when(x.created_at); }], ['Lines checked', function (x) { return x.lines_checked == null ? '' : x.lines_checked; }, 1], ['May be reclaimable', function (x) { return gbp(x.recoverable_gbp || 0); }, 1],
        ['Possible underpaid', function (x) { return gbp(x.exposure_gbp || 0); }, 1], ['', function (x) { return '<button type="button" class="btn g" data-rc-dutyopen="' + esc(x.id) + '">Open</button>'; }, 0, 1]], mine, 'Saved duty audits', 'None saved for this client yet.') + '</div>';
  }

  function mount(el, o) {
    var D = window.ApDesk; if (!D) { el.innerHTML = '<div class="err" role="alert">Could not load this view. Please try again.</div>'; return; }
    var onSignedOut = o && o.onSignedOut, seq = 0, offset = 0, book = null, crn = null, calcMeta = null, client = null, draft = null, itemN = 0;
    var fail = function (r, what) { return D.failure(r, onSignedOut, 'Could not load ' + what + '.'); };
    var slot = function (k) { return el.querySelector('[data-rc-slot="' + k + '"]'); };
    function loadBook() {
      var my = ++seq; crn = null;
      if (book) { el.innerHTML = '<div class="room-tax room-recovery">' + D.mockBanner(book) + bookHtml(book, offset) + '</div>'; return; } // paging the list on screen: the book is already read
      el.innerHTML = '<p class="note">Loading…</p>';
      var pages = [];
      // Every page of the book, one after another (BOOK_PAGE clients a call, at most MAX_PAGES calls), then one merged view.
      (function next(off) {
        D.api('GET', 'recovery?limit=' + BOOK_PAGE + '&offset=' + off).then(function (r) {
          if (my !== seq) return; if (!r.ok) { var m = fail(r, 'the recovery check'); if (m) el.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', r.status === 502 ? 'The recovery check is not available yet.' : m); return; }
          pages.push(r.data); var tot = Number(r.data.total) || 0, got = off + (Number(r.data.count) || (r.data.clients || []).length);
          if (got < tot && (r.data.clients || []).length && pages.length < MAX_PAGES) { el.innerHTML = '<p class="note">Loading… ' + got + ' of ' + tot + ' clients checked.</p>'; return next(got); }
          book = mergeBook(pages);
          if (!book || book.clients.length !== book.total) { book = null; el.innerHTML = D.notice('err', 'The full client list could not be checked. Refresh the room to try again.'); return; }
          el.innerHTML = '<div class="room-tax room-recovery">' + D.mockBanner(book) + bookHtml(book, offset) + '</div>';
        }, function () { if (my === seq) el.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
      })(0);
    }
    function loadClient(c) {
      var my = ++seq; crn = c; client = null; draft = null;
      el.innerHTML = '<div class="room-tax room-recovery"><p><button type="button" class="btn g" data-rc-back="1">Back to all clients</button></p><div data-rc-slot="head"></div><div data-rc-slot="recovery"><p class="note">Loading the recovery check…</p></div>' +
        '<div data-rc-slot="rd"><p class="note">Loading R&amp;D…</p></div><div data-rc-slot="grants"><p class="note">Loading grants…</p></div><div data-rc-slot="duty"><p class="note">Loading the duty audit…</p></div></div>';
      var q = encodeURIComponent(c);
      D.api('GET', 'recovery/client?crn=' + q).then(function (r) {
        if (my !== seq) return; var s = slot('recovery');
        if (!r.ok) { var m = fail(r, 'the recovery check'); if (m) s.innerHTML = D.notice('err', m); return; }
        client = r.data; slot('head').innerHTML = D.mockBanner(r.data) + '<div class="card"><h2>' + esc(r.data.name || c) + ' <span class="note">' + esc(c) + '</span></h2></div>'; s.innerHTML = recoveryHtml(r.data);
        loadDuty(my);
      }, function () { if (my === seq) slot('recovery').innerHTML = D.notice('err', 'Network problem. Please try again.'); });
      D.api('GET', 'claims/prep?crn=' + q + '&kind=rd').then(function (r) {
        if (my !== seq) return; if (!r.ok) { var m = fail(r, 'R&D claim preparation'); if (m) slot('rd').innerHTML = '<div class="card"><h3>R&amp;D claim preparation</h3>' + D.notice('err', r.status === 502 ? 'R&D claim preparation is not available yet.' : m) + '</div>'; return; }
        draft = r.data.draft || null; slot('rd').innerHTML = rdHtml(r.data);
      }, function () { if (my === seq) slot('rd').innerHTML = D.notice('err', 'Network problem.'); });
      D.api('GET', 'claims/grants?crn=' + q).then(function (r) {
        if (my !== seq) return; if (!r.ok) { var m = fail(r, 'the grants shortlist'); if (m) slot('grants').innerHTML = '<div class="card"><h3>Grants shortlist</h3>' + D.notice('err', r.status === 502 ? 'The grants shortlist is not available yet.' : m) + '</div>'; return; }
        slot('grants').innerHTML = grantsHtml(r.data);
      }, function () { if (my === seq) slot('grants').innerHTML = D.notice('err', 'Network problem.'); });
    }
    function loadDuty(my, keep) { // keep: a result to show again after the saved list is redrawn
      Promise.all([D.api('GET', 'dutyaudit'), D.api('GET', 'dutyaudit/saved?limit=100')]).then(function (rs) {
        if (my !== seq) return; var imp = client && (client.findings || []).filter(function (f) { return f.key === 'import_duty'; })[0];
        if (!rs[0].ok) { slot('duty').innerHTML = '<div class="card"><h3>Duty Recovery Audit</h3>' + D.notice('err', fail(rs[0], 'the duty audit') || '') + '</div>'; return; }
        slot('duty').innerHTML = dutyHtml(rs[0].data, rs[1].ok ? rs[1].data.audits : [], crn, imp); if (keep) { var kb = el.querySelector('[data-rc-dutyresult]'); if (kb) kb.innerHTML = keep; }
      }, function () { if (my === seq) slot('duty').innerHTML = D.notice('err', 'Network problem.'); });
    }
    function showCalc(kind) {
      var box = el.querySelector('#rc-calc'); if (!box) return;
      var draw = function () { box.innerHTML = calcForm(kind, calcMeta); if (kind === 'prereg') { itemN = 0; addItem(); } var f = box.querySelector('input,select'); if (f && f.focus) f.focus(); };
      if (calcMeta) return draw();
      box.innerHTML = '<p class="note">Loading…</p>';
      D.api('GET', 'recovery/calculators').then(function (r) { if (r.ok) { calcMeta = r.data; draw(); } else box.innerHTML = D.notice('err', fail(r, 'the calculator') || ''); }, function () { box.innerHTML = D.notice('err', 'Network problem.'); });
    }
    function addItem() { var w = el.querySelector('#rc-items'); if (!w || itemN >= 200) return; w.insertAdjacentHTML('beforeend', itemRow(itemN)); itemN += 1; }
    function raw(path, file, headers) {
      return fetch('/api/' + path, { method: 'POST', credentials: 'same-origin', headers: headers, body: file }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d || {} }; }); });
    }
    el.onclick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return;
      if (t.hasAttribute('data-rc-crn')) loadClient(t.getAttribute('data-rc-crn'));
      else if (t.hasAttribute('data-rc-back')) { book = null; loadBook(); } // read again: a duty audit run on the client page can change its findings
      else if (t.hasAttribute('data-rc-page')) { offset = Math.max(0, offset + Number(t.getAttribute('data-rc-page')) * PAGE); loadBook(); }
      else if (t.hasAttribute('data-rc-calc')) showCalc(t.getAttribute('data-rc-calc'));
      else if (t.hasAttribute('data-rc-additem')) addItem();
      else if (t.hasAttribute('data-rc-savepack')) {
        var msg = el.querySelector('[data-rc-packmsg]'); if (!draft) { if (msg) msg.textContent = 'No draft to save.'; return; }
        t.disabled = true; if (msg) msg.textContent = 'Saving…';
        D.api('POST', 'claims/pack', { crn: crn, kind: 'rd', body: draft }).then(function (r) { if (r.ok) loadClient(crn); else { t.disabled = false; if (msg) msg.textContent = (r.data && r.data.error) || 'Could not save the pack.'; } }, function () { t.disabled = false; if (msg) msg.textContent = 'Network problem.'; });
      } else if (t.hasAttribute('data-rc-dutyopen')) {
        var box = el.querySelector('[data-rc-dutyresult]'); box.innerHTML = '<p class="note">Loading…</p>';
        D.api('GET', 'dutyaudit/saved/item?id=' + encodeURIComponent(t.getAttribute('data-rc-dutyopen'))).then(function (r) { box.innerHTML = r.ok ? dutyResultHtml(r.data) : D.notice('err', fail(r, 'that audit') || ''); }, function () { box.innerHTML = D.notice('err', 'Network problem.'); });
      }
    };
    el.onsubmit = function (e) {
      var f = e.target; e.preventDefault();
      if (f.hasAttribute('data-rc-form')) {
        var kind = f.getAttribute('data-rc-form'), out = f.parentNode.querySelector('[data-rc-result]'), body = readCalc(f, kind);
        out.innerHTML = '<p class="note">Working it out…</p>';
        D.api('POST', 'recovery/calc', body).then(function (r) { out.innerHTML = r.ok ? calcResultHtml(r.data) : D.notice('err', fail(r, 'the calculator') || ''); }, function () { out.innerHTML = D.notice('err', 'Network problem.'); });
      } else if (f.hasAttribute('data-rc-rd')) {
        var g = function (id) { return f.querySelector('#rc-rd-' + id).value; }, nm = function (id) { var x = String(g(id)).replace(/[£,\s]/g, ''); return x === '' ? undefined : Number(x); };
        var loss = g('loss') === 'yes', b = { period_start: g('start'), period_end: g('end'), rd_spend: nm('spend'), total_costs: nm('total'), is_loss_making: loss };
        if (!loss) b.profit_chargeable = nm('profit') == null ? 0 : nm('profit'); if (nm('paye') != null) b.paye_nic_liability = nm('paye');
        var res = el.querySelector('[data-rc-rdresult]'); res.innerHTML = '<p class="note">Working it out…</p>';
        D.api('POST', 'claims/estimate', b).then(function (r) { res.innerHTML = r.ok ? rdResultHtml(r.data) : D.notice('err', fail(r, 'the estimate') || ''); }, function () { res.innerHTML = D.notice('err', 'Network problem.'); });
      } else if (f.hasAttribute('data-rc-duty')) {
        var file = f.querySelector('#rc-duty-file').files[0], m = f.querySelector('[data-rc-dutymsg]'), box = el.querySelector('[data-rc-dutyresult]');
        if (!file) { m.textContent = 'Choose the customs export first.'; return; }
        m.textContent = 'Running…';
        raw('dutyaudit/run', file, { 'Content-Type': 'text/csv', 'x-ap-duty-client': encodeURIComponent((client && client.name) || crn), 'x-ap-duty-crn': encodeURIComponent(crn), 'x-ap-duty-file': encodeURIComponent(file.name),
          'x-ap-duty-intent': encodeURIComponent(f.querySelector('#rc-duty-intent').value), 'x-ap-duty-save': f.querySelector('#rc-duty-save').checked ? '1' : '0' }).then(function (r) {
          if (r.status === 401 && onSignedOut) return onSignedOut();
          m.textContent = r.ok ? 'Done.' : ''; box.innerHTML = r.ok ? dutyResultHtml(r.data) : D.notice('err', (r.data && r.data.error) || 'The duty audit could not be run.');
          if (r.ok && r.data.saved) loadDuty(seq, box.innerHTML);
        }, function () { m.textContent = 'Network problem.'; });
      } else if (f.hasAttribute('data-rc-c79')) {
        var files = [].slice.call(f.querySelector('#rc-c79-file').files), mm = f.querySelector('[data-rc-c79msg]'), done = 0, bad = 0;
        if (!files.length) { mm.textContent = 'Choose one or more C79 files.'; return; }
        mm.textContent = 'Uploading…';
        files.reduce(function (p, x) { return p.then(function () { return raw('upload?kind=other&name=' + encodeURIComponent('C79-' + crn + '-' + x.name), x, { 'Content-Type': x.type || 'application/octet-stream' }).then(function (r) { if (r.ok) done += 1; else bad += 1; }, function () { bad += 1; }); }); }, Promise.resolve())
          .then(function () { mm.textContent = done + ' uploaded' + (bad ? ', ' + bad + ' refused (PDF, JPG or PNG, up to 10 MB each)' : '') + '.'; });
      }
    };
    loadBook();
  }
  function register(root) {
    if (root.ApDesk && root.ApDesk.ROOMS) root.ApDesk.ROOMS.recovery = 'ApRoomRecovery';
    if (root.RoomsRegistry && Array.isArray(root.RoomsRegistry.ROOMS) && !root.RoomsRegistry.ROOMS.some(function (r) { return r.id === 'recovery'; })) {
      root.RoomsRegistry.ROOMS.push({ id: 'recovery', tab: 'recovery', group: 'desk', title: 'Recovery check', kind: 'data', purpose: 'Corporation tax, capital allowances, VAT and import duty checks across your clients\' filed accounts, with R&D and grants for each client. Figures are indicative.' });
    }
  }
  return { mergeBook: mergeBook, bookHtml: bookHtml, findingHtml: findingHtml, recoveryHtml: recoveryHtml, calcForm: calcForm, calcResultHtml: calcResultHtml, rdHtml: rdHtml, grantsHtml: grantsHtml, dutyHtml: dutyHtml, dutyResultHtml: dutyResultHtml, readCalc: readCalc, mount: mount, register: register, STATUS: STATUS, INDICATIVE: INDICATIVE };
});
