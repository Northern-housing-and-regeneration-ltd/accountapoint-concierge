// Accountapoint portal: "Connections" tab. Same-origin script (the CSP has no inline script or style).
// One card per provider, plus the confirm-matches list. It reads GET /api/connections/status and /matches and writes with POST /api/connections/start, /save-key, /disconnect and /matches/decide.
// The browser never holds a token or a key after submitting it: the form is cleared as soon as it is sent. Rules and wording live in js/room-connections-model.js.
(function () {
'use strict';
var M = (typeof window !== 'undefined' && window.RoomConnectionsModel) || null;
var el = null, role = '', opts = {}, flags = {}, conns = [], seq = 0, busy = false, pending = null, mock = false, tests = {}, explaining = null;
function now() { return opts.now ? opts.now() : new Date(); }

function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function $(sel) { return el.querySelector(sel); }
function say(sel, text) { var n = $(sel); if (n) n.textContent = text || ''; }

function call(path, method, body) {
  var init = { method: method, credentials: 'same-origin', headers: {} };
  if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch('/api/' + path, init).then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' && !Array.isArray(d) ? d : {} }; }); });
}
// A 401 returns to sign-in, a 403 shows the right wording. Returns true when it handled the answer.
function gone(r) {
  if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return true; }
  if (r.status === 403) { if (opts.onForbidden) opts.onForbidden(r.data); else el.innerHTML = '<div class="card"><div class="warn" role="status">This part of the portal is not available to your login.</div></div>'; return true; }
  return false;
}

function isClient() { return role === 'client'; }
function skeleton() {
  return '<div class="card cn-intro"><h2 id="cn-h" tabindex="-1">Connections</h2>' +
    (isClient() ? '<p class="note">Connect your accounting software and your HMRC sign-in so your adviser can work from live figures. We only read: nothing is changed in your books and nothing is sent to HMRC from here. You can disconnect at any time.</p>' : '<p class="note">Connect your own accounts with your own logins: your accounting software and HMRC agent account (read-only), and the accounts we file and check under for you. Nothing is changed in your accounting software, and nothing is sent to HMRC from here.</p>') +
    '<div id="cn-demo" class="warn" role="status" hidden>' + esc(M.TEXT.sample) + '</div>' +
    '<p id="cn-result" role="status" aria-live="polite" hidden></p><p class="note" id="cn-s" role="status" aria-live="polite"></p></div>' +
    '<section class="card cn-check" id="cn-checklist" aria-labelledby="cn-check-h"></section>' +
    '<div id="cn-workspace"></div>' +
    '<div id="cn-list" aria-live="polite"><p class="note" role="status">Loading…</p></div>' +
    '<section class="card cn-confirm" id="cn-explain" tabindex="-1" role="group" aria-labelledby="cn-explain-h" hidden></section>' +
    '<section class="card cn-confirm" id="cn-confirm" tabindex="-1" role="group" aria-labelledby="cn-confirm-h" hidden><h3 id="cn-confirm-h">Disconnect?</h3><div id="cn-confirm-t"></div>' +
    '<p class="rc-act"><button class="btn" type="button" id="cn-yes">Yes, disconnect</button> <button class="btn g" type="button" id="cn-no">Keep it connected</button></p></section>' +
    (isClient() ? '' : '<div class="card" id="cn-matches-card"><h3 id="cn-m-h">Confirm matches</h3><p class="note">Clients we found in your accounting software that look like clients on your list. Nothing is linked until you confirm it.</p>' +
    '<p class="note" id="cn-m-s" role="status" aria-live="polite"></p><div id="cn-matches" aria-live="polite"><p class="note" role="status">Loading…</p></div></div>');
}

function cardView(p) {
  var t = now(), pl = M.pill(p.key, conns, t, tests[p.key]), st = M.statusOf(p.key, conns), inf = M.info(p.key), k = esc(p.key);
  var h = '<section class="card cn-card" data-cn-card="' + k + '" aria-label="' + esc(p.label) + '"><h3>' + esc(p.label) + ' <span class="cn-pill cn-' + esc(pl.code) + '">' + esc(pl.label) + '</span></h3><p class="note">' + esc(p.blurb) + '</p>';
  if (p.kind === 'unavailable') return h + '<p class="note">' + esc(M.KARBON.reason) + '</p><p class="rc-act"><button class="btn g" type="button" data-cn-export="1">' + esc(M.KARBON.alt) + '</button></p></section>';
  if (inf) h += '<p class="cn-reads">' + esc(inf.reads) + ' ' + esc(inf.cannot) + (inf.ro === false ? '' : ' <span class="cn-ro">Read-only</span>') + '</p>';
  var sub = M.submission(p.key, flags);
  if (sub) h += '<p class="cn-sub" data-cn-sub="' + k + '"><b>' + esc(sub.title) + '</b>: ' + esc(sub.status) + '. ' + esc(sub.needs) + '</p>';
  if (p.key === 'airwallex' && st.code === 'not_connected') h += '<p class="note">Partner sign-up in progress. Once your partner account is approved, add its client ID and API key here.</p>';
  if (st.code === 'not_connected') {
    h += p.kind === 'oauth' ? '<p class="rc-act"><button class="btn" type="button" data-cn-connect="' + k + '">Connect</button></p>' : keyForm(p);
    return h + '</section>';
  }
  var row = null; conns.forEach(function (c) { if (c && c.package === p.key) row = c; });
  var hl = M.health(p.key, conns, tests[p.key]), ex = M.expiry(p.key, conns, t), lc = M.linkedText(p.key, conns), cb = M.connectedText(p.key, conns);
  // updated_at is when the stored access was last refreshed, not when client data was last read: say exactly that.
  h += '<ul class="cn-facts">' + (cb ? '<li>' + esc(cb) + '</li>' : '') + (row && row.updated_at ? '<li>Access last refreshed: ' + esc(M.fmtDate(row.updated_at)) + '</li>' : '') + '<li data-cn-health="' + k + '">Health: ' + esc(hl.text) + '</li>' + (lc ? '<li>' + esc(lc) + '</li>' : '') + '</ul>';
  if (ex && ex.soon) h += '<p class="warn" role="status">' + esc(ex.text) + '</p>';
  h += '<p class="rc-act">';
  if (hl.fix === 'reconnect') h += '<button class="btn" type="button" data-cn-connect="' + k + '">' + esc(hl.fixLabel) + '</button> ';
  else if (hl.fix === 'disconnect') h += '<button class="btn" type="button" data-cn-disconnect="' + k + '">' + esc(hl.fixLabel) + '</button> ';
  if (st.code === 'connected') {
    if (inf && inf.test) h += '<button class="btn g" type="button" data-cn-test="' + k + '">Test connection</button> ';
    if (ex && ex.soon) h += inf && inf.test ? '<button class="btn" type="button" data-cn-test="' + k + '" data-cn-keep="1">Keep connected</button> ' : '<button class="btn" type="button" data-cn-connect="' + k + '">Reconnect</button> ';
    h += '<button class="btn g" type="button" data-cn-disconnect="' + k + '">Disconnect</button>';
  }
  return h + '</p></section>';
}
function keyForm(p) {
  var k = esc(p.key), fields = M.FIELDS[p.key] || [], route = fields.length && fields[0].name === 'route' ? fields[0].options[0][0] : '';
  var h = (p.where ? '<p class="note" data-cn-where="' + k + '">Where to find it: ' + esc(p.where) + '</p>' : '') + '<form class="cn-key" data-cn-key="' + k + '" novalidate aria-label="Connect ' + esc(p.label) + '">';
  fields.forEach(function (f) {
    var id = 'cn-f-' + esc(f.name) + '-' + k, hide = f.route && f.route !== route ? ' hidden' : '', wrap = f.route ? ' data-cn-route="' + esc(f.route) + '"' : '';
    h += '<div class="cn-fld"' + wrap + hide + '><label for="' + id + '">' + esc(f.label) + '</label>';
    if (f.type === 'select') h += '<select id="' + id + '" name="' + esc(f.name) + '"' + (f.name === 'route' ? ' data-cn-routepick="1"' : '') + '>' + f.options.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('') + '</select>';
    else h += '<input id="' + id + '" name="' + esc(f.name) + '" type="' + (f.type === 'password' ? 'password' : 'text') + '" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="' + (f.max || 256) + '"' + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>';
    h += '</div>';
  });
  return h + '<p class="note">' + esc(p.key === 'senta' ? M.TEXT.keyNote : (p.key === 'hmrc_paye' ? 'We store these references encrypted and never show them again.' : p.key === 'hmrc_gateway' ? M.TEXT.gatewayNote : M.TEXT.storeNote)) + '</p><p class="err" role="alert" data-cn-err="' + k + '" hidden></p>' +
    '<p class="rc-act"><button class="btn" type="submit">' + (p.key === 'senta' ? 'Save key' : 'Save details') + '</button></p></form>';
}
// "Connect your accounts": each provider connected or not yet, each linking to its card. Counts come from the live status list only.
function checklistView() {
  var items = M.checklist(conns, role), got = items.filter(function (i) { return i.state === 'connected'; }).length;
  var LBL = { connected: 'Connected', not_connected: 'Not yet', attention: 'Needs attention' };
  return '<h3 id="cn-check-h">Connect your accounts</h3><p class="note">' + got + ' of ' + items.length + ' connected. Connect the ones you use, with your own logins; skip any you do not use.</p><ul class="cn-checks">' +
    items.map(function (i) { return '<li data-cn-check="' + esc(i.key) + '" data-state="' + esc(i.state) + '"><span class="cn-pill cn-' + (i.state === 'connected' ? 'connected' : i.state === 'attention' ? 'attention' : 'not_connected') + '">' + esc(LBL[i.state]) + '</span> <a href="#connections" data-cn-jump="' + esc(i.key) + '">' + esc(i.label) + '</a></li>'; }).join('') + '</ul>';
}
function renderCards() { var n = $('#cn-list'); if (n) n.innerHTML = M.providersFor(role).map(cardView).join(''); var c = $('#cn-checklist'); if (c) c.innerHTML = checklistView(); }

function loadStatus() {
  var my = ++seq;
  return call('connections/status', 'GET').then(function (r) {
    if (my !== seq) return;
    if (gone(r)) return;
    if (!r.ok || !Array.isArray(r.data.connections)) { $('#cn-list').innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.loadFail) + '</div><p><button class="btn" type="button" id="cn-retry">Try again</button></p>'; return; }
    conns = r.data.connections; flags = r.data.submission && typeof r.data.submission === 'object' ? r.data.submission : {}; mock = !!r.data.mock; var d = $('#cn-demo'); if (d) d.hidden = !mock;
    renderCards();
  }, function () { if (my === seq) $('#cn-list').innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.network) + '</div><p><button class="btn" type="button" id="cn-retry">Try again</button></p>'; });
}

