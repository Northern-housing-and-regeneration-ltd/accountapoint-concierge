// Accountapoint portal: "Clients" tab. Same-origin script (the CSP has no inline script or style).
// The practice's own client book. It reads GET /api/clients (paged) and writes with POST /api/clients/add and /api/clients/remove.
// Company numbers are checked here for a quick answer and again by the API. Rules, parser and wording live in js/room-clients-model.js.
(function () {
'use strict';
var M = (typeof window !== 'undefined' && window.RoomClientsModel) || null;
var el = null, opts = {}, state = null, seq = 0, busy = false, pending = null, dropped = null;

function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(n) { return n == null ? '' : Number(n).toLocaleString('en-GB'); }
function $(sel) { return el.querySelector(sel); }
function say(sel, text) { var n = $(sel); if (n) n.textContent = text || ''; }
function show(sel, on) { var n = $(sel); if (n) n.hidden = !on; }
function lines(list) { return list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join(''); }

function call(path, method, body) {
  var init = { method: method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch('/api/' + path, init).then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' && !Array.isArray(d) ? d : {} }; }); });
}

function skeleton() {
  return '<div class="card rc-intro"><h2 id="rc-h" tabindex="-1">Clients</h2>' +
    '<p class="note">Your client list. Add the companies you act for by Companies House number. Their filing deadlines then appear on Practice home, Clients and compliance and Filing deadlines.</p>' +
    '<div id="rc-demo" class="warn" role="status" hidden>Sample data: the portal is running in demo mode, so these companies are examples. Adding and removing clients is switched off in the sample view.</div>' +
    '<div class="grid rc-kpis"><div class="kpi"><b id="rc-total">…</b><span>Clients in your list</span></div></div></div>' +
    '<div class="card rc-book" id="rc-book" hidden><h3>Check my whole book</h3>' +
    '<p class="note">We read what we hold on every client on your list: health, R&amp;D and funding fit, filing status and opportunities. A quick look appears first for each one, then the full report fills in. Adding clients starts this on its own.</p>' +
    '<div class="rc-bar" id="rc-bar" role="progressbar" aria-label="Clients checked" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="rc-bar-i"></span></div>' +
    '<p class="note" id="rc-book-s" role="status" aria-live="polite"></p>' +
    '<p class="rc-act"><button class="btn g" type="button" id="rc-book-go">Check my whole book</button></p></div>' +
    '<div class="card"><h3>Add one client</h3>' +
    '<form id="rc-one" class="rc-row" novalidate aria-label="Add one client"><div class="rc-field"><label for="rc-crn">Company number</label>' +
    '<input id="rc-crn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" aria-describedby="rc-crn-h rc-crn-e"></div>' +
    '<button class="btn" type="submit" id="rc-add">Add client</button></form>' +
    '<p class="note" id="rc-crn-h">8 characters: 8 digits, or 2 letters then 6 digits. For example 12345678 or SC123456.</p>' +
    '<p class="err" id="rc-crn-e" role="alert" hidden></p><p class="note" id="rc-one-s" role="status" aria-live="polite"></p></div>' +
    '<div class="card"><h3>Add many clients</h3>' +
    '<p class="note">Drop your client list below, in whatever form you have it: a spreadsheet, a CSV, a text file or a pasted email. Company names and company numbers are both fine. We find each company at Companies House and show you the matches to tick before anything is added. PDFs and photos are coming soon.</p>' +
    '<form id="rc-many" novalidate aria-label="Add many clients"><label for="rc-paste">Company numbers</label>' +
    '<textarea id="rc-paste" rows="5" spellcheck="false" autocomplete="off" aria-describedby="rc-many-h"></textarea>' +
    '<p class="note" id="rc-many-h">One per line, or a spreadsheet column pasted in.</p>' +
    '<div id="rc-drop" class="rc-drop" role="group" aria-label="Drop a client list here"><p class="rc-drop-t">Drop any list here: spreadsheet, PDF, photo or email</p><p class="note" id="rc-drop-h">Works now: .xlsx, .csv, .txt and .eml files, and pasted text. PDF and photo reading is coming soon.</p>' +
    '<label for="rc-file" class="rc-drop-l">Or choose a file</label><input id="rc-file" type="file" accept=".xlsx,.csv,.tsv,.txt,.eml,.pdf,image/*,text/csv,text/plain" aria-describedby="rc-drop-h"><p class="note" id="rc-drop-f" role="status" aria-live="polite"></p></div>' +
    '<p class="rc-act"><button class="btn" type="submit" id="rc-go">Add these clients</button></p></form>' +
    '<p class="note" id="rc-prog" role="status" aria-live="polite"></p><div id="rc-res" tabindex="-1" hidden></div>' +
    '<section id="rc-match" class="rc-match" tabindex="-1" role="group" aria-labelledby="rc-match-h" hidden><h4 id="rc-match-h">Is this your list?</h4><p class="note" id="rc-match-s" role="status" aria-live="polite"></p><ul class="rc-mlist" id="rc-mlist"></ul><p class="note" id="rc-munm"></p>' +
    '<p class="rc-act"><button class="btn" type="button" id="rc-match-go">Add selected clients</button> <button class="btn g" type="button" id="rc-match-x">Cancel</button></p></section></div>' +
    '<section class="card rc-confirm" id="rc-confirm" tabindex="-1" role="group" aria-labelledby="rc-confirm-h" hidden><h3 id="rc-confirm-h">Remove this client?</h3>' +
    '<p id="rc-confirm-t"></p><p class="note">The company leaves your list and its deadlines leave your boards. You can add it again at any time.</p>' +
    '<p class="rc-act"><button class="btn" type="button" id="rc-yes">Yes, remove</button> <button class="btn g" type="button" id="rc-no">Keep client</button></p></section>' +
    '<section class="card rc-brief" id="rc-brief" tabindex="-1" role="region" aria-labelledby="rc-brief-h" aria-busy="false" hidden><h3 id="rc-brief-h" class="rc-sr">Client briefing</h3><div id="rc-brief-b" aria-live="polite"></div>' +
    '<p class="rc-act rc-noprint"><button class="btn" type="button" id="rc-brief-p">Print this briefing</button> <button class="btn g" type="button" id="rc-brief-x">Close</button></p></section>' +
    '<section class="card rc-intel" id="rc-intel" tabindex="-1" role="region" aria-labelledby="rc-intel-h" aria-busy="false" hidden><h3 id="rc-intel-h">Company intelligence</h3><div id="rc-intel-b" aria-live="polite"></div><p class="rc-act"><button class="btn g" type="button" id="rc-intel-x">Close</button></p></section>' +
    '<div class="card"><h3>Your clients</h3><div id="rc-check" role="status" aria-live="polite"></div><p class="note" id="rc-rm-s" role="status" aria-live="polite"></p><div id="rc-list" aria-live="polite"><p class="note" role="status">Loading…</p></div></div>';
}

var glanceNow = {};   // crn -> the first-paint card last read for the page on show
function listView(d, now) {
  var rows = d.clients || [], p = M.pageInfo(d.total, state.offset, rows.length);
  if (!p.total) return '<p class="rc-empty">' + esc(M.TEXT.empty) + '</p>';
  return '<p class="note">Showing ' + p.from + ' to ' + p.to + ' of ' + num(p.total) + '.</p>' +
    '<div class="tw" tabindex="0" role="region" aria-label="Clients table"><table><thead><tr><th scope="col">Client</th><th scope="col">Company number</th><th scope="col">Next deadline</th><th scope="col">At a glance</th><th scope="col"><span class="rc-sr">Briefing, intelligence, opportunities and remove</span></th></tr></thead><tbody>' +
    rows.map(function (r) {
      return '<tr><td class="rc-name">' + esc(M.clientName(r)) + '</td><td class="rc-crn">' + esc(r.crn) + '</td><td>' + esc(M.deadlineCell(r, now)) + '</td><td class="rc-glance" data-rc-glance="' + esc(r.crn) + '">' + esc(M.glanceText(glanceNow[r.crn])) + '</td>' +
        '<td class="rc-x"><button class="btn" type="button" data-rc-brief="' + esc(r.crn) + '" aria-label="Briefing for ' + esc(M.clientName(r)) + ' (' + esc(r.crn) + ')">Briefing</button> <button class="btn g" type="button" data-rc-intel="' + esc(r.crn) + '" aria-label="Intelligence for ' + esc(M.clientName(r)) + ' (' + esc(r.crn) + ')">Intelligence</button> ' +
        (d.mock ? '' : '<button class="btn g" type="button" data-rc-check="' + esc(r.crn) + '" aria-label="Check opportunities for ' + esc(M.clientName(r)) + ' (' + esc(r.crn) + ')">Check opportunities</button> ') +
        '<button class="btn g" type="button" data-rc-remove="' + esc(r.crn) + '" aria-label="Remove ' + esc(M.clientName(r)) + ' (' + esc(r.crn) + ')">Remove</button></td></tr>';
    }).join('') + '</tbody></table></div>' +
    '<p class="rc-pager"><button class="btn g" type="button" data-rc-page="prev"' + (p.hasPrev ? '' : ' disabled') + '>Previous</button> <button class="btn g" type="button" data-rc-page="next"' + (p.hasNext ? '' : ' disabled') + '>Next</button></p>';
}

function setBusy(on) { busy = on; ['#rc-add', '#rc-go', '#rc-yes', '#rc-match-go'].forEach(function (s) { var b = $(s); if (b) b.disabled = on; }); }

function forbidden(d) { if (opts.onForbidden) opts.onForbidden(d); else el.innerHTML = '<div class="card"><div class="warn" role="status">This part of the portal is for practice staff.</div></div>'; }

function load(then) {
  var my = ++seq;
  el.setAttribute('aria-busy', 'true');
  return call('clients?limit=' + M.PAGE + '&offset=' + state.offset, 'GET').then(function (r) {
    if (my !== seq) return;
    el.removeAttribute('aria-busy');
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { forbidden(r.data); return; }
    var d = r.data;
    if (!r.ok || !Number.isInteger(d.total) || d.total < 0 || !Array.isArray(d.clients)) { $('#rc-list').innerHTML = '<div class="err" role="alert">Could not load your clients. Please try again.</div><p><button class="btn" type="button" id="rc-retry">Try again</button></p>'; say('#rc-total', '–'); setBusy(false); return; }
    // A page past the end (the last client on it was just removed): go back one page.
    if (!d.clients.length && d.total > 0 && state.offset > 0) { state.offset = Math.max(0, state.offset - M.PAGE); return load(then); }
    state.total = d.total; say('#rc-total', num(d.total)); show('#rc-demo', !!d.mock);
    $('#rc-list').innerHTML = listView(d);
    setBusy(false);
    refreshBook(false);
    if (then) then();
  }, function () { if (my === seq) { el.removeAttribute('aria-busy'); setBusy(false); $('#rc-list').innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.network) + '</div><p><button class="btn" type="button" id="rc-retry">Try again</button></p>'; } });
}


// ---- Check my whole book: poll the counts while anything is queued or running, and fill each row's glance cell from the cached quick look. A 404/502 (not applied yet) hides the card and the cells: the list still works.
var bookSeq = 0, bookTimer = null, bookPolls = 0, BOOK_EVERY = 3000, BOOK_MAX = 400;
function stopBook() { bookSeq++; if (bookTimer) { clearTimeout(bookTimer); bookTimer = null; } }
function paintGlance() {
  var cells = el && el.querySelectorAll ? el.querySelectorAll('[data-rc-glance]') : [];
  for (var i = 0; i < cells.length; i++) {
    var c = cells[i], g = glanceNow[c.getAttribute('data-rc-glance')], down = bookDown || glanceDown;
    if (down && (!g || g.state === 'pending')) c.textContent = 'Not available';                                   // nothing is on its way that this page can still see
    else if (down && g.state === 'quick') c.textContent = M.glanceText(Object.assign({}, g, { state: 'stale' })); // never leave "full report loading" on screen once the updates stopped
    else c.textContent = M.glanceText(g);
  }
}
// resolves true when the cards are as fresh as the last status read, false when the glance read failed and should be tried again
function loadGlance(my) {
  var crns = [], cells = el ? el.querySelectorAll('[data-rc-glance]') : [];
  for (var i = 0; i < cells.length && crns.length < 100; i++) crns.push(cells[i].getAttribute('data-rc-glance'));
  if (!crns.length) return Promise.resolve(true);
  return call('clients/glance?crns=' + encodeURIComponent(crns.join(',')), 'GET').then(function (r) {
    if (my !== bookSeq || !el || el.isConnected === false) return true;   // an answer for a visit that has gone: no state or screen is touched
    if (!r.ok) return r.status === 404 || r.status === 403;   // 404/403: not there for this login, nothing to retry
    var rows = r.data && Array.isArray(r.data.clients) ? r.data.clients : null, m = M.glanceMap(r.data);
    if (!rows || (rows.length && !Object.keys(m).length)) return false;   // not the shape the API sends: a failed read, retried, never a success that leaves old cards on screen
    for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k)) glanceNow[k] = m[k];
    paintGlance(); return true;
  }, function () { return false; });   // false = a read that should be tried again
}
function paintBook(b) {
  var card = $('#rc-book'); if (!card) return;
  card.hidden = !b || !b.total;
  if (!b) return;
  var bar = $('#rc-bar'), pct = M.bookPercent(b); bar.setAttribute('aria-valuenow', String(pct)); $('#rc-bar-i').style.width = pct + '%';
  say('#rc-book-s', M.bookText(b));
  var go = $('#rc-book-go'); if (go) go.disabled = b.inProgress;
}
// A dropped or failing status read does not stop the watch: it is retried after 3, 6, 12, 24 and 30 seconds (BOOK_RETRIES in all), and only then does the page say progress is paused. 401 hands over to sign-in; 403 and 404 (not for this login, or not applied yet) hide the card for good.
var bookDown = false, glanceDown = false, bookFails = 0, BOOK_RETRIES = 5, glanceFails = 0, GLANCE_RETRIES = 4;
function bookRetry(my) {
  if (my !== bookSeq || typeof setTimeout !== 'function') return;
  if (++bookFails > BOOK_RETRIES) {   // used up: say so where it can be seen (the card may never have been shown) and stop showing placeholders that promise a result
    var card = $('#rc-book'); if (card) card.hidden = false; bookDown = true; paintGlance();
    say('#rc-book-s', 'Progress is paused: we could not reach the server. Reload this page to carry on.'); var go = $('#rc-book-go'); if (go) go.disabled = false; return;
  }
  bookTimer = setTimeout(function () { refreshBook(false); }, Math.min(30000, BOOK_EVERY * Math.pow(2, bookFails - 1)));
}
function refreshBook(force) {
  var my = ++bookSeq; if (bookTimer) { clearTimeout(bookTimer); bookTimer = null; }
  if (force) { bookPolls = 0; bookFails = 0; glanceFails = 0; }
  return call('clients/bookcheck', 'GET').then(function (r) {
    if (my !== bookSeq || !el || el.isConnected === false) return;
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403 || r.status === 404) { bookDown = true; paintBook(null); paintGlance(); return; }   // not for this login or not there yet: no placeholder is left promising a result
    var b = r.ok ? M.bookState(r.data) : null;
    if (!b) { bookRetry(my); return; }
    bookFails = 0; bookDown = false; paintBook(b);
    return loadGlance(my).then(function (glanceOk) {
      if (my !== bookSeq) return;
      if (!glanceOk) {   // a card must not be left promising a report that already landed: retry, bounded; when used up say so and keep the status watch going on its own
        if (++glanceFails <= GLANCE_RETRIES && typeof setTimeout === 'function') { bookTimer = setTimeout(function () { refreshBook(false); }, Math.min(30000, BOOK_EVERY * glanceFails)); return; }
        glanceDown = true; paintGlance(); say('#rc-book-s', M.bookText(b) + ' Some details could not be loaded just now.');
      } else { glanceFails = 0; glanceDown = false; }
      if (!b.inProgress) return;
      if (++bookPolls > BOOK_MAX) { say('#rc-book-s', M.bookText(b) + ' Reload this page to keep watching.'); return; }
      bookTimer = setTimeout(function () { refreshBook(false); }, BOOK_EVERY);
    });
  }, function () { bookRetry(my); });
}
function startBook() {
  var go = $('#rc-book-go'); if (go) go.disabled = true; say('#rc-book-s', 'Starting…');
  call('clients/bookcheck/start', 'POST', {}).then(function (r) {
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 429) { say('#rc-book-s', M.TEXT.limit); if (go) go.disabled = false; return; }
    if (!r.ok) { say('#rc-book-s', 'Could not start the check. Please try again.'); if (go) go.disabled = false; return; }
    refreshBook(true);
  }, function () { say('#rc-book-s', M.TEXT.network); if (go) go.disabled = false; });
}

