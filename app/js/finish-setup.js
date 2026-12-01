// Accountapoint portal: "Finish your setup". One screen for a newly signed-in client: what is left to do, in plain English, one button each, with progress.
// Items: send your documents, identity checks, connect your accounts, practice registrations, terms. Each reads its own endpoint; an endpoint that is missing, not switched on or
// failing shows "Not available yet" for that item and never an error for the page (the other four still work). Pure string/decision functions (unit-tested in
// api/tests/ap-kyc-checklist.test.js) plus one DOM mount. External file, no inline script (CSP script-src 'self'). Nothing is invented here: every state comes from an API answer.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.ApFinish = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  // Where the buttons go. A same-origin path only. The portal opens the tab named in the hash; an API answer may carry its own `link`, which wins when it is a safe path (none does today).
  var LINKS = { connect: '/portal.html#connections', registrations: '/portal.html#registrations', terms: '/portal.html#terms' }; // portal tab ids (portal.js TABS): connections, registrations, terms
  var safeLink = function (u, fallback) { return typeof u === 'string' && /^\/[A-Za-z0-9._~\/-]*(\?[A-Za-z0-9._~=&%-]*)?(#[A-Za-z0-9._~-]*)?$/.test(u) && u.indexOf('//') !== 0 ? u : fallback; };
  var PILL = { done: 'Done', todo: 'To do', waiting: 'With us', na: 'Not available yet' };

  // res: { state: 'ok' | 'na', data } . 'na' is any failure: 404, 503, 5xx, a network error, a body that is not what we expect.
  var ok = function (r) { return !!r && r.state === 'ok' && r.data && typeof r.data === 'object'; };

  function documentsItem(r) {
    var base = { key: 'documents', title: 'Send your documents' };
    if (!ok(r) || r.data.available === false || !r.data.documents) return mk(base, 'na', 'We cannot show your documents just now.');
    var d = r.data.documents, req = Array.isArray(d.required) ? d.required : [], left = req.filter(function (x) { return !x.received; });
    if (!r.data.application || !req.length) return mk(base, 'na', 'We need the people on your application first.');
    if (!left.length) return mk(base, 'done', 'Photo ID and proof of address received for everyone on your application.', { upload: false });
    return mk(base, 'todo', left.length + (left.length === 1 ? ' document' : ' documents') + ' to send: a photo ID and proof of address (under 3 months old) for each person.', { upload: true, left: left });
  }
  function identityItem(r) {
    var base = { key: 'identity', title: 'Identity checks' };
    if (!ok(r) || r.data.available === false || !r.data.summary) return mk(base, 'na', 'We cannot show your checks just now.');
    var s = r.data.summary;
    if (s.state === 'complete') return mk(base, 'done', 'Complete. Nothing more for you to do.');
    if (s.state === 'attention') return mk(base, 'todo', 'A document needs replacing. Send a clearer copy above.');
    if (s.state === 'documents_needed') return mk(base, 'todo', 'Starts as soon as your documents are in.');
    if (s.state === 'in_progress') return mk(base, 'waiting', 'Your documents are in and our team is completing the checks. Usually a few working days.');
    return mk(base, 'na', 'We need the people on your application first.');
  }
  // Real response shapes (api/src/lib/clientsafe.js, the handlers in handlers.js, registrations.js and terms.js):
  //   GET /api/connections        { tools, connections: [{ tool, status, requested_at }], sources: [{ source, label, status: connected | not_connected | error, connected_at, detail }], read_at }
  //                               `sources` is the live state and is empty until the account is active; `connections` is the list of requests the person made.
  //   GET /api/practice/registrations  { as_of, filled, can_edit, registration, checked_at, updated_at, updated_by, history, read_at }  (practice logins only: a client login gets 403, read as "not available")
  //   GET /api/terms/status       { as_of, role, ready, documents: [{ id, title, version, kind: accept | reference, accepted, outdated, ready, missing, ... }], read_at }
  function connectItem(r) {
    var base = { key: 'connect', title: 'Connect your accounts' }, link = { href: LINKS.connect, cta: 'Open connections' };
    if (!ok(r) || (!Array.isArray(r.data.sources) && !Array.isArray(r.data.connections))) return mk(base, 'na', 'We cannot show your connections just now.');
    var src = Array.isArray(r.data.sources) ? r.data.sources : [], asked = Array.isArray(r.data.connections) ? r.data.connections : [];
    var up = src.filter(function (x) { return x && x.status === 'connected'; }), bad = src.filter(function (x) { return x && x.status === 'error'; });
    if (up.length) return mk(base, 'done', up.length + (up.length === 1 ? ' account is' : ' accounts are') + ' connected.' + (bad.length ? ' ' + bad.length + (bad.length === 1 ? ' needs' : ' need') + ' attention.' : ''), { href: LINKS.connect, cta: bad.length ? 'Fix a connection' : 'Add another' });
    if (src.length) return mk(base, 'todo', bad.length ? 'A connection needs attention. Open Connections to fix it.' : 'Link your HMRC, FreeAgent or Xero account so we can work from live figures.', link);
    // no live sources: the Connections room opens once the account is active, so there is nothing to click yet
    if (asked.length) return mk(base, 'waiting', 'You asked us to connect ' + asked.length + (asked.length === 1 ? ' account' : ' accounts') + '. We will do it with you.');
    return mk(base, 'waiting', 'Connections open once your adviser has activated your account.');
  }
  function registrationsItem(r) {
    var base = { key: 'registrations', title: 'Practice registrations' };
    if (!ok(r) || typeof r.data.filled !== 'boolean') return mk(base, 'na', 'This is not available yet.');
    var link = safeLink(r.data.link, LINKS.registrations);
    if (r.data.filled) return mk(base, 'done', r.data.checked_at ? 'Recorded and checked by our team.' : 'Recorded. Our team checks them against the registers before they are shown to anyone.', { href: link, cta: 'Review' });
    return mk(base, 'todo', 'Tell us which supervisory and professional registrations you hold. It takes a few minutes and you can add them at any time.', { href: link, cta: 'Add registrations' });
  }
  function termsItem(r) {
    var base = { key: 'terms', title: 'Terms' };
    if (!ok(r) || !Array.isArray(r.data.documents)) return mk(base, 'na', 'This is not available yet.');
    var link = safeLink(r.data.link, LINKS.terms), need = r.data.documents.filter(function (d) { return d && d.kind === 'accept'; });
    if (!need.length) return mk(base, 'na', 'This is not available yet.');
    if (need.every(function (d) { return d.accepted === true; })) return mk(base, 'done', 'You have accepted the current terms.', { href: link, cta: 'Read them' });
    if (need.some(function (d) { return d.accepted !== true && d.ready === false; })) return mk(base, 'waiting', 'The terms are being prepared. They open here once they are ready to accept.', { href: link, cta: 'Open terms' });
    return mk(base, 'todo', need.some(function (d) { return d.outdated === true; }) ? 'The terms have changed. Read and accept the new version.' : 'Read and accept the terms of service so we can start work.', { href: link, cta: 'Read and accept' });
  }
  function mk(base, state, text, extra) { var o = { key: base.key, title: base.title, state: state, text: text }; if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k]; return o; }

  // inputs: { kyc, connections, registrations, terms }, each a res. Returns { items, done, total, percent }. Items that are not available yet do not count towards the total.
  function build(inputs) {
    var i = inputs || {};
    var items = [documentsItem(i.kyc), identityItem(i.kyc), connectItem(i.connections), registrationsItem(i.registrations), termsItem(i.terms)];
    var live = items.filter(function (x) { return x.state !== 'na'; }), done = live.filter(function (x) { return x.state === 'done'; }).length;
    return { items: items, done: done, total: live.length, percent: live.length ? Math.round(100 * done / live.length) : 0 };
  }

  function uploadHtml(left) {
    // one file input per missing document, labelled with the person, so a director who is not the account holder is uploaded against their own name
    return '<div class="fs-up">' + left.map(function (x) {
      var id = 'fs-' + esc(x.person) + '-' + esc(x.kind);
      return '<div class="fs-file"><label for="' + id + '"><b>' + esc(x.label) + '</b> for ' + esc(x.name) + '</label>' +
        '<input id="' + id + '" type="file" accept=".pdf,.jpg,.jpeg,.png" data-fs-person="' + esc(x.person) + '" data-fs-kind="' + esc(x.kind) + '"><span class="note" role="status" id="' + id + '-s"></span></div>';
    }).join('') + '<p class="note">PDF, JPG or PNG, up to 10 MB each. Files go to a private store that only you and our compliance team can open.</p></div>';
  }
  function itemHtml(x) {
    var action = x.upload ? '' : x.href ? '<a class="btn' + (x.state === 'done' ? ' g' : '') + '" href="' + esc(x.href) + '">' + esc(x.cta || 'Open') + '</a>' : '';
    return '<li class="fs-item fs-' + esc(x.state) + '" data-fs-item="' + esc(x.key) + '"><div class="fs-head"><span class="pill fs-pill-' + esc(x.state) + '">' + esc(PILL[x.state]) + '</span> <b>' + esc(x.title) + '</b></div>' +
      '<p class="fs-text">' + esc(x.text) + '</p>' + (x.upload && x.left ? uploadHtml(x.left) : '') + (action ? '<p class="fs-act">' + action + '</p>' : '') + '</li>';
  }
  function html(model) {
    var m = model || build({});
    var head = m.total ? m.done + ' of ' + m.total + ' done' : 'Nothing to show yet';
    return '<div class="card fs-card"><h2>Finish your setup</h2>' +
      '<p class="fs-prog" role="status"><progress class="fs-bar" max="100" value="' + m.percent + '" aria-label="Setup progress">' + m.percent + '%</progress> <b>' + esc(head) + '</b></p>' +
      '<ul class="fs-list">' + m.items.map(itemHtml).join('') + '</ul></div>';
  }

  // ---- DOM ----------------------------------------------------------------------------------------------------------------------------------------------------------
  function get(path, doFetch) {
    return doFetch('/api/' + path, { credentials: 'same-origin' }).then(function (r) {
      if (r.status === 401) return { state: 'na', signedOut: true };
      if (!r.ok) return { state: 'na', status: r.status };
      return r.json().then(function (d) { return d && typeof d === 'object' && !Array.isArray(d) ? { state: 'ok', data: d } : { state: 'na' }; }, function () { return { state: 'na' }; });
    }, function () { return { state: 'na' }; });
  }
  function loadAll(doFetch) {
    return Promise.all([get('kyc/status', doFetch), get('connections', doFetch), get('practice/registrations', doFetch), get('terms/status', doFetch)]).then(function (a) {
      return { kyc: a[0], connections: a[1], registrations: a[2], terms: a[3] };
    });
  }
  // el: the container. o: { onSignedOut(), fetch } . Draws now (loading), then the checklist. Returns a promise that resolves when drawn. Never rejects.
  function mount(el, o) {
    o = o || {}; var doFetch = o.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    if (!el || !doFetch) return Promise.resolve();
    var ran = false;
    function draw(inputs) { el.innerHTML = html(build(inputs)); }
    function refresh() {
      return loadAll(doFetch).then(function (inputs) {
        if (inputs.kyc.signedOut && o.onSignedOut) return o.onSignedOut();
        draw(inputs);
        // Documents are all in and the checks are not up to date (none run, or a file arrived after the last run): start them once, quietly. The result shows on the next refresh; a failure leaves the item as it was.
        var d = inputs.kyc.data;
        if (!ran && ok(inputs.kyc) && d.application && d.documents && d.documents.complete && d.needs_run) {
          ran = true; doFetch('/api/kyc/run', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(function (r) { if (r.ok) refresh(); }, function () { /* leave it */ });
        }
      }, function () { /* leave what is drawn */ });
    }
    el.innerHTML = '<div class="card fs-card"><h2>Finish your setup</h2><p class="note" role="status">Loading…</p></div>';
    el.addEventListener('change', function (e) {
      var inp = e.target && e.target.matches && e.target.matches('input[data-fs-kind]') ? e.target : null; if (!inp || !inp.files || !inp.files[0]) return;
      var f = inp.files[0], s = el.querySelector('#' + inp.id + '-s'), say = function (t) { if (s) s.textContent = t; };
      if (f.size > 10 * 1024 * 1024) return say('That file is over 10 MB. Choose a smaller one.');
      say('Sending…'); inp.disabled = true;
      doFetch('/api/kyc/upload?kind=' + encodeURIComponent(inp.getAttribute('data-fs-kind')) + '&person=' + encodeURIComponent(inp.getAttribute('data-fs-person')) + '&name=' + encodeURIComponent(f.name),
        { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f }).then(function (r) {
        if (r.ok) { say('Received.'); ran = false; return refresh(); }
        inp.disabled = false; say(r.status === 415 ? 'Please send a PDF, JPG or PNG.' : r.status === 413 ? 'That file is over 10 MB.' : r.status === 401 ? 'You were signed out. Sign in again.' : r.status === 503 ? 'Uploads are not available yet.' : 'That did not send. Please try again.');
      }, function () { inp.disabled = false; say('Network problem. Please try again.'); });
    });
    return refresh();
  }
  return { build: build, html: html, mount: mount, LINKS: LINKS, documentsItem: documentsItem, identityItem: identityItem, connectItem: connectItem, registrationsItem: registrationsItem, termsItem: termsItem, safeLink: safeLink };
});
