/* Customer credit limit calculator for insurance-credit.html. Same rule and rounding as
   the server-side credit-limit rule (a parity test compares the two). Runs in the
   browser only: nothing typed here is sent anywhere. */
(function () {
  'use strict';
  var HAIR = 2000, COVER = 9000, MAX = 1000000000;   // basis points, basis points, GBP

  function calc(x) {
    if (typeof x !== 'number' || !isFinite(x) || x < 0) return { ok: false, reason: 'invalid_insurer_limit' };
    if (x > MAX) return { ok: false, reason: 'out_of_range' };
    // exact pence from the number's own shortest decimal text, as the server rule does (no x*100 float drift above ~£3e8)
    var m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(x));
    if (!m) return { ok: false, reason: 'invalid_insurer_limit' };
    var ins = BigInt(m[1]) * 100n + BigInt((m[2] || '').padEnd(2, '0') || '0');
    var cust = (ins * BigInt(10000 - HAIR)) / 10000n;
    var pays = (cust * BigInt(COVER)) / 10000n;
    return { ok: true, customer: Number(cust) / 100, pays: Number(pays) / 100, gap: Number(cust - pays) / 100 };
  }
  // typed text -> number: an optional leading £, digits with commas only as whole thousands groups (250,000 yes, 1,2 no),
  // at most 2 decimals; anything else is refused, never guessed
  function parse(t) {
    var s = String(t == null ? '' : t).trim().replace(/^£\s*/, '');
    if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(s)) return NaN;
    return Number(s.replace(/,/g, ''));
  }
  var gbp = function (n) { return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };

  window.apCreditLimit = { calc: calc, parse: parse };
  var inp = document.getElementById('clIn');
  if (!inp) return;
  var err = document.getElementById('clErr'), out = document.getElementById('clOut');
  function run() {
    var raw = inp.value;
    if (!raw.trim()) { err.textContent = ''; out.hidden = true; return; }
    var r = calc(parse(raw));
    if (!r.ok) {
      err.textContent = r.reason === 'out_of_range' ? 'That is above £1,000,000,000. Check the figure.' : 'Enter the limit as a number in pounds, for example 250000.';
      out.hidden = true; return;
    }
    err.textContent = '';
    document.getElementById('clCust').textContent = gbp(r.customer);
    document.getElementById('clPays').textContent = gbp(r.pays);
    document.getElementById('clGap').textContent = gbp(r.gap);
    out.hidden = false;
  }
  inp.addEventListener('input', run);
  document.getElementById('clForm').addEventListener('submit', function (e) { e.preventDefault(); run(); });
})();