function addOne(form) {
  if (busy) return;
  var inp = $('#rc-crn'), v = M.validateOne(inp.value);
  say('#rc-one-s', '');
  if (!v.ok) { var e = $('#rc-crn-e'); e.textContent = v.error; e.hidden = false; inp.setAttribute('aria-invalid', 'true'); inp.focus(); return; }
  show('#rc-crn-e', false); inp.removeAttribute('aria-invalid'); inp.value = v.crn;
  setBusy(true); say('#rc-one-s', 'Adding ' + v.crn + '…');
  call('clients/add', 'POST', { crns: [v.crn] }).then(function (r) {
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { forbidden(r.data); return; }
    if (r.status === 429) { setBusy(false); say('#rc-one-s', M.TEXT.limit); return; }
    if (!r.ok) { setBusy(false); say('#rc-one-s', r.status === 400 && r.data.error ? r.data.error : M.TEXT.failed); return; }
    say('#rc-one-s', M.addOneText(v.crn, r.data)); if (r.data.added) inp.value = '';
    state.offset = 0; load(function () { inp.focus(); });
  }, function () { setBusy(false); say('#rc-one-s', M.TEXT.network); });
}

function readFile(file) {
  if (file.text) return file.text();
  return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result)); }; fr.onerror = rej; fr.readAsText(file); });
}

