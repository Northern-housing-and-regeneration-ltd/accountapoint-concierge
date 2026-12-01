// Accountapoint portal desk: "New clients" room, the pure part (no DOM, no network; js/room-newclients.js draws it). Wording, ordering and the handover sheet form's fields.
// The checklist itself (which steps are done, the count and the next step) comes from GET /api/newclients and /api/newclients/client: the server works it out, so nothing here
// decides a step. The total is the server's count of steps, never a number written here.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomNewClientsModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dmy(s) { var t = String(s || ''), d = /^\d{4}-\d{2}-\d{2}/.test(t) ? new Date(t.slice(0, 10) + 'T00:00:00Z') : null; return d && !isNaN(d) && d.getUTCFullYear() > 2000 ? d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : ''; }
  var STATUS = { done: 'Done', not_needed: 'Not needed', open: 'Not done yet' };
  var OUTCOMES = [['', 'Not known yet'], ['waiting', 'Waiting to hear'], ['went_ahead', 'Went ahead'], ['not_taken_up', 'Not taken up']];
  // The handover sheet fields this room edits (the rest of the sheet keeps what is saved). Status markers only: a UTR or an authentication code itself is never typed here.
  var MARKERS = [['', 'Choose'], ['not_provided', 'Not provided yet'], ['secure_channel', 'Sent by the secure channel'], ['in_vault', 'Held in the vault']];
  var SHEET = [
    { key: 'company_name', label: 'Company name', type: 'text', max: 160 },
    { key: 'utr_status', label: 'Company UTR (Corporation Tax)', type: 'select', options: MARKERS, hint: 'Held means Corporation Tax is registered.' },
    { key: 'ch_auth_code_status', label: 'Companies House authentication code', type: 'select', options: MARKERS },
    { key: 'paye_active', label: 'Does the company run PAYE?', type: 'select', options: [['', 'Choose'], ['yes', 'Yes'], ['no', 'No'], ['never_operated', 'Never operated']] },
    { key: 'paye_reference', label: 'PAYE reference', type: 'text', max: 40 },
    { key: 'accounts_office_reference', label: 'Accounts Office reference', type: 'text', max: 40 },
    { key: 'vat_registered', label: 'VAT registered?', type: 'select', options: [['', 'Choose'], ['yes', 'Yes'], ['no', 'No'], ['applied_for', 'Applied for']] },
    { key: 'vat_number', label: 'VAT number', type: 'text', max: 20 },
    { key: 'mtd_software', label: 'Bookkeeping software', type: 'text', max: 120 }
  ];
  // Stuck first, then the oldest added, then by number. The server sends them in this order already; this keeps the screen right if a page is merged.
  function order(rows) {
    return (Array.isArray(rows) ? rows.slice() : []).sort(function (a, b) {
      return (a.stuck === b.stuck ? 0 : a.stuck ? -1 : 1) || (Date.parse(a.added_at) - Date.parse(b.added_at)) || (a.crn < b.crn ? -1 : a.crn > b.crn ? 1 : 0);
    });
  }
  function progress(r) { return (Number(r && r.done) || 0) + ' of ' + (Number(r && r.total) || 0) + ' steps'; }
  function days(n) { n = Number(n) || 0; return n === 0 ? 'Today' : n === 1 ? '1 day' : n + ' days'; }
  function addedText(n) { n = Number(n) || 0; return n === 0 ? 'Added today.' : 'Added ' + days(n) + ' ago.'; }
  function nextText(n) { return n && n.label ? n.label + (n.stage_label ? ' · ' + n.stage_label + (dmy(n.due_on) ? ', due ' + dmy(n.due_on) : '') : '') : ''; }
  var PAGE = 50;
  // "Showing 51 to 100 of 10,342" with Previous and Next. offset and limit are what the room asked for; total is the server's count of clients still onboarding.
  function pagerHtml(total, offset, limit) {
    total = Number(total) || 0; offset = Number(offset) || 0; limit = Number(limit) || PAGE;
    if (total <= limit && offset === 0) return '';
    var to = Math.min(total, offset + limit), n = function (x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
    return '<nav class="nc-pager" aria-label="Pages of clients"><span class="note">' + esc('Showing ' + n(offset + 1) + ' to ' + n(to) + ' of ' + n(total)) + '</span> ' +
      '<button type="button" class="btn g" data-nc-page="' + Math.max(0, offset - limit) + '"' + (offset === 0 ? ' disabled' : '') + '>Previous</button> ' +
      '<button type="button" class="btn g" data-nc-page="' + (offset + limit) + '"' + (to >= total ? ' disabled' : '') + '>Next</button></nav>';
  }
  function boardHtml(d, offset, limit) {
    var rows = order(d && d.clients), total = Number(d && d.total) || 0;
    var head = '<div class="card"><h2>New clients</h2><p class="note">Every client on your list that has not finished onboarding. Steps your records already prove are ticked for you; tick the rest as you go. ' +
      'A client leaves this list once every step is done or not needed. Stuck means nothing has moved for more than 7 days.</p>' +
      '<p class="note">' + esc(total + (total === 1 ? ' client onboarding' : ' clients onboarding') + ', ' + (Number(d && d.stuck) || 0) + ' stuck, ' + (Number(d && d.finished) || 0) + ' finished.') + '</p></div>';
    if (!rows.length && total > 0) return head + '<div class="card"><p class="note">No clients on this page.</p></div>' + pagerHtml(total, offset, limit);
    if (!rows.length) return head + '<div class="card"><p class="note">' + esc(Number(d && d.finished) ? 'Every client has finished onboarding.' : 'No clients yet. Add them in the Clients room and they appear here.') + '</p></div>';
    var body = rows.map(function (r) {
      return '<tr><td><button type="button" class="btn g nc-open" data-nc-open="' + esc(r.crn) + '">' + esc(r.name || r.crn) + '</button> <span class="note">' + esc(r.crn) + '</span>' + (r.stuck ? ' <span class="pill nc-stuck">Stuck</span>' : '') + '</td>' +
        '<td class="n">' + esc(progress(r)) + '</td><td>' + esc(nextText(r.next)) + '</td><td class="n">' + esc(days(r.days_since_added)) + '</td></tr>';
    }).join('');
    return head + '<div class="tw" tabindex="0" role="region" aria-label="Clients onboarding"><table><thead><tr><th scope="col">Client</th><th scope="col" class="n">Progress</th><th scope="col">Next step</th><th scope="col" class="n">Since added</th></tr></thead><tbody>' + body + '</tbody></table></div>' + pagerHtml(total, offset, limit);
  }
  function stepHtml(crn, s, info) {
    var cls = s.status === 'open' ? '' : ' nc-ok', who = s.done_by ? 'By ' + s.done_by + (dmy(s.done_at) ? ' on ' + dmy(s.done_at) : '') : (dmy(s.done_at) ? dmy(s.done_at) : '');
    var meta = [s.source, who, s.note ? 'Note: ' + s.note : ''].filter(Boolean).join(' · ');
    var act = '';
    if (s.mode === 'auto') act = s.status === 'open' ? '<span class="note">Ticked for you once the records show it' + (s.key === 'all_checked' ? '.' : ': update the handover sheet below.') + '</span>' : '';
    else if (s.mode === 'intro' && s.status === 'done' && s.source) act = '<span class="note">Add more introductions below.</span>';
    else {
      var id = 'nc-n-' + esc(s.key);
      act = (s.status === 'open' ? '<label class="nc-lab" for="' + id + '">Note (optional)</label><input id="' + id + '" type="text" maxlength="500" autocomplete="off"> ' +
          (s.mode !== 'intro' ? '<button type="button" class="btn g" data-nc-tick="' + esc(s.key) + '" data-status="done">Mark done</button> ' : '') +
          (s.mode === 'optional' || s.mode === 'intro' ? '<button type="button" class="btn g" data-nc-tick="' + esc(s.key) + '" data-status="not_needed">Not needed</button>' : '')
        : '<button type="button" class="btn g" data-nc-tick="' + esc(s.key) + '" data-status="open">Undo</button>');
    }
    return '<li class="nc-step"><div><b>' + esc(s.label) + '</b> <span class="pill' + cls + '">' + esc(STATUS[s.status] || s.status) + '</span>' + (s.mode === 'auto' ? ' <span class="note">Automatic</span>' : '') + '</div>' +
      (meta ? '<p class="note">' + esc(meta) + '</p>' : '') + (info ? '<p class="note nc-info">' + esc(info) + '</p>' : '') + '<div class="nc-act">' + act + '</div></li>';
  }
  function introsHtml(d) {
    var list = (d.introductions || []).map(function (i) {
      return '<li>' + esc(i.partner) + ': ' + esc(i.need) + ' <span class="note">Consent ' + esc(dmy(i.consent_on)) + (i.introduced_on ? ', introduced ' + esc(dmy(i.introduced_on)) : '') + (i.outcome_label ? ', ' + esc(i.outcome_label) : '') + '</span></li>';
    }).join('');
    var opts = OUTCOMES.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
    return '<div class="card"><h3>Partner introductions</h3><p class="note">Record an introduction only after the client has agreed to it. The date they agreed is required.</p>' +
      (list ? '<ul class="nc-intros">' + list + '</ul>' : '<p class="note">None recorded yet.</p>') +
      '<form class="nc-form" data-nc-intro="1" novalidate>' +
      '<label for="nc-i-partner">Partner</label><input id="nc-i-partner" type="text" maxlength="120" autocomplete="off" required>' +
      '<label for="nc-i-need">What the client needs</label><input id="nc-i-need" type="text" maxlength="300" autocomplete="off" required>' +
      '<label for="nc-i-consent">Date the client agreed</label><input id="nc-i-consent" type="date" required>' +
      '<label for="nc-i-intro">Date introduced (optional)</label><input id="nc-i-intro" type="date">' +
      '<label for="nc-i-outcome">Outcome</label><select id="nc-i-outcome">' + opts + '</select>' +
      '<p><button type="submit" class="btn">Record introduction</button></p></form></div>';
  }
  function sheetHtml(company, name) {
    var c = company || {};
    var rows = SHEET.map(function (f) {
      var id = 'nc-s-' + f.key, v = f.key === 'company_name' ? (c.company_name || name || '') : (c[f.key] == null ? '' : c[f.key]);
      var ctl = f.type === 'select' ? '<select id="' + id + '">' + f.options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'
        : '<input id="' + id + '" type="text" maxlength="' + f.max + '" autocomplete="off" value="' + esc(v) + '">';
      return '<label for="' + id + '">' + esc(f.label) + '</label>' + ctl + (f.hint ? '<p class="note">' + esc(f.hint) + '</p>' : '');
    }).join('');
    return '<div class="card"><h3>Company handover sheet</h3><p class="note">The same sheet as the rest of the portal. Saving it here updates the automatic steps. Never type a password, UTR or authentication code: choose how it was sent instead.</p>' +
      (c.updated_at ? '<p class="note">' + esc('Showing the sheet saved' + (c.saved_by ? ' by ' + c.saved_by : '') + (dmy(c.updated_at) ? ' on ' + dmy(c.updated_at) : '') + '. The ticks above are read from it.') + '</p>' : '<p class="note">No sheet saved for this client yet.</p>') +
      '<form class="nc-form" data-nc-sheet="1" novalidate>' + rows + '<p><button type="submit" class="btn">Save handover sheet</button></p></form></div>';
  }
  // Text fields are always sent (so a colleague's save carries the sheet shown over into their own copy, and a cleared field is cleared); a choice is sent only when one is made
  // (the sheet refuses an empty choice), and the company name only when there is one.
  function sheetPayload(values, crn) {
    var c = { company_number: crn };
    SHEET.forEach(function (f) {
      var v = typeof values[f.key] === 'string' ? values[f.key].trim() : '';
      if (f.type === 'text' && f.key !== 'company_name') c[f.key] = v; else if (v !== '') c[f.key] = v;
    });
    return { company: c };
  }
  function registerText(r) { return r && r.found ? 'Companies House register: ' + (r.status || 'status not given') + '. Information only: tick this once someone has reviewed the record.' : 'Not in the Companies House snapshot we hold. Information only.'; }
  function clientHtml(d) {
    var stages = (d.stages || []).map(function (g) {
      return '<div class="card"><h3>' + esc(g.label) + (dmy(g.due_on) ? ' <span class="note">by ' + esc(dmy(g.due_on)) + '</span>' : '') + '</h3><ul class="nc-steps">' + (g.steps || []).map(function (s) { return stepHtml(d.crn, s, s.key === 'company_ready' ? registerText(d.register) : ''); }).join('') + '</ul></div>';
    }).join('');
    return '<div class="card"><p><button type="button" class="btn g" data-nc-back="1">Back to new clients</button></p><h2>' + esc(d.name || d.crn) + ' <span class="note">' + esc(d.crn) + '</span></h2>' +
      '<p class="note">' + esc(progress(d) + ' complete. ' + addedText(d.days_since_added)) + (d.stuck ? ' <span class="pill nc-stuck">Stuck</span>' : '') + '</p><p class="note" role="status" data-nc-msg="1"></p></div>' +
      stages + introsHtml(d) + sheetHtml(d.sheet, d.name);
  }
  return { PAGE: PAGE, pagerHtml: pagerHtml, registerText: registerText, esc: esc, dmy: dmy, order: order, progress: progress, nextText: nextText, boardHtml: boardHtml, clientHtml: clientHtml, stepHtml: stepHtml, sheetHtml: sheetHtml, sheetPayload: sheetPayload, SHEET: SHEET, STATUS: STATUS };
});
