// Connections room: pure model (no DOM, no network). Used by js/room-connections.js in the browser and by api/tests/room-connections.test.js.
// Holds the provider list, the status wording, the paste-a-key checks and the confirm-matches wording. The API checks everything again; nothing here is the only line of defence.
(function (root, factory) {
  var m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomConnectionsModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // Field kinds for the paste-a-key forms: text | password | select. A field with `route` only applies to that route (HMRC PAYE).
  var FIELDS = {
    senta: [
      { name: 'api_key', label: 'API key', type: 'password', max: 512 },
      { name: 'practice', label: 'Practice subdomain', type: 'text', max: 63, placeholder: 'mypractice' },
      { name: 'view_id', label: 'List view id', type: 'text', max: 64 }
    ],
    companies_house: [
      { name: 'presenter_id', label: 'Presenter ID', type: 'text', max: 20 },
      { name: 'auth_code', label: 'Presenter authentication code', type: 'password', max: 32 }
    ],
    airwallex: [
      { name: 'client_id', label: 'Client ID', type: 'text', max: 64 },
      { name: 'api_key', label: 'API key', type: 'password', max: 512 },
      { name: 'environment', label: 'Environment', type: 'select', options: [['demo', 'Demo (testing)'], ['production', 'Production (live)']] }
    ],
    creditsafe: [
      { name: 'username', label: 'User name', type: 'text', max: 254 },
      { name: 'password', label: 'Password', type: 'password', max: 256 }
    ],
    hmrc_gateway: [
      { name: 'user_id', label: 'Government Gateway user ID', type: 'text', max: 64 },
      { name: 'password', label: 'Government Gateway password', type: 'password', max: 256 },
      { name: 'agent_ref', label: 'Agent or sender reference (optional)', type: 'text', max: 64, optional: true }
    ],
    // Practice logins (accounting-keys.mjs FIELDS: hmrc_agent, freeagent_login, brightpay, iris). Stored unverified, never shown again. ch_presenter is covered by the companies_house card.
    hmrc_agent: [
      { name: 'user_id', label: 'HMRC agent services user ID', type: 'text', max: 64 },
      { name: 'password', label: 'HMRC agent services password', type: 'password', max: 256 },
      { name: 'arn', label: 'Agent reference number (ARN, optional)', type: 'text', max: 20, placeholder: 'AARN1234567', optional: true }
    ],
    freeagent_login: [
      { name: 'email', label: 'FreeAgent sign-in email', type: 'text', max: 254 },
      { name: 'password', label: 'FreeAgent password', type: 'password', max: 256 }
    ],
    brightpay: [
      { name: 'email', label: 'BrightPay sign-in email', type: 'text', max: 254 },
      { name: 'password', label: 'BrightPay password', type: 'password', max: 256 }
    ],
    iris: [
      { name: 'username', label: 'IRIS user name', type: 'text', max: 256 },
      { name: 'password', label: 'IRIS password', type: 'password', max: 256 },
      { name: 'firm_id', label: 'IRIS firm ID (optional)', type: 'text', max: 64, optional: true }
    ],
    hmrc_paye: [
      { name: 'route', label: 'How do you file PAYE for your clients?', type: 'select', options: [['agent', 'Through my agent reference number (preferred)'], ['employer', 'With each employer’s own PAYE references']] },
      { name: 'arn', label: 'Agent reference number (ARN)', type: 'text', max: 20, placeholder: 'AARN1234567', route: 'agent' },
      { name: 'paye_ref', label: 'Employer PAYE reference', type: 'text', max: 20, placeholder: '123/AB456', route: 'employer' },
      { name: 'accounts_office_ref', label: 'Accounts Office reference', type: 'text', max: 20, placeholder: '123PA12345678', route: 'employer' }
    ]
  };
  // kind: 'oauth' (a Connect button that signs in at the provider), 'key' (paste details here), 'unavailable' (no way to connect yet).
  // where: where the practice finds what the form asks for. group: 'books' providers read client books; the rest are the practice's own accounts.
  var PROVIDERS = [
    { key: 'hmrc', label: 'HMRC (agent)', kind: 'oauth', blurb: 'Your agent account with HMRC: VAT and agent authorisations.', client: { label: 'HMRC (your VAT and tax)', blurb: 'Your own HMRC sign-in, so we can read your VAT obligations and returns. We only read.' } },
    { key: 'hmrc_paye', label: 'HMRC PAYE and payroll filing', kind: 'key', blurb: 'How you file payroll (RTI) with HMRC. This card keeps references only; your Government Gateway sign-in has its own card below.', where: 'Your agent reference number is on your HMRC agent services account. Employer references are on the employer’s HMRC PAYE paperwork and online account.' },
    { key: 'hmrc_gateway', label: 'Government Gateway (for payroll RTI and HMRC online services)', kind: 'key', blurb: 'The Government Gateway user ID and password you use for HMRC online services, so payroll (RTI) and other HMRC filings can go in for you. Write-only: stored encrypted, never shown again, only the practice owner can save or replace it.', where: 'The user ID and password for your Government Gateway account (the one you use for HMRC online services). Have ready which services it is enrolled for: PAYE for employers, VAT, Corporation Tax, Self Assessment as an agent. The agent or sender reference is optional.' },
    { key: 'hmrc_agent', optional: true, label: 'HMRC agent services login', kind: 'key', blurb: 'The sign-in a person at your practice uses for HMRC agent services. Write-only: stored encrypted, never shown again, only the practice owner can save, replace or remove it. Automation uses the HMRC connection above, not this login.', where: 'The user ID and password for your HMRC agent services account. Your agent reference number (ARN) is optional.' },
    { key: 'freeagent_login', optional: true, label: 'FreeAgent practice login', kind: 'key', blurb: 'The sign-in your practice uses for its own FreeAgent account. Write-only: stored encrypted, never shown again, only the practice owner can save, replace or remove it.', where: 'The email address and password you use to sign in to FreeAgent. Your clients’ books connect with the FreeAgent card below.' },
    { key: 'brightpay', optional: true, label: 'BrightPay login', kind: 'key', blurb: 'The sign-in your practice uses for BrightPay payroll. Write-only: stored encrypted, never shown again, only the practice owner can save, replace or remove it.', where: 'The email address and password you use to sign in to BrightPay.' },
    { key: 'iris', optional: true, label: 'IRIS login', kind: 'key', blurb: 'The sign-in your practice uses for IRIS. Write-only: stored encrypted, never shown again, only the practice owner can save, replace or remove it.', where: 'The user name and password you use to sign in to IRIS. The firm ID is optional.' },
    { key: 'companies_house', label: 'Companies House filing', kind: 'key', blurb: 'Your Companies House presenter account, so filings can go in under your own presenter details.', where: 'Both come from your Companies House software filing account (the presenter ID and its authentication code). Companies House can resend them if you have lost them.' },
    { key: 'freeagent', label: 'FreeAgent', kind: 'oauth', blurb: 'Your clients’ FreeAgent books.', client: { label: 'FreeAgent', blurb: 'Your FreeAgent books, so your adviser works from live figures. We only read.' } },
    { key: 'xero', label: 'Xero', kind: 'oauth', blurb: 'Your clients’ Xero books.', client: { label: 'Xero', blurb: 'Your Xero books, so your adviser works from live figures. We only read.' } },
    { key: 'quickbooks', label: 'QuickBooks', kind: 'oauth', blurb: 'Your clients’ QuickBooks books.' },
    { key: 'sage', label: 'Sage', kind: 'oauth', blurb: 'Your clients’ Sage books.' },
    { key: 'senta', label: 'Senta', kind: 'key', blurb: 'Your Senta client list. Paste a key from your Senta account.' },
    { key: 'creditsafe', label: 'Creditsafe', kind: 'key', blurb: 'Your Creditsafe login, so credit reports on your clients and prospects run under your own account.', where: 'The user name and password you use to sign in to Creditsafe. If you sign in with a single sign-on link, ask Creditsafe for an API user.' },
    { key: 'airwallex', label: 'Airwallex (partner account)', kind: 'key', blurb: 'Your Airwallex partner account, for your clients’ payments.', where: 'In the Airwallex web app, open Developer, then API keys. Use Demo while you test and Production once your partner account is approved.' },
    { key: 'karbon', label: 'Karbon', kind: 'unavailable', blurb: 'Not available yet (needs a partner agreement).' }
  ];
  var TEXT = {
    network: 'Network problem. Please try again.',
    loadFail: 'Could not load your connections. Please try again.',
    matchesFail: 'Could not load the suggested matches. Please try again.',
    noMatches: 'No matches are waiting. When we find a client in your accounting software that looks like one of yours, it appears here for you to confirm.',
    sample: 'Sample view: connecting, disconnecting and deciding matches are switched off.',
    keyNote: 'We check the key with one read, store it encrypted, and never show it again.',
    storeNote: 'We store these details encrypted and never show them again. We cannot check them without acting, so they are checked the first time they are used.',
    gatewayNote: 'Stored encrypted. We never show the password again, not even to you: to change it, save new details. Only the practice owner can do this.',
    arnNote: 'HMRC does not tell us your agent reference number when you sign in, so please enter it. It looks like AARN1234567.',
    arnBad: 'Check the agent reference number: it looks like AARN1234567.'
  };
  var RESULTS = {
    connected: ['ok', 'Connected. We will read your clients from here.'],
    denied: ['warn', 'The sign-in was cancelled, so nothing was connected.'],
    error: ['err', 'The sign-in did not complete. Please try again.'],
    expired: ['warn', 'The sign-in took too long. Please try again.'],
    not_registered_yet: ['warn', 'Sign-in with this software is not switched on yet. Nothing was connected.']
  };
  function provider(key) { for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i].key === key) return PROVIDERS[i]; return null; }
  function label(key, role) { var p = provider(key); return p ? (role === 'client' && p.client ? p.client.label : p.label) : String(key || 'Unknown'); }
  // ap-golive-connectors: a client login (an activated client of the practice) sees only its own HMRC, FreeAgent and Xero, in its own wording; the practice sees everything. The API enforces the same list.
  function providersFor(role) {
    return PROVIDERS.filter(function (p) { return role !== 'client' || !!p.client; }).map(function (p) { return role === 'client' ? { key: p.key, label: p.client.label, kind: p.kind, blurb: p.client.blurb } : p; });
  }
  // The wording for the ?result= the connect door adds when it sends the person back.
  function resultText(code) { var r = RESULTS[String(code || '')]; return r ? { tone: r[0], text: r[1] } : null; }
  // connections: the /api/connections/status list. Returns { code, label }: connected (status 'active' only) | revoke_failed | attention (any other status) | not_connected | unavailable.
  function statusOf(key, connections) {
    var p = provider(key);
    if (p && p.kind === 'unavailable') return { code: 'unavailable', label: 'Not available yet' };
    var row = null; (connections || []).forEach(function (c) { if (c && c.package === key) row = c; });
    if (!row) return { code: 'not_connected', label: 'Not connected' };
    if (row.status === 'revoke_failed') return { code: 'revoke_failed', label: 'Needs attention: access could not be removed' };
    if (row.status !== 'active') return { code: 'attention', label: 'Needs attention' };
    return { code: 'connected', label: 'Connected' };
  }
  // Paste-a-key (Senta). Messages name the field, never its value.
  function validateKey(f) {
    f = f || {};
    var key = typeof f.api_key === 'string' ? f.api_key.trim() : '', prac = typeof f.practice === 'string' ? f.practice.trim().toLowerCase() : '', view = typeof f.view_id === 'string' ? f.view_id.trim() : '';
    if (!key || key.length > 512) return { ok: false, field: 'api_key', message: 'Paste your Senta API key.' };
    if (!prac || prac.length > 63 || !/^[a-z0-9][a-z0-9-]*$/.test(prac)) return { ok: false, field: 'practice', message: 'Enter your practice subdomain: lower-case letters, digits and hyphens, for example mypractice.' };
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(view)) return { ok: false, field: 'view_id', message: 'Enter the list view id: 3 to 64 letters, digits, - or _.' };
    return { ok: true, value: { api_key: key, practice: prac, view_id: view } };
  }

  function isKey(key) { var p = provider(key); return !!p && p.kind === 'key'; }
  // Generic paste-a-key check for any key provider. Names the field, never repeats its value. HMRC PAYE only checks the fields for the chosen route.
  var RULES = {
    api_key: function (v, key) { return key === 'airwallex' ? /^\S{16,512}$/.test(v) : v.length >= 1 && v.length <= 512; },
    client_id: function (v) { return /^\S{8,64}$/.test(v); }, presenter_id: function (v) { return /^\S{4,20}$/.test(v); }, auth_code: function (v) { return /^\S{4,32}$/.test(v); },
    environment: function (v) { return v === 'demo' || v === 'production'; }, username: function (v, key) { return key === 'iris' ? v.length >= 1 && v.length <= 256 && !/[\u0000-\u001f\u007f]/.test(v) : /^\S{3,254}$/.test(v); },
    email: function (v) { return /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v); }, firm_id: function (v) { return /^\S{1,64}$/.test(v); }, user_id: function (v) { return /^\S{3,64}$/.test(v); }, agent_ref: function (v) { return /^\S{1,64}$/.test(v); }, password: function (v) { return v.length >= 1 && v.length <= 256; },
    route: function (v) { return v === 'agent' || v === 'employer'; }, arn: function (v) { return /^[A-Z]ARN\d{7}$/.test(v); },
    paye_ref: function (v) { return /^\d{3}\/[A-Za-z0-9]{1,10}$/.test(v); }, accounts_office_ref: function (v) { return /^\d{3}P[A-Z0-9]\d{8}[0-9X]{0,2}$/.test(v); }
  };
  var MESSAGES = {
    presenter_id: 'Enter your presenter ID: letters and digits, no spaces.', auth_code: 'Enter your presenter authentication code: letters and digits, no spaces.',
    client_id: 'Enter your Airwallex client ID.', api_key: 'Paste your API key.', environment: 'Choose demo or production.', username: 'Enter your user name.', password: 'Enter your password.', email: 'Enter the email address you sign in with.', firm_id: 'Check the firm ID: no spaces, up to 64 characters.',
    user_id: 'Enter your Government Gateway user ID: no spaces.', agent_ref: 'Check the agent or sender reference: no spaces, up to 64 characters.', route: 'Choose how you file PAYE.', arn: TEXT.arnBad, paye_ref: 'Enter the employer PAYE reference, for example 123/AB456.', accounts_office_ref: 'Enter the Accounts Office reference, for example 123PA12345678.'
  };
  function isArn(v) { return /^[A-Z]ARN\d{7}$/.test(String(v == null ? '' : v).trim().toUpperCase()); }
  function validateFields(key, f) {
    f = f || {};
    if (key === 'senta') return validateKey(f);
    var spec = FIELDS[key]; if (!spec) return { ok: false, field: '', message: 'Choose something to connect.' };
    var route = key === 'hmrc_paye' ? String(f.route || '') : '', value = {};
    for (var i = 0; i < spec.length; i++) {
      var fl = spec[i]; if (fl.route && fl.route !== route) continue;
      var v = typeof f[fl.name] === 'string' ? (fl.name === 'password' ? f[fl.name] : f[fl.name].trim()) : ''; if (fl.name === 'arn' || fl.name === 'paye_ref' || fl.name === 'accounts_office_ref') v = v.toUpperCase();
      if (!v && fl.optional) continue;
      if (!v || !RULES[fl.name](v, key)) return { ok: false, field: fl.name, message: MESSAGES[fl.name] || 'Check this field.' };
      value[fl.name] = v;
    }
    return { ok: true, value: value };
  }
  // The "Submitting to ..." second line on a card: what is needed and whether it is switched on. flags comes from /api/connections/status (config only); anything but 'on' reads as not switched on.
  function submission(key, flags) {
    if (key !== 'hmrc') return null;
    var on = !!flags && flags.hmrc === 'on';
    return { title: 'Submitting to HMRC', status: on ? 'Switched on' : 'Not switched on yet', on: on, needs: 'What it needs: your agent reference number, and for each client their agreement that you may act for them with HMRC. Today this connection only reads. When submitting is switched on you will need to reconnect HMRC once, to give it permission to submit.' };
  }
  // "Connect your accounts": every provider a client of the practice can connect, with connected / not yet / needs attention, for the checklist at the top of the room.
  function checklist(conns, role) {
    return providersFor(role).filter(function (p) { return p.kind !== 'unavailable' && !p.optional; }).map(function (p) {
      var st = statusOf(p.key, conns); return { key: p.key, label: p.label, state: st.code === 'connected' ? 'connected' : st.code === 'not_connected' ? 'not_connected' : 'attention' };
    });
  }

  // ---- Card detail: what each connection can read (from the scopes we ask for), when its access lapses if unused, and where to remove access at the provider. ----
  // idle: days of no use after which the provider ends our access (Xero 60, Sage about 31, QuickBooks about 100); null when we hold no such rule. warn: show the warning this many days before.
  // grantMonths: access ends this many months after the grant whether used or not (HMRC: 18 months from when it was connected); counted from connected_at, never from updated_at.
  // test: a one-read test exists (FreeAgent, Xero and Senta; the API says so for the rest). settings: the provider's own sign-in page and where to remove access there; deep links are not relied on.
  var INFO = {
    hmrc: { client: { reads: 'Reads your VAT obligations, returns, liabilities and payments.', cannot: 'Cannot submit anything to HMRC.' }, reads: 'Reads your agent authorisations and your clients’ VAT obligations, returns, liabilities and payments.', cannot: 'Cannot submit anything to HMRC.', idle: null, grantMonths: 18, warn: 60, test: false, settings: { url: 'https://www.access.service.gov.uk/', how: 'Sign in with your Government Gateway and manage the agent services access there.' } },
    freeagent: { reads: 'Reads your clients’ invoices, contacts and trial balance.', cannot: 'Cannot change anything.', idle: null, warn: 14, test: true, settings: { url: 'https://www.freeagent.com/', how: 'In FreeAgent, open Settings and look for the connected apps.' } },
    xero: { reads: 'Reads your clients’ invoices, contacts and trial balance.', cannot: 'Cannot change anything.', idle: 60, warn: 14, test: true, settings: { url: 'https://login.xero.com/', how: 'In Xero, open Organisation settings, then Connected apps.' } },
    quickbooks: { reads: 'Reads your clients’ invoices, contacts and trial balance.', cannot: 'Cannot change anything.', idle: 100, warn: 14, test: false, settings: { url: 'https://app.qbo.intuit.com/', how: 'In QuickBooks, open your account and look for the connected apps.' } },
    sage: { reads: 'Reads your clients’ invoices, contacts and trial balance.', cannot: 'Cannot change anything.', idle: 31, warn: 10, test: false, settings: { url: 'https://accounting.sage.com/', how: 'In Sage, open Settings and look for the connected apps.' } },
    senta: { reads: 'Reads your Senta client list.', cannot: 'Cannot change anything.', idle: null, warn: 14, test: true, settings: { url: 'https://www.senta.co/', how: 'In Senta, delete the API key from your account settings.' } },
    companies_house: { reads: 'Lets us file for your clients with Companies House under your own presenter account.', cannot: 'Nothing is filed unless you ask for a filing.', ro: false, idle: null, warn: 14, test: false, testNote: 'Checked on first test filing.', deletes: ['the stored presenter ID and authentication code'], settings: { url: 'https://www.gov.uk/government/organisations/companies-house', how: 'Companies House can issue a new authentication code for your presenter account, which makes the old one stop working.' } },
    airwallex: { reads: 'Lets us use your Airwallex partner account for your clients’ payments.', cannot: 'Nothing is paid or moved unless you ask for it.', ro: false, idle: null, warn: 14, test: false, testNote: 'Checked on first use.', deletes: ['the stored client ID and API key'], settings: { url: 'https://www.airwallex.com/', how: 'In Airwallex, open Developer, then API keys, and delete the key.' } },
    creditsafe: { reads: 'Lets us pull credit reports on your clients and prospects under your Creditsafe account.', cannot: 'Reports are charged to your Creditsafe account, and we only run one when you ask for it.', ro: false, idle: null, warn: 14, test: false, testNote: 'Checked on first use.', deletes: ['the stored login details'], settings: { url: 'https://www.creditsafe.com/', how: 'In Creditsafe, change your password to end our access.' } },
    hmrc_gateway: { reads: 'Lets us file payroll (RTI) and use other HMRC online services for you, using the Government Gateway account you give us.', cannot: 'Nothing is sent to HMRC unless you approve that filing. We never show the password again, to you or anyone else.', ro: false, idle: null, warn: 14, test: false, testNote: 'Checked the first time it is used for a filing.', deletes: ['the stored user ID, password and agent reference'], settings: { url: 'https://www.access.service.gov.uk/', how: 'To stop access completely, also change your Government Gateway password at HMRC.' } },
    hmrc_agent: { reads: 'Keeps your practice’s HMRC agent services sign-in in our secure store, for the tasks that need your own agent login.', cannot: 'Nothing is sent to HMRC with it. We never show the password again, to you or anyone else.', ro: false, idle: null, warn: 14, test: false, testNote: 'Not checked: we cannot test a login without acting.', deletes: ['the stored user ID, password and agent reference'], settings: { url: 'https://www.access.service.gov.uk/', how: 'To stop access completely, also change your password at HMRC.' } },
    freeagent_login: { reads: 'Keeps your practice’s FreeAgent sign-in in our secure store, for the tasks that need your own login.', cannot: 'Nothing is changed in FreeAgent with it unless you ask. We never show the password again.', ro: false, idle: null, warn: 14, test: false, testNote: 'Not checked: we cannot test a login without acting.', deletes: ['the stored email and password'], settings: { url: 'https://www.freeagent.com/', how: 'In FreeAgent, change your password to end our access.' } },
    brightpay: { reads: 'Keeps your practice’s BrightPay sign-in in our secure store, for the payroll tasks that need it.', cannot: 'Nothing is changed in BrightPay with it unless you ask. We never show the password again.', ro: false, idle: null, warn: 14, test: false, testNote: 'Not checked: we cannot test a login without acting.', deletes: ['the stored email and password'], settings: { url: 'https://www.brightpay.co.uk/', how: 'In BrightPay, change your password to end our access.' } },
    iris: { reads: 'Keeps your practice’s IRIS sign-in in our secure store, for the tasks that need it.', cannot: 'Nothing is changed in IRIS with it unless you ask. We never show the password again.', ro: false, idle: null, warn: 14, test: false, testNote: 'Not checked: we cannot test a login without acting.', deletes: ['the stored user name, password and firm ID'], settings: { url: 'https://www.iris.co.uk/', how: 'In IRIS, change your password to end our access.' } },
    hmrc_paye: { reads: 'Records which route you use to file payroll with HMRC, so payroll submissions go the way you already work.', cannot: 'This card stores references only. A Government Gateway sign-in has its own card.', ro: false, idle: null, warn: 14, test: false, testNote: 'Nothing to test: these are references, not a login.', deletes: ['the stored route and references'], settings: null }
  };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function info(key) { return INFO[key] || null; }
  function fmtDate(t) { var d = new Date(t); return isNaN(d.getTime()) ? '' : d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function row(key, conns) { var r = null; (conns || []).forEach(function (c) { if (c && c.package === key) r = c; }); return r; }
  // Days until access lapses: { days, soon, text } or null when there is no rule or no date.
  // Idle rule: from updated_at (when the access was last used or refreshed). Grant rule (HMRC): from connected_at plus grantMonths, used or not.
  function addMonths(t, n) { var d = new Date(t); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime(); }
  function expiry(key, conns, now) {
    var i = INFO[key], r = row(key, conns); if (!i || !r) return null;
    var end, grant = !!i.grantMonths;
    if (grant) { var g = new Date(r.connected_at || '').getTime(); if (!r.connected_at || isNaN(g)) return null; end = addMonths(g, i.grantMonths); }
    else { if (!i.idle || !r.updated_at) return null; var last = new Date(r.updated_at).getTime(); if (isNaN(last)) return null; end = last + i.idle * 86400000; }
    var days = Math.ceil((end - (now ? now.getTime() : Date.now())) / 86400000);
    if (days > i.warn) return { days: days, soon: false, text: '' };
    if (grant) return { days: Math.max(days, 0), soon: true, text: days <= 0 ? 'HMRC access has ended: it lasts 18 months from when it was connected. Reconnect to carry on.' : 'HMRC access ends in ' + days + (days === 1 ? ' day' : ' days') + ' (18 months from when it was connected). Reconnect before then.' };
    return { days: Math.max(days, 0), soon: true, text: days <= 0 ? 'Access may already have ended because it has not been used. Reconnect if it stops working.' : 'Access ends in ' + days + (days === 1 ? ' day' : ' days') + ' unless used.' };
  }
  // The pill: connected | attention | expiring | not_connected | unavailable. test: the last test result for this card, { ok:boolean } or null.
  function pill(key, conns, now, test) {
    var st = statusOf(key, conns);
    if (st.code === 'unavailable') return { code: 'unavailable', label: 'Not available' };
    if (st.code === 'not_connected') return { code: 'not_connected', label: key === 'airwallex' ? 'Partner sign-up in progress' : 'Not connected' };
    if (st.code === 'revoke_failed' || st.code === 'attention' || (test && test.ok === false && test.supported !== false)) return { code: 'attention', label: 'Needs attention' };
    var e = expiry(key, conns, now); if (e && e.soon) return { code: 'expiring', label: 'Expiring soon' };
    return { code: 'connected', label: 'Connected' };
  }
  // Health in plain words, and the one action that fixes it: 'reconnect' | 'disconnect' | null.
  function health(key, conns, test) {
    var st = statusOf(key, conns);
    if (st.code === 'revoke_failed') return { ok: false, text: 'We could not remove access at the provider when you last disconnected.', fix: 'disconnect', fixLabel: 'Try disconnecting again' };
    if (test && test.ok === false && test.supported !== false) return { ok: false, text: test.message || 'The last test did not work.', fix: isKey(key) ? 'disconnect' : 'reconnect', fixLabel: isKey(key) ? 'Remove the details, then add them again' : 'Reconnect' };
    if (st.code === 'attention') return { ok: false, text: 'The connection reported a problem, so we may not be able to read from it.', fix: isKey(key) ? 'disconnect' : 'reconnect', fixLabel: isKey(key) ? 'Remove the details, then add them again' : 'Reconnect' };
    if (test && test.ok === true) return { ok: true, text: test.message || 'Working.', fix: null };
    if (INFO[key] && INFO[key].testNote) return { ok: true, text: 'Saved. ' + INFO[key].testNote, fix: null };
    if (INFO[key] && INFO[key].test) return { ok: true, text: 'OK as far as we know. Use Test connection to check now.', fix: null };
    // No one-read test exists for this provider yet (HMRC, QuickBooks, Sage): say so and keep the Reconnect fix in reach.
    if (isKey(key)) return { ok: true, text: 'OK as far as we know.', fix: null };
    return { ok: true, text: 'OK as far as we know. There is no test read for this connection yet; if it stops working, reconnect.', fix: 'reconnect', fixLabel: 'Reconnect' };
  }
  // After a successful test read the provider has just seen our access: a copy of the rows with this one's updated_at set to iso, so the expiry warning clears without a reload. Never mutates its input.
  function markRefreshed(conns, key, iso) {
    return (conns || []).map(function (c) { if (!c || c.package !== key) return c; var n = {}; for (var k in c) n[k] = c[k]; n.updated_at = iso; return n; });
  }
  // "Connected by <login> on <date>": practice-level connections show who made them (SETTINGS-DESIGN section 2). '' when unknown.
  function connectedText(key, conns) { var r = row(key, conns); if (!r || !r.connected_at) return ''; var d = fmtDate(r.connected_at); if (!d) return ''; if (key === 'hmrc_gateway') return 'Saved on ' + d; return 'Connected' + (r.connected_by ? ' by ' + r.connected_by : '') + ' on ' + d; }
  function linkedText(key, conns) { var r = row(key, conns); if (!r || r.linked_clients == null) return ''; return r.linked_clients === 1 ? '1 client linked' : r.linked_clients + ' clients linked'; }
  // What we remove when someone disconnects (the order is the order they are shown), and what stays with the provider.
  var DELETES = ['the stored sign-in or key', 'the client data we cached from it', 'the links between its clients and yours', 'any matches still waiting for you to decide'];
  function disconnectParts(key) { var i = INFO[key] || {}; return { title: 'Disconnect ' + label(key) + '?', deletes: i.deletes || DELETES, theirs: i.settings ? { text: 'You can also remove access in ' + label(key) + '. ' + i.settings.how, url: i.settings.url } : null }; }
  // Shown before the first sign-in: what we read, what we never do, how to leave, who sees it.
  function explainer(key, role) {
    var i = INFO[key] || {}; if (role === 'client' && i.client) i = Object.assign({}, i, i.client);
    return { title: 'Before you connect ' + label(key, role), points: [
      ['What we read', i.reads || ''],
      ['What we never do', (i.cannot || 'We cannot change anything.') + (i.ro === false ? '' : ' We do not send anything on your behalf.')],
      ['How to disconnect', 'Use Disconnect on this page at any time. We delete our copy straight away.'],
      ['Who can see it', role === 'client' ? 'You and your adviser. The connection is yours alone: no other client can see or use it.' : 'Your practice team. One connection serves the whole practice, and this page shows who connected it and when.']
    ] };
  }
  var KARBON = { reason: 'Karbon needs a partner agreement before we can connect, and we do not have one yet.', alt: 'Use an export file instead' };
  // Confirm matches.
  function scorePct(s) { var n = Number(s); return isFinite(n) ? Math.round(Math.max(0, Math.min(1, n)) * 100) + '%' : ''; }
  function matchTitle(m) { return label(m.provider) + ': ' + (m.external_name || 'unnamed client'); }
  function matchOf(m) { return (m.company_name || 'Company') + ' (' + m.company_number + ')'; }
  var DECIDED = { confirmed: 'Confirmed. We will read this client’s books.', rejected: 'Rejected. We will not link them.' };
  function decisionText(status) { return DECIDED[status] || ''; }
  return { FIELDS: FIELDS, isKey: isKey, isArn: isArn, validateFields: validateFields, submission: submission, checklist: checklist, INFO: INFO, KARBON: KARBON, info: info, fmtDate: fmtDate, expiry: expiry, pill: pill, health: health, markRefreshed: markRefreshed, linkedText: linkedText, connectedText: connectedText, disconnectParts: disconnectParts, explainer: explainer, providersFor: providersFor, PROVIDERS: PROVIDERS, TEXT: TEXT, provider: provider, label: label, resultText: resultText, statusOf: statusOf, validateKey: validateKey, scorePct: scorePct, matchTitle: matchTitle, matchOf: matchOf, decisionText: decisionText };
});