// ---- Drop zone: read any list, find the companies, show the matches to tick, then add the ticked ones through the existing add in hidden batches. ----
var matched = null;   // the rows on show in the review panel
function readBuffer(file) {
  if (file.arrayBuffer) return file.arrayBuffer();
  return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsArrayBuffer(file); });
}
function fileText(file) {
  var kind = M.fileKind(file.name, file.type);
  if (kind === 'pdf' || kind === 'image') return Promise.reject(new Error(kind));
  if (kind === 'unsupported') return Promise.reject(new Error('unsupported'));
  if (kind === 'xlsx') return readBuffer(file).then(M.xlsxToText);
  return file.size > 20 * 1024 * 1024 ? Promise.reject(new Error('big')) : readFile(file);   // a browser memory guard (the same 20 MB a spreadsheet may inflate to), not a row limit: a 25,000-row CSV is about 1-3 MB
}
function fileProblem(e, file) {
  var m = e && e.message;
  if (m === 'pdf' || m === 'image') return 'Reading ' + (m === 'pdf' ? 'PDFs' : 'photos') + ' is coming soon. For now save it as a spreadsheet or CSV, or copy the text and paste it in the box above.';
  if (m === 'unsupported') return 'We cannot read that kind of file yet. Use .xlsx, .csv, .txt or .eml, or paste the text in the box above.';
  if (m === 'big') return 'That file is too big. Split it into smaller files.';
  return 'Could not read that file. Please try again.';
}
function matchRowHtml(r, i) {
  var alts = r.alternatives && r.alternatives.length > 1 ? '<span class="note"> Others: ' + esc(r.alternatives.slice(1).map(function (x) { return (x.company_name || '') + ' (' + (x.company_number || '') + ')'; }).join(' · ')) + '</span>' : '';
  return '<li><label><input type="checkbox" data-rc-pick="' + i + '"' + (r.pick ? ' checked' : '') + (r.company_number && !r.on_book ? '' : ' disabled') + '> <b>' + esc(r.company_name || r.input) + '</b> ' + (r.company_number ? '(' + esc(r.company_number) + ')' : '') +
    ' <span class="note">' + esc(M.matchLabel(r)) + (r.company_name && r.kind === 'name' ? ' · you wrote "' + esc(r.input) + '"' : '') + '</span>' + alts + '</label></li>';
}
function pickedCount() { return el.querySelectorAll('[data-rc-pick]:checked').length; }
function paintMatchCount() { var n = pickedCount(), b = $('#rc-match-go'); if (b) { b.textContent = n ? 'Add ' + n + (n === 1 ? ' selected client' : ' selected clients') : 'Add selected clients'; b.disabled = busy || !n; } }
// Several companies share a name: each candidate gets its own unticked row, so the person ticks the right registration (the best guess is only the first of them).
function expandAmbiguous(found) {
  var out = [], seen = {};
  found.forEach(function (r) {
    var alts = r.confidence === 'ambiguous' && r.alternatives && r.alternatives.length > 1 ? r.alternatives : null;
    (alts || [r]).forEach(function (a) {
      var n = alts ? a.company_number : r.company_number; if (!n || seen[n]) return; seen[n] = true;
      out.push(alts ? { input: r.input, kind: r.kind, company_number: n, company_name: a.company_name || '', status: a.status || r.status, confidence: 'ambiguous', on_book: false, pick: false, alternatives: [] } : r);
    });
  });
  return out;
}
function showMatches(rows, ex) {
  var found = rows.filter(function (r) { return r.company_number; }), miss = rows.filter(function (r) { return !r.company_number; });
  found = expandAmbiguous(found);
  matched = found;
  $('#rc-mlist').innerHTML = found.map(matchRowHtml).join('');
  say('#rc-match-s', found.length ? 'We found ' + found.length + (found.length === 1 ? ' company' : ' companies') + '. Untick any that are not yours, then add the rest.' : 'We could not match any of these to a company at Companies House.');
  say('#rc-munm', miss.length ? 'Not found (' + miss.length + '): ' + miss.slice(0, 8).map(function (r) { return r.input; }).join(' · ') + (miss.length > 8 ? ' and ' + (miss.length - 8) + ' more. Check the spelling, or add them by company number.' : '. Check the spelling, or add them by company number.') : '');
  show('#rc-match', true); paintMatchCount(); var m = $('#rc-match'); m.focus(); if (m.scrollIntoView) m.scrollIntoView({ block: 'nearest' });
}
function closeMatches() { matched = null; show('#rc-match', false); $('#rc-mlist').innerHTML = ''; }
function confirmMatches() {
  if (busy || !matched) return;
  var picks = [].slice.call(el.querySelectorAll('[data-rc-pick]:checked')).map(function (c) { return matched[parseInt(c.getAttribute('data-rc-pick'), 10)]; }).filter(Boolean), crns = picks.map(function (r) { return r.company_number; }), res = $('#rc-res');
  if (!crns.length) return;
  setBusy(true); res.hidden = true;
  M.runImport(crns, function (c) { return call('clients/add', 'POST', { crns: c }); }, function (p) { say('#rc-prog', M.progressText(p)); }).then(function (r) {
    if (r.stopped === 'signedout') { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.stopped === 'forbidden') { forbidden({}); return; }
    say('#rc-prog', '');
    res.innerHTML = '<div class="' + (r.stopped ? 'warn' : 'rc-done') + '" role="status"><ul class="rc-sum">' + lines(M.importSummary({ crns: crns, invalidCount: 0, padded: 0, duplicates: 0 }, r)) + '</ul></div>'; res.hidden = false;
    if (!r.stopped) { closeMatches(); var ta = $('#rc-paste'), f = $('#rc-file'); if (ta) ta.value = ''; if (f) f.value = ''; dropped = null; say('#rc-drop-f', ''); }
    else setBusy(false);
    state.offset = 0; load(function () { res.focus(); });
  });
}
function addMany() {
  if (busy) return;
  var ta = $('#rc-paste'), f = $('#rc-file'), file = dropped || (f && f.files && f.files[0]), res = $('#rc-res');
  res.hidden = true; say('#rc-prog', ''); closeMatches();
  var got = file ? fileText(file) : Promise.resolve('');
  setBusy(true);
  got.then(function (fileTxt) {
    var text = [ta.value, fileTxt].filter(Boolean).join('\n'), parsed = M.parseCrns(text), ex = M.extractSources([ta.value, fileTxt]);
    if (ex.tooLong) { setBusy(false); res.innerHTML = '<div class="warn" role="status">One row is longer than 2,000 characters, so nothing was added. Shorten or remove that row and try again.</div>'; res.hidden = false; return; }
    if (ex.ambiguous) { setBusy(false); res.innerHTML = '<div class="warn" role="status">More than one column looks like company numbers, so nothing was added. Keep only the company number column, or add a heading row such as "Company number".</div>'; res.hidden = false; return; }
    // A list of only company numbers is added the way it always worked. Any list with a name in it goes through the match screen, so nothing is added unseen and no name is dropped.
    var nNames = ex.items.filter(function (i) { return i.kind === 'name'; }).length, nNums = ex.items.length - nNames;
    if (!nNames) {
      // The numbers come from the extractor's own column choice (a "Fee" column of eight-digit figures beside "Company number" is not read as companies); the line-by-line reader only supplies the invalid and repeat counts.
      var use = {}, k; for (k in parsed) use[k] = parsed[k]; use.crns = ex.items.map(function (i) { return i.text; }); parsed = use;   // the extractor is authoritative, even when it finds nothing (a recognised table whose company column is blank adds nothing)
      if (!parsed.crns.length) {
        setBusy(false); res.innerHTML = '<div class="warn" role="status">No company numbers found. ' + (parsed.invalidCount ? esc(parsed.invalidCount + (parsed.invalidCount === 1 ? ' line was' : ' lines were') + ' not a valid company number. ') : '') + 'A company number is 8 digits, or 2 letters then 6 digits.</div>'; res.hidden = false; return;
      }
      return M.runImport(parsed.crns, function (c) { return call('clients/add', 'POST', { crns: c }); }, function (p) { say('#rc-prog', M.progressText(p)); }).then(function (r) {
        if (r.stopped === 'signedout') { if (opts.onSignedOut) opts.onSignedOut(); return; }
        if (r.stopped === 'forbidden') { forbidden({}); return; }
        say('#rc-prog', '');
        var bad = parsed.invalid.length ? '<p class="note">Lines we could not read, for example: ' + esc(parsed.invalid.slice(0, 5).join(' · ')) + '</p>' : '';
        var skipped = ex.items.filter(function (i) { return i.kind === 'name'; }).map(function (i) { return i.text; });
        var left = skipped.length ? '<div class="warn" role="status">We also saw ' + skipped.length + (skipped.length === 1 ? ' name' : ' names') + ' that were not checked, because this list is mostly company numbers: ' + esc(skipped.slice(0, 5).join(' \u00b7 ')) + (skipped.length > 5 ? ' and more' : '') + '. Paste or drop them on their own to match them.</div>' : '';
        res.innerHTML = '<div class="' + (r.stopped ? 'warn' : 'rc-done') + '" role="status"><ul class="rc-sum">' + lines(M.importSummary(parsed, r)) + '</ul></div>' + bad + left; res.hidden = false;
        if (!r.stopped) { ta.value = ''; if (f) f.value = ''; dropped = null; say('#rc-drop-f', ''); }
        state.offset = 0; load(function () { res.focus(); });
      });
    }
    say('#rc-prog', 'Finding these companies at Companies House…');
    return M.matchAll(ex.items, function (list) { return call('clients/match', 'POST', { items: list }); }, function (p) { if (p.chunks > 1) say('#rc-prog', M.matchProgressText(p)); }).then(function (m) {
      say('#rc-prog', ''); setBusy(false);
      if (m.stopped === 'signedout') { if (opts.onSignedOut) opts.onSignedOut(); return; }
      if (m.stopped === 'forbidden') { forbidden({}); return; }
      if (m.stopped) { res.innerHTML = '<div class="err" role="alert">' + esc(m.message) + '</div>'; res.hidden = false; return; }
      showMatches(m.rows, ex);
    });
  }).catch(function (e) { setBusy(false); res.innerHTML = '<div class="' + (e && (e.message === 'pdf' || e.message === 'image') ? 'warn' : 'err') + '" role="' + (e && (e.message === 'pdf' || e.message === 'image') ? 'status' : 'alert') + '">' + esc(fileProblem(e, file)) + '</div>'; res.hidden = false; });
}
function dropFile(e) {
  var z = e.target && e.target.closest && e.target.closest('#rc-drop'); if (!z) return;
  e.preventDefault(); z.classList.remove('is-over');
  var fl = e.dataTransfer && e.dataTransfer.files, f = $('#rc-file');
  if (!fl || !fl.length) return;
  dropped = fl[0]; // kept here: if the browser will not put it in the file input, this is still the file the person dropped, never an older choice
  try { f.files = fl; } catch (x) { /* the file input cannot take it: the dropped file above is used */ }
  say('#rc-drop-f', 'Ready: ' + dropped.name + '. Press Add these clients to find the companies.');
}

