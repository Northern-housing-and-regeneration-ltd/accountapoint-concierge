// Accountapoint portal: "Terms" room, for practice and client logins. Lists the documents this login can read and accept, each as a "Read and accept" step.
// GET /api/terms/status says what has been accepted (version and content hash); GET /api/terms/doc?id= returns one document as blocks; POST /api/terms/accept records the acceptance.
// A document is drawn with text nodes only (no HTML from the server is ever inserted). A new version of a document asks again. Nothing else in the portal waits on this page. No inline script, style or handler.
(function () {
'use strict';
var D = window.ApDesk, esc = (window.RoomRegistrationsModel || { esc: function (v) { return String(v == null ? '' : v); } }).esc;
var root = null, onSignedOut = null, seq = 0, status = null, docs = {}, flash = {}, busy = {};

function dmy(t) { var x = t ? new Date(t) : null; return x && !isNaN(x) ? x.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; }
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function appendRuns(node, runs) { (runs || []).forEach(function (r) { if (r.b) node.appendChild(el('strong', null, r.text)); else node.appendChild(document.createTextNode(r.text)); }); }
function drawBlocks(blocks) {
  var f = document.createDocumentFragment();
  (blocks || []).forEach(function (b) {
    var n;
    if (b.t === 'h1') { n = el('h3', 'tm-h1'); appendRuns(n, b.runs); }
    else if (b.t === 'h2') { n = el('h4', 'tm-h2'); appendRuns(n, b.runs); }
    else if (b.t === 'p') { n = el('p'); appendRuns(n, b.runs); }
    else if (b.t === 'ul' || b.t === 'ol') { n = el(b.t); b.items.forEach(function (it) { var li = el('li'); appendRuns(li, it); n.appendChild(li); }); }
    else if (b.t === 'table') {
      n = el('div', 'tw'); n.setAttribute('tabindex', '0'); n.setAttribute('role', 'region'); n.setAttribute('aria-label', 'Table in the document');
      var t = el('table'), th = el('thead'), tr = el('tr'); b.head.forEach(function (h) { var c = el('th'); c.setAttribute('scope', 'col'); appendRuns(c, h); tr.appendChild(c); }); th.appendChild(tr); t.appendChild(th);
      var tb = el('tbody'); b.rows.forEach(function (r) { var row = el('tr'); r.forEach(function (cell) { var c = el('td'); appendRuns(c, cell); row.appendChild(c); }); tb.appendChild(row); }); t.appendChild(tb); n.appendChild(t);
    }
    if (n) f.appendChild(n);
  });
  return f;
}
function stateOf(d) {
  if (d.kind === 'reference') return ['Reference', 'For your records. Not signed here.'];
  if (d.accepted) return ['Accepted', 'Accepted on ' + dmy(d.accepted_at) + ' (version ' + d.version + ').'];
  if (d.outdated) return ['Updated', 'This document has changed since you accepted version ' + d.accepted_version + '. Please read it again and accept the new version.'];
  if (!d.ready) return ['Being prepared', 'We are completing this document. You will be able to accept it here shortly.'];
  return ['To accept', 'Read it, then accept.'];
}
function card(d) {
  var c = el('section', 'card tm-doc'); c.setAttribute('data-doc', d.id); c.setAttribute('aria-labelledby', 'tm-t-' + d.id);
  var st = stateOf(d), h = el('h3', null, d.title); h.id = 'tm-t-' + d.id; c.appendChild(h);
  var meta = el('p', 'note'); meta.appendChild(el('span', 'pill' + (d.accepted ? ' rt-yes' : ''), st[0])); meta.appendChild(document.createTextNode(' Version ' + d.version + (d.status === 'draft' ? ' · ' : ''))); if (d.status === 'draft') meta.appendChild(el('strong', null, 'Draft for review')); c.appendChild(meta);
  c.appendChild(el('p', 'note', st[1]));
  var body = el('div', 'tm-body'); body.id = 'tm-b-' + d.id; body.setAttribute('tabindex', '-1'); c.appendChild(body);
  var open = docs[d.id];
  var act = el('p', 'rt-act');
  var read = el('button', 'btn g', open ? 'Hide the document' : (d.accepted ? 'Read it again' : 'Read the document')); read.type = 'button'; read.setAttribute('data-read', d.id); read.setAttribute('aria-expanded', open ? 'true' : 'false'); read.setAttribute('aria-controls', body.id); act.appendChild(read);
  if (d.kind === 'accept' && !d.accepted && d.ready && d.can_accept === false) { act.appendChild(el('span', 'note', 'Only the practice owner can accept this agreement. Read it here, then ask the owner to accept it. ')); }
  if (d.kind === 'accept' && !d.accepted && d.ready && d.can_accept !== false) { var ok = el('button', 'btn', 'Read and accept'); ok.type = 'button'; ok.setAttribute('data-accept', d.id); ok.setAttribute('data-version', d.version); ok.setAttribute('data-hash', open && open.hash ? open.hash : d.hash); if (busy[d.id]) ok.disabled = true; act.appendChild(ok); }
  var msg = el('span', 'note'); msg.setAttribute('role', 'status'); msg.setAttribute('aria-live', 'polite'); msg.setAttribute('data-msg', d.id); msg.textContent = flash[d.id] || ''; act.appendChild(msg);
  if (open) {
    if (open.loading) body.appendChild(el('p', 'note', 'Loading…'));
    else if (open.error) body.appendChild(el('p', 'rt-fe', open.error));
    else { body.appendChild(drawBlocks(open.blocks)); }
  }
  c.appendChild(act);
  return c;
}
function draw() {
  root.textContent = '';
  var w = el('div', 'room-tax room-terms'); var intro = el('div', 'card rt-intro'); intro.appendChild(el('h2', null, 'Terms'));
  intro.appendChild(el('p', 'note', status.role === 'practice' ? 'The agreements for your practice. Read each one and accept it here; we keep a record of who accepted which version, and when.' : 'The terms for your engagement. Read them and accept here; we keep a record of which version you accepted, and when.'));
  if (status.mock) intro.insertAdjacentHTML('afterbegin', D.mockBanner({ mock: true }));
  w.appendChild(intro);
  status.documents.forEach(function (d) { w.appendChild(card(d)); });
  if (!status.documents.length) w.appendChild(el('p', 'note', 'There is nothing to accept yet.'));
  root.appendChild(w);
}
function load() {
  var my = ++seq; if (!status) root.innerHTML = '<p class="note">Loading…</p>';
  return D.api('GET', 'terms/status').then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut, 'Could not load the terms. Please try again.'); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', r.status === 503 ? 'Terms are not switched on yet. Nothing is wrong with your account.' : m); return; }
    status = r.data;
    // The first document still to accept opens by itself, so the step is one click away.
    var first = status.documents.filter(function (d) { return d.kind === 'accept' && !d.accepted && d.ready; })[0];
    if (first && !docs[first.id] && !busy[first.id]) { draw(); return openDoc(first.id); }
    draw();
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function openDoc(id) {
  docs[id] = { loading: true }; draw();
  return D.api('GET', 'terms/doc?id=' + encodeURIComponent(id)).then(function (r) {
    if (r.status === 401) return onSignedOut && onSignedOut();
    docs[id] = r.ok ? { blocks: r.data.blocks, hash: r.data.hash, version: r.data.version } : { error: (r.data && r.data.error) || 'Could not load this document. Please try again.' };
    draw();
  }, function () { docs[id] = { error: 'Network problem. Please try again.' }; draw(); });
}
function accept(btn) {
  var id = btn.getAttribute('data-accept'); busy[id] = true; flash[id] = 'Recording…'; draw();
  // version and hash are the ones this page was drawn with: if the document changed in the meantime the server answers 409 and nothing is recorded.
  D.api('POST', 'terms/accept', { doc: id, version: btn.getAttribute('data-version'), hash: btn.getAttribute('data-hash') }).then(function (r) {
    busy[id] = false;
    if (r.status === 401) return onSignedOut && onSignedOut();
    if (r.ok) { flash[id] = 'Thank you. Your acceptance is recorded.'; delete docs[id]; return load(); }
    flash[id] = (r.data && r.data.error) || 'Could not record your acceptance. Please try again.';
    if (r.status === 409) { delete docs[id]; return load().then(function () { flash[id] = (r.data && r.data.error) || ''; draw(); }); }
    draw();
  }, function () { busy[id] = false; flash[id] = 'Network problem. Nothing was recorded.'; draw(); });
}
function onClick(e) {
  var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
  if (t.hasAttribute('data-read')) { var id = t.getAttribute('data-read'); flash[id] = ''; if (docs[id]) { delete docs[id]; draw(); } else openDoc(id); }
  else if (t.hasAttribute('data-accept')) accept(t);
}
function mount(el0, o) {
  if (root) root.removeEventListener('click', onClick);
  root = el0; onSignedOut = o && o.onSignedOut; status = null; docs = {}; flash = {}; busy = {};
  root.addEventListener('click', onClick);
  load();
}
window.ApRoomTerms = { mount: mount, drawBlocks: drawBlocks };
})();
