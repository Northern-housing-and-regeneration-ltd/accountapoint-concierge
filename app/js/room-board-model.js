// Clients and compliance board: pure model (no DOM, no network). Used by js/room-board.js in the browser and by api/tests/room-board.test.js.
// Input is { deadlines: [{ crn, name, accounts_due, confirmation_due, ... }] }. The portal reads GET /api/practice/deadlines (one row per client and kind:
// { client, crn, kind, due, days }), which is the single client book (ap_practice_client); fromPractice() below turns those rows into this shape.
// Only dates the data actually carries are used. Nothing here invents a date, an obligation or a status.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomBoardModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // Obligations present in the deadlines data today. CT600 and VAT are not here: the data holds no CT period end and only a VAT stagger code, no date.
  var OBLIGATIONS = [
    { key: 'accounts', field: 'accounts_due', label: 'Accounts', action: 'Chase client for the year-end records needed to prepare the accounts.' },
    { key: 'confirmation', field: 'confirmation_due', label: 'Confirmation statement', action: 'Chase client to confirm directors, shareholders and registered office details are still correct.' }
  ];
  var COLUMNS = [
    { key: 'overdue', label: 'Overdue' },
    { key: 'due14', label: 'Due in 14 days' },
    { key: 'due30', label: 'Due in 30 days' },
    { key: 'later', label: 'Later' }
  ];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function validYmd(y, m, d) { var t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y > 2000; }
  function londonYmd(date) {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date), o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '-' + o.month + '-' + o.day;
    } catch (e) { return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()); }
  }
  // A calendar day (YYYY-MM-DD) or null. A date-only string is taken as written; a timestamp is read as the UK calendar day it falls on.
  function parseDay(v) {
    if (v == null || v === '') return null;
    var s = String(v).trim(), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (m) return validYmd(+m[1], +m[2], +m[3]) ? s : null;
    var t = new Date(s);
    if (isNaN(t)) return null;
    var out = londonYmd(t), mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(out);
    return mm && validYmd(+mm[1], +mm[2], +mm[3]) ? out : null;
  }
  function dayNumber(ymd) { var p = ymd.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function todayOf(now) { return londonYmd(now && typeof now.getTime === 'function' && !isNaN(now.getTime()) ? now : new Date()); }
  function formatDay(ymd) { if (!ymd) return 'No date held'; var p = ymd.split('-'); return +p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; }
  function bucketOf(days) { return days < 0 ? 'overdue' : days <= 14 ? 'due14' : days <= 30 ? 'due30' : 'later'; }
  function daysText(days) { if (days < 0) { var n = -days; return n + (n === 1 ? ' day' : ' days') + ' overdue'; } if (days === 0) return 'Due today'; return days + (days === 1 ? ' day' : ' days') + ' left'; }

  function items(deadlines, today) {
    var tn = dayNumber(today), dated = [], undated = [];
    (Array.isArray(deadlines) ? deadlines : []).forEach(function (r, i) {
      if (!r || typeof r !== 'object') return;
      var name = String(r.name || r.company_name || '').trim() || 'Unnamed company', crn = String(r.crn || r.company_number || '').trim();
      var any = false;
      OBLIGATIONS.forEach(function (o) {
        var due = parseDay(r[o.field]);
        if (!due) return;
        any = true;
        var days = dayNumber(due) - tn, b = bucketOf(days);
        dated.push({ id: (crn || 'row' + i) + ':' + o.key, crn: crn, name: name, type: o.key, typeLabel: o.label, due: due, dueText: formatDay(due), days: days, daysText: daysText(days),
          bucket: b, needsYou: b === 'overdue' || b === 'due14', flag: b === 'overdue' ? 'Overdue' : (b === 'due14' ? 'Needs you' : ''), action: o.action });
      });
      if (!any) undated.push({ id: (crn || 'row' + i) + ':none', crn: crn, name: name });
    });
    dated.sort(function (a, b) { return a.days - b.days || a.name.localeCompare(b.name) || a.type.localeCompare(b.type); });
    return { dated: dated, undated: undated };
  }

  // opts: { now: Date, type: 'all'|'accounts'|'confirmation', query: string }
  function buildBoard(deadlines, opts) {
    opts = opts || {};
    var today = todayOf(opts.now), all = items(deadlines, today);
    var type = opts.type && opts.type !== 'all' ? opts.type : '', q = String(opts.query || '').trim().toLowerCase(), qc = q.replace(/\s+/g, '');
    function keep(x) { return (!type || x.type === type) && (!q || x.name.toLowerCase().indexOf(q) !== -1 || (qc && x.crn.toLowerCase().replace(/\s+/g, '').indexOf(qc) !== -1)); }
    var shown = all.dated.filter(keep), undated = all.undated.filter(function (u) { return !type && keep({ name: u.name, crn: u.crn, type: '' }); });
    var columns = COLUMNS.map(function (c) { return { key: c.key, label: c.label, items: shown.filter(function (x) { return x.bucket === c.key; }) }; });
    var counts = {}; columns.forEach(function (c) { counts[c.key] = c.items.length; });
    var urgent = shown.filter(function (x) { return x.needsYou; });
    return { today: today, todayText: formatDay(today), columns: columns, undated: undated, counts: counts,
      headline: { count: urgent.length, overdue: counts.overdue, due14: counts.due14, top: urgent.length ? urgent[0] : null },
      total: all.dated.length, shown: shown.length, filtered: !!(type || q) };
  }

  // Read-only template text. Nothing is sent from the portal; the person copies it and sends it themselves once approved.
  function draftChase(item) {
    var past = item.days < 0, what = item.typeLabel.toLowerCase();
    var pl = item.type === 'accounts', when = past ? (pl ? 'were' : 'was') + ' due on ' + item.dueText : (item.days === 0 ? (pl ? 'are' : 'is') + ' due today (' + item.dueText + ')' : (pl ? 'are' : 'is') + ' due on ' + item.dueText);
    var ask = item.type === 'accounts'
      ? 'Could you send over the records we still need to prepare the accounts, or let us know if anything has changed since last year?'
      : 'Could you confirm that the directors, shareholders and registered office details we hold are still correct, or tell us what has changed?';
    return 'Subject: ' + item.typeLabel + ' for ' + item.name + (item.crn ? ' (' + item.crn + ')' : '') + '\n\n' +
      'Hello [client contact name],\n\n' +
      'The Companies House record shows the ' + what + ' for ' + item.name + ' ' + when + '. ' + ask + '\n\n' +
      'Please reply with anything you have, or call us if it is easier to talk it through.\n\n' +
      'Kind regards,\n[your name]\n[practice name]';
  }

  // ---- The single client book: GET /api/practice/deadlines -> the rows the board, the home screen and Filing deadlines already draw ----
  var KIND_FIELD = { 'accounts': 'accounts_due', 'confirmation statement': 'confirmation_due' };
  // The API serves at most 100 rows a page. A book has no size limit (20261124160100), so every page the first page's total names is read. PRACTICE_MAX_PAGES only stops a
  // malformed total starting endless reads: 2,000 pages is 200,000 rows, 100,000 clients with two dates each. (It was 60 pages, which cut a 3,000-client book short without saying so.)
  var PRACTICE_PAGE = 100, PRACTICE_MAX_PAGES = 2000;

  // One practice row per client and kind -> one row per client with both dates. Only dates the API sent are used; an unknown kind is left out; a repeated
  // client and kind keeps the earlier date. Anything that is not an object is skipped. Never throws.
  function fromPractice(d) {
    d = d && typeof d === 'object' ? d : {};
    var by = {}, order = [], s = d.summary && typeof d.summary === 'object' ? d.summary : {};
    (Array.isArray(d.deadlines) ? d.deadlines : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var field = KIND_FIELD[String(r.kind || '').trim().toLowerCase()], crn = String(r.crn == null ? '' : r.crn).trim();
      if (!field || !crn) return;
      var due = parseDay(r.due); if (!due) return;
      var row = by[crn];
      if (!row) { row = by[crn] = { crn: crn, name: String(r.client || '').trim(), accounts_due: null, confirmation_due: null }; order.push(crn); }
      if (!row.name && r.client) row.name = String(r.client).trim();
      if (!row[field] || due < row[field]) row[field] = due;
    });
    var out = { deadlines: order.map(function (c) { return by[c]; }), basis: d.basis || '', as_of: d.as_of || null, read_at: d.read_at || null,
      clients: Number.isInteger(s.clients) ? s.clients : null, not_active: Number.isInteger(s.not_active) ? s.not_active : 0 };
    if (d.mock) out.mock = true;
    if (d.withheld_text) out.withheld_text = d.withheld_text;
    return out;
  }
  // Offsets of the pages still to read after the first one, given the total row count the first page reported. Capped so a bad total cannot start endless reads.
  function practiceOffsets(total, limit) {
    limit = limit > 0 ? limit : PRACTICE_PAGE; total = Number.isInteger(total) && total > 0 ? total : 0;
    var out = [], o = limit; while (o < total && out.length < PRACTICE_MAX_PAGES - 1) { out.push(o); o += limit; } return out;
  }
  // Pages of rows (each the API's own payload) -> one adapted payload. The first page carries the basis, summary and flags.
  function joinPractice(pages) {
    pages = (pages || []).filter(function (p) { return p && typeof p === 'object'; });
    if (!pages.length) return fromPractice({});
    var merged = Object.assign({}, pages[0], { deadlines: [].concat.apply([], pages.map(function (p) { return Array.isArray(p.deadlines) ? p.deadlines : []; })) });
    return fromPractice(merged);
  }
  return { PRACTICE_PAGE: PRACTICE_PAGE, fromPractice: fromPractice, practiceOffsets: practiceOffsets, joinPractice: joinPractice, OBLIGATIONS: OBLIGATIONS, COLUMNS: COLUMNS, parseDay: parseDay, formatDay: formatDay, buildBoard: buildBoard, draftChase: draftChase, todayOf: todayOf };
});