var intelSeq = 0, intelOpener = null;
function intelHtml(d) {
  var v = M.intelSections(d);
  return (d.mock ? '<div class="warn" role="status">Sample data: demo mode, so these figures are invented examples.</div>' : '') +
    '<p class="note"><b>' + esc(v.name || v.crn) + '</b> (' + esc(v.crn) + ')' + (v.asOf ? ' · ' + esc(v.asOf) : '') + '</p>' +
    (v.warning ? '<div class="warn" role="status">' + esc(v.warning) + '</div>' : '') +
    v.sections.map(function (s) {
      return '<section class="rc-isec" aria-labelledby="rc-is-' + esc(s.id) + '"><h4 id="rc-is-' + esc(s.id) + '">' + esc(s.title) + '</h4>' + (s.asOf ? '<p class="note">' + esc(s.asOf) + '</p>' : '') +
        '<ul class="rc-sum">' + lines(s.items) + '</ul>' + (s.note ? '<p class="note">' + esc(s.note) + '</p>' : '') + '</section>';
    }).join('') + (v.basis ? '<p class="note">' + esc(v.basis) + '</p>' : '');
}
function openIntel(crn, btn) {
  var my = ++intelSeq, p = $('#rc-intel'), b = $('#rc-intel-b'); intelOpener = btn;
  b.innerHTML = '<p class="note" role="status">Reading what we hold on ' + esc(crn) + '. This can take a few seconds…</p>'; p.hidden = false; p.setAttribute('aria-busy', 'true'); p.focus(); if (p.scrollIntoView) p.scrollIntoView({ block: 'nearest' });
  call('clients/intel?crn=' + encodeURIComponent(crn), 'GET').then(function (r) {
    if (my !== intelSeq) return;
    p.setAttribute('aria-busy', 'false');
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { forbidden(r.data); return; }
    if (r.status === 404) { b.innerHTML = '<div class="warn" role="status">That company is not on your client list.</div>'; return; }
    if (r.status === 429) { b.innerHTML = '<div class="warn" role="status">' + esc(M.TEXT.limit) + '</div>'; return; }
    if (r.status === 202) { b.innerHTML = '<div class="warn" role="status">' + esc(M.queuedText(r.data)) + '</div>'; return; }   // over the hourly budget: queued at the front of the whole-book check, never refused
    if (!r.ok || typeof r.data.crn !== 'string') { b.innerHTML = '<div class="err" role="alert">Could not load the intelligence for this company. Please try again.</div>'; return; }
    b.innerHTML = intelHtml(r.data);
  }, function () { if (my === intelSeq) { p.setAttribute('aria-busy', 'false'); b.innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.network) + '</div>'; } });
}
function closeIntel() { intelSeq++; var p = $('#rc-intel'); p.hidden = true; $('#rc-intel-b').innerHTML = ''; var o = intelOpener; intelOpener = null; if (o && o.focus && el.contains(o)) o.focus(); }

