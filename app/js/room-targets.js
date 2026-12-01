// Accountapoint portal: "Practice targets" tab. Same-origin script (the CSP has no inline script or style).
// It reads GET /api/targets (filters and paging are sent as a query string and whitelisted by the API) and draws the result.
// Every figure on screen comes back from the API; nothing is calculated in the browser. js/room-targets-model.js holds the wording.
(function () {
'use strict';
var M = (typeof window !== 'undefined' && window.RoomTargetsModel) || null;
var el = null, opts = {}, state = null, seq = 0;

function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dmy(s) { var d = s ? new Date(s) : null; return d && !isNaN(d) ? d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() : ''; }
function fresh() { return { offset: 0, sort: 'priority', tier: '', age_band: '', aml_approved: false, contactable: false, min_value: '', max_value: '' }; }
function num(n) { return n == null ? '' : Number(n).toLocaleString('en-GB'); }

function select(id, label, options, value) {
  return '<div class="rtg-field"><label for="' + id + '">' + esc(label) + '</label><select id="' + id + '">' +
    options.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === value ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
}
function filterForm(s) {
  return '<form id="rtg-f" class="rtg-filters" novalidate aria-label="Filter practice targets">' +
    select('rtg-sort', 'Order by', M.SORTS, s.sort) + select('rtg-tier', 'How the fee figure was reached', M.TIER_OPTIONS, s.tier) + select('rtg-age', 'Owner\'s age', M.AGE_BANDS, s.age_band) +
    '<div class="rtg-field"><label for="rtg-min">Lowest value at mid (£)</label><input id="rtg-min" type="text" inputmode="numeric" autocomplete="off" value="' + esc(s.min_value) + '" aria-describedby="rtg-money-h"></div>' +
    '<div class="rtg-field"><label for="rtg-max">Highest value at mid (£)</label><input id="rtg-max" type="text" inputmode="numeric" autocomplete="off" value="' + esc(s.max_value) + '" aria-describedby="rtg-money-h"></div>' +
    '<div class="rtg-checks"><label><input id="rtg-aml" type="checkbox"' + (s.aml_approved ? ' checked' : '') + '> HMRC supervised accountancy practices only</label>' +
    '<label><input id="rtg-contact" type="checkbox"' + (s.contactable ? ' checked' : '') + '> A contact route is held</label></div>' +
    '<p class="note rtg-wide" id="rtg-money-h">Whole pounds, for example 50000. Leave blank for no limit.</p><p class="err rtg-wide" id="rtg-err" role="alert" hidden></p>' +
    '<p class="rtg-act rtg-wide"><button class="btn" type="submit">Apply</button> <button class="btn g" type="button" id="rtg-reset">Reset</button></p></form>';
}

function detail(f) {
  var sig = M.signals(f);
  return '<div class="rtg-detail"><p><b>Fee figure.</b> ' + esc(M.tierNote(f.evidence_tier)) + '</p>' +
    (f.value_mid != null ? '<p><b>Value.</b> The displayed range reflects valuation multiples, not the uncertainty in the fee figure.</p>' : '') +
    (sig.length ? '<p><b>What points to a sale.</b></p><ul>' + sig.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') +
    '<p><b>Supervision.</b> ' + esc(M.amlNote(f.aml_status)) + '</p>' +
    '<p><b>Before approaching.</b> Ask for the actual recurring fees and the client list; see the checklist below.</p></div>';
}
function checkNote(c) { var l = M.checkLabel(c); return l ? '<br><span class="note rtg-check rtg-check-' + esc(l.kind) + '">' + esc(l.text) + '</span>' : ''; }
function row(f) {
  return '<tr><td class="rtg-firm"><b>' + esc(f.firm) + '</b> <span class="note">' + esc(f.ch) + '</span>' +
    '<details class="rtg-more"><summary>What this rests on</summary>' + detail(f) + '</details></td>' +
    '<td><span class="pill rtg-tier-' + esc(f.evidence_tier || 'none') + '">' + esc(M.tierShort(f.evidence_tier)) + '</span></td>' +
    '<td class="n">' + (f.fee_income_est > 0 ? esc(M.gbp(f.fee_income_est)) : '') + '</td>' +
    '<td class="n"><b>' + esc(M.valueText(f)) + '</b>' + (M.rangeText(f) ? '<br><span class="note">' + esc(M.rangeText(f)) + '</span>' : '') + checkNote(f.check) + '</td>' +
    '<td class="n">' + esc(f.employees == null ? '' : f.employees) + '</td>' +
    '<td>' + esc(f.age_band || '') + '</td>' +
    '<td><span class="pill' + (f.aml_status === 'approved' ? ' rtg-yes' : '') + '">' + esc(M.amlLabel(f.aml_status)) + '</span></td>' +
    '<td>' + (f.contactable ? 'Held' : 'None') + '</td>' +
    '<td class="n">' + esc(f.priority == null ? '' : f.priority) + '</td></tr>';
}
function kpi(label, n) { return '<div class="kpi"><b>' + esc(num(n)) + '</b><span>' + esc(label) + '</span></div>'; }

function view(d) {
  var p = M.pageInfo(d.total, d.offset, (d.firms || []).length), fc = d.facets || {};
  return '<div class="card rtg-intro"><h2 id="rtg-h" tabindex="-1">Practice targets</h2>' +
    '<p class="note">UK accountancy practices that look worth buying, ranked by succession signals, with how firm each fee figure is. ' + (d.valued_at ? 'Succession scoring as of ' + esc(dmy(d.valued_at)) + '. ' : '') + (d.refreshed_at ? 'Target snapshot refreshed ' + esc(dmy(d.refreshed_at)) + '; source records may be older.' : '') + '</p>' +
    (d.mock ? '<div class="warn" role="status">Sample data: the portal is running in demo mode, so these firms are examples. Live figures appear once the portal is connected.</div>' : '') +
    (d.basis ? '<div class="warn" role="status">' + esc(d.basis) + '</div>' : '') + '</div>' +
    '<div class="card">' + filterForm(state) + '</div>' +
    '<div class="grid rtg-kpis">' + kpi('Active practices in this list', fc.in_verdict) + kpi('Approved by HMRC as supervised', fc.aml_approved) + kpi('A contact route is held', fc.contactable) + kpi('With a fee estimate', fc.with_estimate) + '</div>' +
    '<div class="card"><p class="note" aria-live="polite">' + (p.total ? 'Showing ' + p.from + ' to ' + p.to + ' of ' + num(p.total) + '.' : 'No practices match these filters.') + '</p>' +
    (p.total ? '<div class="tw" tabindex="0" role="region" aria-label="Practice targets table"><table><thead><tr><th>Practice</th><th>Basis</th><th class="n">Fee income, est.</th><th class="n">Value at mid</th><th class="n">Staff</th><th>Owner age</th><th>HMRC</th><th>Contact route</th><th class="n">Score</th></tr></thead><tbody>' + d.firms.map(row).join('') + '</tbody></table></div>' +
      '<p class="note">Basis is how the fee figure was reached; open a row for the detail. HMRC shows whether the firm is on the HMRC supervised list. Score is the succession score: higher means stronger signs the owner may sell.</p><p class="rtg-pager"><button class="btn g" type="button" data-rtg-page="prev"' + (p.hasPrev ? '' : ' disabled') + '>Previous</button> <button class="btn g" type="button" data-rtg-page="next"' + (p.hasNext ? '' : ' disabled') + '>Next</button></p>' : '') + '</div>' +
    '<div class="card"><h3>Before you approach a practice</h3><p class="note">A general checklist for buying an accountancy practice, to confirm with the seller\'s advisers and your own. It is not advice.</p><ol class="rtg-list">' +
      M.CHECKLIST.map(function (c) { return '<li><b>' + esc(c.title) + '.</b> ' + esc(c.ask) + '</li>'; }).join('') + '</ol></div>' +
    '<div class="card rtg-does"><div><h3>What the system does for you</h3><ul>' + M.DOES.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
      '<div><h3>What it does not do</h3><ul>' + M.DOES_NOT.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div>';
}

function notice(cls, msg, retry) { return '<div class="card"><div class="' + cls + '" role="' + (cls === 'err' ? 'alert' : 'status') + '">' + esc(msg) + '</div>' + (retry ? '<p><button class="btn" type="button" id="rtg-retry">Try again</button></p>' : '') + '</div>'; }

function load() {
  var my = ++seq;
  el.setAttribute('aria-busy', 'true');
  fetch('/api/targets?' + M.query(state), { credentials: 'same-origin', headers: {} }).then(function (r) {
    return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; });
  }).then(function (r) {
    if (my !== seq) return; // only the latest request may draw
    el.removeAttribute('aria-busy');
    if (r.status === 401) { if (opts.onSignedOut) opts.onSignedOut(); return; }
    if (r.status === 403) { var held = 'Your application is being checked. These views open once your account is active.'; el.innerHTML = notice('warn', typeof window !== 'undefined' && window.RoomsRegistry ? window.RoomsRegistry.forbiddenText(r.data, held) : held); return; }
    if (!r.ok || !r.data || !Number.isInteger(r.data.total) || r.data.total < 0 || !Number.isInteger(r.data.offset) || r.data.offset < 0 || !Array.isArray(r.data.firms) || !r.data.facets || typeof r.data.facets !== 'object' || Array.isArray(r.data.facets)) { el.innerHTML = notice('err', 'Could not load this view. Please try again.', true); return; }
    el.innerHTML = view(r.data);
    var h = el.querySelector('#rtg-h'); if (h && state.focusHeading) { state.focusHeading = false; h.focus({ preventScroll: false }); }
  }, function () { if (my === seq) { el.removeAttribute('aria-busy'); el.innerHTML = notice('err', 'Network problem. Please try again.', true); } });
}

function money(v) { var s = String(v || '').replace(/[\s,£]/g, ''); if (s === '') return { ok: true, value: '' }; return /^\d{1,10}$/.test(s) && Number(s) <= 1e9 ? { ok: true, value: s } : { ok: false }; } // same ceiling as the API (1,000,000,000)
function apply(form) {
  var min = money(form.querySelector('#rtg-min').value), max = money(form.querySelector('#rtg-max').value), err = form.querySelector('#rtg-err');
  if (!min.ok || !max.ok) { err.textContent = 'Enter a whole number of pounds, for example 50000, or leave the box blank.'; err.hidden = false; return; }
  if (min.value !== '' && max.value !== '' && Number(min.value) > Number(max.value)) { err.textContent = 'The lowest value is higher than the highest value.'; err.hidden = false; return; }
  err.hidden = true;
  state = { offset: 0, focusHeading: true, sort: form.querySelector('#rtg-sort').value, tier: form.querySelector('#rtg-tier').value, age_band: form.querySelector('#rtg-age').value,
    aml_approved: form.querySelector('#rtg-aml').checked, contactable: form.querySelector('#rtg-contact').checked, min_value: min.value, max_value: max.value };
  load();
}

function mount(root, o) {
  if (!M) { root.innerHTML = notice('err', 'This view could not be loaded. Please reload the page.'); return; }
  opts = o || {}; state = fresh();
  root.innerHTML = '<div class="room-targets" id="rtg"></div>';
  el = root.querySelector('#rtg');
  el.innerHTML = '<p class="note" role="status">Loading\u2026</p>';
  el.addEventListener('submit', function (e) { var f = e.target; if (f && f.id === 'rtg-f') { e.preventDefault(); apply(f); } });
  el.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var pg = t.closest('[data-rtg-page]');
    if (pg && !pg.disabled) { var go = pg.getAttribute('data-rtg-page'); state.offset = go === 'prev' ? Math.max(0, state.offset - M.PAGE) : state.offset + M.PAGE; state.focusHeading = true; load(); return; }
    if (t.closest('#rtg-reset')) { state = fresh(); state.focusHeading = true; load(); return; }
    if (t.closest('#rtg-retry')) load();
  });
  load();
}

if (typeof window !== 'undefined') window.ApRoomTargets = { mount: mount };
})();
