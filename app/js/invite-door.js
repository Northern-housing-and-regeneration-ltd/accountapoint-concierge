// Invite door (browser side). The emailed link is portal.html#invite=<token>&kind=client|staff. The token is a one-time secret: it is read from the URL fragment, the fragment is removed from the address bar AT ONCE
// (history.replaceState), and the token is kept in this browser's localStorage for ONE HOUR at most (never a cookie, never logged): an invited person with no login asks for a set-password link, and that emailed link opens a NEW tab,
// which sessionStorage would not reach. An expired entry is removed when read. After sign-in it goes to the server once, then it is cleared.
// Pure apart from the window/storage/api handed in, so api/tests/ap-invite-door.test.js drives it without a browser.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.ApInvite = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var KEY = 'ap.invite', TOKEN = /^[0-9a-f]{64}$/, KINDS = ['client', 'staff'];
  var TTL = 60 * 60 * 1000;
  var WAITING = 'New here? Set up your access using the email address this invitation was sent to. Already have an account? Sign in below.';
  var STARTED = 'Check your email for a link to choose your own password. Open it in this browser to finish setting up your access.';
  var ACCEPTED = 'Your invitation has been accepted.';
  var ACCEPTED_PENDING = 'Your invitation has been accepted. Your portal is not open yet: your practice is finishing your account. Sign in here again when your practice lets you know.';
  var INVALID = 'This invite link is no longer valid. Ask your practice to resend it.';

  function store() { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } }
  function now() { return Date.now(); }
  function parseHash(h) {
    var s = String(h || '').replace(/^#/, ''), out = {};
    s.split('&').forEach(function (p) { var i = p.indexOf('='); if (i > 0) out[p.slice(0, i)] = p.slice(i + 1); });
    return out;
  }
  // Reads the fragment, strips it from the URL, stores a well-formed invite. Returns true when an invite fragment was present (even a malformed one: it is removed all the same).
  function capture(win, st) {
    st = st || store();
    var loc = win && win.location; if (!loc || !/(^|[#&])invite=/.test(String(loc.hash || ''))) return false;
    var q = parseHash(loc.hash), t = String(q.invite || '').toLowerCase(), kind = q.kind || 'client';
    try { if (win.history && win.history.replaceState) win.history.replaceState(null, '', loc.pathname + (loc.search || '')); } catch (e) { /* nothing to do: the token is not echoed anywhere */ }
    if (st && TOKEN.test(t) && KINDS.indexOf(kind) >= 0) { try { st.setItem(KEY, JSON.stringify({ token: t, kind: kind, exp: now() + TTL })); } catch (e) { /* storage refused: the link must be opened again */ } }
    return true;
  }
  function pending(st) {
    st = st || store(); if (!st) return null;
    try {
      var v = JSON.parse(st.getItem(KEY));
      if (v && !(typeof v.exp === 'number' && v.exp > now())) { st.removeItem(KEY); return null; } // expired (or written without an expiry): gone
      return v && TOKEN.test(v.token) && KINDS.indexOf(v.kind) >= 0 ? { token: v.token, kind: v.kind } : null;
    } catch (e) { return null; }
  }
  function clear(st) { st = st || store(); try { if (st) st.removeItem(KEY); } catch (e) { /* nothing */ } }
  // Sends the stored invite to POST /api/invite/accept ONCE, clearing it before the request so a second call (a re-render, a double click) finds nothing. api(path, opt) is portal.js's own helper.
  // Resolves { ok, message }; every refusal reads the same. Only a network failure puts the invite back, so a reload can try again.
  function accept(api, st) {
    st = st || store(); var inv = pending(st);
    if (!inv) return Promise.resolve({ ok: false, none: true, message: '' });
    clear(st);
    return api('invite/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inv) }).then(
      function (r) { return r && r.ok && r.data && r.data.status === 'accepted' ? { ok: true, message: ACCEPTED } : { ok: false, message: INVALID }; },
      function () { try { if (st) st.setItem(KEY, JSON.stringify({ token: inv.token, kind: inv.kind, exp: now() + TTL })); } catch (e) { /* nothing */ } return { ok: false, network: true, message: 'Network problem. Please try again.' }; });
  }
  // A person with no login yet: POST /api/invite/start { email, invite } asks for the standard set-password email. The invite STAYS stored (it is redeemed at sign-in). Every answer but a rate limit or an outage reads the same.
  function start(api, email, st) {
    st = st || store(); var inv = pending(st);
    if (!inv) return Promise.resolve({ ok: false, none: true, message: INVALID });
    return api('invite/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: String(email || '').trim(), invite: inv }) }).then(
      function (r) { return r && r.ok ? { ok: true, message: STARTED } : { ok: false, message: (r && r.data && r.data.error) || 'We could not send the email. Please try again.' }; },
      function () { return { ok: false, network: true, message: 'Network problem. Please try again.' }; });
  }
  return { KEY: KEY, TTL: TTL, WAITING: WAITING, STARTED: STARTED, ACCEPTED: ACCEPTED, ACCEPTED_PENDING: ACCEPTED_PENDING, INVALID: INVALID, capture: capture, pending: pending, clear: clear, accept: accept, start: start, _now: function (f) { now = f; } };
});