var briefSeq = 0, briefOpener = null;
function gazetteLink(u) { return typeof u === 'string' && /^https:\/\/www\.thegazette\.co\.uk\/[A-Za-z0-9\/._?=&%-]{1,200}$/.test(u); }
function briefHtml(d) {
  var v = M.briefingView(d), raw = (d.items && d.items.gazette && d.items.gazette.value && d.items.gazette.value.notices) || [];
  return (d.mock ? '<div class="warn rc-noprint" role="status">Sample data: demo mode, so these figures are invented examples.</div>' : '') +
    '<header class="rc-bh"><h4 class="rc-bt">' + esc(v.name || v.crn) + '</h4><p class="note">Company number ' + esc(v.crn) + (v.incorporated ? ' · incorporated ' + esc(v.incorporated) : '') + (v.sic ? ' · SIC ' + esc(v.sic) : '') + '</p></header>' +
    (v.warning ? '<div class="warn" role="status">' + esc(v.warning) + '</div>' : '') +
    '<dl class="rc-strip">' + v.strip.map(function (c) { return '<div class="rc-chip' + (c.tone ? ' is-' + esc(c.tone) : '') + (c.held ? '' : ' is-empty') + '"><dt>' + esc(c.label) + '</dt><dd>' + esc(c.value) + '</dd></div>'; }).join('') + '</dl>' +
    (v.flags.length ? '<ul class="rc-flags">' + v.flags.map(function (f) { return '<li class="is-' + esc(f.level) + '"><b>' + (f.level === 'act' ? 'Act' : 'Watch') + '</b> ' + esc(f.text) + '</li>'; }).join('') + '</ul>' : '') +
    (v.coverage ? '<p class="note">' + esc(v.coverage) + '</p>' : '') +
    v.groups.map(function (g) {
      return '<section class="rc-bg" aria-labelledby="rc-bg-' + esc(g.id) + '"><h4 id="rc-bg-' + esc(g.id) + '">' + esc(g.title) + '</h4>' + g.items.map(function (i) {
        var links = i.id === 'gazette' && i.status === 'held' ? raw.filter(function (n) { return gazetteLink(n.url); }).slice(0, 3).map(function (n) { return '<a href="' + esc(n.url) + '" target="_blank" rel="noopener noreferrer">View notice' + (n.published ? ' of ' + esc(M.formatDay(n.published)) : '') + '</a>'; }).join(' · ') : '';
        return '<div class="rc-bi is-' + esc(i.status) + '"><h5>' + esc(i.label) + (i.status !== 'held' ? ' <span class="pill">' + (i.status === 'not_available' ? 'Not available' : 'Not held') + '</span>' : '') + '</h5>' +
          (i.status === 'held' ? '<ul class="rc-sum">' + lines(i.lines) + '</ul>' : '') + (links ? '<p class="note">' + links + '</p>' : '') +
          (i.status === 'held' ? '<p class="note rc-src">Source: ' + esc(i.source) + (i.asOf ? ' · ' + esc(i.asOf) : '') + '</p>' : '') + (i.note ? '<p class="note">' + esc(i.note) + '</p>' : '') + '</div>';
      }).join('') + '</section>';
    }).join('') + (v.basis ? '<p class="note">' + esc(v.basis) + '</p>' : '');
}
function openBrief(crn, btn) {
  var my = ++briefSeq, p = $('#rc-brief'), b = $('#rc-brief-b'); briefOpener = btn;
  b.innerHTML = '<p class="note" role="status">Building the briefing for ' + esc(crn) + '. This can take a few seconds…</p>'; p.hidden = false; p.setAttribute('aria-busy', 'true'); p.focus(); if (p.scrollIntoView) p.scrollIntoView({ block: 'nearest' });
  call('clients/briefing?crn=' + encodeURIComponent(crn), 'GET').then(function (r) {
    if (my !== briefSeq) return;
    p.setAttribute('aria-busy', 'false');
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { forbidden(r.data); return; }
    if (r.status === 404) { b.innerHTML = '<div class="warn" role="status">That company is not on your client list.</div>'; return; }
    if (r.status === 429) { b.innerHTML = '<div class="warn" role="status">' + esc(M.TEXT.limit) + '</div>'; return; }
    if (r.status === 202) { b.innerHTML = '<div class="warn" role="status">' + esc(M.queuedText(r.data)) + '</div>'; return; }   // over the hourly budget: queued at the front of the whole-book check, never refused
    if (!r.ok || typeof r.data.crn !== 'string' || !r.data.items) { b.innerHTML = '<div class="err" role="alert">Could not build the briefing for this company. Please try again.</div>'; return; }
    b.innerHTML = briefHtml(r.data);
  }, function () { if (my === briefSeq) { p.setAttribute('aria-busy', 'false'); b.innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.network) + '</div>'; } });
}
function printBrief() {
  if (typeof window.print !== 'function') return;
  var b = document.body, off = function () { b.classList.remove('rc-printing'); window.removeEventListener('afterprint', off); };
  b.classList.add('rc-printing'); window.addEventListener('afterprint', off); window.print(); // the print rules apply only while this class is on, so no other page is affected
}
var checkSeq = 0;
function checkOpportunities(crn, button) {
  var pane = $('#rc-check'), visit = el, my = ++checkSeq;
  button.disabled = true;
  pane.textContent = 'Checking opportunities for ' + crn + '…';
  call('clients/check', 'POST', { crn: crn }).then(function (r) {
    if (visit !== el || el.isConnected === false) return;
    button.disabled = false;
    if (my !== checkSeq) return;
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { forbidden(r.data); return; }
    if (r.status === 404) { pane.textContent = 'That company is no longer on your client list.'; return; }
    if (r.status === 429) { pane.textContent = M.TEXT.limit; return; }
    var checked = r.ok && r.data.crn === crn && M.clientCheckLines(r.data);
    if (!checked) { pane.textContent = 'Could not check opportunities. Please try again.'; return; }
    pane.innerHTML = '<p>Opportunities for ' + esc(crn) + '</p><ul>' + lines(checked) + '</ul>';
  }, function () {
    if (visit !== el || el.isConnected === false) return;
    button.disabled = false;
    if (my === checkSeq) pane.textContent = M.TEXT.network;
  });
}
function closeBrief() { briefSeq++; var p = $('#rc-brief'); p.hidden = true; $('#rc-brief-b').innerHTML = ''; var o = briefOpener; briefOpener = null; if (o && o.focus && el.contains(o)) o.focus(); }

