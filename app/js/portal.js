// Accountapoint client portal. External file so the page runs under a CSP with no 'unsafe-inline' script.
(function () {
'use strict';
var $ = function (i) { return document.getElementById(i); };
function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
var gbp = function (n) { return n == null ? '' : '£' + Math.round(Number(n)).toLocaleString('en-GB'); };
// Verification check (see room-targets-model.js checkLabel): "Checked <date>", "Being checked" or "Not shown: <reason>". Null when the view carries no check.
function checkLabel(c) { return typeof RoomTargetsModel !== 'undefined' && RoomTargetsModel.checkLabel ? RoomTargetsModel.checkLabel(c) : null; }
// The pack's totals add up only checked firms: with none checked they are "Not shown", never £0.
function packGbp(d) { return function (n) { return d && d.checked_count === 0 ? 'Not shown' : gbp(n); }; }
var num = function (n) { return n == null ? '' : Number(n).toLocaleString('en-GB'); };
var when = function (t) { var d = t ? new Date(t) : null; return d && !isNaN(d) && d.getFullYear() > 2000 ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
var TABS = [['home', 'Practice home'], ['clients', 'Clients'], ['briefing', 'Morning briefing'], ['board', 'Clients and compliance'], ['targets', 'Practice targets'], ['rooms', 'Deal rooms'], ['pack', 'Acquisition pack'], ['funding', 'Funding routes'], ['leads', 'Leads'], ['market', 'UK market'], ['deadlines', 'Filing deadlines'], ['tax', 'Tax and accounts'], ['approvals', 'Approvals'], ['docs', 'Documents'], ['banking', 'Banking'], ['payroll', 'Payroll'], ['paycalc', 'Payroll calculator'], ['formations', 'Formations and partnerships'], ['platforms', 'Platforms and revenue lines']];
// ---- Practice desk rooms (js/room-expenses.js, room-valuation.js, room-industry.js, room-importers.js, room-agents.js, room-trading.js, room-filing.js; drawn through ApDesk.mount in load() below). Practice staff only. Appended here so the TABS line above stays untouched. ----
// ap-golive-terms: the last three tabs (after Client accounts) are Practice registrations (practice desk), Registration checks (operators only) and Terms (practice and client logins; see js/rooms.js).
TABS.push(['expenses', 'Expenses'], ['valuation', 'Practice valuation'], ['industry', 'Industry'], ['importers', 'Importing clients'], ['agents', 'Agent drafts'], ['trading', 'Trading places'], ['filing', 'Filing drafts'], ['filingapprove', 'Filing approvals'], ['sources', 'Connect your sources'], ['offer', 'Prices and adviser'], ['accounts', 'Client accounts'], ['registrations', 'Practice registrations'], ['regreview', 'Registration checks'], ['terms', 'Terms']);
// Morning alerts (js/room-alerts.js): drawn through ApDesk.mount; its unread count is drawn on the nav button (alertUnread, below).
TABS.push(['alerts', 'Alerts']);
// Help (js/room-help.js, js/room-help-model.js): the staff guide. Shown to practice logins and, in a shorter form, to clients (js/rooms.js ROLE_TABS); mounted in load() below.
TABS.push(['help', 'Help']);
// What your bots do: desk room, js/room-autonomy.js (registers itself with ApDesk); practice staff read, the owner changes.
TABS.push(['autonomy', 'What your bots do']);
// Setup (js/room-setup.js, room-setup-model.js): operators only (js/rooms.js hides it from everyone else; the API answers 403 too).
TABS.push(['setup', 'Setup']);
// Formations desk (js/room-formations.js): operators only; stages a formation draft on the AccountaPoint door (the API answers 403 to anyone else).
TABS.push(['formationdesk', 'Formation desk']);
// ---- Connections room (js/room-connections.js; mounted in load() below). Practice staff and clients (each sees only the providers they may connect). ----
TABS.push(['connections', 'Connections']);
TABS.push(['kyc', 'Client checks']); // ap-golive-kyc: desk room, js/room-kyc.js (registers itself with ApDesk and the rooms registry)
TABS.push(['recovery', 'Recovery check']); // desk room, js/room-recovery.js (registers itself with ApDesk and the rooms registry); practice staff only. One client page: recovery check, R&D, grants, duty audit
TABS.push(['newclients', 'New clients']); // desk room, js/room-newclients.js (registers itself with ApDesk and the rooms registry); practice staff only, like Client checks
TABS.push(['referrals', 'Referrals and commission']); // practice-only room; uses the existing client book, consent-link API and scoped statement
// Your account (js/room-account.js): details and sign-in settings, drawn through ApDesk.mount; practice login only, like every desk room.
TABS.push(['account', 'Your account']);
// ---- end of practice desk rooms ----
var current = 'home', seq = 0, role = null, tabs = [], acct = null, entitlement = null; // entitlement: /api/me entitlement { operator, entitled, rooms }, drawn nav only // acct: the signed-in account from /api/me
var START_TAB = ['start', 'Your progress']; // applicants and clients only (js/portal-start.js); deliberately not in TABS, so the practice tab list and the role filter are unchanged
var Start = typeof ApStart !== 'undefined' ? ApStart : null;
function safeStore() { return { get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* private window */ } } }; }
function applyWording(w) { var set = function (id, t) { var n = $(id); if (n) n.textContent = t; }; set('ws-tag', w.tag); set('workspace-root', w.root); set('workspace-context', w.context); }
var HOME_TITLE = 'Practice home'; // the title the home view carries; clients get 'Your progress' // role: from /api/me ('practice' | 'agent' | 'client' | null); tabs: the tabs this login may see (js/rooms.js visibleTabs)
var HELD_TEXT = 'Your application is being checked. These views open once your account is active; you can upload documents meanwhile.';
var DESK_TEXT = 'This part of the portal is for practice staff.'; // a login that is not the practice's own; never the held-application wording
function deskOnly(d) { return typeof RoomsRegistry !== 'undefined' ? RoomsRegistry.isDeskOnly(d) : /practice team|practice staff/i.test(String(d && d.error || '')); } // seq: only the latest request may render (no stale tab/channel response)
// The workspace changes navigation only: every existing room keeps its route and loader.
var NAV_GROUPS = [
  ['Run the practice', ['board', 'deadlines', 'tax', 'payroll', 'paycalc']],
  ['Grow the practice', ['targets', 'rooms', 'pack', 'funding', 'leads', 'market']],
  ['Services', ['banking', 'formations', 'platforms']]
];
var menuOpen = false, alertUnread = 0; // alertUnread: the Alerts tab's unread count (a convenience: 0 shows nothing)
function navButtons() { var n = $('tabs'); return n.querySelectorAll ? n.querySelectorAll('button[data-t]') : n.children; }
function narrowWorkspace() { return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 820px)').matches; }
function updateHeaderHeight() {
  var header = $('workspace-header'), root = document.documentElement;
  if (!header || !header.getBoundingClientRect || !root || !root.style || !root.style.setProperty) return;
  var height = Math.ceil(header.getBoundingClientRect().height);
  if (height > 0) root.style.setProperty('--workspace-header-height', height + 'px');
}
function setMenuOpen(open, returnFocus) {
  menuOpen = !!open && !!narrowWorkspace();
  $('app').setAttribute('data-menu-open', String(menuOpen));
  $('nav-toggle').setAttribute('aria-expanded', String(menuOpen));
  $('nav-backdrop').hidden = !menuOpen;
  $('tabs').inert = !!narrowWorkspace() && !menuOpen;
  $('workspace-content').inert = menuOpen;
  // The drawer owns focus while open; only its Menu toggle remains operable in the header.
  var header = $('workspace-header');
  var controls = header && header.querySelectorAll ? header.querySelectorAll('a,button,input,select,textarea') : [$('workspace-brand'), $('out')];
  [].forEach.call(controls, function (control) { if (control && control !== $('nav-toggle')) control.inert = menuOpen; });
  $('workspace-skip').inert = menuOpen;
  if (typeof document !== 'undefined' && document.body) document.body.style.overflow = menuOpen ? 'hidden' : '';
  if (menuOpen) { var selected = $('tabs').querySelector('[aria-current="page"]'); if (selected && selected.focus) selected.focus(); }
  else if (returnFocus) $('nav-toggle').focus();
}
function drawNavigation() {
  var used = {};
  // Only the tabs this login may see (role-filtered into `tabs` by showApp); a group with none visible is not drawn.
  function button(id) { var t = tabs.find(function (x) { return x[0] === id; }); if (!t) return ''; used[id] = true; return '<button type="button" data-t="' + t[0] + '">' + esc(t[1]) + (id === 'alerts' && alertUnread > 0 ? ' <span class="nav-count" aria-label="' + alertUnread + ' unread">' + alertUnread + '</span>' : '') + '</button>'; }
  var html = '<div class="workspace-primary">' + ['start', 'home', 'clients', 'briefing', 'alerts', 'approvals', 'docs', 'help', 'account'].map(button).join('') + '</div>';
  NAV_GROUPS.forEach(function (g, i) { var inner = g[1].map(button).join(''); if (inner) html += '<details class="workspace-group"' + (i === 0 ? ' open' : '') + '><summary>' + esc(g[0]) + '</summary><div>' + inner + '</div></details>'; });
  var extra = tabs.filter(function (t) { return !used[t[0]]; });
  if (extra.length) html += '<details class="workspace-group"><summary>More tools</summary><div>' + extra.map(function (t) { return button(t[0]); }).join('') + '</div></details>';
  $('tabs').innerHTML = html;
}
// The Alerts badge: redraw the navigation with the new unread count and keep the current tab marked (no focus move: this can arrive at any time).
function setAlertUnread(n) {
  alertUnread = typeof n === 'number' && n > 0 ? n : 0; if (!tabs.some(function (t) { return t[0] === 'alerts'; })) return;
  drawNavigation(); [].forEach.call(navButtons(), function (b) { if (b.dataset.t === current && b.setAttribute) b.setAttribute('aria-current', 'page'); });
}
function syncNavigation(tab) {
  var t = tab === START_TAB[0] ? START_TAB : TABS.find(function (x) { return x[0] === tab; });
  $('workspace-title').textContent = t ? t[1] : HOME_TITLE;
  $('workspace-crumb').textContent = t ? t[1] : HOME_TITLE;
  [].forEach.call(navButtons(), function (b) {
    if (b.dataset.t === tab) { b.setAttribute('aria-current', 'page'); var group = b.closest ? b.closest('details') : null; if (group) group.open = true; }
    else if (b.removeAttribute) b.removeAttribute('aria-current');
  });
  setMenuOpen(false, false);
  $('main').focus({ preventScroll: true });
}

// The Money card is operators-only (api/src/lib/entitlement.js routes GET money to 'operator'). The /api/me operator flag decides it, through the same rule the nav uses (js/rooms.js isOperator):
// a non-operator never asks for Money and gets no card; for an operator every Money failure stays visible with a retry.
function moneyOperator() { return typeof RoomsRegistry !== 'undefined' ? RoomsRegistry.isOperator(entitlement) : !!entitlement && entitlement.operator === true; }
function api(path, opt) { opt = opt || {}; return fetch('/api/' + path, Object.assign({ credentials: 'same-origin', headers: {} }, opt)).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d && typeof d === 'object' && !Array.isArray(d) ? d : {} }; }); }); }
function notice(cls, msg) { return '<div class="' + cls + '" role="' + (cls === 'err' ? 'alert' : 'status') + '">' + esc(msg) + '</div>'; }
function mockBanner(d) { return d && d.mock ? notice('warn', 'Example data: the portal is running in demo mode. Live figures appear once the portal is connected.') : ''; }
function prospectingExclusions(excluded, history) {
  if (typeof excluded !== 'number' || excluded <= 0) return '';
  return notice('warn', num(excluded) + ' previously released leads are excluded from normal prospecting pending review because company records indicate dormant, non-trading or closed status. Their release history is preserved.' + (typeof history === 'number' ? ' ' + num(history) + ' historical releases remain on file.' : ''));
}
function heldBanner(d) { return d && d.withheld_text ? notice('warn', 'Some wording in this view is held back while we review it.') : ''; }
// As-of line. parts: [[label, timestamp], ...] from the data itself. When the data carries no timestamp (an empty view, or a
// view not yet dated), it says when the data was checked instead, and says so plainly.
function asOf(d, parts, empty) {
  d = d || {};
  var got = parts.filter(function (p) { return when(p[1]); }).map(function (p) { return p[0] + ' ' + when(p[1]); });
  if (got.length) return '<p class="asof">' + esc(got.join(' · ')) + '</p>';
  return '<p class="asof">' + esc(when(d.read_at) ? 'Read from the live data ' + when(d.read_at) + '. ' + (empty ? 'Nothing on file in this view yet.' : 'The data in this view carries no timestamp yet.') : 'Not dated.') + '</p>';
}
// Read time for figures that are counted at the moment of the request (pending approvals, the last 24 hours): they have no row
// timestamp of their own, so they carry the time the data was read.
function readLine(d, label) { d = d || {}; var t = when(d.read_at); return '<p class="asof">' + esc(t ? label + ' read ' + t : label + ': read time not available') + '</p>'; }
function table(cols, rows, label) {
  return '<div class="tw" tabindex="0" role="region" aria-label="' + esc(label) + '"><table><thead><tr>' + cols.map(function (c) { return '<th scope="col"' + (c[2] ? ' class="n"' : '') + '>' + esc(c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    (rows.length ? rows.map(function (r) { return '<tr>' + cols.map(function (c) { var v = c[1](r); return '<td' + (c[2] ? ' class="n"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + cols.length + '" class="note">Nothing here yet.</td></tr>') + '</tbody></table></div>';
}
function kpis(list) { return '<div class="grid">' + list.map(function (k) { return '<div class="kpi"><b>' + esc(k[2] ? k[2](k[1]) : num(k[1])) + '</b><span>' + esc(k[0]) + '</span></div>'; }).join('') + '</div>'; }

var views = {
  home: function (d) { return typeof RoomHome !== 'undefined' ? RoomHome.render(d, { allowedTabs: tabs.map(function (t) { return t[0]; }) }) : notice('err', 'The practice home could not be drawn. Please reload the page.'); },
  board: function (d) { return typeof RoomBoard !== 'undefined' ? RoomBoard.render(d) : notice('err', 'The board could not be drawn. Please reload the page.'); },
  deadlines: function (d) { function day(v) { return v ? new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not known'; }
    return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Filing deadlines</h2>' + (when(d.as_of) ? asOf(d, [['Companies House snapshot as of', d.as_of]]) : readLine(d, 'Deadlines')) + '<p class="note">' + esc(d.basis || 'Deadlines for the companies you have added.') + ' Dates come from the Companies House record. Corporation Tax payment dates are not shown until the accounting period end is held. Nothing is filed from this screen.</p>' + clientBookNote(d) +
      table([['Company', function (r) { return r.name; }], ['Number', function (r) { return r.crn; }], ['Accounts due', function (r) { return day(r.accounts_due); }], ['Confirmation statement due', function (r) { return day(r.confirmation_due); }]], d.deadlines || [], 'Filing deadlines table') + '</div>'; },
  briefing: function (d) { var c = d.counts || {}, l = d.last_24h || {};
    return mockBanner(d) + '<div class="card"><h2>Morning briefing</h2>' + asOf(d, [['Rooms as of', d.as_of], ['Valuations as of', d.valued_at], ['Leads as of', d.leads_as_of], ['Funding routes as of', d.documents_as_of], ['Site enquiries as of', d.site_leads_as_of]]) +
      kpis([['Deal rooms', c.rooms_total], ['Top-tier rooms', c.rooms_top_tier], ['Partner-referral rooms', c.rooms_accountant_channel], ['Funding-route documents', c.funding_route_docs], ['Leads on file', c.leads_total], [typeof c.leads_excluded === 'number' && typeof c.leads_released_history === 'number' ? 'Leads available for prospecting' : 'Leads released to you', c.leads_released], ['Pending approvals', d.pending_approvals]]) + prospectingExclusions(c.leads_excluded, c.leads_released_history) + readLine(d, 'Pending approvals') + '</div>' +
      '<div class="card"><h3>Last 24 hours</h3>' + readLine(d, 'Last-24-hour figures') + kpis([['Rooms updated', l.rooms_updated], ['New site leads', l.site_leads], ['Valuations refreshed', l.valuations_refreshed]]) + '</div>'; },
  rooms: function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Deal rooms</h2>' + asOf(d, [['Rooms as of', d.as_of]]) + '<p class="note">Read-only summaries. Contact details and drafted letters stay behind your approval.</p>' +
    '<p><label for="ch" class="inline-label">Channel</label><select id="ch"><option value="all">All</option><option value="acquisitions">Practice acquisitions</option><option value="accountant_channel">Accountant channel</option></select></p>' +
    table([['Room', function (r) { return r.deal_name; }], ['Firm', function (r) { return r.counterparty_name; }], ['Companies House', function (r) { return r.counterparty_ch; }], ['Stage', function (r) { return r.stage; }], ['Depth', function (r) { return r.depth; }, 1], ['Funding route', function (r) { return r.has_funding_route ? 'Yes' : 'No'; }]], d.rooms || [], 'Deal rooms table') +
    '<p class="note">' + esc(num(d.total)) + ' rooms in this channel.</p></div>'; },
  pack: function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Top practice acquisitions</h2>' + asOf(d, [['Rooms as of', d.as_of], ['Valuations as of', d.valued_at]]) + (d.basis ? notice('warn', d.basis) : '') +
    kpis([['Firms', d.count], ['Firms with a checked figure', d.checked_count], [(d.checked_count == null ? 'Total at mid' : 'Total at mid of ' + d.checked_count + ' checked ' + (d.checked_count === 1 ? 'firm' : 'firms')), d.sum_mid, packGbp(d)], ['Cash needed at mid', d.cash_needed_mid, packGbp(d)], ['Funded by vendor terms', d.vendor_terms_mid, packGbp(d)]]) + '</div>' +
    '<div class="card">' + table([['#', function (r) { return r.rank; }, 1], ['Firm', function (r) { return r.firm; }], ['Companies House', function (r) { return r.ch; }], ['Low', function (r) { return gbp(r.value_low); }, 1], ['Mid', function (r) { return gbp(r.value_mid); }, 1], ['High', function (r) { return gbp(r.value_high); }, 1], ['Cash at mid', function (r) { return gbp(r.cash_needed_mid); }, 1], ['HMRC supervised', function (r) { return typeof RoomTargetsModel !== 'undefined' ? RoomTargetsModel.amlCell(r.aml_status) : ''; }], ['Priority', function (r) { return r.takeover_priority; }, 1], ['Check', function (r) { var l = checkLabel(r.check); return l ? l.text : ''; }]], d.firms || [], 'Acquisition pack table') + '</div>'; },
  funding: function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Funding routes</h2>' + asOf(d, [['Routes written', d.as_of]]) + '<p class="note">' + esc(num(d.total)) + ' routes. All figures are estimates, not offers. An amount is shown only once its check has passed.</p></div>' +
    (d.routes || []).map(function (r) { var steps = Array.isArray(r.route) ? r.route : []; var cl = checkLabel(r.check); return '<div class="card"><h3>' + esc(r.firm) + ' <span class="pill">' + esc(r.ch) + '</span></h3>' + (cl ? '<p class="note rtg-check rtg-check-' + esc(cl.kind) + '">Amounts in this route: ' + esc(cl.text) + '</p>' : '') + (steps.length ? '<ol>' + steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '<p class="note">The written route for this firm is being reviewed.</p>') + '<p class="note">' + esc(r.status || '') + '</p></div>'; }).join(''); },
  leads: function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Leads</h2>' + prospectingExclusions(d.excluded, d.released_history) + asOf(d, [['Released leads as of', d.as_of], ['Held leads as of', d.withheld_as_of]], !(d.leads || []).length) + (d.total === 0 ? notice('warn', 'No leads are currently available for normal prospecting. ' + (d.withheld != null ? num(d.withheld) + ' are held until we release them after quality checks.' : '')) : '') +
    table([['Company', function (r) { return r.company_name; }], ['Sector', function (r) { return r.sector; }], ['Signal', function (r) { return r.buy_signal; }], ['Grade', function (r) { return r.quality_grade; }], ['Score', function (r) { return r.score; }, 1]], d.leads || [], 'Leads table') + '</div>'; },
  market: function (d) { return mockBanner(d) + '<div class="card"><h2>UK accountancy market</h2>' + asOf(d, [['Valuations as of', d.valued_at]]) + '<p class="note">' + esc(d.basis || '') + ' ' + esc(num(d.valued_firms)) + ' firms valued.</p>' +
    table([['Verdict', function (r) { return String(r.verdict || '').replace(/_/g, ' '); }], ['Firms', function (r) { return num(r.firms); }, 1], ['Contactable', function (r) { return num(r.contactable); }, 1], ['Firms with a checked figure', function (r) { return r.checked_firms == null ? '' : num(r.checked_firms); }, 1], ['Total value at mid', function (r) { return r.sum_value_mid == null && 'checked_firms' in r ? 'Not shown' : gbp(r.sum_value_mid); }, 1]], d.by_verdict || [], 'Market by verdict') + '</div>' +
    '<div class="card"><h3>Counterparties on file</h3>' + asOf(d, [['Register as of', d.counterparties_as_of]]) + table([['Role', function (r) { return String(r.role_type || '').replace(/_/g, ' '); }], ['Count', function (r) { return num(r.n); }, 1]], d.counterparties || [], 'Counterparties table') + '</div>'; },
  approvals: function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Approvals</h2>' + asOf(d, [['Approvals as of', d.as_of]], !(d.approvals || []).length) + '<p class="note">Items waiting for a decision. Decisions are made outside this screen; nothing is sent to anyone from it.</p>' +
    table([['Item', function (r) { return r.title; }], ['Category', function (r) { return r.category; }], ['Urgency', function (r) { return r.urgency; }], ['Raised', function (r) { return r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : ''; }]], d.approvals || [], 'Approvals table') + '</div>'; },
  docs: function (d) { return '<div class="card"><h2>Documents and client data</h2>' + asOf(d, [['Uploads as of', d.as_of]], !(d.jobs || []).length) + '<p class="note">CSV, Excel, PDF, JPG or PNG, up to 10 MB each. Files are private to your account.</p>' +
    '<div class="drop"><h3>Required documents</h3><p class="note">Photo ID for each director, and proof of business address (PDF, JPG or PNG, up to 10 MB).</p>' + kindInput('id', 'Photo ID') + kindInput('address', 'Proof of address') + '</div>' +
    '<div class="drop"><label for="file" class="inline-label">Choose files to upload</label><input id="file" type="file" accept=".csv,.xlsx,.pdf,.jpg,.jpeg,.png" multiple><p id="up" class="note" role="status"></p></div></div>' +
    '<div class="card"><h3>Your uploads</h3>' + ((d.jobs || []).length ? d.jobs.map(function (j) { return '<p><b>' + esc(j.file_name) + '</b> <span class="pill">' + esc(j.status) + '</span>' + (j.error ? ' <span class="note">' + esc(j.error) + '</span>' : '') + '</p>' + stagesHtml(j); }).join('') : '<p class="note">No uploads yet.</p>') + '</div>'; }
};
// Deck v23 screens. Wording follows the partner deck: nothing is called live before its final check, and a date that depends on a third party says so.
var LINE_STATUS = { final_check: 'Final check before launch', in_build: 'In build', early_build: 'Early build, not ready to offer', waiting_partner: 'Waiting on a partner agreement', to_agree: 'Terms to agree', partner_supplied: 'Offered through your banking partner' };
// The partner's own banking link (the partner_supplied line): drawn only when it is a plain https address, opened in a new tab without handing over the opener.
var BANK_LINK = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}(?:\/[A-Za-z0-9._~%\/-]{0,200})?$/;
function bankingPartnerCard(d) { var r = (d.lines || []).filter(function (x) { return x && x.status === 'partner_supplied' && typeof x.link === 'string' && BANK_LINK.test(x.link); })[0]; if (!r) return '';
  return '<div class="card"><h3>Business account</h3><p>Opened with ' + esc(r.partner || 'the banking partner') + (/^[0-9]{6,7}$/.test(String(r.frn || '')) ? ' (Financial Conduct Authority register number ' + esc(String(r.frn)) + ')' : '') + '.</p><p><a class="btn" href="' + esc(r.link) + '" target="_blank" rel="noopener noreferrer">Open a business account</a></p><p class="note">AccountaPoint refers you to this firm. We do not hold or sell the account.</p></div>'; }
function linesTable(d, label) { return table([['Item', function (r) { return r.name; }], ['Where it stands', function (r) { return LINE_STATUS[r.status] || 'In progress'; }], ['Detail', function (r) { return r.note || ''; }], ['Rate', function (r) { return r.rate || ''; }]], d.lines || [], label); }
views.banking = function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Banking</h2>' + asOf(d, [['Updated', d.as_of]], !(d.lines || []).length) + (d.basis ? '<p class="note">' + esc(d.basis) + '</p>' : '') + linesTable(d, 'Banking table') + bankingPartnerCard(d) + '<p class="note">We do not give a date for anything that waits on someone else signing. Nothing here moves money.</p></div>'; };
views.payroll = function (d) { var runs = d.runs || [];
  return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Payroll</h2>' + asOf(d, [['Updated', d.as_of]], !runs.length) + (d.clients != null ? kpis([['Payroll clients connected', d.clients]]) : '') + (d.basis ? '<p class="note">' + esc(d.basis) + '</p>' : '') +
    table([['Period', function (r) { return r.period; }], ['Clients', function (r) { return num(r.clients); }, 1], ['Employees', function (r) { return num(r.employees); }, 1], ['Status', function (r) { return String(r.status || '').replace(/_/g, ' '); }]], runs, 'Payroll runs table') +
    '<p class="note">Payroll is in final checking; nothing is offered to clients until the final check completes.</p></div>' + (d.moneyPending ? '<div class="card"><h3>Money</h3><p class="note">Loading the Money figures…</p></div>' : d.moneyFailed ? '<div class="card"><h3>Money</h3><p class="note">Could not load the Money figures.</p><button type="button" id="moneyretry">Try again</button></div>' : moneyCard(d.money)); };
// Money card: real figures only, each with its source and the date of the newest record behind it. Every figure is the API's (AccountaPoint's own records); nothing is entered, assumed or worked out here, so no rate, price or task time lives in this file.
// A figure with no record shows an honest empty state and the API's reason, never 0 and never a pound sign.
function gbp2(n) { return '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function moneyFig(f) { var has = f.value != null && f.value !== '' && isFinite(Number(f.value)), v = !has ? '' : f.unit === 'gbp' ? gbp2(f.value) : num(f.value), at = when(f.as_of);
  return '<div class="kpi mfig"><span>' + esc(f.label) + '</span>' + (has ? '<b>' + esc(v) + '</b><small>' + esc((f.source ? 'Source: ' + f.source : '') + (at ? (f.source ? ' · ' : '') + 'as at ' + at : '')) + '</small>' : '<b class="nr">No figures recorded yet</b>' + (f.reason ? '<small>' + esc(f.reason) + '</small>' : '')) + '</div>'; }
function moneyCard(m) { if (!m) return ''; var figs = (Array.isArray(m.figures) ? m.figures : []).filter(function (f) { return f && typeof f === 'object' && f.label; });
  return '<div class="card"><h3>Money</h3>' + mockBanner(m) + (figs.length ? '<div class="grid">' + figs.map(moneyFig).join('') + '</div>' + (m.basis ? '<p class="note">' + esc(m.basis) + '</p>' : '') : '<p class="note">No figures recorded yet.</p>') + '</div>'; }
views.formations = function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Formations and partnerships</h2>' + asOf(d, [['Updated', d.as_of]], !(d.lines || []).length) + (d.basis ? '<p class="note">' + esc(d.basis) + '</p>' : '') + linesTable(d, 'Formations and partnerships table') + '</div>'; };
views.platforms = function (d) { return mockBanner(d) + heldBanner(d) + '<div class="card"><h2>Platforms and revenue lines</h2>' + asOf(d, [['Updated', d.as_of]], !(d.lines || []).length) + (d.basis ? '<p class="note">' + esc(d.basis) + '</p>' : '') + linesTable(d, 'Revenue lines table') + '<p class="note">Rates are blank on purpose. We do not quote a figure we have not agreed with you. Nothing here is a promise of income.</p></div>'; };
// Shown under Filing deadlines when the client book gives no rows, or holds clients with no date (not active at Companies House, or not in the snapshot).
function clientBookNote(d) {
  if (!(d.deadlines || []).length) return '<p class="note">No deadlines yet. Add your clients in the Clients tab. Companies House and HMRC deadlines appear the same day.</p>';
  return d.not_active > 0 ? '<p class="note">' + esc(num(d.not_active)) + (d.not_active === 1 ? ' client has' : ' clients have') + ' no deadline held, because the company is not active at Companies House or is not in the snapshot yet.</p>' : '';
}
function kindInput(k, label) { return '<p><label for="k-' + k + '" class="inline-label">' + esc(label) + '</label><input id="k-' + k + '" data-kind="' + k + '" type="file" accept=".pdf,.jpg,.jpeg,.png" multiple><span class="note" id="ks-' + k + '" role="status"></span> <button type="button" class="retry-btn" id="kr-' + k + '" data-retry-kind="' + k + '" hidden>Try again</button></p>'; }
function stagesHtml(j) { var S = [['received_at', 'Received'], ['parsed_at', 'Read'], ['validated_at', 'Checked'], ['loaded_at', 'Loaded'], ['queryable_at', 'Ready']];
  return '<div class="steps">' + S.map(function (s) { return '<i class="' + (j[s[0]] ? 'on' : '') + '">' + s[1] + '</i>'; }).join('') + '</div>'; }

function render(html) { $('main').innerHTML = html; $('main').focus({ preventScroll: true }); }
// Home, the board and Filing deadlines all read the one client book (GET /api/practice/deadlines, ap_practice_client) through readDeadlines(); /api/deadlines is no longer read here.
var DEADLINE_TABS = { home: 1, board: 1, deadlines: 1 };
var PATHS = { home: 'practice/deadlines', briefing: 'briefing', rooms: 'rooms', pack: 'pack', funding: 'funding', leads: 'leads', market: 'market', approvals: 'approvals', board: 'practice/deadlines', deadlines: 'practice/deadlines', docs: 'ingest/jobs', banking: 'banking', payroll: 'payroll', formations: 'formations', platforms: 'platforms' };
function bindRooms() { var s = $('ch'); if (!s) return; s.onchange = function () { var ch = s.value, my = ++seq; api('rooms?channel=' + encodeURIComponent(ch)).then(function (x) { if (my === seq && current === 'rooms' && x.ok) { render(views.rooms(x.data)); $('ch').value = ch; bindRooms(); } }); }; }
function homeDraw(d) { render(views.home(d)); if (typeof RoomHome !== 'undefined') RoomHome.bind($('main'), load, { go: load, who: acct && acct.ref, hasRoom: function (id) { var r = typeof RoomsRegistry !== 'undefined' ? RoomsRegistry.ROOMS.filter(function (x) { return x.id === id; })[0] : null; return !!r && tabs.some(function (t) { return t[0] === r.tab; }); } }); }
// The API pages the rows (100 at most). Read the first page, then the rest a few at a time, and join them into the shape the rooms draw (RoomBoardModel.fromPractice).
// Any page that fails fails the whole read, so a board is never drawn from half a client list.
function readDeadlines() {
  var B = typeof RoomBoardModel !== 'undefined' ? RoomBoardModel : null, base = 'practice/deadlines?limit=' + (B ? B.PRACTICE_PAGE : 100) + '&offset=';
  if (!B) return Promise.resolve({ ok: false, status: 0, data: {} });
  return api(base + '0').then(function (first) {
    if (!first.ok) return first;
    var pages = [first.data], offsets = B.practiceOffsets(first.data.total, B.PRACTICE_PAGE), bad = null;
    function batch(i) {
      if (i >= offsets.length || bad) return Promise.resolve();
      return Promise.all(offsets.slice(i, i + 5).map(function (o) { return api(base + o); })).then(function (rs) { rs.forEach(function (r) { if (!r.ok && !bad) bad = r; else if (r.ok) pages.push(r.data); }); return batch(i + 5); });
    }
    return batch(0).then(function () { return bad || { ok: true, status: 200, data: B.joinPractice(pages) }; });
  });
}
function roomHistory(tab, replace) {
  try {
    if (typeof history === 'undefined' || typeof location === 'undefined' || location.hash === '#' + tab) return;
    if (replace || !history.pushState) { if (history.replaceState) history.replaceState(null, '', '#' + tab); }
    else history.pushState(null, '', '#' + tab);
  } catch (e) { /* navigation still works when browser history is unavailable */ }
}
function mainAnchorRoom() {
  var saved = null;
  try { var state = typeof history !== 'undefined' && history.state; if (state && typeof state === 'object') saved = state.workspaceRoom; } catch (e) { /* no readable browser state */ }
  if (typeof saved === 'string' && tabs.some(function (t) { return t[0] === saved; })) return saved;
  var room = tabs.some(function (t) { return t[0] === current; }) ? current : tabs.some(function (t) { return t[0] === 'home'; }) ? 'home' : tabs.length ? tabs[0][0] : null;
  if (room) {
    // Store only our validated room ID, never identity/permissions or arbitrary state fields.
    try { if (typeof history !== 'undefined' && history.replaceState) history.replaceState({ workspaceRoom: room }, '', '#main'); } catch (e) { /* focus still works without writable history */ }
  }
  return room;
}
var authHistoryReloading = false;
function restoreRoom() {
  if (typeof location === 'undefined') return;
  // An emailed invitation or authentication action may arrive on this same document.
  // Re-enter the existing boot flow so invite capture/MFA runs before any room lookup.
  if (/(^|[#&])invite=/.test(location.hash) || /^#(?:forgot|signin|two-step|finish-sign-in)$/.test(location.hash)) {
    if (!authHistoryReloading && typeof location.reload === 'function') { authHistoryReloading = true; location.reload(); }
    return;
  }
  // History never grants access: only the tabs derived from the current login are eligible.
  // Signed-out and MFA screens keep their own invitation/authentication fragments.
  if (!acct || $('app').hidden) return;
  if (location.hash === '#main') {
    var savedRoom = mainAnchorRoom();
    if (savedRoom && savedRoom !== current) load(savedRoom, true, true);
    $('main').focus(); return;
  }
  var wanted = location.hash.replace(/^#/, '');
  if (!tabs.some(function (t) { return t[0] === wanted; })) {
    var fallback = tabs.some(function (t) { return t[0] === 'home'; }) ? 'home' : tabs.length ? tabs[0][0] : null;
    if (fallback) { if (fallback === current) roomHistory(fallback, true); else load(fallback, true); }
    return;
  }
  if (wanted !== current) load(wanted, true);
}
function load(tab, replaceHistory, keepHistory) { current = tab; var my = ++seq;
  if (!keepHistory) roomHistory(tab, replaceHistory);
  syncNavigation(tab);
  // Applicant / client start page: the onboarding tracker (GET /api/onboarding is open to every signed-in account, held or active).
  if (tab === 'start') { startPage(my); return; }
  // The Tax and accounts tab is three pure tools (js/room-tax.js); it has no GET view. Each tool posts to /api/tax/* and a 401 there returns to sign-in.
  if (tab === 'tax') { if (typeof window !== 'undefined' && window.ApRoomTax) { window.ApRoomTax.mount($('main'), { onSignedOut: showLogin }); } else render(notice('err', 'Could not load this view. Please try again.')); return; }
  // The Clients tab owns its reads and writes (GET /api/clients, POST /api/clients/add and /remove); a 401 returns to sign-in and a 403 shows the right wording for why.
  if (tab === 'clients') { if (typeof window !== 'undefined' && window.ApRoomClients) { window.ApRoomClients.mount($('main'), { onSignedOut: showLogin, onForbidden: function (d) { render(notice('warn', deskOnly(d) ? DESK_TEXT : HELD_TEXT)); } }); } else render(notice('err', 'Could not load this view. Please try again.')); return; }
  // The Connections tab owns its reads and writes (GET/POST /api/connections/*). ?result= is added by the sign-in return trip; a 401 returns to sign-in.
  if (tab === 'connections') { if (typeof window !== 'undefined' && window.ApRoomConnections) { var cres = ''; try { cres = (typeof location !== 'undefined' && /[?&]result=([a-z_]{1,32})/.exec(location.search || '') || [])[1] || ''; } catch (e) { cres = ''; } window.ApRoomConnections.mount($('main'), { role: role, result: cres, openTab: load, onSignedOut: showLogin, onForbidden: function (d) { render(notice('warn', deskOnly(d) ? DESK_TEXT : HELD_TEXT)); } }); } else render(notice('err', 'Could not load this view. Please try again.')); return; }
  // Help is read-only guide text built from the rooms registry and filtered to what this login can open (js/room-help-model.js); it has no GET.
  if (tab === 'help') { if (typeof window !== 'undefined' && window.ApRoomHelp) { window.ApRoomHelp.mount($('main'), { role: role, entitlement: entitlement, openTab: load }); } else render(notice('err', 'Could not load this view. Please try again.')); return; }
  // The Practice targets tab owns its own reads (filters and paging go to GET /api/targets), so it has no entry in PATHS; a 401 there returns to sign-in.
  if (tab === 'targets') { if (typeof window !== 'undefined' && window.ApRoomTargets) { window.ApRoomTargets.mount($('main'), { onSignedOut: showLogin }); } else render(notice('err', 'Could not load this view. Please try again.')); return; }
  // The calculator room is a pure form: its figures come from POST /api/payroll/calc and /run when the user submits, so there is no GET to load.
  if (tab === 'paycalc') { if (typeof AP_PAYCALC === 'undefined') return render(notice('err', 'The calculator could not be loaded. Please reload the page.')); $('main').innerHTML = ''; AP_PAYCALC.mount($('main')); return; }
  // Practice desk rooms own their reads and writes (js/room-desk-ui.js), so they have no PATHS entry, like Tax and accounts and Practice targets above.
  if (typeof window !== 'undefined' && window.ApDesk && window.ApDesk.mount(tab, $('main'), { onSignedOut: showLogin, onUnread: setAlertUnread })) return;
  render('<p class="note">Loading…</p>');
  (DEADLINE_TABS[tab] ? readDeadlines() : api(PATHS[tab])).then(function (r) {
    if (my !== seq) return;
    if (r.status === 401) return showLogin();
    // The practice home still draws its room groups when the deadlines read fails; only the headline says so.
    if (tab === 'home' && !r.ok) return homeDraw({ failed: true, status: r.status, reason: r.status === 403 && deskOnly(r.data) ? 'desk' : '' });
    // AP_REQUIRE_MFA: the desk answers 403 {mfa:'setup'|'verify'} to a session that is not two-step verified.
    if (r.status === 403 && r.data && r.data.mfa) return needMfa({ mfa: { enrolled: r.data.mfa === 'verify' } });
    // A login that is not the practice's gets the desk wording (and, on the client-book tabs, the empty view under it); a held application gets the held wording.
    if (r.status === 403 && tab !== 'docs') {
      if (!deskOnly(r.data)) return render(notice('warn', HELD_TEXT));
      if (DEADLINE_TABS[tab]) { render(notice('warn', DESK_TEXT) + views[tab]({ deadlines: [] })); if (tab === 'board' && typeof RoomBoard !== 'undefined') RoomBoard.bind($('main')); return; }
      return render(notice('warn', DESK_TEXT));
    }
    if (!r.ok) return render(notice('err', 'Could not load this view. Please try again.'));
    // Payroll renders at once; for an operator the Money card is a separate read that fills in (or fails visibly) without holding the screen. Other logins get Payroll with no Money card and no Money read.
    if (tab === 'payroll' && moneyOperator()) r.data.moneyPending = true;
    if (tab === 'home') return homeDraw(r.data);
    render(views[tab](r.data));
    if (tab === 'rooms') bindRooms();
    if (tab === 'board' && typeof RoomBoard !== 'undefined') RoomBoard.bind($('main'));
    if (tab === 'docs') bindUpload();
    if (tab === 'payroll' && moneyOperator()) {
      var paint = function () { render(views.payroll(r.data)); var b = $('moneyretry'); if (b) b.onclick = function () { load('payroll'); }; };
      var gaveUp = new Promise(function (res) { setTimeout(function () { res({ moneyFailed: true }); }, 15000); });
      var read = api('money').then(function (m) { return m.ok ? { money: m.data } : { moneyFailed: true }; }, function () { return { moneyFailed: true }; });
      Promise.race([read, gaveUp]).then(function (x) {
        if (my !== seq || current !== 'payroll') return;
        delete r.data.moneyPending; Object.assign(r.data, x); paint();
      });
    }
  }).catch(function () { if (my === seq) { if (tab === 'home') homeDraw({ failed: true, status: 0 }); else render(notice('err', 'Network problem. Please try again.')); } }); }
// Kind-specific upload for ID and address: /api/upload?kind=... (the same endpoint onboarding uses). A failed file is kept in memory so
// "Try again" resends exactly the files that failed, as the same kind, without choosing them again.
var KIND_FAILED = {};
function sendKind(kind, file) { return fetch('/api/upload?kind=' + encodeURIComponent(kind) + '&name=' + encodeURIComponent(file.name), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file }).then(function (r) { return r.ok; }, function () { return false; }); }
function kindProblem(file) { if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'is not a PDF, JPG or PNG'; if (file.size > 10 * 1024 * 1024) return 'is over 10 MB'; return ''; }
function runKind(kind, files) { var out = $('ks-' + kind), btn = $('kr-' + kind), bad = [], n = 0; btn.hidden = true; out.textContent = '';
  if (!KIND_FAILED[kind]) KIND_FAILED[kind] = [];
  // A file the server would refuse (wrong type, too big) is reported at once and is not offered for retry: sending it again cannot work.
  files = files.filter(function (f) { var why = kindProblem(f); if (why) bad.push(f.name + ' ' + why); return !why; });
  return files.reduce(function (p, file) { return p.then(function () { out.textContent = 'Uploading ' + file.name + '…'; return sendKind(kind, file).then(function (ok) {
    var list = KIND_FAILED[kind] || [];
    if (ok) { n++; KIND_FAILED[kind] = list.filter(function (x) { return x !== file && x.name !== file.name; }); }
    else if (!list.some(function (x) { return x === file || x.name === file.name; })) { list.push(file); KIND_FAILED[kind] = list; }
  }); }); }, Promise.resolve()).then(function () {
    var failed = KIND_FAILED[kind] || [];
    out.textContent = (n ? ' Received ' + n + (n === 1 ? ' file.' : ' files.') : '') + (bad.length ? ' Not sent: ' + bad.join('; ') + '.' : '') + (failed.length ? ' Did not upload: ' + failed.map(function (x) { return x.name; }).join(', ') + '.' : '');
    btn.hidden = !failed.length; if (failed.length) btn.focus(); }); }
function bindKinds() { ['id', 'address'].forEach(function (k) { var inp = $('k-' + k), btn = $('kr-' + k), out = $('ks-' + k), failed = KIND_FAILED[k] || []; if (!inp) return;
  if (failed.length) { btn.hidden = false; out.textContent = ' Did not upload: ' + failed.map(function (x) { return x.name; }).join(', ') + '.'; }
  inp.onchange = function () { KIND_FAILED[k] = []; runKind(k, [].slice.call(inp.files)); }; btn.onclick = function () { runKind(k, (KIND_FAILED[k] || []).slice()); }; }); }
function bindUpload() { bindKinds(); var f = $('file'); f.onchange = function () { var files = [].slice.call(f.files), out = $('up'), anyFailed = false, msgs = []; out.textContent = '';
  files.reduce(function (p, file) { return p.then(function () { out.textContent = 'Uploading ' + file.name + '…';
    return fetch('/api/ingest?name=' + encodeURIComponent(file.name), { method: 'POST', credentials: 'same-origin', body: file }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) anyFailed = true; msgs.push((r.ok ? 'Received ' : 'Failed: ') + file.name + (r.ok ? '' : ' (' + (d.error || r.status) + ')')); out.textContent = msgs.join(' · '); }); }, function () { anyFailed = true; msgs.push('Failed: ' + file.name + ' (network error)'); out.textContent = msgs.join(' · '); }); }); }, Promise.resolve()).then(function () { if (!anyFailed) setTimeout(function () { if (current === 'docs' && $('file') === f) load('docs'); }, 800); }); }; }

// Start page: tracker from /api/onboarding, the one-time welcome, and "Ask our adviser" (Maya, loaded on demand so practice logins never get the chat button).
function loadMaya() { return new Promise(function (resolve) { if ($('maya-open')) return resolve(true); if (typeof document.createElement !== 'function' || !document.head) return resolve(false);
  var sc = document.createElement('script'); sc.src = '/maya.js'; /* the one Maya script, at the site root; it styles itself (there is no maya.css) */ sc.onload = function () { resolve(!!$('maya-open')); }; sc.onerror = function () { resolve(false); }; document.head.appendChild(sc); }); }
function askAdviser(btn) { loadMaya().then(function (ok) { var open = $('maya-open'); if (ok && open) { var box = $('maya'); if (!box || box.hidden) open.click(); } else if (btn) { btn.disabled = true; btn.textContent = 'The adviser chat is not available just now. Please try again later.'; } }); }
function startSideEffects(a) { if (!Start) return;
  // Documents chosen during sign-up are uploaded now that there is a session; the tracker refreshes when they land.
  if (typeof ApDocStash !== 'undefined') Start.resumeDocs($('stash-bar'), a, { stash: ApDocStash, onUploaded: function () { if (current === 'start') load('start'); } }); }
function startPage(my) { var store = safeStore(), due = Start.welcomeDue(store, acct, role); if (due) Start.markWelcomed(store, acct);
  render('<p class="note">Loading…</p>');
  api('onboarding').then(function (r) { if (my !== seq) return;
    if (r.status === 401) return showLogin();
    var welcome = due ? Start.welcomeHtml(acct) : '';
    if (!r.ok) return render(welcome + notice('err', 'Could not load your progress. Please try again.') + '<p><button class="btn" type="button" data-act="retry">Try again</button></p>');
    render(welcome + '<div id="finish-setup"></div>' + Start.trackerHtml(r.data, acct)); if (typeof ApFinish !== 'undefined' && $('finish-setup')) ApFinish.mount($('finish-setup'), { onSignedOut: showLogin }); /* ap-golive-kyc */ }).catch(function () { if (my === seq) render(notice('err', 'Network problem. Please try again.') + '<p><button class="btn" type="button" data-act="retry">Try again</button></p>'); });
  $('main').onclick = function (e) { var b = e.target && e.target.closest ? e.target.closest('[data-act]') : null; if (!b || current !== 'start') return; var act = b.dataset.act;
    if (act === 'docs') load('docs'); else if (act === 'connections') load('connections'); /* ap-golive-connectors */ else if (act === 'ask') askAdviser(b); else if (act === 'retry') load('start'); else if (act === 'dismiss') { var w = b.closest('.welcome'); if (w) w.hidden = true; } }; }
// The demo environment (DEMO_MODE on its API) says so in GET /api/me; the bar sits above every room and the sign-in screen. On the real portal /api/me never says it, so the bar stays hidden.
function demoEnv(d) { var b = $('demoenv'); if (b) b.hidden = !(d && d.demo === true); }
function showApp(a, who, ent) { role = who === undefined ? null : who; acct = a; entitlement = ent || null;
  tabs = typeof RoomsRegistry !== 'undefined' ? RoomsRegistry.visibleTabs(TABS, role, entitlement) : TABS.filter(function (t) { return t[0] === 'docs'; });
  var tracker = !!Start && Start.showsTracker(role, a); if (tracker) tabs = [START_TAB].concat(tabs); if (Start) { var w = Start.wording(role, a); applyWording(w); HOME_TITLE = w.home; }
  current = tabs.length && tabs.every(function (t) { return t[0] !== 'home'; }) ? tabs[0][0] : 'home';
  $('login').hidden = true; $('loginfacts').hidden = true; $('app').hidden = false; $('out').hidden = false; $('who').textContent = ((a.first || '') + ' ' + (a.last || '')).trim() + (a.company ? ' · ' + a.company : '');
  $('nav-toggle').hidden = false; $('workspace-skip').hidden = false;
  drawNavigation();
  $('tabs').onclick = function (e) { var b = e.target.closest('button[data-t]'); if (b) load(b.dataset.t); };
  // deep link: portal.html#tax opens that room after sign-in (the partner door and emails can link straight to a room)
  var keepRoomAnchor = false;
  try { var want = (typeof location !== 'undefined' && location.hash ? location.hash : '').replace(/^#/, ''); if (want === 'main') { var savedRoom = mainAnchorRoom(); if (savedRoom) { current = savedRoom; keepRoomAnchor = true; } } else if (tabs.some(function (t) { return t[0] === want; })) current = want; } catch (e) { /* keep the default tab */ }
  if (tracker) startSideEffects(a);
  load(current, true, keepRoomAnchor); if (role === 'practice' && typeof window !== 'undefined' && window.ApRoomAlerts && window.ApRoomAlerts.count) window.ApRoomAlerts.count(setAlertUnread); }
function showLogin() { alertUnread = 0; if (typeof ApMfa !== 'undefined') ApMfa.reset(); KIND_FAILED = {}; acct = null; if (Start) { applyWording(Start.SIGNED_OUT); HOME_TITLE = Start.SIGNED_OUT.home; var sb = $('stash-bar'); if (sb) sb.hidden = true; } setMenuOpen(false, false); $('app').hidden = true; $('out').hidden = true; $('nav-toggle').hidden = true; $('workspace-skip').hidden = true; $('who').textContent = ''; $('login').hidden = false; $('loginfacts').hidden = false; }

// Two-step sign-in. enter() is the one place a signed-in login becomes the desk (or, when AP_REQUIRE_MFA is on and the session is not two-step verified, the set-up screen).
function enter(acct, m) { var d = m && m.ok && m.data ? m.data : null; demoEnv(d); var wantSetup = false; try { wantSetup = typeof location !== 'undefined' && location.hash === '#two-step' && d && d.role === 'practice' && !(d.mfa && d.mfa.aal === 'aal2'); } catch (e) { /* no hash */ }
  if (d && d.mfa && (d.mfa.setup_required || wantSetup)) return needMfa(d); showApp(d && d.account ? d.account : acct, d ? d.role : null, d ? d.entitlement : null); }
function inviteNote(t) { var n = $('linvite'); if (!n || !t) return; n.textContent = t; n.hidden = false; }
// One place for the server's invite word (login and two-step verify): clear the stored invite, hide the create-login form, and say what happens next.
// "accepted" with no portal account yet (a client whose account the practice is still finishing) must not read as a dead end.
function inviteDone(d) { if (typeof ApInvite === 'undefined' || !d || !d.invite) return; ApInvite.clear(); inviteNewForm(false); inviteNote(d.invite === 'accepted' ? (d.account ? ApInvite.ACCEPTED : ApInvite.ACCEPTED_PENDING) : ApInvite.INVALID); }
// An invited person with no login yet: the "Create your login" form asks for the set-password email (ApInvite.start). The invite stays stored and is redeemed at sign-in.
function inviteNewForm(show) {
  var f = $('linvite-new'); if (!f) return; f.hidden = !show;
  if ($('login-pitch')) $('login-pitch').hidden = show;
  if ($('loginfacts')) $('loginfacts').hidden = show;
  if ($('login')) { if ($('login').classList) $('login').classList.toggle('invite-pending', show); }
  if ($('login-extra')) $('login-extra').hidden = show;
  if ($('returning-login')) $('returning-login').ontoggle = function () { if ($('login-extra')) $('login-extra').hidden = show && !$('returning-login').open; };
  if ($('login-title')) $('login-title').textContent = show ? 'Set up your access' : 'Sign in';
  if ($('login-intro')) $('login-intro').hidden = show;
  if ($('returning-login')) $('returning-login').open = !show;
  if ($('returning-switch')) $('returning-switch').hidden = !show;
  if (!show || f.dataset.wired) return; f.dataset.wired = '1';
  if (window.SendFeedback) { // FL-5139: the standard "we've sent it" panel, Resend behind a countdown, double-press guard
    window.SendFeedback.attach({ form: f, input: $('linvite-em'), errorEl: $('lerr'), scope: 'ap-invite-start', what: 'link to choose your password', newestOnly: true, hide: [$('linvite')],
      send: function (email) {
        var last = null, seen = function (p, o) { return api(p, o).then(function (r) { last = r; return r; }); };
        return ApInvite.start(seen, email).then(function (o) {
          if (o.network) return { ok: false, status: 0 };
          if (o.ok) { var em = $('em'); if (em && !em.value) em.value = email; }
          var body = last ? last.data : { error: o.message };
          return { ok: o.ok, status: last ? last.status : 400, body: body, retryAfter: window.SendFeedback.retryAfterOf(body, null) };
        });
      } });
    return;
  }
  f.onsubmit = function (e) { e.preventDefault(); var b = f.querySelector('button'); b.disabled = true;
    ApInvite.start(api, $('linvite-em').value).then(function (o) { b.disabled = false; inviteNote(o.message); if (o.ok) { b.textContent = 'Send another password link'; var em = $('em'); if (em && !em.value) em.value = $('linvite-em').value; } }); };
}
function afterSignIn(acct) { api('me').then(function (m) { enter(acct, m); }, function () { showApp(acct, null); }); }
function needMfa(d) {
  if (typeof ApMfa === 'undefined') return showLogin();
  if (d.mfa && d.mfa.enrolled) { // a factor exists but this session is not verified: end it and ask for the code at sign-in
    var again = function () { showLogin(); ApMfa.note('Sign in again and enter your two-step code.'); };
    return api('logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(again, again);
  }
  setMenuOpen(false, false); $('app').hidden = true; $('login').hidden = true; $('loginfacts').hidden = true; $('out').hidden = false; $('nav-toggle').hidden = true; $('workspace-skip').hidden = true;
  ApMfa.setup(function () { api('me').then(function (m) { enter(null, m); }, showLogin); });
}
document.addEventListener('DOMContentLoaded', function () {
  updateHeaderHeight();
  if (typeof ResizeObserver !== 'undefined' && $('workspace-header') && $('workspace-header').getBoundingClientRect) new ResizeObserver(updateHeaderHeight).observe($('workspace-header'));
  $('nav-toggle').onclick = function () { setMenuOpen(!menuOpen, false); };
  $('workspace-skip').onclick = function (e) { e.preventDefault(); $('main').focus(); };
  $('nav-backdrop').onclick = function () { setMenuOpen(false, true); };
  document.addEventListener('keydown', function (e) {
    if (!menuOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); setMenuOpen(false, true); return; }
    if (e.key !== 'Tab' || !$('tabs').querySelectorAll) return;
    var focusable = [$('nav-toggle')].concat([].filter.call($('tabs').querySelectorAll('summary,button[data-t]'), function (b) { return b.getClientRects().length > 0; }));
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', function () { updateHeaderHeight(); if (!narrowWorkspace()) setMenuOpen(false, false); else $('tabs').inert = !menuOpen; });
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('popstate', restoreRoom);
    window.addEventListener('hashchange', restoreRoom);
  }
  // FL-5139: the button says what is happening while the sign-in is in flight, and a second press does nothing (it is disabled until the answer)
  $('lf').onsubmit = function (e) { e.preventDefault(); var b = e.target.querySelector('button'); if (b.disabled) return; var label = b.textContent; b.disabled = true; if (b.setAttribute) b.setAttribute('aria-busy', 'true'); b.textContent = 'Signing in\u2026'; var done = function () { b.disabled = false; if (b.removeAttribute) b.removeAttribute('aria-busy'); b.textContent = label; }; $('lerr').hidden = true;
    var inv = typeof ApInvite !== 'undefined' ? ApInvite.pending() : null, loginBody = { email: $('em').value, password: $('pw').value }; if (inv) loginBody.invite = inv; // the emailed invite goes with the sign-in: the server redeems it with this login's own token, before the portal account is looked up
    api('login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(loginBody) }).then(function (r) { done();
      if (inv && r.data && r.data.invite) inviteDone(r.data);
      if (r.ok && r.data.mfa_required && typeof ApMfa !== 'undefined') { $('pw').value = ''; ApMfa.prompt(afterSignIn, inviteDone); }
      else if (inv && r.data.invite === 'invalid') { $('pw').value = ''; } else if (r.ok && r.data.account) { $('pw').value = ''; afterSignIn(r.data.account); } else if (r.ok && r.data.invite === 'accepted') { $('pw').value = ''; } else { $('lerr').textContent = r.data.error || 'That email and password do not match.'; $('lerr').hidden = false; } })
      .catch(function () { done(); $('lerr').textContent = 'Network problem. Please try again.'; $('lerr').hidden = false; }); };
  $('out').onclick = function () { var o = $('out'); if (o.disabled) return; o.disabled = true; var back = function () { o.disabled = false; showLogin(); }; api('logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(back, back); }; // FL-5139: one sign-out request per press
  if (typeof ApInvite !== 'undefined') ApInvite.capture(window); // before anything else: the token leaves the address bar at once
  function boot(r) { demoEnv(r.ok ? r.data : null); if (r.ok && r.data && r.data.account) enter(r.data.account, r); else showLogin(); }
  // The password page has already made a fresh password grant; only the existing challenge cookie carries MFA state.
  if (typeof location !== 'undefined' && location.hash === '#finish-sign-in' && typeof ApMfa !== 'undefined') {
    try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', location.pathname); } catch (e) { /* fixed marker only */ }
    showLogin(); inviteNewForm(false); ApMfa.prompt(afterSignIn, inviteDone); return;
  }
  api('me').then(function (r) {
    // Already signed in with an invite waiting (an existing login opened the link): redeem it once, say what happened, then read the account again.
    if (r.ok && r.data && r.data.account && typeof ApInvite !== 'undefined' && ApInvite.pending()) return ApInvite.accept(api).then(function (o) {
      if (o.ok) return api('me').then(boot);
      var refused = function () { showLogin(); inviteNote(o.message); if (typeof ApInvite !== 'undefined' && ApInvite.pending()) inviteNewForm(true); };
      return api('logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(refused, refused);
    });
    if (typeof ApInvite !== 'undefined' && ApInvite.pending()) { inviteNote(ApInvite.WAITING); inviteNewForm(true); }
    boot(r);
    if (typeof ApInvite !== 'undefined' && ApInvite.pending()) inviteNewForm(true);
  }).catch(showLogin);
});
})();
