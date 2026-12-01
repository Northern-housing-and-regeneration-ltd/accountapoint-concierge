// Accountapoint portal: "Filing requests" section of the Approvals view. Staff see each drafted filing with its chain status (drafted, approved, sent, decision), read from
// GET /api/approvals/filing, and approve a draft with one click (POST /api/approvals/filing). Approving only records the approval, bound to the exact filing; nothing is sent to
// Companies House from this screen. Until filing is switched on, an approved request shows "Approved, waiting for filing to be switched on". External file: no inline script or handler.
(function () {
'use strict';
var BASE = '/api/approvals/filing';
function call(method, body) {
  var h = { Accept: 'application/json' }; if (body !== undefined) h['Content-Type'] = 'application/json';
  return fetch(BASE, { method: method, credentials: 'same-origin', headers: h, body: body === undefined ? undefined : JSON.stringify(body) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d || {} }; }); });
}
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function when(t) { var d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''; }
// Pure, testable: the label on the button and the one line a finished call says. The button always reads "Approve and file".
var BUTTON = 'Approve and file';
function resultLine(r) {
  if (r.ok && r.data && r.data.request) return r.data.request.headline + '.';
  if (r.status === 409) return 'That request is no longer waiting for approval. The list has been refreshed.';
  if (r.status === 422) return (r.data && r.data.error) || 'That request cannot be approved from here.';
  if (r.status === 403) return 'Only the practice team can approve a filing.';
  if (r.status === 429) return 'Too many attempts. Wait a minute and try again.';
  return (r.data && r.data.error) || 'Could not record the approval. Please try again.';
}
function chain(row) {
  var ol = el('ol', 'steps'); ol.setAttribute('aria-label', 'Filing progress');
  (row.steps || []).forEach(function (s) { var i = el('i', s.state === 'done' ? 'on' : '', s.label + (s.state === 'current' ? ' (now)' : s.state === 'failed' ? ' (stopped)' : '')); i.setAttribute('data-state', s.state); ol.appendChild(i); });
  return ol;
}
function card(row, onApprove) {
  var c = el('div', 'card'); c.setAttribute('data-filing-id', String(row.id));
  c.appendChild(el('h3', '', row.kind_label + (row.ch_number ? ' for ' + row.ch_number : '') + (row.company_name ? ' (' + row.company_name + ')' : '')));
  c.appendChild(chain(row));
  var st = el('p', '', row.headline); st.setAttribute('role', 'status'); st.className = 'note'; c.appendChild(st);
  if (row.detail) c.appendChild(el('p', 'note', row.detail));
  var meta = [row.approved_by ? 'Approved by ' + row.approved_by + (row.approved_at ? ' on ' + when(row.approved_at) : '') : '', row.reference ? 'Reference ' + row.reference : '', row.decided_at ? 'Decision ' + when(row.decided_at) : ''].filter(Boolean).join(' | ');
  if (meta) c.appendChild(el('p', 'note', meta));
  if (row.status === 'draft_pending_approval' && row.presenter_saved === false) {
    var np = el('p', 'note', 'Add your Companies House presenter details on the Connect page first. '); var lk = el('a', 'btn g', 'Open the Connect page'); lk.href = '/connect.html?source=companies_house'; np.appendChild(lk); c.appendChild(np);
  }
  if (row.problem) { var pr = el('p', 'err', row.problem); pr.setAttribute('role', 'alert'); c.appendChild(pr); }
  if (row.can_approve) {
    var f = el('form'); f.setAttribute('aria-label', 'Approve filing ' + row.id);
    f.appendChild(el('p', '', 'This will file: ' + row.will_file));
    f.appendChild(el('p', 'note', 'By approving you declare that there has been no change to the company since its last statement. Approval is recorded under your name and is bound to exactly this filing.'));
    var b = el('button', 'btn', BUTTON); b.type = 'submit';
    var out = el('p', 'note'); out.setAttribute('role', 'status');
    f.appendChild(el('p')).appendChild(b); f.appendChild(out);
    f.onsubmit = function (e) { e.preventDefault(); b.disabled = true; out.textContent = 'Recording the approval…'; onApprove(row, out, b); };
    c.appendChild(f);
  }
  return c;
}
function mount(main, o) {
  var host = el('section', 'card'); host.id = 'filing-approvals'; host.setAttribute('aria-label', 'Filing approvals');
  host.appendChild(el('h2', '', 'Filing approvals'));
  var note = el('p', 'note', 'Loading…'); host.appendChild(note); var list = el('div'); host.appendChild(list);
  main.appendChild(host);
  function load(keep) {
    return call('GET').then(function (r) {
      if (r.status === 401) { if (o && o.onSignedOut) o.onSignedOut(); return; }
      if (!r.ok) { note.textContent = r.status === 403 ? 'Filing requests are for the practice team.' : 'Could not load the filing requests. Please try again.'; list.textContent = ''; return; }
      if (!keep) note.textContent = r.data.note || '';
      list.textContent = '';
      var rows = r.data.requests || [];
      if (!rows.length) list.appendChild(el('p', 'note', 'No filing requests yet.'));
      rows.forEach(function (row) { list.appendChild(card(row, approve)); });
    }, function () { note.textContent = 'Network problem. Please try again.'; });
  }
  function approve(row, out, btn) {
    call('POST', { id: row.id }).then(function (r) {
      if (r.status === 401) { if (o && o.onSignedOut) o.onSignedOut(); return; }
      var line = resultLine(r); out.textContent = line; btn.disabled = false;
      return load(true).then(function () { note.textContent = line; });
    }, function () { out.textContent = 'Network problem. Please try again.'; btn.disabled = false; });
  }
  return load(false);
}
if (typeof window !== 'undefined') window.ApRoomFilingapprove = window.ApFilingApprove = { mount: mount, resultLine: resultLine, BUTTON: BUTTON };
})();
