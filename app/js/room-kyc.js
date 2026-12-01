// Accountapoint portal desk: "Client checks". Practice staff only (GET /api/kyc/desk). For every applicant and client: the business check, and for each person on the application
// identity, address, sanctions and PEP, with the source behind each result and who decided it. Staff run the checks again, and record a decision (ID verified or rejected, a screening
// match cleared) with a note; the API keeps the reviewer's email. A client never sees a screening result: this is the only screen that shows one.
// External file, no inline script. Registers itself with ApDesk (js/room-desk-ui.js) and the rooms registry, so no shared file lists it.
(function (root, factory) {
  var m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m; else { root.ApRoomKyc = m; m.register(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var KIND = { kyb: 'Business (Companies House)', sanctions: 'Sanctions', pep: 'Politically exposed person', identity: 'Photo ID', address: 'Proof of address' };
  var STATUS = { not_run: 'Not run', pending: 'Awaiting review', clear: 'Clear', review: 'Needs review', prohibited: 'Do not proceed', error: 'Could not run', verified: 'Verified', rejected: 'Rejected', not_applicable: 'Not applicable' };
  var GOOD = { clear: 1, verified: 1, not_applicable: 1 }, BAD = { review: 1, prohibited: 1, rejected: 1, error: 1 };
  var DECIDE = { identity: [['verified', 'Verified'], ['rejected', 'Rejected']], address: [['verified', 'Verified'], ['rejected', 'Rejected']], kyb: [['clear', 'Cleared'], ['review', 'Needs review'], ['prohibited', 'Do not proceed']], sanctions: [['clear', 'Cleared'], ['review', 'Needs review'], ['prohibited', 'Do not proceed']], pep: [['clear', 'Cleared'], ['review', 'Needs review'], ['prohibited', 'Do not proceed']] };
  var REASON = { screening_not_configured: 'No sanctions source is connected.', no_pep_source_configured: 'No PEP source is connected.', not_formed: 'Company not formed yet.', company_number_missing: 'No company number on the application.', not_in_register_snapshot: 'Company number not in the register snapshot.', register_unreadable: 'The register could not be read.', unreachable: 'The source did not answer.', name_too_short: 'Name too short to screen.' };
  var when = function (t) { var d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };

  function detailText(c) {
    var d = c.detail || {}, out = [];
    if (d.reason && REASON[d.reason]) out.push(REASON[d.reason]); else if (d.reason) out.push(String(d.reason).replace(/_/g, ' '));
    if (d.hits) out.push(d.hits + (d.hits === 1 ? ' possible match' : ' possible matches') + (d.hit_lists ? ' on ' + d.hit_lists.length + (d.hit_lists.length === 1 ? ' list' : ' lists') : '') + ' (name only)');
    if (d.pep) out.push('PEP topic present');
    if (Array.isArray(d.flags)) d.flags.forEach(function (f) { out.push(String(f).replace(/:/g, ': ').replace(/_/g, ' ')); });
    if (d.engine && d.engine.band) out.push('KYB engine risk band: ' + d.engine.band);
    if (d.basis && c.kind !== 'kyb') out.push('Basis: ' + d.basis);
    return out.join(' ');
  }
  function checkRow(accountId, subject, c) {
    var cls = GOOD[c.status] ? 'ok' : BAD[c.status] ? 'warn' : '';
    var opts = (DECIDE[c.kind] || []).map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
    var who = c.decided_by ? 'Decided by ' + esc(c.decided_by) + (c.decided_at ? ' on ' + esc(when(c.decided_at)) : '') + (c.note ? ': ' + esc(c.note) : '') : '';
    var id = 'kc-' + esc(accountId) + '-' + esc(subject) + '-' + esc(c.kind);
    return '<li class="kc-check"><div class="kc-line"><b>' + esc(KIND[c.kind] || c.kind) + '</b> <span class="pill' + (cls ? ' kc-' + cls : '') + '">' + esc(STATUS[c.status] || c.status) + '</span></div>' +
      '<p class="note kc-detail">' + esc(detailText(c)) + (c.source ? ' Source: ' + esc(c.source) + '.' : '') + (c.run_at ? ' Run ' + esc(when(c.run_at)) + '.' : '') + ' ' + who + '</p>' +
      '<div class="kc-decide"><label class="kc-lab" for="' + id + '-d">Decision</label><select id="' + id + '-d">' + opts + '</select>' +
      '<label class="kc-lab" for="' + id + '-n">Note</label><input id="' + id + '-n" type="text" maxlength="300" autocomplete="off">' +
      '<button type="button" class="btn g" data-kc-review="1" data-account="' + esc(accountId) + '" data-subject="' + esc(subject) + '" data-kind="' + esc(c.kind) + '" data-id="' + id + '">Save decision</button></div></li>';
  }
  function accountHtml(a) {
    var s = a.summary || {};
    var people = (a.people || []).map(function (p) {
      return '<div class="kc-person"><h4>' + esc(p.name) + ' <span class="note">' + esc(p.role || '') + (p.own != null ? ', ' + esc(p.own) + '%' : '') + '</span></h4>' +
        (p.checks.length ? '<ul class="kc-checks">' + p.checks.map(function (c) { return checkRow(a.account_id, p.key, c); }).join('') + '</ul>' : '<p class="note">No checks run yet.</p>') + '</div>';
    }).join('');
    var biz = (a.business_checks || []).length ? '<div class="kc-person"><h4>' + esc(a.company || 'Business') + '</h4><ul class="kc-checks">' + a.business_checks.map(function (c) { return checkRow(a.account_id, 'business', c); }).join('') + '</ul></div>' : '';
    var files = (a.files || []).map(function (f) {
      return '<li><span class="kc-fname">' + esc(f.kind) + (f.subject ? ' (' + esc(f.subject) + ')' : '') + ': ' + esc(f.name) + '</span> <button type="button" class="btn g" data-kc-file="1" data-account="' + esc(a.account_id) + '" data-path="' + esc(f.path) + '">Open</button></li>';
    }).join('');
    return '<div class="card kc-account" data-kc-account="' + esc(a.account_id) + '"><h3>' + esc(a.company || a.email) + ' <span class="note">' + esc(a.ref || '') + '</span></h3>' +
      '<p class="note">' + esc(a.email) + ' · ' + esc(s.text || '') + (s.total ? ' (' + esc(s.done) + ' of ' + esc(s.total) + ' checks complete)' : '') + '</p>' +
      '<p class="note">Files received. Opening a file makes a link that works for 60 seconds, and the opening is logged with your name.</p>' + (files ? '<ul class="kc-files">' + files + '</ul>' : '<p class="note">None yet.</p>') +
      '<p><button type="button" class="btn" data-kc-run="1" data-account="' + esc(a.account_id) + '">Run checks again</button> <span class="note" role="status" data-kc-msg="' + esc(a.account_id) + '"></span></p>' +
      biz + people + '</div>';
  }
  function html(d) {
    var src = d.sources || {}, on = function (b) { return b ? 'on' : 'off'; };
    var head = '<div class="card"><h2>Client checks</h2><p class="note">Business check from the Companies House register, then each person on the application: photo ID and proof of address (you review the files), sanctions and PEP screening. ' +
      'Screening here matches on name only until a date of birth is collected, so a match is a prompt to look, not a finding. Clients never see a screening result.</p>' +
      '<p class="note">Sources: sanctions list ' + on(src.sanctions) + ', PEP ' + on(src.pep) + ', KYB engine ' + on(src.kyb_engine) + '. A source that is off records "Not run", never "Clear".</p></div>';
    var list = Array.isArray(d.accounts) ? d.accounts : [];
    return '<div class="room-kyc">' + (d.mock ? '<div class="warn" role="status">Example data: the portal is running in demo mode.</div>' : '') + head + (list.length ? list.map(accountHtml).join('') : '<div class="card"><p class="note">No applications to check yet.</p></div>') + '</div>';
  }
  function mount(el, o) {
    var D = window.ApDesk; if (!D) { el.innerHTML = '<div class="err" role="alert">Could not load this view. Please try again.</div>'; return; }
    var onSignedOut = o && o.onSignedOut, seq = 0;
    function load() {
      var my = ++seq; el.innerHTML = '<p class="note">Loading…</p>';
      D.api('GET', 'kyc/desk').then(function (r) {
        if (my !== seq) return;
        if (r.status === 401) return onSignedOut && onSignedOut();
        el.innerHTML = r.ok ? html(r.data) : r.status === 503 ? D.notice('warn', 'Client checks are not available yet.') : D.notice(r.status === 403 ? 'warn' : 'err', D.failure(r, null) || 'Could not load client checks.');
      }, function () { if (my === seq) el.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
    }
    el.onclick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null; if (!t) return;
      var msg = function (acc, text) { var m = el.querySelector('[data-kc-msg="' + acc + '"]'); if (m) m.textContent = text; };
      if (t.hasAttribute('data-kc-file')) {
        t.disabled = true; msg(t.dataset.account, 'Opening…');
        D.api('GET', 'kyc/file?account_id=' + encodeURIComponent(t.dataset.account) + '&path=' + encodeURIComponent(t.dataset.path)).then(function (r) {
          t.disabled = false;
          if (r.ok && r.data && typeof r.data.url === 'string' && /^https:\/\//.test(r.data.url)) { msg(t.dataset.account, 'Opened. The link expires in ' + esc(r.data.expires_in || 60) + ' seconds.'); window.open(r.data.url, '_blank', 'noopener'); }
          else msg(t.dataset.account, r.status === 503 ? 'File downloads are not available yet.' : (r.data && r.data.error) || 'Could not open that file.');
        }, function () { t.disabled = false; msg(t.dataset.account, 'Network problem.'); });
      } else if (t.hasAttribute('data-kc-run')) {
        t.disabled = true; msg(t.dataset.account, 'Running…');
        D.api('POST', 'kyc/run', { account_id: t.dataset.account }).then(function (r) { if (r.ok) load(); else { t.disabled = false; msg(t.dataset.account, r.status === 429 ? 'Run a moment ago. Try again later.' : (r.data && r.data.error) || 'Could not run the checks.'); } }, function () { t.disabled = false; msg(t.dataset.account, 'Network problem.'); });
      } else if (t.hasAttribute('data-kc-review')) {
        var id = t.dataset.id, dec = el.querySelector('#' + id + '-d'), note = el.querySelector('#' + id + '-n');
        t.disabled = true;
        D.api('POST', 'kyc/review', { account_id: t.dataset.account, subject_key: t.dataset.subject, check_kind: t.dataset.kind, decision: dec ? dec.value : '', note: note ? note.value : '' }).then(function (r) {
          if (r.ok) load(); else { t.disabled = false; msg(t.dataset.account, (r.data && r.data.error) || 'Could not save that decision.'); }
        }, function () { t.disabled = false; msg(t.dataset.account, 'Network problem.'); });
      }
    };
    load();
  }
  function register(root) {
    if (root.ApDesk && root.ApDesk.ROOMS) root.ApDesk.ROOMS.kyc = 'ApRoomKyc';
    if (root.RoomsRegistry && Array.isArray(root.RoomsRegistry.ROOMS) && !root.RoomsRegistry.ROOMS.some(function (r) { return r.id === 'kyc'; })) {
      root.RoomsRegistry.ROOMS.push({ id: 'kyc', tab: 'kyc', group: 'desk', title: 'Client checks', kind: 'data', purpose: 'Identity, address, business and screening checks for each applicant and client, with the decision you record on each.' });
    }
  }
  return { html: html, accountHtml: accountHtml, detailText: detailText, mount: mount, register: register, KIND: KIND, STATUS: STATUS };
});
