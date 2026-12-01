// Practice rooms registry: the one place that says which rooms exist, how they are grouped and what each is for.
// Config only (no DOM, no network), plus the one rule for which tabs a login may see. Another partner's operating system defines a different ROOMS and GROUPS and reuses js/room-home*.js unchanged.
// tab    : the key in js/portal.js TABS that opens the room.
// kind   : 'data' (reads the practice's own data), 'calculator' (works from numbers typed in), 'fixed' (fixed overview copy, no per-client data), 'guide' (the Help room: guide text, no data read).
//          The status chip on each tile is derived from kind and the portal's demo flag; it is never written by hand.
// signal : optional name of a live signal the tile may show with the emphasis marker (only 'deadlines' exists today).
// purpose: one plain sentence taken from the room's own heading or wording. No prices, promises or regulatory claims belong here.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomsRegistry = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var GROUPS = [
    { id: 'today', title: 'Today' },
    { id: 'run', title: 'Run the practice' },
    { id: 'win', title: 'Win and buy practices' },
    { id: 'money', title: 'Money and structures' },
    { id: 'desk', title: 'Practice desk' }
  ];
  var ROOMS = [
    { id: 'briefing', tab: 'briefing', group: 'today', title: 'Morning briefing', kind: 'data', purpose: 'Counts of deal rooms, leads and pending approvals, each with the time it was read.' },
    { id: 'alerts', tab: 'alerts', group: 'today', title: 'Alerts', kind: 'data', purpose: 'What changed across your client book, ranked by urgency, each with its source and date. Nothing is sent from the portal.' },
    { id: 'clients', tab: 'clients', group: 'today', title: 'Clients', kind: 'data', purpose: 'Your client list. Add companies one at a time, or paste or upload a list of company numbers.' },
    { id: 'board', tab: 'board', group: 'today', title: 'Clients and compliance', kind: 'data', signal: 'deadlines', purpose: 'Accounts and confirmation statement deadlines grouped by urgency, with a chase you can draft and copy.' },
    { id: 'deadlines', tab: 'deadlines', group: 'today', title: 'Filing deadlines', kind: 'data', purpose: 'Accounts and confirmation statement dates from the Companies House record for the companies you have added.' },
    { id: 'approvals', tab: 'approvals', group: 'today', title: 'Approvals', kind: 'data', operatorOnly: true, purpose: 'Items waiting for a decision. Decisions are made outside the portal; nothing is sent from it.' },
    { id: 'setup', tab: 'setup', group: 'today', title: 'Setup', kind: 'data', operatorOnly: true, purpose: 'Every step AccountaPoint has to do to be ready to run, in order, with what runs after each one finishes.' },
    { id: 'formationdesk', tab: 'formationdesk', group: 'today', title: 'Formation desk', kind: 'data', operatorOnly: true, purpose: 'Stage a new company for a client. This prepares a draft only; a person checks it before anything is filed.' },
    { id: 'help', tab: 'help', group: 'today', title: 'Help', kind: 'guide', purpose: 'A plain-words guide to every room you can open: what it is for, what to do there, what the bots do for you and what still needs a person.' },
    { id: 'tax', tab: 'tax', group: 'run', title: 'Tax and accounts', kind: 'calculator', purpose: 'Corporation tax calculator, micro-entity check and key dates, each showing its working.' },
    { id: 'paycalc', tab: 'paycalc', group: 'run', title: 'Payroll calculator', kind: 'calculator', purpose: 'Work out a payslip or a small pay run with the same payroll rules we use for client pay runs.' },
    { id: 'payroll', tab: 'payroll', group: 'run', title: 'Payroll', kind: 'data', purpose: 'Payroll runs and connected payroll clients. Payroll is in final checking.' },
    { id: 'docs', tab: 'docs', group: 'run', title: 'Documents', kind: 'data', purpose: 'Upload required documents and client data. Files are private to your account.' },
    { id: 'targets', tab: 'targets', group: 'win', title: 'Practice targets', kind: 'data', operatorOnly: true, purpose: 'Practices worth buying, how firm each fee figure is, and what to check before approaching.' },
    { id: 'rooms', tab: 'rooms', group: 'win', title: 'Deal rooms', kind: 'data', operatorOnly: true, purpose: 'Read-only summaries of deal rooms. Contact details and drafted letters stay behind your approval.' },
    { id: 'pack', tab: 'pack', group: 'win', title: 'Acquisition pack', kind: 'data', operatorOnly: true, purpose: 'The top practice acquisitions with low, mid and high valuations.' },
    { id: 'funding', tab: 'funding', group: 'win', title: 'Funding routes', kind: 'data', operatorOnly: true, purpose: 'A written funding route for each firm. All figures are estimates, not offers.' },
    { id: 'leads', tab: 'leads', group: 'win', title: 'Leads', kind: 'data', operatorOnly: true, purpose: 'Leads released to you, with sector, signal and grade.' },
    { id: 'market', tab: 'market', group: 'win', title: 'UK market', kind: 'data', purpose: 'UK accountancy practices valued and counted by verdict.' },
    { id: 'banking', tab: 'banking', group: 'money', title: 'Banking', kind: 'data', purpose: 'Where each banking line stands, and your own banking partner.' },
    { id: 'formations', tab: 'formations', group: 'money', title: 'Formations and partnerships', kind: 'fixed', purpose: 'Where each formations and partnership line stands.' },
    { id: 'platforms', tab: 'platforms', group: 'money', title: 'Platforms and revenue lines', kind: 'fixed', purpose: 'The practice revenue lines. Rates are left blank until they are agreed.' },
    { id: 'expenses', tab: 'expenses', group: 'desk', title: 'Expenses', kind: 'data', purpose: 'Your expense claims. Add a claim or remove one. Nothing is paid out from here.' },
    { id: 'valuation', tab: 'valuation', group: 'desk', title: 'Practice valuation', kind: 'data', operatorOnly: true, purpose: 'Look up the modelled value of a practice by its Companies House number.' },
    { id: 'industry', tab: 'industry', group: 'desk', title: 'Industry', kind: 'data', purpose: 'How each industry is doing, with the sample behind every figure, and how many of your clients sit in it.' },
    { id: 'importers', tab: 'importers', group: 'desk', title: 'Importing clients', kind: 'data', purpose: 'Which of your clients import goods, with suggested duty actions to look at.' },
    { id: 'agents', tab: 'agents', group: 'desk', title: 'Agent drafts', kind: 'data', operatorOnly: true, purpose: 'Read-only drafts and activity from the practice agents. Nothing is sent from a draft.' },
    { id: 'trading', tab: 'trading', group: 'desk', title: 'Trading places', kind: 'data', purpose: 'Whether trading places is open, and any purchase requests. Read-only.' },
    { id: 'autonomy', tab: 'autonomy', group: 'desk', title: 'What your bots do', kind: 'data', purpose: 'Choose how much routine work the bots do on their own, and change it any time.' },
    { id: 'connections', tab: 'connections', group: 'desk', title: 'Connections', kind: 'data', purpose: 'Connect your accounting software and HMRC agent account, and confirm which of your clients we matched.' },
    { id: 'filingapprove', tab: 'filingapprove', group: 'desk', title: 'Filing approvals', kind: 'data', purpose: 'Drafted filings for your clients, with where each one has got to. One click approves a draft; nothing is filed until filing is switched on.' },
    { id: 'filing', tab: 'filing', group: 'desk', title: 'Filing drafts', kind: 'calculator', purpose: 'Ask our team for a draft filing. Nothing is filed until we have approved it.' },
    { id: 'offer', tab: 'offer', group: 'desk', title: 'Prices and adviser', kind: 'data', purpose: 'Set the prices your website shows and the answers the adviser may give. Confirmed prices, options and hidden items.' },
    { id: 'sources', tab: 'sources', group: 'desk', title: 'Connect your sources', kind: 'data', purpose: 'The subscriptions and accounts to bring, what each unlocks and where it stands.' },
    { id: 'accounts', tab: 'accounts', group: 'desk', title: 'Client accounts', kind: 'data', operatorOnly: true, purpose: 'Applicants and clients, held or activated. An operator activates or suspends an account and the portal records who did it and when.' },
    { id: 'registrations', tab: 'registrations', group: 'desk', title: 'Practice registrations', kind: 'data', purpose: 'Your supervision, membership and registration numbers and the providers your privacy notice names. Optional; you can add them at any time.' },
    { id: 'regreview', tab: 'regreview', group: 'desk', title: 'Registration checks', kind: 'data', operatorOnly: true, purpose: 'Read each practice\'s declared registrations against the public registers and record the check before they are shown to anyone.' },
    { id: 'terms', tab: 'terms', group: 'desk', title: 'Terms', kind: 'data', purpose: 'The agreements for your practice. Read each one and accept it here.' },
    { id: 'account', tab: 'account', group: 'desk', title: 'Your account', kind: 'data', purpose: 'Who you are signed in as, two-step sign-in and an emailed password reset link.' }
  ];
  // Role-aware navigation. /api/me says which kind of login this is: 'practice' (the practice's own staff), 'agent', 'client', or null when it could not tell.
  // Every desk room is for the practice login only (the API answers 403 to anyone else), so only 'practice' sees the desk tabs. Any other login, and an unknown
  // one (fail closed), sees only the tabs in OPEN_TABS. Documents stays open: it is how an applicant or client sends the files we ask for.
  var OPEN_TABS = ['docs'];
  // Entitlement (GET /api/me -> entitlement { operator, entitled, rooms }). The server enforces every route; this only decides which tabs are drawn.
  // A practice operator sees the protected tabs. An entitled client (activated by an operator) also sees the client tabs the server lists, and only those in CLIENT_TABS.
  var ROLE_TABS = { client: ['terms', 'help'] }; // [proof: api/tests/room-help.test.js client set test] ap-golive-terms: a client also sees Terms (its engagement terms) whether or not it is entitled; the server decides what the document says
  var OPERATOR_TABS = ROOMS.filter(function (r) { return r.operatorOnly; }).map(function (r) { return r.tab; });
  var CLIENT_TABS = ['docs', 'filing', 'connections'];
  function isDesk(role) { return role === 'practice'; }
  function isOperator(ent) { return !!ent && ent.operator === true; }
  function clientTabs(role, ent) { return role === 'client' && ent && ent.entitled === true && Array.isArray(ent.rooms) ? ent.rooms.filter(function (r) { return CLIENT_TABS.indexOf(r) !== -1; }) : []; }
  // tabs: [[key, label], ...] as in js/portal.js TABS. ent is optional (absent = no entitlement: fail closed). Returns a new array in the same order.
  function visibleTabs(tabs, role, ent) {
    var list = Array.isArray(tabs) ? tabs : [];
    if (isDesk(role)) return list.filter(function (t) { return OPERATOR_TABS.indexOf(t[0]) === -1 || isOperator(ent); });
    var extra = clientTabs(role, ent).concat((role && ROLE_TABS[role]) || []);
    return list.filter(function (t) { return OPEN_TABS.indexOf(t[0]) !== -1 || extra.indexOf(t[0]) !== -1; });
  }
  // Wording for a 403. The API answers 403 for two different reasons: the login is not the practice's ("This part of the desk is for the practice team.")
  // and the account is not active yet (held application). They need different words: the held message must never be shown to a login that is not practice staff.
  var DESK_TEXT = 'This part of the portal is for practice staff.';
  function isDeskOnly(d) { return /practice team|practice staff/i.test(String(d && d.error || '')); }
  // d: the 403 response body. held: the wording for a held application, which differs a little from room to room.
  function forbiddenText(d, held) {
    if (/AccountaPoint operators/i.test(String(d && d.error || ''))) return d.error;
    return isDeskOnly(d) ? DESK_TEXT : held;
  }
  return { ROOMS: ROOMS, GROUPS: GROUPS, OPEN_TABS: OPEN_TABS, OPERATOR_TABS: OPERATOR_TABS, CLIENT_TABS: CLIENT_TABS, ROLE_TABS: ROLE_TABS, isOperator: isOperator, isDesk: isDesk, visibleTabs: visibleTabs, DESK_TEXT: DESK_TEXT, isDeskOnly: isDeskOnly, forbiddenText: forbiddenText };
});
