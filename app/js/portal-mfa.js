// Portal two-step sign-in and forgot-password screens. External file so the page runs under a CSP with no 'unsafe-inline' script.
// Talks to POST /api/mfa/enrol, /api/mfa/enrol/verify, /api/mfa/verify and /api/forgot. Tokens never reach the browser: the server keeps them in sealed cookies.
(function () {
'use strict';
var $ = function (i) { return document.getElementById(i); };
function call(path, body) {
  return fetch('/api/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' && !Array.isArray(d) ? d : {} }; }); });
}
function show(id, on) { var e = $(id); if (e) e.hidden = !on; }
function say(id, msg) { var e = $(id); if (!e) return; e.textContent = msg || ''; e.hidden = !msg; }
var onVerified = null, onEnrolled = null, onInvite = null, factor = null, wantForgot = false, forgotUi = null;
function view(name) { // which form the sign-in card shows: 'login' | 'mfa' | 'forgot'
  if (forgotUi) forgotUi.hidePanel(); // the "we've sent it" panel belongs to the forgot form only
  show('lf', name === 'login'); show('mf', name === 'mfa'); show('ff', name === 'forgot'); show('forgot-link', name === 'login');
  say('lerr', ''); say('lnote', '');
}
function net(id) { return function () { say(id, 'Network problem. Please try again.'); }; }
function bind() {
  if (!$('mf')) return;
  $('forgot-link').onclick = function () { view('forgot'); if ($('em') && $('em').value) $('fe').value = $('em').value; $('fe').focus(); };
  $('fback').onclick = function () { view('login'); $('em').focus(); };
  $('mback').onclick = function () { view('login'); $('em').focus(); }; // the challenge cookie simply expires after 5 minutes; this only returns to the form
  // FL-5139: after "Send reset link" the form is replaced by the standard panel (masked address, works for a limited time, check spam, only the newest
  // email works, Resend behind a countdown, use a different email). The wording stays neutral: /api/forgot answers the same for an unknown address.
  // No lifetime number: GoTrue's mailer_otp_exp was not readable from here (review LOW-4), so the panel says "a limited time". A new recover call replaces the earlier recovery token, so only the newest link works.
  forgotUi = window.SendFeedback ? window.SendFeedback.attach({
    form: $('ff'), input: $('fe'), errorEl: $('lerr'), scope: 'ap-forgot', what: 'password reset link', newestOnly: true, neutral: true,
    send: window.SendFeedback.fetchSend('/api/forgot'),
    actions: [{ label: 'Back to sign in', onClick: function () { view('login'); $('em').focus(); } }]
  }) : null;
  if (!forgotUi) $('ff').onsubmit = function (e) { e.preventDefault(); var b = e.target.querySelector('button'); b.disabled = true; say('lerr', ''); say('lnote', '');
    call('forgot', { email: $('fe').value }).then(function (r) { b.disabled = false; if (r.ok) say('lnote', r.data.message || 'If that email has an account, we have sent a reset link.'); else say('lerr', r.data.error || 'Could not send the link. Please try again.'); }, function () { b.disabled = false; net('lerr')(); }); };
  $('mf').onsubmit = function (e) { e.preventDefault(); var b = e.target.querySelector('button'); b.disabled = true; say('lerr', '');
    call('mfa/verify', { code: $('mc').value }).then(function (r) { b.disabled = false;
      if (r.data && r.data.invite && onInvite) onInvite(r.data); // the invite carried through two-step sign-in was redeemed (or refused) by the server; portal.js hands its handler to prompt()
      if (r.data && r.data.invite === 'invalid') { $('mc').value = ''; view('login'); return; }
      if (r.ok && r.data.account) { $('mc').value = ''; if (onVerified) onVerified(r.data.account); return; }
      if (r.ok && r.data.invite === 'accepted') { $('mc').value = ''; view('login'); return; }
      if (r.status === 401 && /expired/i.test(r.data.error || '')) { view('login'); say('lerr', r.data.error); return; }
      say('lerr', r.data.error || 'That code is not right.'); $('mc').select(); }, function () { b.disabled = false; net('lerr')(); }); };
  $('ms-go').onclick = function () { var b = $('ms-go'); b.disabled = true; say('ms-err', '');
    call('mfa/enrol').then(function (r) { b.disabled = false;
      if (!r.ok) return say('ms-err', r.status === 409 ? 'Two-step sign-in is already set up. Sign out and sign in again to use it.' : (r.data.error || 'Could not start setup. Please try again.'));
      factor = r.data.factor_id; $('ms-secret').textContent = r.data.secret || '';
      var link = $('ms-link'); if (/^otpauth:\/\/totp\//.test(r.data.otpauth_uri || '')) { link.href = r.data.otpauth_uri; link.hidden = false; } else link.hidden = true;
      var qr = $('ms-qr'); if (/^data:image\/svg\+xml/i.test(r.data.qr || '')) { qr.src = r.data.qr; qr.hidden = false; } else qr.hidden = true;
      show('ms-start', false); show('ms-step', true); $('ms-code').focus(); }, function () { b.disabled = false; net('ms-err')(); }); };
  $('ms-form').onsubmit = function (e) { e.preventDefault(); var b = e.target.querySelector('button'); b.disabled = true; say('ms-err', '');
    call('mfa/enrol/verify', { factor_id: factor, code: $('ms-code').value }).then(function (r) { b.disabled = false;
      if (r.ok) { $('ms-code').value = ''; $('ms-secret').textContent = ''; show('mfa-setup', false); if (onEnrolled) onEnrolled(); return; }
      say('ms-err', r.data.error || 'That code is not right.'); $('ms-code').select(); }, function () { b.disabled = false; net('ms-err')(); }); };
  try { if (typeof location !== 'undefined' && location.hash === '#forgot') { wantForgot = true; view('forgot'); } } catch (e) { /* the form simply starts on sign-in */ }
}
window.ApMfa = {
  prompt: function (cb, inviteCb) { onVerified = cb; onInvite = typeof inviteCb === 'function' ? inviteCb : null; view('mfa'); $('mc').value = ''; $('mc').focus(); },
  setup: function (cb) { onEnrolled = cb; factor = null; say('ms-err', ''); show('ms-step', false); show('ms-start', true); $('ms-go').disabled = false; show('mfa-setup', true); },
  // The first signed-out reset after arriving on /portal.html#forgot ("Send a new reset link" on reset-password.html) keeps the forgot form open; every later reset returns to sign-in.
  reset: function () { show('mfa-setup', false); if ($('mf')) { view(wantForgot ? 'forgot' : 'login'); wantForgot = false; $('mc').value = ''; $('ms-secret').textContent = ''; factor = null; } },
  note: function (msg) { say('lnote', msg); }
};
document.addEventListener('DOMContentLoaded', bind);
})();
