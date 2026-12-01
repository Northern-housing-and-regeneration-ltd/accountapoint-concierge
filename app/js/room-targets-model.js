// Practice targets room: the pure part (no DOM, no network). Query building, wording for each evidence tier and flag, and the
// accountancy takeover checklist. js/room-targets.js draws it; api/tests/targets.test.js tests it.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomTargetsModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PAGE = 25;

  // How each fee figure was reached, in plain words. The tier comes from the read; nothing here is typed by hand per firm.
  var TIERS = {
    filed: { label: 'Filed turnover', firm: 'Turnover as filed at Companies House. The most reliable figure here, still not the practice\'s recurring fees.' },
    employees: { label: 'From employee count', firm: 'Modelled from the filed employee count and a typical fee income per head. Actual fees can vary widely from this estimate.' },
    assets: { label: 'From total assets', firm: 'Modelled from the total assets filed and a typical ratio for accountancy practices. A weak basis: treat as a rough size only.' },
    net_assets: { label: 'From net assets only', firm: 'Modelled from net assets alone. The weakest basis here: treat as a rough size only.' }
  };

  var SORTS = [['priority', 'Strongest succession signals'], ['value_desc', 'Highest value'], ['value_asc', 'Lowest value'], ['name', 'Name']];
  var AGE_BANDS = [['', 'Any age'], ['60-64', 'Oldest director 60 to 64'], ['65-69', 'Oldest director 65 to 69'], ['70+', 'Oldest director 70 or over']];
  var TIER_OPTIONS = [['', 'Any basis'], ['filed', 'Filed turnover'], ['employees', 'From employee count'], ['assets', 'From total assets'], ['net_assets', 'From net assets only']];

  var SHORT = { filed: 'Filed', employees: 'Staff count', assets: 'Assets', net_assets: 'Net assets' };
  function tierShort(t) { return SHORT[t] || 'None'; }
  function tierLabel(t) { return TIERS[t] ? TIERS[t].label : 'No estimate'; }
  function tierNote(t) { return TIERS[t] ? TIERS[t].firm : 'There is not enough filed data to estimate fee income, so no value is shown.'; }
  // The cell for the acquisition pack's HMRC column. A missing key (the stored read has not been applied yet) is unknown and shows blank; an explicit null is "not found".
  function amlCell(s) { return s === 'approved' ? 'Yes' : s === 'listed' ? 'Listed' : s === null ? 'Not found' : ''; }
  function amlLabel(s) { return s === 'approved' ? 'Supervised' : s === 'listed' ? 'Listed, check status' : s === undefined ? 'Not checked' : 'Not found'; }
  function amlNote(s) {
    if (s === undefined) return 'The supervision check was not returned for this firm. Check the HMRC supervised list yourself before approaching.';
    if (s === 'approved') return 'Listed by HMRC as an approved supervised accountancy service provider.';
    if (s === 'listed') return 'Found on the HMRC supervised list, but not as an approved accountancy service provider. Check before relying on it.';
    return 'Not found on the HMRC supervised list. It may be supervised by a professional body instead, or not regulated for this work. Confirm before approaching.';
  }

  function gbp(n) {
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '';
    var v = Math.round(Number(n)), neg = v < 0; v = Math.abs(v);
    return (neg ? '-' : '') + '£' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function valueText(f) { return f && f.value_mid !== null && f.value_mid !== undefined ? gbp(f.value_mid) : (f && f.check ? 'Not shown' : 'No estimate'); }

  // The verification check on a GBP figure (set by the API): a figure is shown only when its check passed. Returns { kind, text } or null when the view carries no check.
  // passed -> "Checked 18 Nov 2026"; pending -> "Being checked"; failed -> "Not shown: <the reasons, in plain words>". The text is plain; the caller escapes it.
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function checkDate(s) { var d = s ? new Date(s) : null; return d && !isNaN(d) && d.getUTCFullYear() > 2000 ? d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : ''; }
  function checkLabel(c) {
    if (!c || typeof c !== 'object') return null;
    if (c.status === 'passed') { var d = checkDate(c.checked_at); return { kind: 'passed', text: d ? 'Checked ' + d : 'Checked' }; }
    if (c.status === 'pending') return { kind: 'pending', text: 'Being checked' };
    if (c.status === 'failed') {
      var r = (Array.isArray(c.reasons) ? c.reasons : []).filter(function (x) { return typeof x === 'string' && x.trim(); }).join(' ');
      return { kind: 'failed', text: 'Not shown: ' + (r || 'the figure did not pass its check.') };
    }
    return null;
  }
  function rangeText(f) { return f && f.value_low !== null && f.value_low !== undefined && f.value_high !== null && f.value_high !== undefined ? gbp(f.value_low) + ' to ' + gbp(f.value_high) : ''; }

  // The signals a firm carries, only where the read found them (the read never claims the opposite).
  function signals(f) {
    var s = [];
    if (f.sole_director) s.push('Sole director: the practice depends on one person');
    if (f.years_trading) s.push('Trading for ' + f.years_trading + (f.years_trading === 1 ? ' year' : ' years'));
    if (f.filings_current) s.push('Its own filings are up to date');
    if (f.age_band) s.push('Oldest director ' + (f.age_band === '70+' ? 'is 70 or over' : f.age_band === 'under 60' ? 'is under 60' : 'is ' + f.age_band.replace('-', ' to ')));
    return s;
  }

  // state -> query string for GET /api/targets. Only values the API accepts are sent; "any" options send nothing.
  function query(state) {
    var st = state || {}, p = [];
    function add(k, v) { if (v !== undefined && v !== null && v !== '') p.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); }
    add('limit', PAGE); add('offset', st.offset > 0 ? st.offset : 0);
    if (st.sort) add('sort', st.sort);
    if (st.tier) add('tier', st.tier);
    if (st.age_band) add('age_band', st.age_band);
    if (st.aml_approved) add('aml_approved', '1');
    if (st.contactable) add('contactable', '1');
    var min = Number(st.min_value), max = Number(st.max_value);
    if (st.min_value !== '' && st.min_value !== undefined && isFinite(min) && min >= 0) add('min_value', Math.round(min));
    if (st.max_value !== '' && st.max_value !== undefined && isFinite(max) && max >= 0) add('max_value', Math.round(max));
    return p.join('&');
  }

  function pageInfo(total, offset, count) {
    var t = Number(total) || 0, o = Number(offset) || 0, c = Number(count) || 0;
    return { from: c ? o + 1 : 0, to: o + c, total: t, hasPrev: o > 0, hasNext: o + c < t, prev: Math.max(0, o - PAGE), next: o + PAGE };
  }

  // A general checklist for buying an accountancy practice. It names what to ask the seller for; it is not advice.
  var CHECKLIST = [
    { title: 'Fees', ask: 'Recurring fees by client for the last three years, split from one-off work. This replaces the estimate on this screen.' },
    { title: 'Clients', ask: 'The client list with fee, services and how long each has been a client; the share of fees from the ten largest; clients lost in the last three years.' },
    { title: 'People', ask: 'Who holds each client relationship, how long the owner will stay for the handover, and which staff are likely to stay.' },
    { title: 'Work in progress and debtors', ask: 'Unbilled work, aged debtors and how long fees take to collect.' },
    { title: 'Supervision and compliance', ask: 'Who supervises the practice for anti-money-laundering, the nominated officer, the latest review result, the client risk assessments, and how supervision moves to you.' },
    { title: 'Professional indemnity', ask: 'Cover in force, claims history, and run-off cover for the practice being sold.' },
    { title: 'Client consent and records', ask: 'Engagement letters, how clients will be told, and how client files and personal data are moved lawfully.' },
    { title: 'Terms', ask: 'How much is paid on completion, how much is deferred, and how much depends on clients staying. The acquisition pack models 60% cash, 30% deferred and 10% linked to retention.' }
  ];

  // What the system does and does not do today. Only things that exist.
  var DOES = [
    'Screens the UK accountancy practices we hold data on and ranks them by succession signals such as the owner\'s age, a sole director and years trading.',
    'Estimates fee income from filed data and says how each estimate was reached, so a rough guess is never shown as a fact.',
    'Checks each firm is active at Companies House and whether it is on the HMRC supervised list.',
    'Keeps contact details and drafted letters behind your approval. Nothing is sent from this screen.'
  ];
  var DOES_NOT = [
    'See a practice\'s real fees, clients or retention. Those come from the seller during diligence.',
    'Make or recommend an offer. Every value here is an estimate, not an offer.'
  ];

  return { PAGE: PAGE, TIERS: TIERS, SORTS: SORTS, AGE_BANDS: AGE_BANDS, TIER_OPTIONS: TIER_OPTIONS, CHECKLIST: CHECKLIST, DOES: DOES, DOES_NOT: DOES_NOT,
    tierShort: tierShort, checkLabel: checkLabel, amlCell: amlCell, tierLabel: tierLabel, tierNote: tierNote, amlLabel: amlLabel, amlNote: amlNote, gbp: gbp, valueText: valueText, rangeText: rangeText, signals: signals, query: query, pageInfo: pageInfo };
});
