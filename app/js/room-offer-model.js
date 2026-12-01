// Prices and adviser room: wording and checks, no DOM and no network (js/room-offer.js draws it). Pounds are typed, pence are stored; nothing is added up in the browser.
// The server (lib/offer.js, then the database) checks every value again: these checks only make the form kind.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomOfferModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var LIMIT = { label: 80, note: 200, topic: 80, answer: 600, maxAnswers: 30, maxPence: 10000000 };
  var BILLING = [['one_off', 'One-off'], ['monthly', 'Per month'], ['per_payslip', 'Per payslip'], ['yearly', 'Per year']];
  var STATUS = [['confirmed', 'Confirmed'], ['option', 'Option: shown as "from price, to be confirmed"'], ['hidden', 'Hidden: not shown anywhere']];
  var BILL_WORD = { one_off: 'one-off', monthly: 'a month', per_payslip: 'per payslip', yearly: 'a year' };
  var STATUS_WORD = { confirmed: 'Confirmed', option: 'Option', hidden: 'Hidden' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // "14.99", "£14.99", "1,499" -> pence; null when it is not a price. Whole pence only, no float arithmetic.
  function parsePounds(text) {
    var t = String(text == null ? '' : text).replace(/[£\s,]/g, '');
    var m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(t); if (!m) return null;
    var pence = Number(m[1]) * 100 + (m[2] ? Number((m[2] + '0').slice(0, 2)) : 0);
    return pence <= LIMIT.maxPence ? pence : null;
  }
  // 1499 -> "14.99", 24900 -> "249" (the form field); money() adds the pound sign.
  function poundsText(pence) { var n = Number(pence); if (!isFinite(n) || n < 0) return ''; var p = Math.round(n); return p % 100 ? (Math.floor(p / 100) + '.' + ('0' + (p % 100)).slice(-2)) : String(p / 100); }
  function money(pence) { var t = poundsText(pence); return t === '' ? '' : '£' + Number(t.split('.')[0]).toLocaleString('en-GB') + (t.indexOf('.') >= 0 ? '.' + t.split('.')[1] : ''); }
  function priceWords(i) { return i ? money(i.amount_pence) + ' ' + (BILL_WORD[i.billing] || '') : ''; }
  // What the site will say for this item, so the owner sees the effect before saving.
  function preview(i) {
    if (!i || i.status === 'hidden') return 'Not shown on the site or to the adviser.';
    return i.status === 'option' ? 'Shown as "from ' + priceWords(i) + ' · to be confirmed".' : 'Shown as ' + priceWords(i) + '.';
  }
  function countText(text, max) { var n = String(text == null ? '' : text).length; return n + ' of ' + max + ' characters' + (n > max ? ' (too long)' : ''); }
  function checkItem(f) {
    var label = String(f.label || '').trim(), pence = parsePounds(f.price), note = String(f.note || '').trim();
    if (!label || label.length > LIMIT.label) return { field: 'label', error: 'The name must be 1 to ' + LIMIT.label + ' characters.' };
    if (pence === null) return { field: 'amount_pence', error: 'Enter a price in pounds, for example 14.99. Up to £100,000.' };
    if (note.length > LIMIT.note) return { field: 'note', error: 'The note can be up to ' + LIMIT.note + ' characters.' };
    return { body: { item: { product_key: f.product_key, label: label, amount_pence: pence, billing: f.billing, status: f.status, note: note || null } } };
  }
  function checkAnswer(f) {
    var topic = String(f.topic || '').trim(), answer = String(f.answer || '').trim();
    if (!topic || topic.length > LIMIT.topic) return { field: 'topic', error: 'The topic must be 1 to ' + LIMIT.topic + ' characters.' };
    if (!answer || answer.length > LIMIT.answer) return { field: 'answer', error: 'The answer must be 1 to ' + LIMIT.answer + ' characters.' };
    var a = { topic: topic, answer: answer, enabled: !!f.enabled }; if (f.id) a.id = f.id;
    return { body: { answer: a } };
  }
  // One plain sentence for a history row, from the stored before/after.
  function describeChange(h, names) {
    var b = h && h.before || {}, a = h && h.after || {}, nm = (names && names[h.key]) || a.label || b.label || h.topic || '';
    if (h.entity === 'answer') {
      var t = a.topic || b.topic || 'an answer';
      if (h.action === 'insert') return 'Added the answer "' + t + '"' + (a.enabled === false ? ' (off)' : '') + '.';
      if (h.action === 'delete') return 'Deleted the answer "' + t + '".';
      var bits = []; if (a.enabled !== b.enabled) bits.push(a.enabled ? 'turned on' : 'turned off'); if (a.answer !== b.answer || a.topic !== b.topic) bits.push('reworded');
      return 'The answer "' + t + '": ' + (bits.join(', ') || 'saved') + '.';
    }
    var parts = [];
    if (a.label !== b.label) parts.push('name "' + (b.label || '') + '" to "' + (a.label || '') + '"');
    if (a.amount_pence !== b.amount_pence) parts.push('price ' + money(b.amount_pence) + ' to ' + money(a.amount_pence));
    if (a.billing !== b.billing) parts.push('billing ' + (BILL_WORD[b.billing] || '') + ' to ' + (BILL_WORD[a.billing] || ''));
    if (a.status !== b.status) parts.push('status ' + (STATUS_WORD[b.status] || '').toLowerCase() + ' to ' + (STATUS_WORD[a.status] || '').toLowerCase());
    if ((a.note || null) !== (b.note || null)) parts.push('note');
    if (a.sort !== b.sort) parts.push('order');
    return nm + ': ' + (parts.join('; ') || 'saved') + '.';
  }
  return { LIMIT: LIMIT, BILLING: BILLING, STATUS: STATUS, esc: esc, parsePounds: parsePounds, poundsText: poundsText, money: money, priceWords: priceWords, preview: preview, countText: countText, checkItem: checkItem, checkAnswer: checkAnswer, describeChange: describeChange };
});