function askRemove(crn, btn) {
  var row = btn.closest('tr'), name = row ? row.querySelector('.rc-name').textContent : crn;
  pending = { crn: crn, name: name, opener: btn };
  $('#rc-confirm-t').textContent = 'Remove ' + name + ' (' + crn + ') from your client list?';
  var c = $('#rc-confirm'); c.hidden = false; c.focus(); if (c.scrollIntoView) c.scrollIntoView({ block: 'nearest' });
}
function closeConfirm(restore) { var c = $('#rc-confirm'); c.hidden = true; var o = pending && pending.opener; pending = null; if (restore && o && o.focus && el.contains(o)) o.focus(); }
function doRemove() {
  if (!pending || busy) return;
  var p = pending; setBusy(true); say('#rc-rm-s', 'Removing ' + p.crn + '…');
  call('clients/remove', 'POST', { crn: p.crn }).then(function (r) {
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { forbidden(r.data); return; }
    closeConfirm(false);
    if (!r.ok || typeof r.data.removed !== 'boolean') { setBusy(false); say('#rc-rm-s', 'Could not remove ' + p.name + '. Please try again.'); return; }
    say('#rc-rm-s', r.data.removed ? 'Removed ' + p.name + ' (' + p.crn + ').' : p.name + ' (' + p.crn + ') was not in your list.');
    load(function () { var h = $('#rc-rm-s'); if (h) h.focus && h.focus(); });
  }, function () { setBusy(false); closeConfirm(false); say('#rc-rm-s', M.TEXT.network); });
}

