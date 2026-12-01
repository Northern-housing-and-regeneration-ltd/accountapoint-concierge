// Practice referral presentation. The existing API and SQL decide access, consent and commission.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomReferralsModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var PAGE = 50;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clients(d) {
    if (!d || d.mock || !Number.isInteger(d.total) || d.total < 0 || !Array.isArray(d.clients)) return null;
    return d.clients.filter(function (r) { return r && typeof r.crn === 'string' && /^(?:[0-9]{8}|[A-Z]{2}[0-9]{6})$/.test(r.crn); });
  }
  function input(rows, crn, email) {
    if (!Array.isArray(rows) || !rows.some(function (r) { return r.crn === crn; })) return { error: 'Choose a client from this page of your client list.' };
    email = String(email || '').trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter the client’s email address.' };
    return { body: { ch_number: crn, product_key: 'corporate-services', client_email: email } };
  }
  function link(d) {
    if (!d || typeof d.url !== 'string' || d.url.length > 2048) return null;
    try { var u = new URL(d.url); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch (_) { return null; }
  }
  function statement(d) { return !!d && d.mock !== true && d.currency === 'GBP' && Number.isInteger(d.total) && d.total >= 0 && Array.isArray(d.referrals) && d.referrals.every(function (r) { return r && typeof r === 'object' && !Array.isArray(r); }); }
  function status(r) { return ({ terms_pending: 'Rate not approved', awaiting_payment: 'Awaiting payment', closed: 'Closed', recorded: 'Commission recorded' })[r.commission_status] || 'Not confirmed'; }
  function money(r) {
    var n = r.commission_gbp;
    return r.commission_status === 'recorded' && (typeof n === 'number' || typeof n === 'string') && /^\d+(?:\.\d{1,2})?$/.test(String(n)) && Number.isFinite(Number(n)) && Number(n) >= 0
      ? '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Not recorded';
  }
  function statementHtml(d, offset) {
    if (!statement(d)) return '<div class="err" role="alert">Could not read your referral statement. Please try again.</div>';
    if (!d.referrals.length) return '<p class="note">' + (d.total ? 'No referrals on this page.' : 'No consented referrals recorded for your practice yet. Creating a link does not add a referral until the client responds.') + '</p>' + pager(d.total, offset, 'statement');
    return '<div class="tw" tabindex="0" role="region" aria-label="Practice referral statement"><table><thead><tr><th scope="col">Client</th><th scope="col">Company number</th><th scope="col">Status</th><th scope="col">Recorded commission</th></tr></thead><tbody>' + d.referrals.map(function (r) {
      return '<tr><td>' + esc(r.company_name || r.company_number) + '</td><td>' + esc(r.company_number) + '</td><td>' + esc(status(r)) + '</td><td>' + esc(money(r)) + '</td></tr>';
    }).join('') + '</tbody></table></div>' + pager(d.total, offset, 'statement');
  }
  function pager(total, offset, kind) {
    return '<p><button type="button" class="btn g" data-ref-' + kind + '="' + Math.max(0, offset - PAGE) + '"' + (offset === 0 ? ' disabled' : '') + '>Previous</button> ' +
      '<button type="button" class="btn g" data-ref-' + kind + '="' + (offset + PAGE) + '"' + (offset + PAGE >= total ? ' disabled' : '') + '>Next</button></p>';
  }
  return { PAGE: PAGE, esc: esc, clients: clients, input: input, link: link, statement: statement, statementHtml: statementHtml, pager: pager };
});
