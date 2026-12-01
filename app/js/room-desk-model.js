// Practice desk rooms: the pure part (no DOM, no network). Form checks, request bodies and plain wording for the expenses, valuation, importers,
// agents, trading, payroll-request and filing-request rooms. The checks mirror the API's own rules (api/src/lib/validate.js, filings.js) so a mistake is
// caught before it is sent; the server still checks everything again. Tested by api/tests/room-desk.test.js.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomDeskModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var FALLBACK_CATEGORIES = ['Travel', 'Mileage', 'Meals', 'Accommodation', 'Office', 'Software', 'Equipment', 'Phone and internet', 'Professional fees', 'Other'];

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function str(v) { return typeof v === 'string' ? v.trim() : ''; }
  function isNum(n) { return n !== null && n !== undefined && n !== '' && !isNaN(Number(n)); }
  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // Whole pounds, for modelled figures.
  function gbp(n) { if (!isNum(n)) return ''; var v = Math.round(Number(n)), neg = v < 0; v = Math.abs(v); return (neg ? '-' : '') + '£' + group(v); }
  // Pounds and pence, for money a person typed in. Pence are shown only when there are some.
  function gbp2(n) {
    if (!isNum(n)) return '';
    var p = Math.round(Math.abs(Number(n)) * 100), w = Math.floor(p / 100), c = p % 100;
    return (Number(n) < 0 ? '-' : '') + '£' + group(w) + (c ? '.' + (c < 10 ? '0' : '') + c : '');
  }
  function realDate(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return false; var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; }
  function dmy(s) { var t = String(s || ''), d = /^\d{4}-\d{2}-\d{2}/.test(t) ? new Date(t.slice(0, 10) + 'T00:00:00Z') : (t ? new Date(t) : null); return d && !isNaN(d) && d.getUTCFullYear() > 2000 ? d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : ''; }
  function ukToday(now) { var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now || new Date()); return p; }
  function yearsBack(iso, n) { var y = +iso.slice(0, 4), m = +iso.slice(5, 7), d = +iso.slice(8, 10), last = new Date(Date.UTC(y - n, m, 0)).getUTCDate(); return (y - n) + '-' + (m < 10 ? '0' : '') + m + '-' + (Math.min(d, last) < 10 ? '0' : '') + Math.min(d, last); }
  function words(code) { var s = String(code || '').replace(/[_-]+/g, ' ').trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // Pounds typed by a person to a string of pounds and pence ("12.5" -> "12.50"). Same limits as the API: more than 0, at most 100,000, two decimal places at most.
  function amount(raw) {
    var s = String(raw == null ? '' : raw).replace(/[£,\s]/g, '');
    var m = /^(\d+)(?:\.(\d+))?$/.exec(s);
    if (!m) return { error: /^-/.test(s) ? 'The amount must be more than zero.' : 'Enter the amount as a number, for example 12.50.' };
    var ip = m[1].replace(/^0+/, ''), fp = (m[2] || '').replace(/0+$/, '');
    if (fp.length > 2) return { error: 'Use pounds and pence: at most two decimal places.' };
    if (ip.length > 6) return { error: 'The amount cannot be more than £100,000.' };
    var p = Number(ip || '0') * 100 + Number(fp.padEnd ? fp.padEnd(2, '0') : (fp + '00').slice(0, 2));
    if (p < 1) return { error: 'The amount must be more than zero.' };
    if (p > 10000000) return { error: 'The amount cannot be more than £100,000.' };
    return { pence: p, text: Math.floor(p / 100) + '.' + (p % 100 < 10 ? '0' : '') + (p % 100) };
  }

  // ---- expenses ------------------------------------------------------------------------------------------------------------------------------
  // form: { spent_on, merchant, category, amount_gbp, note }. Returns { body } or { field, error }.
  function checkExpense(f, categories, today) {
    f = f || {}; today = today || ukToday();
    var bad = function (field, error) { return { field: field, error: error }; };
    var spent = str(f.spent_on);
    if (!realDate(spent)) return bad('spent_on', 'Enter the date you spent the money.');
    if (spent > today) return bad('spent_on', 'The date cannot be in the future.');
    if (spent < yearsBack(today, 2)) return bad('spent_on', 'Claims older than two years cannot be added.');
    var merchant = str(f.merchant);
    if (!merchant) return bad('merchant', 'Enter who you paid.');
    if (merchant.length > 120) return bad('merchant', 'Who you paid must be 120 characters or fewer.');
    var cats = categories && categories.length ? categories : FALLBACK_CATEGORIES;
    if (cats.indexOf(f.category) === -1) return bad('category', 'Choose a category from the list.');
    var a = amount(f.amount_gbp); if (a.error) return bad('amount_gbp', a.error);
    var note = str(f.note);
    if (note.length > 500) return bad('note', 'The note must be 500 characters or fewer.');
    return { body: { spent_on: spent, merchant: merchant, category: f.category, amount_gbp: a.text, note: note } };
  }
  function expenseSummary(d) {
    d = d || {};
    return [['Claims held', d.total, function (n) { return String(Number(n)); }], ['Total claimed', d.sum_gbp, gbp2], ['This month', d.this_month_gbp, gbp2]];
  }
  function removeCopy(c) { return 'Remove the ' + gbp2(c && c.amount_gbp) + ' claim for ' + String((c && c.merchant) || 'this merchant') + ' on ' + (dmy(c && c.spent_on) || 'that date') + '? This cannot be undone.'; }

  // ---- valuation -----------------------------------------------------------------------------------------------------------------------------
  // The API accepts a Companies House number of 8 digits, or two letters then 6 digits. A short numeric number is padded with zeros, as the API does.
  function normCrn(v) {
    var u = String(v == null ? '' : v).replace(/[^0-9A-Za-z]/g, '').toUpperCase(), m;
    if (/^\d+$/.test(u)) { var t = u.replace(/^0+/, ''); return t && t.length <= 8 ? ('00000000' + t).slice(-8) : u; }
    m = /^([A-Z]{2})(\d+)$/.exec(u);
    if (m) { var t2 = m[2].replace(/^0+/, ''); return t2 && t2.length <= 6 ? m[1] + ('000000' + t2).slice(-6) : u; }
    return u;
  }
  function checkCrn(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { error: 'Enter a Companies House number.' };
    if (!/^[A-Za-z0-9 ]{1,40}$/.test(s)) return { error: 'Use letters and numbers only. Spaces are fine.' };
    var n = normCrn(s);
    if (!/^([0-9]{8}|[A-Z]{2}[0-9]{6})$/.test(n)) return { error: 'A Companies House number is 8 digits, or 2 letters then 6 digits.' };
    return { crn: n };
  }
  var CONFIDENCE = { high: 'High', medium: 'Medium', low: 'Low' };
  function confidenceLabel(c) { return CONFIDENCE[c] || (c ? words(c) : 'Not stated'); }
  function rangeText(f) { return f && isNum(f.value_low) && isNum(f.value_high) ? gbp(f.value_low) + ' to ' + gbp(f.value_high) : ''; }
  var VALUATION_CAVEAT = 'This is a modelled range from filed accounts and Companies House data. It is an estimate, not an offer and not a valuation opinion. The range reflects valuation multiples, not how firm the underlying fee figure is.';

  // ---- importers -----------------------------------------------------------------------------------------------------------------------------
  var URGENCY = { immediate: 'Act now', near: 'Soon', watch: 'Keep watching' };
  function urgencyLabel(u) { return URGENCY[u] || (u ? words(u) : 'Not rated'); }
  // The suggested duty actions come from the data as short codes. These are plain-English names for the codes we know; an unknown code is shown as readable words, never hidden.
  var PLAYS = {
    'origin-preference': 'Check whether preferential origin was claimed where it could be',
    'classification-review': 'Review the commodity codes used',
    'returned-goods-or-IPR': 'Look at returned goods relief and inward processing',
    'duty-deferment-guarantee': 'Review the duty deferment guarantee',
    'new-importer-compliance': 'Check the basics for a newer importer'
  };
  function playLabel(p) { return PLAYS[p] || words(p); }
  function importMonths(r) {
    var a = r && isNum(r.import_months_2025) ? Number(r.import_months_2025) : null, b = r && isNum(r.import_months_2026) ? Number(r.import_months_2026) : null, out = [];
    if (a !== null) out.push(plural(a, 'month', 'months') + ' with imports in 2025');
    if (b !== null) out.push(plural(b, 'month', 'months') + ' so far in 2026');
    return out;
  }
  // What to say when the list is empty. No clients at all is a different state from clients that do not import.
  function importersEmpty(d) {
    d = d || {};
    if (!isNum(d.clients) || Number(d.clients) === 0) return { title: 'Add your clients first', text: 'This list is built from your own client list. Once you have added clients by Companies House number, the ones that import goods appear here.' };
    return { title: 'None of your clients show import activity', text: 'None of the ' + group(Number(d.clients)) + ' clients on your list matched HMRC published trade data. This is a match on company number, so a client that imports under a different entity may not show.' };
  }

  // ---- agents --------------------------------------------------------------------------------------------------------------------------------
  var DRAFTS_EMPTY = 'No drafts yet. The practice agents have not produced any. Drafts appear here once the agent runner has run, and nothing is sent from a draft.';
  var ACTIVITY_EMPTY = 'No agent runs recorded today. The agent runner has not run yet, so there is nothing to show.';

  // ---- trading places and procurement --------------------------------------------------------------------------------------------------------
  function tradingState(d) {
    d = d || {};
    if (d.open === true) return { open: true, title: 'Trading places is open', text: d.basis || '' };
    return { open: false, title: 'Trading places has not opened', text: 'It opens once the data protection assessment and participant consent are in place. Nothing is booked or charged from this screen.' };
  }
  function procurementEmpty(d) { return d && d.total > 0 ? '' : 'No purchase requests recorded yet.'; }

  // ---- payroll switch request ------------------------------------------------------------------------------------------------------------------
  var FREQS = [['1', 'Monthly'], ['2.17', 'Fortnightly'], ['4.33', 'Weekly']];
  function nextMonths(today, n) { var y = +today.slice(0, 4), m = +today.slice(5, 7), out = []; for (var i = 0; i < n; i++) { var k = m - 1 + i; out.push((y + Math.floor(k / 12)) + '-' + (k % 12 + 1 < 10 ? '0' : '') + (k % 12 + 1)); } return out; }
  // form: { staff, freq, current_provider, start_month, note }
  function checkPayroll(f, today) {
    f = f || {}; today = today || ukToday();
    var bad = function (field, error) { return { field: field, error: error }; };
    var s = String(f.staff == null ? '' : f.staff).trim();
    if (!/^\d{1,6}$/.test(s) || Number(s) < 1 || Number(s) > 100000) return bad('staff', 'Enter how many people you pay, from 1 to 100,000.');
    if (FREQS.every(function (x) { return x[0] !== String(f.freq); })) return bad('freq', 'Choose monthly, fortnightly or weekly pay.');
    var prov = str(f.current_provider); if (prov.length > 80) return bad('current_provider', 'Current provider must be 80 characters or fewer.');
    var note = str(f.note); if (note.length > 500) return bad('note', 'The note must be 500 characters or fewer.');
    var body = { staff: Number(s), freq: Number(f.freq), current_provider: prov, note: note }, sm = str(f.start_month);
    if (sm) {
      var m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(sm); if (!m) return bad('start_month', 'Enter the start month as YYYY-MM.');
      var idx = function (y, mo) { return y * 12 + mo; }, now = idx(+today.slice(0, 4), +today.slice(5, 7)), at = idx(+m[1], +m[2]);
      if (at < now) return bad('start_month', 'The start month cannot be in the past.');
      if (at > now + 24) return bad('start_month', 'The start month must be within the next 24 months.');
      body.start_month = sm;
    }
    return { body: body };
  }
  var PAYROLL_CONFIRM = 'This sends a request to your adviser. Nothing is switched, filed or charged. A new request replaces any open one.';
  function payrollDone(r) {
    r = r || {};
    var f = FREQS.filter(function (x) { return Number(x[0]) === Number(r.freq); })[0];
    var bits = [];
    if (r.staff != null) bits.push(plural(Number(r.staff), 'person', 'people'));
    if (f) bits.push(f[1].toLowerCase() + ' pay');
    if (r.current_provider) bits.push('currently with ' + r.current_provider);
    if (r.start_month) bits.push('from ' + r.start_month);
    return 'Request recorded' + (bits.length ? ': ' + bits.join(', ') : '') + '. Your adviser will be in touch. Nothing has been switched or charged.';
  }

  // ---- filing draft request ----------------------------------------------------------------------------------------------------------------------
  var FILING_KINDS = [['confirmation_statement', 'Confirmation statement'], ['accounts', 'Annual accounts'], ['formation', 'New company formation']];
  var BASES = [['frs105', 'Micro-entity (FRS 105)'], ['frs102_1a', 'Small company (FRS 102 section 1A)']];
  function kindLabel(k) { var f = FILING_KINDS.filter(function (x) { return x[0] === k; })[0]; return f ? f[1] : words(k); }
  // form: { kind, company_name, ch_number, confirmation_date, period_end, basis }
  function checkFiling(f) {
    f = f || {};
    var bad = function (field, error) { return { field: field, error: error }; }, kind = f.kind;
    if (FILING_KINDS.every(function (x) { return x[0] !== kind; })) return bad('kind', 'Choose what you need a draft of.');
    if (kind === 'formation') {
      var name = str(f.company_name);
      if (name.length < 2 || name.length > 160) return bad('company_name', 'Enter the proposed company name (2 to 160 characters).');
      return { body: { kind: kind, company_name: name } };
    }
    var ch = str(f.ch_number).replace(/\s+/g, '');
    if (!/^[A-Za-z0-9]{8}$/.test(ch)) return bad('ch_number', 'Enter the 8-character Companies House number.');
    var body = { kind: kind, ch_number: ch.toUpperCase() };
    if (kind === 'confirmation_statement') {
      var cd = str(f.confirmation_date);
      if (cd) { if (!realDate(cd)) return bad('confirmation_date', 'Enter a real date.'); body.confirmation_date = cd; }
    } else {
      var pe = str(f.period_end);
      if (!realDate(pe)) return bad('period_end', 'Enter the accounting period end.');
      body.period_end = pe;
      body.basis = BASES.some(function (b) { return b[0] === f.basis; }) ? f.basis : 'frs105';
    }
    return { body: body };
  }
  var FILING_CONFIRM = 'This asks our team to prepare a draft. Nothing is filed with Companies House and nothing is charged. Our team reviews and approves it first.';
  // The fee line is shown only when the API returned a fee; accounts carry none, and none is invented here.
  function filingDone(d) {
    var r = d && d.request || {}, out = { title: 'Draft requested', lines: [] };
    out.lines.push((r.label || kindLabel(r.kind)) + (r.company_name ? ' for ' + r.company_name : r.ch_number ? ' for ' + r.ch_number : '') + '.');
    out.lines.push('Status: ' + (r.status === 'draft_pending_approval' ? 'waiting for our team to review it' : words(r.status)) + '.');
    if (r.ref || r.id) out.lines.push('Reference ' + (r.id || r.ref) + '.');
    if (isNum(r.fee_gbp)) out.lines.push('The Companies House fee for this filing is ' + gbp2(r.fee_gbp) + '. You are not charged it now.');
    out.lines.push(r.note || 'Draft only. Nothing is filed until our team has reviewed and approved it.');
    return out;
  }

  return {
    FALLBACK_CATEGORIES: FALLBACK_CATEGORIES, FREQS: FREQS, FILING_KINDS: FILING_KINDS, BASES: BASES, PLAYS: PLAYS,
    DRAFTS_EMPTY: DRAFTS_EMPTY, ACTIVITY_EMPTY: ACTIVITY_EMPTY, PAYROLL_CONFIRM: PAYROLL_CONFIRM, FILING_CONFIRM: FILING_CONFIRM, VALUATION_CAVEAT: VALUATION_CAVEAT,
    esc: esc, gbp: gbp, gbp2: gbp2, dmy: dmy, ukToday: ukToday, words: words, realDate: realDate, amount: amount,
    checkExpense: checkExpense, expenseSummary: expenseSummary, removeCopy: removeCopy,
    normCrn: normCrn, checkCrn: checkCrn, confidenceLabel: confidenceLabel, rangeText: rangeText,
    urgencyLabel: urgencyLabel, playLabel: playLabel, importMonths: importMonths, importersEmpty: importersEmpty,
    tradingState: tradingState, procurementEmpty: procurementEmpty,
    nextMonths: nextMonths, checkPayroll: checkPayroll, payrollDone: payrollDone,
    kindLabel: kindLabel, checkFiling: checkFiling, filingDone: filingDone
  };
});
