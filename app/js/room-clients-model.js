// Clients room: pure model (no DOM, no network). Used by js/room-clients.js in the browser and by api/tests/room-clients.test.js.
// Holds the company number rules, the paste/CSV parser, the chunked import and the wording for the results.
// The API (POST /api/clients/add) checks every number again; nothing here is the only line of defence.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomClientsModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // No limit on how many clients a practice holds (20261124160100). A list of any length is sent in batches of CHUNK, one after the other, with progress.
  var CHUNK = 200;  // most numbers one POST /api/clients/add accepts (a per-request guard, not a limit on the book)
  var PAGE = 50;    // rows per page in the list (the API allows up to 200)
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var CRN_RE = /^(?:[0-9]{8}|[A-Z]{2}[0-9]{6})$/;
  // The same shape inside a longer line, for a plain list with no commas (several numbers on one line, or "SC 123456").
  var CRN_IN_LINE = /(?:^|[^A-Za-z0-9])((?:[A-Za-z]{2}\s?[0-9]{6}|[0-9]{8}))(?![A-Za-z0-9])/g;

  var TEXT = {
    limit: 'You have added a lot in a short time. Please wait a little and try again.',
    network: 'Network problem. Please try again.',
    failed: 'Could not add these clients. Please try again.',
    signedOut: 'You have been signed out. Please sign in again.',
    empty: 'Add your client list to see it here. Add companies one at a time, or paste or upload a list of company numbers. Companies House and HMRC deadlines for your clients appear the same day.'
  };

  // A company number as typed: spaces and other separators removed, upper case. Not padded: the shape is checked as written.
  function normaliseCrn(v) { return String(v == null ? '' : v).replace(/[^0-9A-Za-z]/g, '').toUpperCase(); }
  function isCrn(v) { return CRN_RE.test(String(v == null ? '' : v)); }

  // One number typed into the single box. { ok, crn } or { ok: false, error }.
  function validateOne(text) {
    var raw = String(text == null ? '' : text).trim();
    if (!raw) return { ok: false, error: 'Enter a company number.' };
    if (/[^0-9A-Za-z\s]/.test(raw)) return { ok: false, error: 'Use letters and numbers only. A company number is 8 characters, for example 12345678 or SC123456.' };
    var n = normaliseCrn(raw);
    if (n.length !== 8) return { ok: false, error: 'A company number has 8 characters, for example 12345678 or SC123456.' };
    if (!CRN_RE.test(n)) return { ok: false, error: 'A company number is 8 digits, or 2 letters then 6 digits, for example 12345678 or SC123456.' };
    return { ok: true, crn: n };
  }

  function cellValue(c) { return String(c).replace(/^\s*["']|["']\s*$/g, '').trim(); }
  var SEP = /[,;\t|]/;
  // Excel drops leading zeros, so 01234567 arrives as 1234567. An all-digit value of 6 or 7 digits is padded to 8, the same way the API does.
  // Only used for the chosen number column or a one-per-line list. Never for a letter-prefixed number (SC12345 stays invalid) and never for another column.
  function padded(v) { var n = normaliseCrn(v); return /^[0-9]{6,7}$/.test(n) && n === String(v).replace(/\s/g, '') ? '00000000'.slice(n.length) + n : ''; }
  // One cell as a number: { crn, padded } or null. allowPad is true only for the chosen number column.
  function asCrn(cell, allowPad) {
    var v = cellValue(cell), n = normaliseCrn(v);
    if (CRN_RE.test(n)) return { crn: n, padded: false };
    if (allowPad) { var p = padded(v); if (p) return { crn: p, padded: true }; }
    return null;
  }
  // Which column holds the company numbers: the one with most exact numbers; failing that, a header that says so; failing that, the first column.
  function numberColumn(rows, header) {
    var counts = [], best = -1, bestN = 0, i;
    rows.forEach(function (cells) { cells.forEach(function (c, k) { if (asCrn(c, false)) counts[k] = (counts[k] || 0) + 1; }); });
    for (i = 0; i < counts.length; i++) if (counts[i] > bestN) { best = i; bestN = counts[i]; }
    if (best >= 0) return best;
    if (header) for (i = 0; i < header.length; i++) if (/company\s*(no|num)|^\s*crn\b|registration\s*(no|num)|reg(istered)?\s*(no|num)/i.test(header[i])) return i;
    return 0;
  }
  // A plain line (no separators) is a list: one value alone on its line may be padded; several values on a line never are.
  function listLine(line) {
    var out = [], one = padded(line), m, n;
    if (one && !isCrn(normaliseCrn(line))) return [{ crn: one, padded: true }];
    CRN_IN_LINE.lastIndex = 0;
    while ((m = CRN_IN_LINE.exec(line))) { n = normaliseCrn(m[1]); if (CRN_RE.test(n)) out.push({ crn: n, padded: false }); }
    return out;
  }

  // Paste or CSV text -> { crns (unique, upper case, in order), invalid (up to 20 samples), invalidCount, duplicates, padded, lines }.
  // Blank lines are skipped. A first line with no digits at all is taken as a header and skipped. Any other line with no number is invalid.
  // padded counts the numbers that had lost their leading zeros and were fixed.
  function parseCrns(text) {
    var lines = String(text == null ? '' : text).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/), seen = {}, crns = [], invalid = [], invalidCount = 0, duplicates = 0, fixed = 0, counted = 0, first = true, header = null, items = [];
    lines.forEach(function (raw) {
      var line = raw.trim(); if (!line) return;
      var wasFirst = first; first = false;
      if (wasFirst && !/[0-9]/.test(line)) { header = line.split(SEP); return; } // header row such as "Company number,Name"
      items.push({ line: line, cells: SEP.test(line) ? line.split(SEP) : null });
    });
    var col = numberColumn(items.filter(function (x) { return x.cells; }).map(function (x) { return x.cells; }), header);
    items.forEach(function (it) {
      counted++;
      var found = [], i, hit;
      if (it.cells) {
        hit = it.cells.length > col ? asCrn(it.cells[col], true) : null;
        for (i = 0; !hit && i < it.cells.length; i++) hit = asCrn(it.cells[i], false);
        if (hit) found.push(hit);
      } else found = listLine(it.line);
      if (!found.length) { invalidCount++; if (invalid.length < 20) invalid.push(it.line.length > 40 ? it.line.slice(0, 40) + '\u2026' : it.line); return; }
      found.forEach(function (f) { if (seen[f.crn]) duplicates++; else { seen[f.crn] = true; crns.push(f.crn); if (f.padded) fixed++; } });
    });
    return { crns: crns, invalid: invalid, invalidCount: invalidCount, duplicates: duplicates, padded: fixed, lines: counted };
  }

  function chunk(list, size) {
    var n = size > 0 ? size : CHUNK, out = [], i;
    for (i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
    return out;
  }

  // Sends the numbers in chunks of 200, one after the other.
  // post(chunk) returns a promise of { ok, status, data } (the shape js/portal.js and js/room-clients.js use). onProgress({ sent, of, chunk, chunks }) is called before each chunk.
  // Stops at the first chunk that fails and says why. The counts are of what the API confirmed.
  function runImport(crns, post, onProgress) {
    var parts = chunk(crns, CHUNK), r = { added: 0, already: 0, notFound: 0, rejected: 0, sent: 0, total: null, stopped: '', message: '' };
    function step(i) {
      if (i >= parts.length) return Promise.resolve(r);
      if (onProgress) onProgress({ sent: r.sent, of: crns.length, chunk: i + 1, chunks: parts.length });
      return Promise.resolve(post(parts[i])).then(function (x) {
        x = x || {}; var d = x.data || {};
        if (x.status === 401) { r.stopped = 'signedout'; r.message = TEXT.signedOut; return r; }
        if (x.status === 403) { r.stopped = 'forbidden'; r.message = 'This part of the portal is for practice staff.'; return r; }
        if (x.status === 429) { r.stopped = 'limit'; r.message = TEXT.limit; return r; }
        if (!x.ok) {
          r.stopped = 'error'; r.message = d.error && x.status === 400 ? String(d.error) : TEXT.failed; return r;
        }
        r.added += num(d.added); r.already += num(d.already); r.notFound += num(d.not_found_count); r.rejected += num(d.rejected_count);
        r.sent += parts[i].length; if (Number.isInteger(d.total)) r.total = d.total;
        return step(i + 1);
      }, function () { r.stopped = 'network'; r.message = TEXT.network; return r; });
    }
    return step(0);
  }
  function num(n) { return Number.isInteger(n) && n > 0 ? n : 0; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // The result of an import as short plain sentences. parsed: the parseCrns result. result: runImport's result.
  function importSummary(parsed, result) {
    var lines = [], invalid = (parsed ? parsed.invalidCount : 0) + result.rejected;
    lines.push('Added ' + plural(result.added, 'client', 'clients') + '.');
    lines.push(plural(result.already, 'company was', 'companies were') + ' already in your list.');
    lines.push(plural(invalid, 'line was', 'lines were') + ' not a valid company number.');
    if (result.notFound) lines.push(plural(result.notFound, 'number was', 'numbers were') + ' not found at Companies House.');
    if (parsed && parsed.padded) lines.push(plural(parsed.padded, 'number had', 'numbers had') + ' lost leading zeros and ' + (parsed.padded === 1 ? 'was' : 'were') + ' fixed.');
    if (parsed && parsed.duplicates) lines.push(plural(parsed.duplicates, 'repeat was', 'repeats were') + ' left out.');
    if (result.stopped) lines.push(result.message + (result.stopped !== 'signedout' && result.stopped !== 'forbidden' ? ' ' + plural(parsed ? parsed.crns.length - result.sent : 0, 'number was', 'numbers were') + ' not sent.' : ''));
    return lines;
  }

  function progressText(p) { return 'Adding clients: ' + p.sent + ' of ' + p.of + ' sent (batch ' + p.chunk + ' of ' + p.chunks + ').'; }

  // What the single add box says after POST /api/clients/add for one number.
  function addOneText(crn, d) {
    d = d || {};
    if (num(d.added)) return 'Added ' + crn + '.';
    if (num(d.already)) return crn + ' is already in your list.';
    if (num(d.not_found_count) || (d.not_found && d.not_found.length)) return crn + ' was not found at Companies House. Check the number and try again.';
    return crn + ' could not be added. Check the number and try again.';
  }

  // ---- list rows ----
  function ymd(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v == null ? '' : v)); return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? m[1] + '-' + m[2] + '-' + m[3] : null; }
  function formatDay(s) { var d = ymd(s); if (!d) return ''; var p = d.split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function londonToday(now) {
    try { var o = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now && now.getTime ? now : new Date()).forEach(function (p) { o[p.type] = p.value; }); return o.year + '-' + o.month + '-' + o.day; }
    catch (e) { return (now || new Date()).toISOString().slice(0, 10); }
  }
  function dayNo(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }

  // The next deadline on a client row: the earlier of accounts and confirmation statement, as { kind, due, dueText, days, text } or null.
  function nextDeadline(row, now) {
    row = row || {};
    var a = ymd(row.accounts_due), c = ymd(row.confirmation_due), pick = null;
    if (a && (!c || a <= c)) pick = { kind: 'Accounts', due: a }; else if (c) pick = { kind: 'Confirmation statement', due: c };
    if (!pick) return null;
    var days = dayNo(pick.due) - dayNo(londonToday(now));
    pick.dueText = formatDay(pick.due); pick.days = days;
    pick.text = pick.kind + ' ' + (days < 0 ? (pick.kind === 'Accounts' ? 'were due ' : 'was due ') : 'due ') + pick.dueText + (days < 0 ? ' (overdue)' : days === 0 ? ' (today)' : '');
    return pick;
  }
  // What to show in the deadline column for a client row.
  function deadlineCell(row, now) {
    var n = nextDeadline(row, now);
    if (n) return n.text;
    var s = String((row && row.status) || '').trim();
    if (s && s.toLowerCase() !== 'active') return 'No deadline held (company is ' + s.toLowerCase() + ')';
    return 'No deadline held yet';
  }
  function clientName(row) { var n = String((row && row.name) || '').trim(); return n || 'Name not held yet'; }

  function pageInfo(total, offset, count) {
    total = Number.isInteger(total) && total > 0 ? total : 0; offset = Number.isInteger(offset) && offset > 0 ? offset : 0; count = count > 0 ? count : 0;
    return { total: total, from: count ? offset + 1 : 0, to: offset + count, hasPrev: offset > 0, hasNext: offset + count < total };
  }

  // ---- Intelligence panel (GET /api/clients/intel?crn=). Pure: turns the reply into titled sections of plain sentences, each with its own "as of" line. A missing value is left out, never shown as zero or "no".
  function isNum(n) { return typeof n === 'number' && isFinite(n); }
  function words(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function intelSections(d) {
    d = d && typeof d === 'object' ? d : {};
    var as = d.generated_at || d.as_of, asOf = ymd(as) ? 'As of ' + formatDay(as) : '', co = d.company || {}, sc = d.sector || {}, h = d.health || {}, f = d.filings || {}, ch = d.charges || {}, fu = d.funding || {}, sg = d.signals || {};
    var out = [], put = function (id, title, items, extra) { if (items.length) out.push({ id: id, title: title, asOf: (extra && extra.asOf) || asOf, items: items, note: (extra && extra.note) || '' }); };
    var snap = [];
    if (f.status) snap.push('Status: ' + f.status + '.');
    if (ymd(co.incorporated)) snap.push('Incorporated ' + formatDay(co.incorporated) + (isNum(f.years_trading) ? ' (' + words(f.years_trading, 'year', 'years') + ' trading)' : '') + '.');
    if (sc.sector) snap.push('Sector: ' + sc.sector + (sc.vertical_key ? ' (group ' + sc.vertical_key + ')' : '') + '.');
    if (sc.stability) snap.push('Stage: ' + sc.stability + '.');
    if (co.sic_codes && co.sic_codes.length) snap.push('SIC code' + (co.sic_codes.length === 1 ? '' : 's') + ': ' + co.sic_codes.join(', ') + '.');
    put('sector', 'Sector and profile', snap);
    var hl = [];
    if (h.band) hl.push('Health band: ' + h.band + (isNum(h.score) ? ' (score ' + h.score + ' of 100)' : '') + '.');
    if (h.rd_eligible) hl.push('R&D tax credit fit: ' + h.rd_eligible + '.');
    if (isNum(h.lender_match_probability)) hl.push('Lender match: ' + h.lender_match_probability + '%.');
    put('health', 'Health', hl);
    var fl = [];
    if (f.accounts_category) fl.push('Accounts type: ' + f.accounts_category + '.');
    if (ymd(f.accounts_next_due)) fl.push('Next accounts due ' + formatDay(f.accounts_next_due) + '.');
    if (ymd(f.confirmation_statement_next_due)) fl.push('Next confirmation statement due ' + formatDay(f.confirmation_statement_next_due) + '.');
    if (f.accounts_overdue === true) fl.push('Accounts are overdue on the register snapshot.');
    put('filings', 'Filings', fl, { note: f.basis || '' });
    var cl = [];
    if (isNum(ch.total)) cl.push(words(ch.total, 'charge', 'charges') + ' registered' + (isNum(ch.outstanding) ? ', ' + ch.outstanding + ' outstanding' : '') + '.');
    put('charges', 'Charges', cl);
    var fn = [];
    if (fu.grant_eligible === true) fn.push('Likely to qualify for grant funding.');
    (fu.schemes || []).forEach(function (s) { fn.push('Scheme: ' + s); });
    if (isNum(fu.net_assets_gbp)) fn.push('Net assets: £' + Number(fu.net_assets_gbp).toLocaleString('en-GB') + '.');
    put('funding', 'Grants, R&D and lenders', fn);
    put('cross', 'Services this client may need', (d.cross_sell || []).slice());
    var sl = [];
    if (isNum(sg.total)) sl.push(words(sg.total, 'signal', 'signals') + ' in the last ' + (isNum(sg.window_days) ? sg.window_days : 90) + ' days' + (sg.act === true ? ', enough to act on.' : '.'));
    if (isNum(d.distress_notices) && d.distress_notices > 0) sl.push(words(d.distress_notices, 'insolvency notice', 'insolvency notices') + ' in the Gazette.');
    put('signals', 'Recent signals', sl);
    put('gaps', 'What we do not hold yet', (d.data_gaps || []).slice());
    var un = d.unavailable || [], msg = '';
    if (un.length) msg = 'Part of this view could not be read just now (' + un.join(' and ') + '). The sections below are what we could read. Try again in a minute.';
    else if (d.found === false) msg = 'We hold nothing on this company yet.';
    return { name: co.name || '', crn: d.crn || '', asOf: asOf, basis: d.basis || '', warning: msg, sections: out };
  }

  // ---- Briefing view (GET /api/clients/briefing?crn=). Pure: turns the reply into a headline strip and five groups of items, each with its source and its own "as of" date. An item that is not held says
  // "Not held" with the reason; CCJ says "Not available". A missing value is never shown as zero. Nothing here computes a figure: it only words what the API sent.
  function money(n) { return '£' + Number(n).toLocaleString('en-GB'); }
  function dayWords(n) { return n < 0 ? Math.abs(n) + (Math.abs(n) === 1 ? ' day' : ' days') + ' overdue' : n === 0 ? 'due today' : n + (n === 1 ? ' day' : ' days') + ' left'; }
  function cap1(t) { t = String(t == null ? '' : t); return t.charAt(0).toUpperCase() + t.slice(1); }
  var BRIEF_ORDER = [
    ['filing', 'Filing position', ['deadlines', 'late_filing', 'last_filing']],
    ['people', 'Directors', ['directors', 'disqualified']],
    ['risk', 'Charges and notices', ['charges', 'gazette', 'ccj']],
    ['money', 'Financials and sector', ['turnover', 'employees', 'sector']],
    ['opps', 'Opportunities', ['duty', 'funding']]
  ];
  var BRIEF_LABEL = { deadlines: 'Filing dates', late_filing: 'Late-filing score', last_filing: 'Last filing', directors: 'Director changes, last 12 months', disqualified: 'Disqualified-director check', charges: 'Charges',
    gazette: 'Gazette notices', ccj: 'County Court Judgments', turnover: 'Latest filed turnover', employees: 'Latest filed employees', sector: 'Sector benchmark', duty: 'Duty and VAT recovery', funding: 'Funding signals' };
  function briefLines(id, v) {
    var L = [], x, i;
    if (id === 'deadlines' && Array.isArray(v)) v.forEach(function (d) { if (ymd(d.due) && isNum(d.days)) L.push(cap1(d.kind) + ' ' + (d.days < 0 ? (/^accounts/i.test(d.kind) ? 'were due ' : 'was due ') : 'due ') + formatDay(d.due) + ': ' + dayWords(d.days) + '.'); });
    else if (id === 'late_filing' && v && isNum(v.score)) L.push(v.score + ' out of 100' + (v.band ? ' (' + v.band + ')' : '') + (isNum(v.days_overdue) && v.days_overdue > 0 ? ', ' + words(v.days_overdue, 'day', 'days') + ' overdue' : '') + (v.never_filed === true ? ', never filed' : '') + '.');
    else if (id === 'last_filing' && v && ymd(v.filed_on)) L.push(formatDay(v.filed_on) + (v.type || v.category ? ' (' + [v.type, v.category].filter(Boolean).join(', ') + ')' : '') + '.');
    else if (id === 'directors' && v && isNum(v.officers_held)) {
      L.push(words(v.current_directors, 'current director', 'current directors') + ' held. ' + words(v.appointed_12m, 'appointment', 'appointments') + ' and ' + words(v.resigned_12m, 'resignation', 'resignations') + ' in the last 12 months.');
      (v.changes || []).forEach(function (c) { if (ymd(c.on)) L.push(cap1(c.event) + ' ' + formatDay(c.on) + ': ' + c.name + (c.role ? ' (' + c.role + ')' : '') + '.'); });
    } else if (id === 'disqualified' && v && isNum(v.confirmed)) {
      L.push(words(v.confirmed, 'director matches', 'directors match') + ' the disqualified officers register.');
      (v.matches || []).forEach(function (m) { L.push(m.name + (m.role ? ' (' + m.role + ')' : '') + (m.current_officer === true ? ', still an officer' : '') + '.'); });
    } else if (id === 'charges' && v && isNum(v.total)) {
      L.push(words(v.total, 'charge', 'charges') + ' held, ' + v.outstanding + ' outstanding.');
      (v.outstanding_charges || []).forEach(function (c) { L.push((c.class || 'Charge') + (ymd(c.created_on) ? ', created ' + formatDay(c.created_on) : '') + (c.lenders && c.lenders.length ? ': ' + c.lenders.join(', ') : '') + '.'); });
    } else if (id === 'gazette' && v && isNum(v.total)) {
      L.push(words(v.total, 'notice', 'notices') + ' held.');
      (v.notices || []).forEach(function (n) { L.push((ymd(n.published) ? formatDay(n.published) + ': ' : '') + (n.type || 'Notice') + (n.title ? ', ' + n.title : '') + '.'); });
    } else if (id === 'turnover' && v && isNum(v.gbp)) L.push(money(v.gbp) + ' for the period ending ' + formatDay(v.period_end) + (v.accounts_type ? ' (' + v.accounts_type + ' accounts)' : '') + '.');
    else if (id === 'employees' && v && isNum(v.count)) L.push(words(v.count, 'employee', 'employees') + ' for the period ending ' + formatDay(v.period_end) + '.');
    else if (id === 'sector' && v && !isNum(v.sector_median_turnover_per_employee_gbp) && isNum(v.n_filings)) {
      L.push('Sector money figures are shown once a sector money check exists (SIC division ' + v.sic_division + ', ' + num0(v.n_filings) + ' filings behind it).');
      if (isNum(v.client_turnover_per_employee_gbp)) L.push('This client: ' + money(v.client_turnover_per_employee_gbp) + ' turnover per employee.');
    } else if (id === 'sector' && v && isNum(v.sector_median_turnover_per_employee_gbp)) {
      L.push('Sector median turnover per employee: ' + money(v.sector_median_turnover_per_employee_gbp) + ' (SIC division ' + v.sic_division + ', ' + num0(v.n_filings) + ' filings).');
      if (isNum(v.client_turnover_per_employee_gbp)) L.push('This client: ' + money(v.client_turnover_per_employee_gbp) + ', ' + (v.compared_to_median === 'close' ? 'close to the median' : v.compared_to_median + ' the median') + '.');
    } else if (id === 'duty' && v && ('saved_audits' in v)) {
      L.push('Latest saved audit priority: ' + (v.priority || 'not stated') + (isNum(v.coverage_pct) ? ', ' + v.coverage_pct + '% of lines checked' : '') + '. ' + words(v.saved_audits, 'audit', 'audits') + ' saved.');
      [['recoverable_gbp', 'Possibly recoverable'], ['exposure_gbp', 'Possible exposure'], ['review_candidates_gbp', 'To review']].forEach(function (k) { if (isNum(v[k[0]])) L.push(k[1] + ': ' + money(v[k[0]]) + '.'); });
    } else if (id === 'funding' && v) {
      if (v.grant_eligible === true) L.push('Likely to qualify for grant funding.'); else if (v.grant_eligible === false) L.push('Grant funding not indicated.');
      (v.schemes || []).forEach(function (t) { L.push('Scheme: ' + t); });
      if (v.rd_fit) L.push('R&D tax credit fit: ' + v.rd_fit + '.');
    }
    return L;
  }
  function num0(n) { return isNum(n) ? Number(n).toLocaleString('en-GB') : ''; }
  function briefingView(d) {
    d = d && typeof d === 'object' ? d : {}; var it = d.items && typeof d.items === 'object' ? d.items : {}, h = d.headline || {}, cov = d.coverage || {}, co = it.company && it.company.status === 'held' ? it.company.value || {} : {};
    var strip = [], flags = [];
    strip.push({ label: 'Status', value: h.status ? cap1(h.status) : 'Not held', held: !!h.status });
    var nx = h.next_deadline;
    strip.push({ label: 'Next filing date', value: nx && ymd(nx.due) && isNum(nx.days) ? cap1(nx.kind) + ' ' + formatDay(nx.due) + ', ' + dayWords(nx.days) : 'Not held', held: !!(nx && ymd(nx.due)), tone: nx && nx.overdue ? 'act' : '' });
    strip.push({ label: 'Overdue filings', value: isNum(h.overdue_count) ? String(h.overdue_count) : 'Not held', held: isNum(h.overdue_count), tone: h.overdue_count > 0 ? 'act' : '' });
    strip.push({ label: 'Late-filing score', value: isNum(h.late_filing_score) ? h.late_filing_score + ' of 100' : 'Not held', held: isNum(h.late_filing_score), tone: h.late_filing_score >= 50 ? 'watch' : '' });
    (h.flags || []).forEach(function (f) { if (f && f.text) flags.push({ level: f.level === 'act' ? 'act' : 'watch', text: f.text }); });
    var groups = BRIEF_ORDER.map(function (g) {
      return { id: g[0], title: g[1], items: g[2].filter(function (k) { return it[k] && typeof it[k] === 'object'; }).map(function (k) {
        var x = it[k], st = x.status === 'held' ? 'held' : x.status === 'not_available' ? 'not_available' : 'not_held', lines = st === 'held' ? briefLines(k, x.value) : [];
        if (st === 'held' && !lines.length) st = 'not_held';
        return { id: k, label: BRIEF_LABEL[k] || k, status: st, lines: st === 'held' ? lines : [st === 'not_available' ? 'Not available' : 'Not held'], source: st === 'held' ? (x.source || '') : '', asOf: st === 'held' && ymd(x.as_of) ? 'As of ' + formatDay(x.as_of) : '',
          note: x.note || (st === 'not_held' ? 'We could not show this item.' : '') };
      }) };
    }).filter(function (g) { return g.items.length; });
    var total = (isNum(cov.held) ? cov.held : 0) + (isNum(cov.not_held) ? cov.not_held : 0) + (isNum(cov.not_available) ? cov.not_available : 0);
    var un = d.unavailable || [];
    return { name: h.name || co.name || '', crn: d.crn || '', incorporated: ymd(co.incorporated) ? formatDay(co.incorporated) : '', sic: co.sic_codes && co.sic_codes.length ? co.sic_codes.join(', ') : '', strip: strip, flags: flags, groups: groups,
      coverage: total ? cov.held + ' of ' + total + ' items held. The rest say why they are empty.' : '', warning: un.length ? 'Part of this briefing could not be read just now (' + un.join(' and ') + '). Try again in a minute.' : '', basis: d.basis || '' };
  }

  // ---- Check my whole book (GET /api/clients/bookcheck, POST /api/clients/bookcheck/start, GET /api/clients/glance?crns=). Pure.
  // bookState: the counts as the page needs them. inProgress = something is still queued or running; every count is a whole number or the reply is refused (null).
  function bookState(d) {
    if (!d || typeof d !== 'object') return null;
    var k = ['total', 'done', 'running', 'queued', 'failed'], o = {};
    for (var i = 0; i < k.length; i++) { var n = d[k[i]]; if (!(typeof n === 'number' && isFinite(n) && n >= 0 && Math.floor(n) === n)) return null; o[k[i]] = n; }
    o.inProgress = o.queued + o.running > 0;
    return o;
  }
  function bookText(b) {
    if (!b) return '';
    if (!b.total) return '';
    if (b.inProgress) return 'Checked ' + num0(b.done) + ' of ' + num0(b.total) + ' clients' + (b.failed ? ' (' + num0(b.failed) + ' could not be checked)' : '') + '. You can keep working: the rest fill in as they finish.';
    if (b.failed) return 'Checked ' + num0(b.done) + ' of ' + num0(b.total) + ' clients. ' + num0(b.failed) + (b.failed === 1 ? ' company' : ' companies') + ' could not be checked and will be retried tonight.';
    return b.done >= b.total ? 'All ' + num0(b.total) + ' clients checked.' : 'Checked ' + num0(b.done) + ' of ' + num0(b.total) + ' clients. Press Check my whole book to read the rest.';
  }
  function bookPercent(b) { return b && b.total ? Math.min(100, Math.round((b.done / b.total) * 100)) : 0; }
  // glanceMap: crn -> card, only for well-formed rows. glanceText: the cell shown beside a client before (and after) its full report lands.
  function glanceMap(d) {
    var m = {}, rows = d && Array.isArray(d.clients) ? d.clients : [];
    rows.forEach(function (g) { if (g && typeof g.crn === 'string' && /^(full|quick|pending|failed|stale|idle)$/.test(g.state)) m[g.crn] = g; });
    return m;
  }
  function glanceText(g) {
    if (!g) return 'Checking…';
    if (g.state === 'pending') return 'Queued';
    if (g.state === 'idle') return 'Not checked yet';
    var p = [];
    if (typeof g.health_band === 'string' && g.health_band) p.push('Health ' + g.health_band.toLowerCase() + (isNum(g.health_score) ? ' (' + g.health_score + ')' : ''));
    if (typeof g.rd_eligible === 'string' && g.rd_eligible) p.push('R&D ' + g.rd_eligible.toLowerCase());
    if (isNum(g.cross_sell_count) && g.cross_sell_count > 0) p.push(g.cross_sell_count + (g.cross_sell_count === 1 ? ' opportunity' : ' opportunities'));
    if (g.accounts_overdue === true) p.push('accounts overdue');
    if (g.state === 'failed') return p.length ? p.join(' · ') + ' · full report could not be completed' : 'Could not check';
    if (g.state === 'stale') return (p.length ? p.join(' · ') : 'Quick look held') + ' · not refreshed: press Check my whole book';
    if (!p.length) p.push(g.state === 'full' ? 'Checked' : 'Quick look ready');
    return p.join(' · ') + (g.state === 'quick' ? ' · full report loading' : '');
  }

  // ---- Drop zone: any list (CSV, spreadsheet text, a pasted email, a plain list) -> company numbers and company NAMES to match at Companies House. ----
  // extractItems(text) -> { items: [{ kind: 'number'|'name', text }], truncated, lines }. Numbers are trusted as written (padded like the paste box); names are only text to look up, never guessed here.
  var MAX_MATCH = 2000, MAX_NAME = 120;   // MAX_MATCH: most entries one POST /api/clients/match accepts. A longer list is matched in batches of MAX_MATCH (matchAll), never cut short.
  var SUFFIX_RE = /\b(?:limited|ltd|llp|plc|cic)\b\.?\s*$/i;
  // Words are at most 41 characters, so a long unbroken run of letters cannot make this backtrack badly.
  var PROSE_NAME_RE = /(?:[A-Z0-9][\w&'’.-]{0,40}\s+(?:(?:and|of|the|&)\s+)?){0,6}[A-Z0-9][\w&'’.-]{0,40}\s+(?:Limited|Ltd|LLP|PLC|CIC|LIMITED|LTD)\b\.?/g;
  var LEAD_WORDS = /^(?:dear|hi|hello|hey|please|re|fwd|fw|thanks|regards|from|to|cc|subject|sent|add|also|and)\s+/i;
  var HEADER_RE = /^(?:(?:company|client|business|customer|trading|legal)?\s*names?|companies|clients|company|client|customer|business)\s*$/i;
  function nameLike(cell) {
    var v = cellValue(cell);
    if (v.length < 2 || v.length > MAX_NAME || (v.match(/[A-Za-z]/g) || []).length < 2) return false;
    if (/@|^https?:|^\s*[£$€]?\s*[\d,.]+\s*%?\s*$/.test(v) || /^\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}$/.test(v)) return false;
    return (v.match(/\d/g) || []).length <= v.length / 3;
  }
  function cleanName(v, keepLead) {
    v = cellValue(v).replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s+/, '').replace(/\s+/g, ' ').trim();
    while (!keepLead && LEAD_WORDS.test(v) && v.split(' ').length > 2) v = v.replace(LEAD_WORDS, '');   // greeting words come off only what was found inside a sentence; a name in a company cell or on a list line is kept whole
    return v.length >= 2 ? v.slice(0, MAX_NAME) : '';
  }
  // One delimited row split on ONE delimiter (d) but not inside "double quotes" ("" is a quote). Cells keep their text, quotes removed.
  function splitRow(line, d) {
    var out = [], cur = '', q = false, i, ch;
    for (i = 0; i < line.length; i++) {
      ch = line.charAt(i);
      if (q) { if (ch === '"') { if (line.charAt(i + 1) === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"' && cur === '') q = true;
      else if (ch === d) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur); return out;
  }
  // One delimiter per table: the one whose per-row count most rows agree on (tab, then comma, semicolon, pipe on a tie). A stray ";" inside a comma file is cell text, not a separator.
  function pickDelim(rows) {
    var best = '', bestMf = 0;
    ['\t', ',', ';', '|'].forEach(function (d) {
      var freq = {}, mf = 0;
      rows.forEach(function (r) { var c = splitRow(r, d).length - 1; if (c > 0) { freq[c] = (freq[c] || 0) + 1; if (freq[c] > mf) mf = freq[c]; } });
      if (mf * 10 >= rows.length * 7 && mf > bestMf) { best = d; bestMf = mf; }
    });
    return best;
  }
  // Records split on line ends, but a line end inside a "quoted cell" stays in the cell (as a space). A quote opens only at the start of a cell, as in splitRow.
  // A quote left open at the end means this was prose with a stray quote mark, so the plain line split is used instead.
  function splitRecords(text) {
    var out = [], cur = '', q = false, i, ch, prev = '\n';
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      if (ch === '"') {
        if (q) { if (text.charAt(i + 1) === '"') { cur += '""'; i++; prev = '"'; continue; } q = false; }
        else if (/[\n\r,;\t|]/.test(prev)) q = true;
        cur += ch; prev = ch; continue;
      }
      if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text.charAt(i + 1) === '\n') i++;
        if (q) { cur += ' '; } else { out.push(cur); cur = ''; prev = '\n'; }
        continue;
      }
      cur += ch; prev = ch;
    }
    if (q) return text.split(/\r\n|\r|\n/);
    out.push(cur); return out;
  }
  // Headings are matched WHOLE (after lower-casing and dropping spaces and punctuation), never by a prefix: "Company notes" and "Contact name" are not the company columns.
  function hdrKey(c) { return cellValue(c).toLowerCase().replace(/[^a-z0-9]/g, ''); }
  var NUM_HDR = {}, STRONG_NAME_HDR = {}, PLAIN_NAME_HDR = {};
  ['companynumber', 'companyno', 'companynum', 'crn', 'registrationnumber', 'registrationno', 'registeredno', 'registerednumber', 'regno', 'regnumber', 'companyregistrationnumber', 'companyregistrationno', 'companyregno', 'companyregnumber', 'companieshousenumber', 'companieshouseno', 'companieshouseregistrationnumber', 'conumber', 'cono', 'number', 'no', 'num'].forEach(function (k) { NUM_HDR[k] = 1; });
  ['companyname', 'clientname', 'clientcompany', 'businessname', 'customername', 'tradingname', 'legalname', 'registeredname', 'companies', 'clients', 'company', 'conname', 'companytradingname', 'organisationname', 'organizationname'].forEach(function (k) { STRONG_NAME_HDR[k] = 1; });
  ['name', 'client', 'business', 'customer', 'organisation', 'organization'].forEach(function (k) { PLAIN_NAME_HDR[k] = 1; });
  // One test for "this cell is a heading", used both to recognise a table and to make its first row a header row.
  function isHeaderCell(c) { return HEADER_RE.test(cellValue(c)) || isNumHeader(c) || STRONG_NAME_HDR[hdrKey(c)] === 1 || PLAIN_NAME_HDR[hdrKey(c)] === 1 || /^(?:company\s*(?:no|num)\w*|crn|registration\s*\w*)\s*[.:#]?$/i.test(cellValue(c)); }
  function isNumHeader(c) { return NUM_HDR[hdrKey(c)] === 1; }
  function extractItems(text) {
    var tooLong = false, rows = splitRecords(String(text == null ? '' : text).replace(/^﻿/, '')).map(function (l) { l = l.replace(/^ +| +$/g, ''); if (l.length > 2000) { tooLong = true; l = l.slice(0, 2000); } return l; }).filter(function (l) { return /[^\s,;|]/.test(l); }), items = [], seen = {}, truncated = false;
    // A one-column paste or file that opens with its own heading ("Company number", "CRN", "Company name") does not count that heading as a company.
    if (rows.length > 1 && /^(?:company\s*(?:no\.?|num\w*|name)|crn|company|name|companies|number)$/i.test(rows[0])) rows = rows.slice(1);
    function push(kind, t) {
      var k = kind + ':' + (kind === 'number' ? t : t.toLowerCase().replace(/[^a-z0-9]/g, ''));
      if (!t || seen[k]) return; seen[k] = true;
      items.push({ kind: kind, text: t });
    }
    // Delimited (CSV/TSV/pasted sheet) only when the rows agree on how many separators they carry; prose with a few commas does not.
    var DELIM = rows.length > 0 ? pickDelim(rows) : '', delim;
    // A comma, semicolon or pipe alone does not make a table (a name such as "Smith, Jones & Co Ltd" has a comma): it is one only with a recognised heading row or a column of company numbers. A tab (a pasted sheet) always is.
    if (DELIM && DELIM !== '\t') {
      var g0 = splitRow(rows[0], DELIM), hdr0 = g0.some(isHeaderCell);
      if (!hdr0 && !rows.some(function (r) { return splitRow(r, DELIM).some(function (c) { return asCrn(c, false); }); })) DELIM = '';
    }
    delim = DELIM !== '';
    // Email mode: long sentences among the lines. Only names that say Ltd/Limited/LLP/PLC/CIC are taken, so "Hi Sam" and "Thanks" never become a company.
    // An e-mail has a greeting, a closing or a request; "Hello World Ltd" on a list is a company.
    var longLines = rows.filter(function (r) { return r.length > 80 && /[.!?]\s+\S|[?:]$|\b(?:please|could you|can you|would you|we have|i have|attached|below|following)\b/i.test(r); }).length,   // a long LINE is prose only when it reads like a sentence; a long company name is still a name
     mailish = rows.some(function (r) { return /^please\b/i.test(r) || (/^(?:hi|hello|dear|hey|thanks|thank you|many thanks|regards|kind regards|best regards|cheers)\b/i.test(r) && !SUFFIX_RE.test(r)); }), prose = !delim && ((longLines > 0 && (rows.length <= 10 || longLines * 5 >= rows.length)) || mailish);
    var nameCol = 0, start = 0, cells, ambiguous = false;
    if (delim) {
      var grid = rows.map(function (r) { return splitRow(r, DELIM); }), width = 0, scores = [], k, best = -1, bestN = 0;
      grid.forEach(function (g) { width = Math.max(width, g.length); });
      if (grid[0].some(isHeaderCell)) {
        start = 1;
        for (k = 0; k < grid[0].length; k++) if (STRONG_NAME_HDR[hdrKey(grid[0][k])] === 1) { best = k; break; }   // an explicit company-name heading wins over a plain "Name"
        if (best < 0) for (k = 0; k < grid[0].length; k++) if (PLAIN_NAME_HDR[hdrKey(grid[0][k])] === 1) { best = k; break; }
      }
      if (best < 0) {
        for (k = 0; k < width; k++) scores[k] = 0;
        grid.slice(start).forEach(function (g) { g.forEach(function (c, i) { if (nameLike(c) && !asCrn(c, false)) scores[i] += SUFFIX_RE.test(cellValue(c)) ? 3 : 1; }); });
        for (k = 0; k < width; k++) if (scores[k] > bestN) { best = k; bestN = scores[k]; }
      }
      nameCol = best < 0 ? 0 : best;
      // Company numbers are read only from the column that holds them: the one whose header says so, or, with no header row, the one where most rows carry one. An eight-digit fee or reference in another column is not a company.
      var numCol = -1, hits = [];
      if (start) { for (k = 0; k < grid[0].length; k++) if (isNumHeader(grid[0][k])) { numCol = k; break; } }
      else {
        for (k = 0; k < width; k++) hits[k] = 0;
        grid.forEach(function (g) { g.forEach(function (c, i) { if (asCrn(c, false)) hits[i]++; }); });
        // The first column is left out only when it was really identified as names. Two or more columns that each look like company numbers cannot be told apart, so nothing is read from them.
        var qual = []; for (k = 0; k < width; k++) if (hits[k] * 2 > grid.length && k !== (best >= 0 ? nameCol : -1)) qual.push(k);
        if (qual.length === 1) numCol = qual[0]; else if (qual.length > 1) ambiguous = true;
      }
      grid.slice(start).forEach(function (g) {
        var hit = numCol >= 0 && g.length > numCol ? asCrn(g[numCol], true) : null;
        if (hit) { push('number', hit.crn); return; }
        if (g.length > nameCol && nameLike(g[nameCol]) && !asCrn(g[nameCol], false)) push('name', cleanName(g[nameCol], true));
        else if (g.length > nameCol && asCrn(g[nameCol], false) && numCol < 0 && !ambiguous) push('number', asCrn(g[nameCol], false).crn);
      });
    } else {
      rows.forEach(function (line, idx) {
        if (idx === 0 && HEADER_RE.test(line)) return;
        var nums = listLine(line);
        if (nums.length) { nums.forEach(function (f) { push('number', f.crn); }); if (!prose && line.length <= MAX_NAME) return; }
        if (!prose && line.length <= MAX_NAME && !/[.!?]\s+\S/.test(line) && !/[?:]$/.test(line) && nameLike(line)) { push('name', cleanName(line, true)); return; }
        var m; PROSE_NAME_RE.lastIndex = 0; while ((m = PROSE_NAME_RE.exec(line))) m[0].split(/(?<=\b(?:Limited|Ltd|LLP|PLC|CIC|LIMITED|LTD)\.?)\s+(?:and|&)\s+/).forEach(function (part) { push('name', cleanName(part)); });   // "Acme Ltd and Beta Ltd" is two companies
      });
    }
    return { items: ambiguous || tooLong ? [] : items, truncated: truncated, tooLong: tooLong, ambiguous: ambiguous, lines: rows.length };
  }

  // Each source (the paste box, a dropped file) is read on its own, so a column layout is judged within one source and never diluted by the other; the items are then combined without repeats.
  function extractSources(texts) {
    var out = { items: [], truncated: false, tooLong: false, ambiguous: false, lines: 0 }, seen = {};
    (texts || []).forEach(function (t) {
      if (t == null || String(t) === '') return;
      var e = extractItems(t);
      out.truncated = out.truncated || e.truncated; out.tooLong = out.tooLong || e.tooLong; out.ambiguous = out.ambiguous || e.ambiguous; out.lines += e.lines;
      e.items.forEach(function (i) {
        var k = i.kind + ':' + (i.kind === 'number' ? i.text : i.text.toLowerCase().replace(/[^a-z0-9]/g, ''));
        if (seen[k]) return; seen[k] = true;
        out.items.push(i);
      });
    });
    return out;
  }

  // A spreadsheet (.xlsx) as plain text, one row per line, cells tab separated, first sheet only. An .xlsx is a zip of XML; this reads the zip's central directory and inflates
  // only the shared strings and the first worksheet with the browser's DecompressionStream. Over 5 MB, or inflating past 20 MB, is refused ('big'); anything unreadable is 'bad'.
  var XLSX_MAX = 5 * 1024 * 1024, INFLATE_MAX = 20 * 1024 * 1024;
  function inflateRaw(bytes) {
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('bad'));
    var rs = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')), rd = rs.getReader(), parts = [], total = 0;
    function pump() { return rd.read().then(function (r) { if (r.done) return concatBytes(parts, total); total += r.value.length; if (total > INFLATE_MAX) { rd.cancel(); throw new Error('big'); } parts.push(r.value); return pump(); }); }
    return pump();
  }
  function concatBytes(parts, total) { var out = new Uint8Array(total), o = 0; parts.forEach(function (p) { out.set(p, o); o += p.length; }); return out; }
  function zipEntries(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), i, end = -1, out = {};
    for (i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) throw new Error('bad');
    var n = dv.getUint16(end + 10, true), p = dv.getUint32(end + 16, true), k, dec = new TextDecoder();
    for (k = 0; k < n && k < 5000; k++) {
      if (p + 46 > buf.byteLength || dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad');
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      out[dec.decode(u8.subarray(p + 46, p + 46 + nlen))] = { method: method, csize: csize, off: off };
      p += 46 + nlen + xlen + clen;
    }
    return out;
  }
  function zipRead(buf, e) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf);
    if (e.off + 30 > buf.byteLength || dv.getUint32(e.off, true) !== 0x04034b50) throw new Error('bad');
    var s = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true), data = u8.subarray(s, s + e.csize);
    if (data.length !== e.csize) throw new Error('bad');
    return e.method === 0 ? Promise.resolve(data) : e.method === 8 ? inflateRaw(data) : Promise.reject(new Error('bad'));
  }
  function charRef(code) { try { return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : ''; } catch (e) { return ''; } }
  var XML_NAMED = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
  function xmlText(s) { return String(s).replace(/<[^>]+>/g, '').replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|(lt|gt|quot|apos|amp));/g, function (m, d, h, n) { return n ? XML_NAMED[n] : charRef(parseInt(d || h, d ? 10 : 16)); }); }   // one pass, so a decoded & is never decoded again
  function xmlAttr(tag, name) { var m = new RegExp('\\b' + name.replace(':', '\\:') + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(tag); return m ? (m[1] != null ? m[1] : m[2]) : undefined; }   // double or single quoted
  function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0, i; if (!m) return 0; for (i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64; return n - 1; }
  function xlsxToText(buf) { return Promise.resolve().then(function () { return xlsxRead(buf); }); }
  function xlsxRead(buf) {
    if (!buf || buf.byteLength > XLSX_MAX) throw new Error('big');
    var dec = new TextDecoder(), ents = zipEntries(buf), sheet;
    sheet = Object.keys(ents).filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort(function (a, b) { return parseInt(a.replace(/\D/g, ''), 10) - parseInt(b.replace(/\D/g, ''), 10); })[0];
    if (!sheet) throw new Error('bad');
    var ss = ents['xl/sharedStrings.xml'] ? zipRead(buf, ents['xl/sharedStrings.xml']) : Promise.resolve(new Uint8Array(0));
    // The first sheet is the first tab in xl/workbook.xml (its file name says nothing about tab order); fall back to the lowest-numbered sheet file when the workbook does not say.
    if (!ents['xl/workbook.xml'] !== !ents['xl/_rels/workbook.xml.rels']) throw new Error('bad');   // only one of the two workbook parts: the first tab cannot be told, so the file is refused
    var wb = ents['xl/workbook.xml'] && ents['xl/_rels/workbook.xml.rels'] ? Promise.all([zipRead(buf, ents['xl/workbook.xml']), zipRead(buf, ents['xl/_rels/workbook.xml.rels'])]).then(function (w) {
      var wx = dec.decode(w[0]), rx = dec.decode(w[1]), sm = /<sheet\b[^>]*>/.exec(wx), rid = sm && xmlAttr(sm[0], 'r:id'), t = null, rm, rr = /<Relationship\b[^>]*>/g;
      while (rid && (rm = rr.exec(rx))) { if (xmlAttr(rm[0], 'Id') === rid) t = xmlAttr(rm[0], 'Target'); }
      if (t) { t = t.replace(/^\/?(?:xl\/)?/, 'xl/'); if (ents[t] && /^xl\/worksheets\/[\w.-]+\.xml$/.test(t)) sheet = t; else t = null; }
      if (sm && !t) throw new Error('bad');   // the workbook names a first tab we cannot find: refuse, never import some other sheet
    }) : Promise.resolve();   // a workbook part that exists but cannot be read refuses the file; only a workbook that has no such parts falls back to the lowest-numbered sheet
    return wb.then(function () { return Promise.all([ss, zipRead(buf, ents[sheet])]); }).then(function (r) {
      var strings = [], si = dec.decode(r[0]), m, re = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
      while ((m = re.exec(si))) strings.push(xmlText(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')));
      var xml = dec.decode(r[1]), rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g, grid = [], cm, width = 0;
      while ((m = rowRe.exec(xml))) {
        var cells = [], cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
        while ((cm = cellRe.exec(m[1]))) {
          var at = cm[1], body = cm[2] || '', ref = (/^[A-Z]+\d+$/.exec(xmlAttr(at, 'r') || '') || [])[0], t = (/^\w+$/.exec(xmlAttr(at, 't') || '') || [])[0], v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1], val = '';
          if (t === 's') val = strings[parseInt(v, 10)] || ''; else if (t === 'inlineStr') val = xmlText((/<is>([\s\S]*?)<\/is>/.exec(body) || [])[1] || ''); else if (v != null) val = xmlText(v);
          var ci = ref ? colIndex(ref) : cells.length; if (ci >= 200) throw new Error('big');   // never clamp: a column past the supported width would overwrite the last one, so the sheet is refused whole
          cells[ci] = String(val).replace(/[\t\r\n]+/g, ' ');
        }
        if (!cells.some(function (v) { return String(v) !== ''; })) continue;   // a formatted-but-empty row is skipped, not counted
        width = Math.max(width, cells.length); grid.push(cells);
      }
      // every row padded to the sheet's width, so a short row still has the same number of separators as the rest
      return grid.map(function (cells) { for (var c = 0; c < width; c++) if (cells[c] == null) cells[c] = ''; return cells.map(function (v) { v = String(v); return /[,;\t|"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join('\t'); }).join('\n');
    });
  }

  // Matches: matchAll(items, post, onProgress) sends the names and numbers in POST /api/clients/match calls of up to MAX_MATCH (2,000) each, one after the other, so a list of any
  // length is matched in one go. post(list) returns a promise of { ok, status, data }; onProgress({ sent, of, chunk, chunks }) is called before each batch.
  // Resolves { rows: [{ input, kind, company_number, company_name, status, confidence, on_book, alternatives, pick }], stopped, message }. pick: tick it by default (exact, number, likely; never ambiguous, none or a company that is not active).
  // A failed batch stops the whole match with no rows (nothing is half-shown), and says why.
  var ACTIVE = /^active/i;
  function matchAll(items, post, onProgress) {
    var parts = chunk(items, MAX_MATCH), seen = {}, rows = [], sent = 0;
    function fail(stopped, message) { return { rows: [], stopped: stopped, message: message }; }
    function step(p) {
      if (p >= parts.length) return Promise.resolve({ rows: rows, stopped: '', message: '' });
      var part = parts[p], list = part.map(function (i) { return i.text; });
      if (onProgress) onProgress({ sent: sent, of: items.length, chunk: p + 1, chunks: parts.length });
      return Promise.resolve(post(list)).then(function (x) {
        x = x || {}; var d = x.data || {};
        if (x.status === 401) return fail('signedout', TEXT.signedOut);
        if (x.status === 403) return fail('forbidden', 'This part of the portal is for practice staff.');
        if (x.status === 429) return fail('limit', TEXT.limit);
        if (!x.ok || !Array.isArray(d.results) || d.results.length !== list.length) return fail('error', x.ok ? 'Could not match these companies. Please try again.' : (x.status === 400 && d.error ? String(d.error) : 'Could not match these companies. Please try again.'));
        d.results.forEach(function (r, i) {
          var crn = r && typeof r.company_number === 'string' ? r.company_number : '', conf = r && typeof r.confidence === 'string' ? r.confidence : 'none';
          var keep = conf === 'ambiguous' && r && Array.isArray(r.alternatives) && r.alternatives.length > 1;   // an ambiguous result keeps its whole candidate set; the review screen de-duplicates each registration
          if (crn && seen[crn] && !keep) return; if (crn) seen[crn] = true;   // repeats are dropped across batches too
          var good = !!crn && (conf === 'exact' || conf === 'number' || conf === 'likely') && ACTIVE.test(String(r.status || '')) && !r.on_book;
          rows.push({ input: String(r && r.input != null ? r.input : list[i]), kind: part[i].kind, company_number: crn, company_name: r && r.company_name ? String(r.company_name) : '', status: r && r.status ? String(r.status) : '', confidence: crn ? conf : 'none', on_book: !!(r && r.on_book), alternatives: Array.isArray(r && r.alternatives) ? r.alternatives.slice(0, 3) : [], pick: good });
        });
        sent += list.length;
        return step(p + 1);
      }, function () { return fail('network', TEXT.network); });
    }
    return step(0);
  }
  // An open past the practice's hourly budget is queued, not refused (202 from /api/clients/intel and /api/clients/briefing): "Queued: ready in about N min."
  function queuedText(d) {
    d = d || {}; var m = Number.isInteger(d.ready_in_min) && d.ready_in_min > 0 ? d.ready_in_min : null;
    return m ? 'Queued: ready in about ' + m + ' min. Open it again then.' : 'Queued: it will be ready shortly. Open it again in a few minutes.';
  }
  function matchProgressText(p) { return 'Finding these companies at Companies House: ' + p.sent + ' of ' + p.of + ' checked (batch ' + p.chunk + ' of ' + p.chunks + ').'; }
  // The words next to one match row, in plain English.
  function matchLabel(r) {
    if (!r.company_number) return 'No match at Companies House';
    if (r.on_book) return 'Already in your list';
    if (!ACTIVE.test(r.status)) return 'Not active (' + (r.status || 'unknown') + ')';
    if (r.confidence === 'ambiguous') return 'Several companies share this name: check it';
    if (r.confidence === 'likely') return 'Likely match: the only active company with this name';
    return r.confidence === 'number' ? 'Matched by company number' : 'Matched by name';
  }
  // What a file is: 'xlsx' | 'text' | 'pdf' | 'image' | 'unsupported'. PDF and photo reading needs a model route the AccountaPoint API does not have yet.
  function fileKind(name, type) {
    var n = String(name || '').toLowerCase(), t = String(type || '').toLowerCase();
    if (/\.xlsx$/.test(n) || /spreadsheetml/.test(t)) return 'xlsx';
    if (/\.pdf$/.test(n) || t === 'application/pdf') return 'pdf';
    if (/\.(png|jpe?g|heic|webp|gif|tiff?)$/.test(n) || /^image\//.test(t)) return 'image';
    if (/\.(csv|tsv|txt|eml|text|md)$/.test(n) || /^text\//.test(t) || t === 'message/rfc822') return 'text';
    return 'unsupported';
  }

  function clientCheckLines(d) {
    if (d.status === 'registry_unavailable') return ['The company register entry could not be read. Try again later.'];
    if (d.status === 'company_not_active') return ['The company is not listed as active. No check was started.'];
    if (d.status !== 'checked' || !d.grants || !d.lenders || !d.rd) return null;
    var grant = d.grants.available ? (d.grants.name || 'Draft for review') + '. Check the scheme criteria before applying.' : 'No grant draft found.';
    var lender = d.lenders.available ? (d.lenders.name || 'Directory option') + '. Confirm the finance need and lender criteria before an introduction.' : 'No lender directory option found for the sector.';
    var rd = !d.rd.tenant_available ? 'Review is currently unavailable.' : (d.rd.available ? 'Evidence review recorded.' : 'No review recorded.');
    var watch = { started: 'Monitoring started.', already_active: 'Monitoring already active.', inactive: 'Existing watch is inactive.', not_started: 'Monitoring did not start.' };
    return ['Grant — ' + grant, 'Finance — ' + lender, 'R&D — ' + rd, 'Companies House — ' + (watch[d.monitoring] || watch.not_started)];
  }

  return { clientCheckLines: clientCheckLines, bookState: bookState, bookText: bookText, bookPercent: bookPercent, glanceMap: glanceMap, glanceText: glanceText, briefingView: briefingView, intelSections: intelSections, CHUNK: CHUNK, PAGE: PAGE, TEXT: TEXT, normaliseCrn: normaliseCrn, isCrn: isCrn, validateOne: validateOne, parseCrns: parseCrns, chunk: chunk, runImport: runImport,
    importSummary: importSummary, progressText: progressText, addOneText: addOneText, nextDeadline: nextDeadline, deadlineCell: deadlineCell, clientName: clientName,
    formatDay: formatDay, pageInfo: pageInfo,
    extractItems: extractItems, extractSources: extractSources, xlsxToText: xlsxToText, matchAll: matchAll, matchProgressText: matchProgressText, queuedText: queuedText, matchLabel: matchLabel, fileKind: fileKind, MAX_MATCH: MAX_MATCH };
});