function matchesView(d) {
  var rows = d.suggestions || [];
  if (!rows.length) return '<p class="rc-empty">' + esc(M.TEXT.noMatches) + '</p>';
  return '<ul class="cn-matches">' + rows.map(function (m) {
    return '<li class="cn-match" data-cn-match="' + esc(m.id) + '"><p><b>' + esc(M.matchTitle(m)) + '</b><br>looks like <b>' + esc(M.matchOf(m)) + '</b><br><span class="note">Match score ' + esc(M.scorePct(m.score)) + (m.reason ? '. ' + esc(m.reason) : '') + '</span></p>' +
      '<p class="rc-act"><button class="btn" type="button" data-cn-decide="confirm" data-cn-id="' + esc(m.id) + '">Confirm</button> <button class="btn g" type="button" data-cn-decide="reject" data-cn-id="' + esc(m.id) + '">Reject</button></p></li>';
  }).join('') + '</ul>' + (d.total > rows.length ? '<p class="note">Showing the first ' + rows.length + ' of ' + d.total + '.</p>' : '');
}
function loadMatches() {
  return call('connections/matches', 'GET').then(function (r) {
    if (gone(r)) return;
    var n = $('#cn-matches');
    if (!r.ok || !Array.isArray(r.data.suggestions)) { n.innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.matchesFail) + '</div>'; return; }
    n.innerHTML = matchesView(r.data);
  }, function () { $('#cn-matches').innerHTML = '<div class="err" role="alert">' + esc(M.TEXT.network) + '</div>'; });
}

