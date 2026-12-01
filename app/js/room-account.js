// Accountapoint portal: "Your account" tab. Shows who you are signed in as and the sign-in settings that already exist
// (two-step sign-in, a password reset link). Reads GET /api/me and sends POST /api/forgot with your own email. Nothing is saved here.
(function () {
'use strict';
var D = window.ApDesk, M = window.RoomDeskModel, esc = M.esc;
var LOGIN_KIND = { practice: 'Practice team', client: 'Client' };
var STAFF_EMAIL = 'info@accountapoint-ai.com';

function row(k, v) { return '<div class="ac-rv"><span>' + esc(k) + '</span><span>' + esc(v) + '</span></div>'; }
function view(d) {
  var a = d.account || {}, mfa = d.mfa || {}, name = ((a.first || '') + ' ' + (a.last || '')).trim();
  var kind = LOGIN_KIND[d.role] || '';
  var details = [name ? row('Name', name) : '', a.role ? row('Your role', a.role) : '', a.email ? row('Email', a.email) : '', a.company ? row('Company', a.company) : '',
    kind ? row('Login type', kind) : '', a.ref ? row('Reference', a.ref) : '', a.status ? row('Account', a.status === 'active' ? 'Active' : 'Being checked') : ''].join('');
  var two = mfa.enrolled
    ? '<p><b>Two-step sign-in is on.</b> Each sign-in asks for a 6-digit code from your authenticator app.</p>'
    : '<p><b>Two-step sign-in is not set up.</b> It adds a 6-digit code from an authenticator app on your phone, and it is needed before you connect a source.</p><p><button class="btn" type="button" id="ac-mfa">Set up two-step sign-in</button></p>';
  return D.mockBanner(d) + '<div class="room-tax"><div class="card rt-intro"><h2>Your account</h2><p class="note">Who you are signed in as, and your sign-in settings.</p></div>' +
    '<div class="card"><h3>Your details</h3>' + (details ? '<div class="ac-list">' + details + '</div>' : '<p class="note">No details are held for this login.</p>') + '</div>' +
    '<div class="card"><h3>Sign-in security</h3>' + two +
    '<h4 class="rt-wh">Password</h4><p>We email a link to ' + (a.email ? '<b>' + esc(a.email) + '</b>' : 'your email address') + ' so you can choose a new password.</p>' +
    '<p><button class="btn" type="button" id="ac-pw"' + (a.email ? '' : ' disabled') + '>Email me a password reset link</button></p><div id="ac-out" role="status" aria-live="polite"></div></div>' +
    '<div class="card"><h3>Your team</h3><p>Staff logins are added by our team. Email <b>' + esc(STAFF_EMAIL) + '</b> with each person\'s full name and work email.</p></div>' +
    '<div class="card"><h3>Notifications</h3><p>There are no notification settings to change. What changed across your client book appears in Alerts when you sign in. Alerts are not sent by email or text.</p></div></div>';
}
function mount(el, o) {
  var onSignedOut = o && o.onSignedOut;
  el.innerHTML = '<div class="card"><p class="note" role="status">Loading your account…</p></div>';
  D.api('GET', 'me').then(function (r) {
    if (!r.ok || !r.data || !r.data.account) { var m = D.failure(r, onSignedOut, 'Could not load your account. Please try again.'); el.innerHTML = m ? D.notice('err', m) : ''; return; }
    el.innerHTML = view(r.data);
    var mfa = el.querySelector('#ac-mfa'), pw = el.querySelector('#ac-pw'), out = el.querySelector('#ac-out');
    if (mfa) mfa.addEventListener('click', function () { try { location.hash = 'two-step'; } catch (e) { /* ignore */ } location.reload(); });
    if (pw && window.SendFeedback) { // FL-5139: the standard panel in #ac-out, Resend behind a countdown, double-press guard; the address is the signed-in one
      window.SendFeedback.attach({ trigger: pw, getEmail: function () { return r.data.account.email; }, panelHost: out, allowDifferent: false, scope: 'ap-account-reset', what: 'password reset link', newestOnly: true,
        send: function (email) { return D.api('POST', 'forgot', { email: email }).then(function (x) { return { ok: x.ok, status: x.status, body: x.data || {}, retryAfter: window.SendFeedback.retryAfterOf(x.data, null) }; }, function () { return { ok: false, status: 0 }; }); } });
    } else if (pw) pw.addEventListener('click', function () {
      pw.disabled = true; out.innerHTML = '<p class="note">Sending…</p>';
      D.api('POST', 'forgot', { email: r.data.account.email }).then(function (x) {
        pw.disabled = false;
        out.innerHTML = x.ok ? D.notice('ok', (x.data && x.data.message) || 'If that email has an account, we have sent a link to reset the password. Check your inbox.') : D.notice('err', (x.data && x.data.error) || 'Could not send the link. Please try again.');
      }).catch(function () { pw.disabled = false; out.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
    });
  }).catch(function () { el.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
window.ApRoomAccount = { mount: mount, view: view };
})();
