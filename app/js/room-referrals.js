// A practice-only door onto the existing referral link and statement APIs. No mail or checkout is sent here.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else { root.ApRoomReferrals = m; m.register(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function mount(el, opts) {
    var D = window.ApDesk, M = window.RoomReferralsModel;
    if (!D || !M) { el.innerHTML = '<div class="err" role="alert">Could not load referrals. Please try again.</div>'; return; }
    var rows = null, clientSeq = 0, statementSeq = 0, stopped = false, busy = false;
    el.innerHTML = '<section data-ref-room><div class="card"><h2>Referrals and commission</h2><p class="note">Create a corporate-services consent link for a client on your list. The client chooses whether to agree on the consent page. Nothing is emailed, charged or paid from this screen.</p>' +
      '<p class="note">Commission depends on approved terms and a matched payment. A link is not an earnings promise. A recorded commission is not proof of a payout.</p></div>' +
      '<div class="card"><h3>Create a consent link</h3><div data-ref-clients aria-live="polite"></div><div data-ref-result aria-live="polite"></div></div>' +
      '<div class="card"><h3>Your practice statement</h3><p class="note">Only consented referrals for this practice appear here. Rates stay unapproved until the agreed terms are recorded.</p><p><button type="button" class="btn g" data-ref-refresh>Refresh statement</button></p><div data-ref-statement aria-live="polite"></div></div></section>';
    var view = el.querySelector('[data-ref-room]');
    function alive() { return !stopped && el.isConnected !== false && el.querySelector('[data-ref-room]') === view; }
    function node(s) { return view.querySelector(s); }
    function clearLink() { node('[data-ref-result]').innerHTML = ''; }
    function error(r, fallback) {
      if (r.status === 401 || r.status === 403) {
        stopped = true; rows = null; el.innerHTML = r.status === 403 ? D.notice('warn', 'This view needs an active practice login.') : '';
        if (r.status === 401 && opts && opts.onSignedOut) opts.onSignedOut();
        return null;
      }
      return r.status === 429 ? 'Too many requests. Please try again shortly.' : fallback;
    }
    function clients(at) {
      var my = ++clientSeq; rows = null; clearLink(); node('[data-ref-clients]').innerHTML = '<p class="note">Loading your clients…</p>';
      D.api('GET', 'clients?limit=' + M.PAGE + '&offset=' + at).then(function (r) {
        if (!alive() || my !== clientSeq) return;
        if (!r.ok) { var t = error(r, 'Could not load your clients. Reopen this room to try again.'); if (t) node('[data-ref-clients]').innerHTML = D.notice('err', t); return; }
        rows = M.clients(r.data);
        if (rows === null) { node('[data-ref-clients]').innerHTML = D.notice('warn', r.data && r.data.mock ? 'Consent links are unavailable in the sample view.' : 'Could not read your client list. Reopen this room to try again.'); return; }
        if (!rows.length) { node('[data-ref-clients]').innerHTML = '<p class="note">' + (r.data.total ? 'No clients on this page.' : 'Add your clients in the Clients room first.') + '</p>' + M.pager(r.data.total, at, 'clients'); return; }
        node('[data-ref-clients]').innerHTML = '<form data-ref-form><div class="rt-field"><label for="ref-client">Client</label><select id="ref-client" required><option value="">Choose a client</option>' + rows.map(function (r) { return '<option value="' + M.esc(r.crn) + '">' + M.esc((r.name || r.crn) + ' · ' + r.crn) + '</option>'; }).join('') + '</select></div>' +
          '<div class="rt-field"><label for="ref-email">Client email</label><input id="ref-email" type="email" maxlength="254" autocomplete="off" required aria-describedby="ref-email-h"><p class="note" id="ref-email-h">Use the email of the client who will decide on consent.</p></div><button type="submit" class="btn">Create consent link</button><p data-ref-message role="status"></p></form>' + M.pager(r.data.total, at, 'clients');
      }, function () { if (alive() && my === clientSeq) node('[data-ref-clients]').innerHTML = D.notice('err', 'Network problem. Reopen this room to try again.'); });
    }
    var statementAt = 0;
    function statement(at) {
      statementAt = at; var my = ++statementSeq; node('[data-ref-statement]').innerHTML = '<p class="note">Loading your statement…</p>';
      D.api('GET', 'referrals/statement?limit=' + M.PAGE + '&offset=' + at).then(function (r) {
        if (!alive() || my !== statementSeq) return;
        if (!r.ok) { var t = error(r, 'Could not load your statement. Use Refresh statement to try again.'); if (t) node('[data-ref-statement]').innerHTML = D.notice('err', t); return; }
        node('[data-ref-statement]').innerHTML = M.statementHtml(r.data, at);
      }, function () { if (alive() && my === statementSeq) node('[data-ref-statement]').innerHTML = D.notice('err', 'Network problem. Use Refresh statement to try again.'); });
    }
    view.onchange = view.oninput = clearLink;
    view.onclick = function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button') : null; if (!b || b.disabled) return;
      if (b.hasAttribute('data-ref-clients')) { if (!busy) clients(Number(b.getAttribute('data-ref-clients')) || 0); }
      else if (b.hasAttribute('data-ref-statement')) statement(Number(b.getAttribute('data-ref-statement')) || 0);
      else if (b.hasAttribute('data-ref-refresh')) statement(statementAt);
    };
    view.onsubmit = function (e) {
      var f = e.target; if (!f || !f.hasAttribute('data-ref-form')) return; e.preventDefault(); if (busy || !alive()) return;
      clearLink(); var input = M.input(rows, node('#ref-client').value, node('#ref-email').value), message = node('[data-ref-message]');
      if (input.error) { message.textContent = input.error; return; }
      var my = clientSeq, button = f.querySelector('button[type="submit"]'); busy = true; button.disabled = true; message.textContent = 'Creating consent link…';
      D.api('POST', 'referrals/link', input.body).then(function (r) {
        busy = false; if (!alive() || my !== clientSeq) return; button.disabled = false;
        if (!r.ok) { var t = error(r, r.status === 409 ? 'A referral link is not available for this company right now.' : 'Could not create the link. Check the client and email, then try again.'); if (t) message.textContent = t; return; }
        var url = M.link(r.data); if (!url) { message.textContent = 'Could not read the consent link. Please try again.'; return; }
        // If the user changed the recipient while the request ran, never display the previous recipient's link beside the new values.
        if (node('#ref-client').value !== input.body.ch_number || node('#ref-email').value.trim().toLowerCase() !== input.body.client_email) { message.textContent = 'The details changed. Create a link for the current details.'; return; }
        message.textContent = r.data.answered ? 'This client has already responded to this consent request.' : 'Consent link ready. Nothing has been sent.';
        node('[data-ref-result]').innerHTML = '<label for="ref-link">Consent link (select and copy)</label><input id="ref-link" type="url" readonly value="' + M.esc(url) + '"><p class="note">Share it only with the client whose email you entered, using your approved communication process.</p>';
      }, function () { busy = false; if (alive() && my === clientSeq) { button.disabled = false; message.textContent = 'Network problem. No link was displayed. Please try again.'; } });
    };
    clients(0); statement(0);
  }
  function register(root) {
    if (root.ApDesk && root.ApDesk.ROOMS) root.ApDesk.ROOMS.referrals = 'ApRoomReferrals';
    if (root.RoomsRegistry && !root.RoomsRegistry.ROOMS.some(function (r) { return r.id === 'referrals'; })) root.RoomsRegistry.ROOMS.push({ id: 'referrals', tab: 'referrals', group: 'desk', title: 'Referrals and commission', kind: 'data', purpose: 'Create a client consent link and read the referrals and commission recorded for your practice.' });
  }
  return { mount: mount, register: register };
});
