// Accountapoint portal: the "Your progress" start page for applicants and clients, the client-or-practice wording, the one-time "You're live" welcome and the
// resume of documents saved during sign-up. Pure string and decision functions (unit-tested in api/tests/signup-onboarding.test.js) plus two small DOM mounts.
// External file, no inline script. Everything shown comes from GET /api/onboarding, GET /api/me and the browser's own saved documents; nothing is invented here.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.ApStart = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var ACTIVE = ['active', 'provisional_active'];
  var isActive = function (a) { return !!a && ACTIVE.indexOf(a.status) !== -1; };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // Practice staff and agents see the practice desk wording; everyone else (clients, applicants, an unknown login) sees client wording.
  var isPracticeSide = function (role) { return role === 'practice' || role === 'agent'; };
  // The start page is for applicants and clients with a real account status; never for the practice desk.
  var showsTracker = function (role, account) { return !isPracticeSide(role) && !!(account && account.status); };

  var PRACTICE_CONTEXT = 'Accountapoint Corporate Services Ltd · SC902004. Each view shows when its data was last updated.';
  // Header wording for a login. The practice keeps its own wording and company line; a client sees client wording and their own company name (or nothing).
  function wording(role, account) {
    if (isPracticeSide(role)) return { tag: 'Your practice', root: 'Your practice', home: 'Practice home', context: PRACTICE_CONTEXT };
    var co = account && account.company ? String(account.company).trim() : '';
    return { tag: 'Client portal', root: 'Your account', home: 'Your progress', context: (co ? co + '. ' : '') + 'Each view shows when its data was last updated.' };
  }
  var SIGNED_OUT = { tag: 'Client and practice portal', root: 'Your practice', home: 'Practice home', context: PRACTICE_CONTEXT };

  var STATE_LABEL = { done: 'Done', current: 'Needed from you', waiting: 'With us', todo: 'Later', skipped: 'Not needed', unknown: 'Not recorded yet' };
  var STATE_CLASS = { done: 'on' };
  // Which tab a step's action opens. Only Documents exists for an applicant, so only document steps get a button.
  var DOC_STEPS = { kyc: 1, documents: 1 };

  function stepsHtml(steps) {
    return '<ol class="tracker">' + steps.map(function (s) {
      var st = STATE_LABEL[s.state] ? s.state : 'unknown';
      return '<li class="tr-' + esc(st) + '"><span class="pill' + (STATE_CLASS[st] ? ' ' + STATE_CLASS[st] : '') + '">' + esc(STATE_LABEL[st]) + '</span> <b>' + esc(s.n + '. ' + s.title) + '</b>' +
        (s.detail ? '<span class="note"> ' + esc(s.detail) + '</span>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  // The "what we need next" block: current steps in order. A document step gets the upload button.
  function needsHtml(steps) {
    var cur = steps.filter(function (s) { return s.state === 'current'; });
    if (!cur.length) return '<p class="note">There is nothing we are waiting for from you right now.</p>';
    var docs = cur.some(function (s) { return DOC_STEPS[s.key]; }), conn = cur.some(function (s) { return s.key === 'connect'; });
    return '<ul>' + cur.map(function (s) { return '<li><b>' + esc(s.title) + '</b>: ' + esc(s.detail) + '</li>'; }).join('') + '</ul>' +
      (docs ? '<p><button class="btn" type="button" data-act="docs">Upload documents</button></p>' : '') +
      (conn ? '<p><button class="btn" type="button" data-act="connections">Open Connections</button></p>' : '');   // ap-golive-connectors: the onboarding checklist opens the one Connections room
  }
  // What happens next and roughly when. Plain statements of our process; the time is a typical range, not a promise, and it says so.
  function nextHtml(account, steps) {
    if (isActive(account)) return '<p class="note">Your account is active. Your adviser takes you through your first briefing, and you can add documents in the Documents tab at any time.</p>';
    var kycWaiting = steps.some(function (s) { return s.key === 'kyc' && s.state === 'waiting'; });
    var kycNeeded = steps.some(function (s) { return s.key === 'kyc' && s.state === 'current'; });
    return '<ol><li>' + (kycNeeded ? 'Once we have your photo ID and proof of address, we check them and the company.' : kycWaiting ? 'We are checking your identity documents, then the company and the people you listed.' : 'We check the company and the people you listed.') + '</li>' +
      '<li>Checks usually take a few working days. That is typical, not a promise: a request for more information can take longer.</li>' +
      '<li>When they are complete your account is switched on and this page tells you. Nothing is switched on or charged without your say-so.</li></ol>';
  }
  // d: GET /api/onboarding body ({steps, ref, status, uploads}); account: from /api/me. Returns the page HTML.
  function trackerHtml(d, account) {
    var steps = d && Array.isArray(d.steps) ? d.steps : [], a = account || {};
    var who = ((a.first || '') + '').trim();
    return '<div class="card"><h2>' + (isActive(a) ? 'Your account is active' : 'Your application is being checked') + (who ? ', ' + esc(who) : '') + '</h2>' +
      (d && d.ref ? '<p class="note">Your reference is <b>' + esc(d.ref) + '</b>. Quote it if you contact us.</p>' : '') +
      '<p><button class="btn g" type="button" data-act="ask">Ask our adviser</button></p></div>' +
      '<div class="card"><h3>What we need from you next</h3>' + needsHtml(steps) + '</div>' +
      '<div class="card"><h3>Your progress</h3>' + stepsHtml(steps) + '</div>' +
      '<div class="card"><h3>What happens next</h3>' + nextHtml(a, steps) + '</div>';
  }
  function welcomeHtml(account) {
    var who = account && account.first ? ', ' + esc(account.first) : '';
    return '<div class="card welcome" role="status"><h2>You\'re live' + who + '</h2><p>Your checks are complete and your account is active. Here is where to start:</p>' +
      '<ul><li>Add or update your documents in the Documents tab.</li><li>Ask our adviser about banking, payroll or anything else you want set up.</li></ul>' +
      '<p><button class="btn" type="button" data-act="docs">Open Documents</button> <button class="btn g" type="button" data-act="ask">Ask our adviser</button> <button class="btn g" type="button" data-act="dismiss">Got it</button></p></div>';
  }

  // One-time welcome. storage: {get(k), set(k, v)} that may throw or be absent (private window), in which case there is no welcome rather than a welcome on every load.
  // Per browser: the state is 'held' while the account is not active, 'welcomed' once the welcome has been shown. A client first seen already active is welcomed once too.
  function welcomeDue(storage, account, role) {
    try {
      if (!storage || !account || isPracticeSide(role) || !account.status) return false;
      var key = 'ap-portal-state:' + (account.ref || String(account.email || '').toLowerCase()); if (key.length < 20) return false;
      var prev = storage.get(key);
      if (!isActive(account)) { if (prev !== 'held') storage.set(key, 'held'); return false; }
      return prev !== 'welcomed';
    } catch (e) { return false; }
  }
  function markWelcomed(storage, account) {
    try { storage.set('ap-portal-state:' + (account.ref || String(account.email || '').toLowerCase()), 'welcomed'); } catch (e) { /* nothing to remember */ }
  }

  // ---- Documents saved during sign-up ----
  function labelOf(stash, rec) { return (stash.LABEL && stash.LABEL[rec.kind]) || 'Document'; }
  function bar(el, html, hidden) { el.innerHTML = html; el.hidden = !!hidden; }
  // Uploads whatever this browser saved for this account's email, showing progress, and a retry for failures. el: the status bar element.
  // deps: {stash (ApDocStash), onUploaded()} . Never throws; with no saved documents the bar stays hidden.
  function resumeDocs(el, account, deps) {
    var stash = deps.stash; if (!stash || !el || !account || !account.email) return Promise.resolve();
    function run() {
      return stash.list(account.email).then(function (recs) {
        if (!recs.length) { bar(el, '', true); return; }
        bar(el, '<p><b>Uploading the documents you chose when you applied</b></p><p class="note" role="status">Uploading 1 of ' + recs.length + '…</p>', false);
        return stash.upload(recs, function (p) {
          bar(el, '<p><b>Uploading the documents you chose when you applied</b></p><p class="note" role="status">Uploading ' + (p.done + 1) + ' of ' + p.total + ': ' + esc(p.name) + '…</p>', false);
        }).then(function (r) {
          var html = '';
          if (r.uploaded.length) html += '<p class="note-ok" role="status">' + (r.uploaded.length === 1 ? '1 document' : r.uploaded.length + ' documents') + ' uploaded: ' + r.uploaded.map(function (x) { return esc(labelOf(stash, x)); }).join(', ') + '.</p>';
          if (r.refused.length) html += '<p class="err" role="alert">We could not accept ' + r.refused.map(function (x) { return esc(x.name); }).join(', ') + ' (it must be a PDF, JPG or PNG of 10 MB or less). Add it again in the Documents tab.</p>';
          if (r.failed.length) html += '<p class="err" role="alert">' + (r.signedOut ? 'You were signed out before ' : 'Did not upload: ') + r.failed.map(function (x) { return esc(labelOf(stash, x) + ' (' + x.name + ')'); }).join(', ') + (r.signedOut ? ' finished uploading. Sign in again and they will upload.' : '.') + '</p>' + (r.signedOut ? '' : '<p><button class="btn" type="button" data-act="retry-stash">Try again</button></p>');
          bar(el, html, !html);
          if (r.uploaded.length && deps.onUploaded) deps.onUploaded();
        });
      }).catch(function () { bar(el, '', true); });
    }
    el.onclick = function (e) { var t = e.target && e.target.closest ? e.target.closest('[data-act="retry-stash"]') : null; if (t) run(); };
    return run();
  }
  // Shown at sign-in time if the applicant's browser cannot keep files: handled in js/onboarding.js (plain words at the confirm step).
  return { isActive: isActive, isPracticeSide: isPracticeSide, showsTracker: showsTracker, wording: wording, SIGNED_OUT: SIGNED_OUT, trackerHtml: trackerHtml, welcomeHtml: welcomeHtml, welcomeDue: welcomeDue, markWelcomed: markWelcomed, resumeDocs: resumeDocs, stepsHtml: stepsHtml, needsHtml: needsHtml, nextHtml: nextHtml };
});
