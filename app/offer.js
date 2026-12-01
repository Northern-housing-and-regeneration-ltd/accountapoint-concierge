/* The homepage prices come from /api/offer (the offer AccountaPoint sets in the portal: Prices and adviser). Progressive enhancement: the page ships with its built-in prices and this script only
   replaces them when the fetch succeeds and the answer is well formed; if it fails or is slow, nothing changes and nothing shifts. A confirmed price reads as it is, an option as
   "from £X · to be confirmed", a hidden item disappears. External file: the CSP allows no inline script.
   Markup it reads:  data-offer="key"       a card or tile holding a <b> (the price) and, on a plan, a .plan-p span (the unit); hidden removes the whole element
                     data-offer-text="key"  inline text, replaced by "£14.99 a month" or "from £14.99 a month (to be confirmed)"; data-offer-fmt="amount" gives the amount only
                     data-offer-tbc         shown only while some price on the page is an option
   Other scripts: window.APOffer.item(key), .state(key), .money(pence), .ready (a promise), and the "ap-offer" event on document when the offer has loaded. */
(function (root, factory) {
  var m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m; else { root.APOffer = m; m.startOnEngage(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var BILLING = { one_off: 1, monthly: 1, per_payslip: 1, yearly: 1 }, STATUS = { confirmed: 1, option: 1 };
  var PHRASE = { one_off: ' one-off', monthly: ' a month', per_payslip: ' per payslip', yearly: ' a year' };
  var UNIT = { one_off: 'one-off', monthly: '/ month', per_payslip: '/ payslip', yearly: '/ year' };
  var items = null, bad = {}, listeners = [];
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  function money(pence) { var n = Number(pence); if (!isFinite(n) || n < 0) return ''; var p = Math.round(n), pounds = Math.floor(p / 100), rest = p % 100; return '£' + pounds.toLocaleString('en-GB') + (rest ? '.' + ('0' + rest).slice(-2) : ''); }
  // Only a well-formed item is believed. A malformed one is remembered as bad so the page keeps its built-in text for it (never hides it by mistake).
  function load(data) {
    var map = {}, badKeys = {};
    if (!data || !Array.isArray(data.items) || !data.items.length) return false;
    data.items.forEach(function (i) {
      var k = i && typeof i.product_key === 'string' ? i.product_key : null; if (!k || !/^[a-z][a-z0-9_]{1,39}$/.test(k)) return;
      var ok = typeof i.label === 'string' && i.label && Number.isInteger(i.amount_pence) && i.amount_pence >= 0 && i.amount_pence <= 10000000 && has(BILLING, i.billing) && has(STATUS, i.status);
      if (ok) map[k] = { product_key: k, label: i.label, amount_pence: i.amount_pence, billing: i.billing, status: i.status, note: typeof i.note === 'string' ? i.note : null }; else badKeys[k] = true;
    });
    if (!Object.keys(map).length) return false;
    items = map; bad = badKeys; return true;
  }
  function item(key) { return items && has(items, key) ? items[key] : null; }
  // 'confirmed' | 'option' | 'hidden' | null (not loaded, or the item was malformed: use the built-in text).
  function state(key) { if (!items || has(bad, key)) return null; return has(items, key) ? items[key].status : 'hidden'; }
  function base(i, fmt) { return fmt === 'amount' ? money(i.amount_pence) : money(i.amount_pence) + PHRASE[i.billing]; }
  function phrase(i, fmt) { return i.status === 'option' ? 'from ' + base(i, fmt) + ' (to be confirmed)' : base(i, fmt); }

  function applyDom(doc) {
    if (!items || !doc) return;
    var anyOption = false;
    Array.prototype.forEach.call(doc.querySelectorAll('[data-offer]'), function (el) {
      var key = el.getAttribute('data-offer'), st = state(key); if (st === null) return;
      if (st === 'hidden') { el.hidden = true; return; }
      var i = items[key], b = el.querySelector('b'); if (!b) return;
      el.hidden = false;
      var opt = i.status === 'option'; if (opt) anyOption = true;
      b.textContent = ''; if (opt) { var f = doc.createElement('i'); f.textContent = 'from'; b.appendChild(f); b.appendChild(doc.createTextNode(' ')); }
      b.appendChild(doc.createTextNode(money(i.amount_pence)));
      var span = el.querySelector('.plan-p span'); // a plan states its unit; a tile keeps its own words
      if (span) span.textContent = UNIT[i.billing] + (opt ? ' · to be confirmed' : '');
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-offer-text]'), function (el) {
      var key = el.getAttribute('data-offer-text'), st = state(key); if (st === null) return;
      if (st === 'hidden') { el.textContent = 'price to be confirmed'; return; }
      var i = items[key]; if (i.status === 'option') anyOption = true;
      el.textContent = phrase(i, el.getAttribute('data-offer-fmt'));
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-offer-tbc]'), function (el) { el.hidden = !anyOption; });
  }
  function on(fn) { listeners.push(fn); if (items) fn(); }
  var ready = null;
  function start(fetchImpl, doc, timeoutMs) {
    var f = fetchImpl || (root.fetch && root.fetch.bind(root)); doc = doc === undefined ? root.document : doc;
    if (!f) return Promise.resolve(false);
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, timeoutMs || 5000) : null;
    ready = f('/api/offer', { credentials: 'omit', headers: { Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!load(d)) return false;
        var go = function () { applyDom(doc); listeners.forEach(function (fn) { try { fn(); } catch (e) { /* one listener must not stop the rest */ } }); if (doc && doc.dispatchEvent && typeof root.CustomEvent === 'function') doc.dispatchEvent(new root.CustomEvent('ap-offer')); };
        if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
        return true;
      })
      .catch(function () { return false; })
      .then(function (ok) { if (t) clearTimeout(t); return ok; });
    return ready;
  }
  /* The built-in prices are complete and correct on their own, so the offer is not on the critical path: it is requested on the visitor's first real input (pointer, key, touch or wheel).
     A page opened and left alone, or previewed from static files with no API behind it, makes no request that can fail. Without a document (a test, a worker) it starts at once. */
  function startOnEngage(doc) {
    doc = doc === undefined ? root.document : doc;
    if (!doc || !doc.addEventListener) return start();
    var EV = ['pointerdown', 'keydown', 'touchstart', 'wheel'], done = false;
    function go() { if (done) return; done = true; EV.forEach(function (n) { doc.removeEventListener(n, go, true); }); start(undefined, doc); }
    EV.forEach(function (n) { doc.addEventListener(n, go, { capture: true, passive: true }); });
    return null;
  }
  return { start: start, startOnEngage: startOnEngage, load: load, item: item, state: state, money: money, phrase: phrase, applyDom: applyDom, on: on, get ready() { return ready; }, _reset: function () { items = null; bad = {}; listeners = []; } };
});
