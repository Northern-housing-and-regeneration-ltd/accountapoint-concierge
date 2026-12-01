// Accountapoint portal: "Prices and adviser" room (practice desk). Reads GET /api/offer/admin and saves one change at a time with POST /api/offer/admin.
// What you set here is what the website and the adviser (Maya) say: a Confirmed price is shown as it is, an Option as "from £X, to be confirmed", a Hidden item nowhere.
// Only the practice owner can save; other practice logins can read. Wording and checks: js/room-offer-model.js. No inline script, style or handler.
(function () {
'use strict';
var M = window.RoomOfferModel, D = window.ApDesk, esc = M.esc;
var root = null, onSignedOut = null, seq = 0, data = null, flash = '', confirming = null, names = {};

function opts(list, v) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
function itemRow(i, edit) {
  var k = esc(i.product_key), dis = edit ? '' : ' disabled';
  return '<form class="oi-row" data-oi="' + k + '" novalidate aria-label="' + esc(i.label) + '">' +
    '<div class="rt-field"><label for="oi-l-' + k + '">Name</label><input id="oi-l-' + k + '" data-f="label" type="text" maxlength="80" value="' + esc(i.label) + '" autocomplete="off"' + dis + '><p class="rt-fe" data-e="label"></p></div>' +
    '<div class="rt-field"><label for="oi-p-' + k + '">Price (£, excluding VAT)</label><input id="oi-p-' + k + '" data-f="price" type="text" inputmode="decimal" value="' + esc(M.poundsText(i.amount_pence)) + '" autocomplete="off"' + dis + '><p class="rt-fe" data-e="amount_pence"></p></div>' +
    '<div class="rt-field"><label for="oi-b-' + k + '">Billing</label><select id="oi-b-' + k + '" data-f="billing"' + dis + '>' + opts(M.BILLING, i.billing) + '</select></div>' +
    '<div class="rt-field"><label for="oi-s-' + k + '">Status</label><select id="oi-s-' + k + '" data-f="status"' + dis + '>' + opts(M.STATUS, i.status) + '</select></div>' +
    '<div class="rt-field oi-wide"><label for="oi-n-' + k + '">Note (optional, shown with the price)</label><input id="oi-n-' + k + '" data-f="note" type="text" maxlength="200" value="' + esc(i.note || '') + '" autocomplete="off"' + dis + '><p class="rt-fe" data-e="note"></p></div>' +
    '<p class="note oi-prev" data-prev="1">' + esc(M.preview(i)) + '</p>' +
    (edit ? '<p class="rt-act"><button class="btn" type="submit">Save ' + esc(i.label) + '</button> <span class="note" data-saved="1" role="status" aria-live="polite">' + (flash === 'item:' + i.product_key ? 'Saved.' : '') + '</span></p>' : '') + '</form>';
}
function answerBlock(a, edit) {
  var k = esc(a.id), dis = edit ? '' : ' disabled', ask = confirming === a.id;
  return '<form class="oa-row" data-oa="' + k + '" novalidate aria-label="Answer: ' + esc(a.topic) + '">' +
    '<div class="rt-field"><label for="oa-t-' + k + '">Topic (what a visitor might ask about)</label><input id="oa-t-' + k + '" data-f="topic" type="text" maxlength="80" value="' + esc(a.topic) + '" autocomplete="off"' + dis + '><p class="rt-fe" data-e="topic"></p></div>' +
    '<div class="rt-field"><label for="oa-a-' + k + '">Answer the adviser may give</label><textarea id="oa-a-' + k + '" data-f="answer" rows="4" maxlength="700"' + dis + '>' + esc(a.answer) + '</textarea><p class="rt-hint note" data-count="1">' + esc(M.countText(a.answer, M.LIMIT.answer)) + '</p><p class="rt-fe" data-e="answer"></p></div>' +
    '<div class="rt-check"><input id="oa-e-' + k + '" data-f="enabled" type="checkbox"' + (a.enabled ? ' checked' : '') + dis + '><label for="oa-e-' + k + '">On: the adviser may use this answer</label></div>' +
    (edit ? '<p class="rt-act"><button class="btn" type="submit">Save answer</button> ' + (ask ? '<span class="note" role="alert">Delete this answer for good?</span> <button type="button" class="btn g" data-oa-yes="' + k + '">Yes, delete</button> <button type="button" class="btn g" data-oa-no="1">Keep it</button>' : '<button type="button" class="btn g" data-oa-del="' + k + '" aria-label="Delete the answer: ' + esc(a.topic) + '">Delete</button>') +
      ' <span class="note" data-saved="1" role="status" aria-live="polite">' + (flash === 'answer:' + a.id ? 'Saved.' : '') + '</span></p>' : '') + '</form>';
}
function addForm() {
  return '<form class="oa-row" id="oa-new" novalidate aria-label="Add an answer"><h4>Add an answer</h4>' +
    '<div class="rt-field"><label for="oa-t-new">Topic</label><input id="oa-t-new" data-f="topic" type="text" maxlength="80" autocomplete="off"><p class="rt-fe" data-e="topic"></p></div>' +
    '<div class="rt-field"><label for="oa-a-new">Answer</label><textarea id="oa-a-new" data-f="answer" rows="4" maxlength="700"></textarea><p class="rt-hint note" data-count="1">' + esc(M.countText('', M.LIMIT.answer)) + '</p><p class="rt-fe" data-e="answer"></p></div>' +
    '<div class="rt-check"><input id="oa-e-new" data-f="enabled" type="checkbox" checked><label for="oa-e-new">On: the adviser may use this answer</label></div>' +
    '<p class="rt-act"><button class="btn" type="submit">Add answer</button> <span class="note" data-saved="1" role="status" aria-live="polite">' + (flash === 'answer:new' ? 'Added.' : '') + '</span></p></form>';
}
// Unsaved edits in other rows survive a save or a redraw: values are read from every form before the page is rebuilt and put back after, except for the form that was just saved.
function formKey(f) { return f.hasAttribute('data-oi') ? 'i:' + f.getAttribute('data-oi') : f.hasAttribute('data-oa') ? 'a:' + f.getAttribute('data-oa') : f.id === 'oa-new' ? 'new' : ''; }
function snapshot() { var o = {}; if (!root) return o; Array.prototype.forEach.call(root.querySelectorAll('form'), function (f) { var k = formKey(f); if (k) o[k] = formVals(f); }); return o; }
function restore(o, skip) {
  Array.prototype.forEach.call(root.querySelectorAll('form'), function (f) {
    var k = formKey(f); if (!k || k === skip || !o[k]) return;
    Array.prototype.forEach.call(f.querySelectorAll('[data-f]'), function (n) { var f2 = n.getAttribute('data-f'); if (!(f2 in o[k]) || n.disabled) return; if (n.type === 'checkbox') n.checked = !!o[k][f2]; else n.value = o[k][f2]; });
    refresh(f);
  });
}
function refresh(f) { // the live character count and the live "what the site will say" line
  var c = f.querySelector('[data-count]'), t = f.querySelector('textarea'); if (c && t) c.textContent = M.countText(t.value, M.LIMIT.answer);
  if (f.hasAttribute('data-oi')) { var v = formVals(f), p = M.parsePounds(v.price), pv = f.querySelector('[data-prev]'); if (pv) pv.textContent = p === null ? 'Enter a price in pounds to see how it will read.' : M.preview({ amount_pence: p, billing: v.billing, status: v.status }); }
}
function draw(keep, skip) {
  var d = data, edit = !!d.can_edit, items = d.items || [], answers = d.answers || [], hist = d.history || [];
  names = {}; items.forEach(function (i) { names[i.product_key] = i.label; });
  root.innerHTML = '<div class="room-tax room-offer">' + D.mockBanner(d) +
    '<div class="card rt-intro"><h2>Prices and adviser</h2><p class="note">This is what your website and the adviser (Maya) say. A <b>Confirmed</b> price is shown as it is. An <b>Option</b> is shown as "from £X, to be confirmed". A <b>Hidden</b> item is not shown. Prices exclude VAT. Changes reach the website and the adviser within about ten minutes.</p>' +
    (edit ? '' : D.notice('warn', 'You can read this page. Only the practice owner can change prices and answers.')) + '</div>' +
    '<div class="card"><h3>Prices</h3>' + (items.length ? items.map(function (i) { return itemRow(i, edit); }).join('') : '<p class="note">No prices are set up yet.</p>') + '</div>' +
    '<div class="card"><h3>Answers the adviser may give</h3><p class="note">Short answers in your own words. The adviser treats each one as approved and will not say anything it contradicts. Do not claim regulation, approval or guarantees, and do not put a price here: set prices above so every screen agrees.</p>' +
    (answers.length ? answers.map(function (a) { return answerBlock(a, edit); }).join('') : '<p class="note">No answers yet. Until you add some, the adviser answers from the website text.</p>') +
    (edit ? (answers.length >= M.LIMIT.maxAnswers ? '<p class="note">You have reached ' + M.LIMIT.maxAnswers + ' answers. Delete one to add another.</p>' : addForm()) : '') + '</div>' +
    '<div class="card"><h3>Recent changes</h3>' + (hist.length ? '<ul class="oi-hist">' + hist.map(function (h) { return '<li><span class="note">' + esc(when(h.at)) + ' · ' + esc(h.who || '') + '</span><br>' + esc(M.describeChange(h, names)) + '</li>'; }).join('') + '</ul>' : '<p class="note">Nothing has been changed yet.</p>') + '</div></div>';
  if (keep) restore(keep, skip);
}
function when(t) { var x = t ? new Date(t) : null; return x && !isNaN(x) ? x.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }
function load(keep, skip) {
  var my = ++seq, snap = keep ? snapshot() : null; if (!keep) root.innerHTML = '<p class="note">Loading…</p>';
  return D.api('GET', 'offer/admin').then(function (r) {
    if (my !== seq) return;
    if (!r.ok) { var m = D.failure(r, onSignedOut); if (m) root.innerHTML = D.notice(r.status === 403 ? 'warn' : 'err', r.status === 503 ? 'Prices and answers are not switched on yet. Nothing is wrong with your account.' : m); return; }
    data = r.data; draw(snap, skip);
  }, function () { if (my === seq) root.innerHTML = D.notice('err', 'Network problem. Please try again.'); });
}
function formVals(f) {
  var o = {}; Array.prototype.forEach.call(f.querySelectorAll('[data-f]'), function (n) { o[n.getAttribute('data-f')] = n.type === 'checkbox' ? n.checked : n.value; }); return o;
}
function showErr(f, field, msg) {
  Array.prototype.forEach.call(f.querySelectorAll('[data-e]'), function (e) { e.textContent = ''; });
  Array.prototype.forEach.call(f.querySelectorAll('[aria-invalid]'), function (n) { n.removeAttribute('aria-invalid'); });
  var e = field && f.querySelector('[data-e="' + (field === 'price' ? 'amount_pence' : field) + '"]'); if (e) e.textContent = msg;
  var map = { amount_pence: 'price' }, i = field && f.querySelector('[data-f="' + (map[field] || field) + '"]'); if (i) { i.setAttribute('aria-invalid', 'true'); i.focus(); }
  if (!e) { var s = f.querySelector('[data-saved]'); if (s) { s.textContent = msg; } }
}
function save(f, body, flashKey, btn) {
  btn.disabled = true; var s = f.querySelector('[data-saved]'); if (s) s.textContent = 'Saving…';
  D.api('POST', 'offer/admin', body).then(function (r) {
    btn.disabled = false;
    if (r.status === 401) return onSignedOut && onSignedOut();
    if (!r.ok) return showErr(f, r.data && r.data.field, (r.data && r.data.error) || 'Could not save. Please try again.');
    flash = flashKey === 'answer:?' ? 'answer:' + ((r.data.answer && r.data.answer.id) || '') : flashKey; confirming = null;
    load(true, flashKey === 'answer:?' ? 'new' : formKey(f)).then(function () { flash = ''; });
  }, function () { btn.disabled = false; showErr(f, '', 'Network problem. Nothing was saved.'); });
}
function onSubmit(e) {
  var f = e.target; if (!f.matches || !f.matches('form[data-oi], form[data-oa], #oa-new')) return; e.preventDefault();
  var btn = f.querySelector('button[type=submit]'), v = formVals(f), c;
  if (f.hasAttribute('data-oi')) { v.product_key = f.getAttribute('data-oi'); c = M.checkItem(v); if (c.error) return showErr(f, c.field, c.error); return save(f, c.body, 'item:' + v.product_key, btn); }
  if (f.hasAttribute('data-oa')) { v.id = f.getAttribute('data-oa'); c = M.checkAnswer(v); if (c.error) return showErr(f, c.field, c.error); return save(f, c.body, 'answer:' + v.id, btn); }
  c = M.checkAnswer(v); if (c.error) return showErr(f, c.field, c.error); save(f, c.body, 'answer:?', btn);
}
function onInput(e) {
  var t = e.target, f = t.closest ? t.closest('form') : null; if (!f) return;
  var sv = f.querySelector('[data-saved]'); if (sv && sv.textContent) sv.textContent = '';
  refresh(f);
}
function onClick(e) {
  var t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
  if (t.hasAttribute('data-oa-del')) { confirming = t.getAttribute('data-oa-del'); flash = ''; return draw(snapshot()); }
  if (t.hasAttribute('data-oa-no')) { confirming = null; return draw(snapshot()); }
  if (t.hasAttribute('data-oa-yes')) {
    var id = t.getAttribute('data-oa-yes'), f = t.closest('form'); t.disabled = true;
    D.api('POST', 'offer/admin', { delete_answer: id }).then(function (r) {
      if (r.status === 401) return onSignedOut && onSignedOut();
      confirming = null; if (!r.ok) { t.disabled = false; return showErr(f, '', (r.data && r.data.error) || 'Could not delete. Please try again.'); }
      load(true, formKey(f));
    }, function () { t.disabled = false; showErr(f, '', 'Network problem. Nothing was deleted.'); });
  }
}
function mount(el, o) {
  if (root) { root.removeEventListener('submit', onSubmit); root.removeEventListener('input', onInput); root.removeEventListener('change', onInput); root.removeEventListener('click', onClick); }
  root = el; onSignedOut = o && o.onSignedOut; data = null; flash = ''; confirming = null;
  root.addEventListener('submit', onSubmit); root.addEventListener('input', onInput); root.addEventListener('change', onInput); root.addEventListener('click', onClick);
  load();
}
window.ApRoomOffer = { mount: mount };
})();