function mount(root, o) {
  if (!M) { root.innerHTML = '<div class="card"><div class="err" role="alert">This view could not be loaded. Please reload the page.</div></div>'; return; }
  stopBook(); glanceNow = {}; bookDown = false; glanceDown = false; bookPolls = 0; bookFails = 0; glanceFails = 0;   // every visit gets its own budgets
  opts = o || {}; state = { offset: 0, total: 0 }; busy = false; pending = null; dropped = null; matched = null;
  root.innerHTML = '<div class="room-clients" id="rc"></div>';
  el = root.querySelector('#rc');
  el.innerHTML = skeleton();
  el.addEventListener('submit', function (e) { var f = e.target; if (!f) return; e.preventDefault(); if (f.id === 'rc-one') addOne(f); else if (f.id === 'rc-many') addMany(); });
  el.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var bf = t.closest('[data-rc-brief]'); if (bf) { openBrief(bf.getAttribute('data-rc-brief'), bf); return; }
    if (t.closest('#rc-brief-x')) { closeBrief(); return; }
    if (t.closest('#rc-brief-p')) { printBrief(); return; }
    var it = t.closest('[data-rc-intel]'); if (it) { openIntel(it.getAttribute('data-rc-intel'), it); return; }
    if (t.closest('#rc-intel-x')) { closeIntel(); return; }
    var ck = t.closest('[data-rc-check]'); if (ck && !ck.disabled) { checkOpportunities(ck.getAttribute('data-rc-check'), ck); return; }
    var rm = t.closest('[data-rc-remove]'); if (rm) { askRemove(rm.getAttribute('data-rc-remove'), rm); return; }
    var pg = t.closest('[data-rc-page]');
    if (pg && !pg.disabled) { state.offset = pg.getAttribute('data-rc-page') === 'prev' ? Math.max(0, state.offset - M.PAGE) : state.offset + M.PAGE; load(function () { var h = $('#rc-h'); if (h) h.focus(); }); return; }
    if (t.closest('#rc-yes')) { doRemove(); return; }
    if (t.closest('#rc-no')) { closeConfirm(true); return; }
    if (t.closest('#rc-match-go')) { confirmMatches(); return; }
    if (t.closest('#rc-match-x')) { closeMatches(); return; }
    if (t.closest('#rc-book-go')) { startBook(); return; }
    if (t.closest('#rc-retry')) load();
  });
  el.addEventListener('dragover', function (e) { var z = e.target && e.target.closest && e.target.closest('#rc-drop'); if (z) { e.preventDefault(); z.classList.add('is-over'); } });
  el.addEventListener('dragleave', function (e) { var z = e.target && e.target.closest && e.target.closest('#rc-drop'); if (z) z.classList.remove('is-over'); });
  el.addEventListener('drop', dropFile);
  el.addEventListener('change', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-rc-pick]')) paintMatchCount();
    else if (t.id === 'rc-file') { dropped = null; say('#rc-drop-f', t.files && t.files[0] ? 'Ready: ' + t.files[0].name + '. Press Add these clients to find the companies.' : ''); }
  });
  el.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pending) closeConfirm(true); else if (e.key === 'Escape' && !$('#rc-brief').hidden) closeBrief(); else if (e.key === 'Escape' && !$('#rc-intel').hidden) closeIntel(); });
  load();
  if (typeof window !== 'undefined' && window.ApPendingBrief) { var want = String(window.ApPendingBrief); window.ApPendingBrief = null; if (/^[A-Za-z0-9]{1,20}$/.test(want)) openBrief(want, null); } // opened from an alert (js/room-alerts.js)
}

if (typeof window !== 'undefined') window.ApRoomClients = { mount: mount };
})();