function connect(key, btn, arn) {
  if (busy) return; busy = true; if (btn) btn.disabled = true; say('#cn-s', 'Opening ' + M.label(key, role) + '…');
  var body = { package: key }; if (key === 'hmrc' && !isClient()) body.arn = arn;
  call('connections/start', 'POST', body).then(function (r) {
    busy = false; if (btn) btn.disabled = false;
    if (gone(r)) return;
    if (r.status === 400 && r.data.field === 'arn') { var ae = $('#cn-arn-err'); if (ae) { ae.textContent = r.data.error || M.TEXT.arnBad; ae.hidden = false; } else say('#cn-s', r.data.error || M.TEXT.arnBad); return; }
    if (r.ok && typeof r.data.authorize_url === 'string' && /^https:\/\//.test(r.data.authorize_url)) { say('#cn-s', ''); (opts.navigate || function (u) { window.location.assign(u); })(r.data.authorize_url); return; }
    say('#cn-s', r.data.error || M.TEXT.network);
  }, function () { busy = false; if (btn) btn.disabled = false; say('#cn-s', M.TEXT.network); });
}
function saveKey(form) {
  if (busy) return; var key = form.getAttribute('data-cn-key'), vals = {};
  (M.FIELDS[key] || []).forEach(function (f) { vals[f.name] = form[f.name] && typeof form[f.name].value === 'string' ? form[f.name].value : ''; });
  var v = M.validateFields(key, vals), err = $('[data-cn-err="' + key + '"]');
  if (!v.ok) { if (err) { err.textContent = v.message; err.hidden = false; } return; }
  if (err) err.hidden = true;
  var body = { package: key }; Object.keys(v.value).forEach(function (n) { body[n] = v.value[n]; });
  busy = true; say('#cn-s', key === 'senta' ? 'Checking the key…' : 'Saving…');
  call('connections/save-key', 'POST', body).then(function (r) {
    busy = false;
    if (gone(r)) return;
    if (r.ok && r.data.ok === true) { say('#cn-s', M.label(key, role) + (r.data.verified === false ? ' is saved. We check it the first time it is used.' : ' is connected.')); loadStatus().then(loadMatches); return; }
    say('#cn-s', ''); if (err) { err.textContent = r.data.error || M.TEXT.network; err.hidden = false; }
  }, function () { busy = false; say('#cn-s', M.TEXT.network); });
  (M.FIELDS[key] || []).forEach(function (f) { if (f.type === 'password' && form[f.name]) form[f.name].value = ''; }); // secrets leave the page as soon as they are sent
}
function explain(key, btn) {
  var x = M.explainer(key, role); explaining = { key: key, opener: btn };
  var n = $('#cn-explain'); n.innerHTML = '<h3 id="cn-explain-h">' + esc(x.title) + '</h3><dl class="cn-ex">' + x.points.map(function (p) { return '<dt>' + esc(p[0]) + '</dt><dd>' + esc(p[1]) + '</dd>'; }).join('') + '</dl>' +
    (key === 'hmrc' && !isClient() ? '<div class="cn-key"><label for="cn-arn">Your agent reference number (ARN)</label><input id="cn-arn" name="arn" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" placeholder="AARN1234567"><p class="note">' + esc(M.TEXT.arnNote) + '</p><p class="err" role="alert" id="cn-arn-err" hidden></p></div>' : '') +
    '<p class="rc-act"><button class="btn" type="button" data-cn-go="' + esc(key) + '">Continue to ' + esc(M.label(key, role)) + '</button> <button class="btn g" type="button" id="cn-explain-no">Not now</button></p>';
  n.hidden = false; n.focus(); if (n.scrollIntoView) n.scrollIntoView({ block: 'nearest' });
}
function closeExplain(restore) { var n = $('#cn-explain'); n.hidden = true; var o = explaining && explaining.opener; explaining = null; if (restore && o && o.focus && el.contains(o)) o.focus(); }
function testConn(key, btn) {
  if (busy) return; busy = true; if (btn) btn.disabled = true; say('#cn-s', 'Testing ' + M.label(key, role) + '…');
  call('connections/test', 'POST', { package: key }).then(function (r) {
    busy = false; if (btn) btn.disabled = false;
    if (gone(r)) return;
    if (!r.ok || typeof r.data.ok !== 'boolean') { say('#cn-s', r.data.error || M.TEXT.network); return; }
    tests[key] = { ok: r.data.ok, supported: r.data.supported !== false, message: r.data.message || '' };
    if (r.data.ok === true && r.data.supported !== false) conns = M.markRefreshed(conns, key, now().toISOString());
    say('#cn-s', M.label(key, role) + ': ' + (tests[key].message || (r.data.ok ? 'Working.' : 'Not working.'))); renderCards();
  }, function () { busy = false; if (btn) btn.disabled = false; say('#cn-s', M.TEXT.network); });
}
function askDisconnect(key, btn) {
  pending = { key: key, opener: btn }; var d = M.disconnectParts(key);
  $('#cn-confirm-h').textContent = d.title;
  $('#cn-confirm-t').innerHTML = '<p>We delete our copy now:</p><ul>' + d.deletes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
    (d.theirs ? '<p>' + esc(d.theirs.text) + ' <a href="' + esc(d.theirs.url) + '" target="_blank" rel="noopener noreferrer">Open ' + esc(M.label(key, role)) + '</a></p>' : '') + '<p class="note">You can connect again at any time.</p>';
  var c = $('#cn-confirm'); c.hidden = false; c.focus(); if (c.scrollIntoView) c.scrollIntoView({ block: 'nearest' });
}
function closeConfirm(restore) { var c = $('#cn-confirm'); c.hidden = true; var o = pending && pending.opener; pending = null; if (restore && o && o.focus && el.contains(o)) o.focus(); }
function doDisconnect() {
  if (!pending || busy) return; var p = pending; busy = true; say('#cn-s', 'Disconnecting ' + M.label(p.key, role) + '…');
  call('connections/disconnect', 'POST', { package: p.key }).then(function (r) {
    busy = false; closeConfirm(false);
    if (gone(r)) return;
    delete tests[p.key]; say('#cn-s', r.ok ? M.label(p.key, role) + ' is disconnected.' : (r.data.error || M.TEXT.network));
    loadStatus();
  }, function () { busy = false; closeConfirm(false); say('#cn-s', M.TEXT.network); });
}
function decide(id, decision, btn) {
  if (busy) return; busy = true; if (btn) btn.disabled = true;
  call('connections/matches/decide', 'POST', { id: id, decision: decision }).then(function (r) {
    busy = false; if (btn) btn.disabled = false;
    if (gone(r)) return;
    say('#cn-m-s', r.ok && r.data.ok ? M.decisionText(r.data.status) : (r.data.error || M.TEXT.network));
    loadMatches();
  }, function () { busy = false; if (btn) btn.disabled = false; say('#cn-m-s', M.TEXT.network); });
}

function mount(root, o) {
  if (!M) { root.innerHTML = '<div class="card"><div class="err" role="alert">This view could not be loaded. Please reload the page.</div></div>'; return; }
  opts = o || {}; role = opts.role === 'client' ? 'client' : 'practice'; conns = []; flags = {}; busy = false; pending = null; mock = false; tests = {}; explaining = null;
  root.innerHTML = '<div class="room-connections" id="cn"></div>';
  el = root.querySelector('#cn');
  el.innerHTML = skeleton();
  var res = M.resultText(opts.result), rn = $('#cn-result');
  if (res && rn) { rn.className = res.tone; rn.textContent = res.text; rn.hidden = false; }
  el.addEventListener('submit', function (e) { var f = e.target; if (!f || !f.getAttribute || !f.getAttribute('data-cn-key')) return; e.preventDefault(); saveKey(f); });
  el.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var c = t.closest('[data-cn-connect]'); if (c) { explain(c.getAttribute('data-cn-connect'), c); return; }
    var go = t.closest('[data-cn-go]'); if (go) {
      var gk = go.getAttribute('data-cn-go'), arn = '';
      if (gk === 'hmrc' && !isClient()) { var ai = $('#cn-arn'); arn = ai && typeof ai.value === 'string' ? ai.value.trim().toUpperCase() : ''; if (!M.isArn(arn)) { var ae = $('#cn-arn-err'); if (ae) { ae.textContent = M.TEXT.arnBad; ae.hidden = false; } if (ai && ai.focus) ai.focus(); return; } }
      closeExplain(false); connect(gk, go, arn); return;
    }
    var jp = t.closest('[data-cn-jump]'); if (jp) { var jc = $('[data-cn-card="' + jp.getAttribute('data-cn-jump') + '"]'); if (jc) { if (jc.scrollIntoView) jc.scrollIntoView({ block: 'start' }); if (jc.focus) { jc.setAttribute && jc.setAttribute('tabindex', '-1'); jc.focus(); } } if (e.preventDefault) e.preventDefault(); return; }
    if (t.closest('#cn-explain-no')) { closeExplain(true); return; }
    var te = t.closest('[data-cn-test]'); if (te) { testConn(te.getAttribute('data-cn-test'), te); return; }
    if (t.closest('[data-cn-export]')) { if (opts.openTab) opts.openTab('docs'); return; }
    var d = t.closest('[data-cn-disconnect]'); if (d) { askDisconnect(d.getAttribute('data-cn-disconnect'), d); return; }
    var x = t.closest('[data-cn-decide]'); if (x) { decide(x.getAttribute('data-cn-id'), x.getAttribute('data-cn-decide'), x); return; }
    if (t.closest('#cn-yes')) { doDisconnect(); return; }
    if (t.closest('#cn-no')) { closeConfirm(true); return; }
    if (t.closest('#cn-retry')) loadStatus();
  });
  el.addEventListener('change', function (e) { var t = e.target; if (!t || !t.getAttribute || !t.getAttribute('data-cn-routepick')) return; var f = t.form || (t.closest && t.closest('form')); if (!f || !f.querySelectorAll) return; Array.prototype.forEach.call(f.querySelectorAll('[data-cn-route]'), function (n) { n.hidden = n.getAttribute('data-cn-route') !== t.value; }); });
  el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (pending) closeConfirm(true); else if (explaining) closeExplain(true); } });
  loadStatus(); if (!isClient()) loadMatches();
  var ws = $('#cn-workspace'); if (ws && window.ApRoomWorkspace) window.ApRoomWorkspace.mount(ws, { onSignedOut: opts.onSignedOut });
}

if (typeof window !== 'undefined') window.ApRoomConnections = { mount: mount };
})();
