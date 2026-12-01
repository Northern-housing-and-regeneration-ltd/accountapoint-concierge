// Help room: pure model (no DOM, no network). Used by js/room-help.js in the browser and by api/tests/room-help.test.js.
// The wording below is the same wording as _docs/accountapoint/STAFF-GUIDE.md (the guide for practice staff). The test api/tests/room-help.test.js fails if the two drift apart,
// and `node _web/accountapoint-azure-swa/scripts/build-staff-guide.js` rewrites the guide's room entries from this file.
// The list of rooms is NOT written here: it is read from js/rooms.js (ROOMS, GROUPS) and filtered with the same visibleTabs rule the navigation uses,
// so a login is only ever shown help for rooms it can open. A room with no entry below fails the test, so a new room cannot ship without help.
// Every sentence says only what the room's own script or the API already does. status 'coming' marks anything not switched on yet.
(function (root, factory) {
  var m = factory(root.RoomsRegistry || (typeof require === 'function' ? require('./rooms.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m; else root.RoomHelpModel = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Registry) {
  'use strict';
  // id -> { what, doHere, bots, person, status?: 'coming', note?: string, client?: { what, doHere, bots, person } }
  // what: what the room is for. doHere: what you do there. bots: what the bots do for you automatically. person: what still needs a person, and why.
  var GUIDE = {
    help: {
      what: "This guide. It explains every room you can open, in plain words.",
      doHere: "Search for a word, or scroll. Press Open this room to go straight there.",
      bots: "Nothing runs here. The list only shows rooms your login can open.",
      person: "If something here does not match what you see, tell our team so we can fix it.",
      client: { what: "A short guide to the pages you can open.", doHere: "Read what each page is for. Press Open this page to go there.", bots: "Nothing runs here.", person: "If you are stuck, ask your accountant." }
    },
    autonomy: {
      what: "Where the practice owner chooses how much routine work the bots do on their own.",
      doHere: "The owner picks Hands off, Recommended or Careful, then changes single jobs if they want to, and presses Save. Staff can read what is chosen but cannot change it.",
      bots: "The bots check, prepare and sort on their own to the level chosen. Recommended has about seven in ten jobs running on their own.",
      person: "Filing and payments always need a person to approve them, and security settings are never changed. Only the owner can change the choice."
    },
    setup: {
      what: "The steps only the AccountaPoint owner can do, grouped by section, with what runs after each one finishes.",
      doHere: "Open a section, read what to do and fill in the details for the step. Press Save. Marketing has the steps that switch outreach, search pages and listings on.",
      bots: "A step ticks itself when its check passes. After a step finishes, the marketing and delivery systems take that part over within the limits you set.",
      person: "Only an operator sees this room. Nobody ticks a step by hand, and these steps never commit you to a purchase or a payment."
    },
    formationdesk: {
      what: "The companies AccountaPoint has started for clients, with where each one has got to, and a form to start another.",
      doHere: "Fill in the company name and the director's details and press Stage draft. The list shows each draft and the step it is waiting at.",
      bots: "The formation system checks the details and prepares the filing. It stops at a draft: nothing is filed at Companies House and nothing is charged by this room.",
      person: "Only an operator sees this room. A person ticks the price and then the filing before anything goes to Companies House, and the form stays shut until the offer is approved."
    },
    briefing: {
      what: "A short count of where things stand: deal rooms, leads and approvals waiting.",
      doHere: "Read the numbers and the time each was read. Open the room behind a number if it needs you.",
      bots: "The counts are worked out from live records when you open the room. The last 24 hours are shown too.",
      person: "You decide what to do about a number. Nothing is sent to anyone from here."
    },
    alerts: {
      what: "What changed across your client book, ranked by urgency, each with its source and date.",
      doHere: "Work down the list. Open the client's briefing from an alert. Mark an alert as dealt with when you have done it.",
      bots: "The bots watch your client book and rank the changes. The unread count shows on the menu button.",
      person: "A person decides what to do and marks it dealt with. Alerts are not sent by email or text, so you need to look."
    },
    clients: {
      what: "Your client list.",
      doHere: "Add a company by its company number, or paste or upload a list. A company number is 8 characters, for example 12345678 or SC123456. Remove a client if they leave you.",
      bots: "The bots check each number and bring in Companies House dates for your clients, so deadlines appear the same day.",
      person: "A person has to add the clients. We cannot guess which companies are yours."
    },
    board: {
      what: "Your clients' accounts and confirmation statement deadlines, grouped by how urgent they are.",
      doHere: "Start with the overdue column, then the next 14 days. Use Draft a chase to get wording you can copy.",
      bots: "The bots sort the deadlines into columns using today's date.",
      person: "A person sends the chase. The portal shows the wording but sends nothing."
    },
    deadlines: {
      what: "A plain table of accounts and confirmation statement dates for the companies you have added.",
      doHere: "Check the dates. Use it when you want a table rather than the columns on Clients and compliance.",
      bots: "The dates come from the Companies House record.",
      person: "Corporation Tax payment dates are not shown until the accounting period end is held. A person must check those. Nothing is filed from this screen."
    },
    approvals: {
      what: "Items waiting for a decision.",
      doHere: "Read each item, its category and how urgent it is.",
      bots: "The bots raise the items and put them in the queue.",
      person: "A person decides. Decisions are made outside the portal, and nothing is sent from this screen."
    },
    tax: {
      what: "Three tools: a corporation tax calculator, a micro-entity check, and key dates.",
      doHere: "Type in the figures. Each answer shows its working.",
      bots: "The figures come from the portal's own calculation engines, never worked out in your browser.",
      person: "A person checks the answer against the client's real accounts before relying on it."
    },
    paycalc: {
      what: "A calculator for one payslip or a small pay run.",
      doHere: "Type in the pay details and read the result. Names never leave your browser, and nothing is stored.",
      bots: "The calculation uses the same payroll rules we use for client pay runs.",
      person: "A person checks the result. This is a calculator, not a pay run that pays anyone."
    },
    payroll: {
      what: "Payroll runs and the payroll clients we have connected.",
      doHere: "Read the runs and their status. Use Request payroll switch if you want us to start moving a client's payroll.",
      bots: "The bots list the runs and count connected clients.",
      person: "A person asks for the switch. Nothing is switched or charged by the request itself.",
      status: "coming", note: "Payroll is in final checking. Nothing is offered to clients until the final check is complete."
    },
    docs: {
      what: "Where you upload the documents and client data we ask for.",
      doHere: "Upload photo ID for each director and proof of business address. Upload client files as CSV, Excel, PDF, JPG or PNG, up to 10 MB each.",
      bots: "Each file moves through Received, Read, Checked, Loaded and Ready. You can watch where it has got to.",
      person: "A person chooses and uploads the files. Files are private to your account.",
      client: { what: "Where you send us the documents we ask for.", doHere: "Upload photo ID for each director and proof of business address, and any other files we ask for. Up to 10 MB each.", bots: "Each file moves through Received, Read, Checked, Loaded and Ready, and you can see where it has got to.", person: "You choose the files and upload them. Files are private to your account." }
    },
    targets: {
      what: "Practices worth buying, how firm each fee figure is, and what to check before approaching.",
      doHere: "Filter the list and read the checks.",
      bots: "The portal shows each practice with how firm its fee figure is.",
      person: "A person decides whether to approach. Check every figure before you rely on it."
    },
    rooms: {
      what: "Read-only summaries of deal rooms, which are the files we keep on firms you might buy.",
      doHere: "Pick a channel and read the rooms.",
      bots: "The bots keep each room complete.",
      person: "Contact details and drafted letters stay behind your approval, so a person must approve before anything goes out."
    },
    pack: {
      what: "The top practice acquisitions, with low, mid and high valuations.",
      doHere: "Read the table. Firms without a checked figure show Not shown.",
      bots: "The valuations are modelled by the bots, not typed in.",
      person: "A person reads the valuations as estimates and decides what to do."
    },
    funding: {
      what: "A written funding route for each firm in the pack.",
      doHere: "Read the steps for a firm.",
      bots: "The bots draft each route.",
      person: "A person reviews it. All figures are estimates, not offers."
    },
    leads: {
      what: "Leads released to you, with sector, signal and grade.",
      doHere: "Read the leads and decide which to follow up.",
      bots: "The bots grade each lead.",
      person: "A person releases leads after quality checks, so some are held back until then."
    },
    market: {
      what: "UK accountancy practices valued and counted by verdict.",
      doHere: "Read the table to see how the market looks.",
      bots: "The valuations are modelled by the bots, and the table counts firms by verdict.",
      person: "A person reads the figures as modelled values, not offers."
    },
    banking: {
      what: "Where each banking line stands.",
      doHere: "Read the status of each line.",
      bots: "Nothing runs here. It is a list kept up to date by our team.",
      person: "Nothing here moves money. We give no date for anything that waits on someone else signing.",
      status: "coming", note: "Lines marked In build or Waiting on a partner agreement are not available yet."
    },
    formations: {
      what: "Where each company formation and partnership line stands.",
      doHere: "Read the status of each line.",
      bots: "Nothing runs here. It is a list kept up to date by our team.",
      person: "A person asks our team if they want to use a line.",
      status: "coming", note: "Lines marked In build or Waiting on a partner agreement are not available yet."
    },
    platforms: {
      what: "The practice's revenue lines.",
      doHere: "Read the lines. Rates are blank until they are agreed with you.",
      bots: "Nothing runs here.",
      person: "A person agrees any rate with us first. Nothing here is a promise of income.",
      status: "coming", note: "Rates are agreed with you before they are shown."
    },
    expenses: {
      what: "Your expense claims.",
      doHere: "Add a claim, or remove one after a confirm step.",
      bots: "The totals are added up for you by the portal's server.",
      person: "A person adds each claim. Nothing is paid out from here."
    },
    valuation: {
      what: "A modelled value for a practice, from its Companies House number.",
      doHere: "Type the number and read the range and its basis.",
      bots: "The range is modelled by the bots from stored data.",
      person: "A person treats it as a range to discuss, not a price."
    },
    industry: {
      what: "How each industry is doing, and how many of your clients sit in it.",
      doHere: "Pick an industry and read the figures. Each shows how many companies sit behind it, its source and its date. Use your browser's print to print one industry.",
      bots: "The bots refresh a monthly snapshot for each industry.",
      person: "A figure with too few companies behind it is withheld, never shown as zero. A person decides what it means for a client."
    },
    importers: {
      what: "Which of your clients import goods, with duty actions worth looking at.",
      doHere: "Read the list and the suggested actions.",
      bots: "The bots pick out your clients who import and suggest actions.",
      person: "A person reviews each one. It shows import activity only and never says duty was over or underpaid."
    },
    agents: {
      what: "Drafts and activity from the practice's bots.",
      doHere: "Read what they drafted and what they ran today.",
      bots: "The bots write drafts and log what they did. The room is empty until they have run, and says so.",
      person: "A person decides whether to use a draft. Nothing is sent from a draft."
    },
    trading: {
      what: "Whether trading places is open, and any purchase requests.",
      doHere: "Read both panels.",
      bots: "Nothing runs here.",
      person: "Nothing is booked, bought or charged from here.",
      status: "coming", note: "Each panel says plainly when it is closed or empty."
    },
    connections: {
      what: "Where you connect your accounting software and your HMRC agent account, and confirm which of your clients we matched. The Connect your workspace card is here too.",
      doHere: "Press Connect on each account you use and sign in with your own login. Skip any you do not use. Then confirm the matched clients. For your email, use the workspace card and follow its steps.",
      bots: "Once connected, the bots read your clients' books. The workspace card lists everything we may do and logs each action.",
      person: "You sign in at the provider yourself. We never see your password. Your email administrator must approve the workspace steps. Only the practice owner can change workspace settings. Microsoft 365 setup is still being prepared.",
      client: { what: "Where you connect your own HMRC, FreeAgent or Xero, so your adviser can work from live figures.", doHere: "Press Connect and sign in at the provider.", bots: "We only read. We cannot change anything.", person: "You sign in yourself. Only appears if your accountant has activated your account." }
    },
    filingapprove: {
      what: "Drafted filings for your clients, with where each has got to.",
      doHere: "Check a draft and press approve. One click approves one draft.",
      bots: "The bots draft the filing and track its progress.",
      person: "A person approves each draft. Approval is tied to that exact filing.",
      status: "coming", note: "Nothing is filed until filing is switched on. Until then an approved draft shows Approved, waiting for filing to be switched on."
    },
    filing: {
      what: "Where you ask our team for a draft confirmation statement, set of accounts or company formation.",
      doHere: "Fill in the form and send it.",
      bots: "The request lands as a draft for our team.",
      person: "Our team approves the draft. Nothing is filed and nothing is charged by sending the form.",
      status: "coming", note: "Nothing is filed yet. Requests become drafts only.",
      client: { what: "Where you ask for a draft filing for your company.", doHere: "Fill in the form and send it.", bots: "Your request becomes a draft.", person: "Our team approves it first. Only appears if your accountant has activated your account." }
    },
    offer: {
      what: "The prices your website shows and the answers the adviser may give.",
      doHere: "Mark each item Confirmed, Option or Hidden, and save one change at a time.",
      bots: "The website and the adviser use exactly what you save. A Confirmed price shows as it is, an Option as from a price to be confirmed, and a Hidden item nowhere.",
      person: "Only the practice owner can save. Other staff can read it."
    },
    sources: {
      what: "The subscriptions and accounts to bring, what each unlocks and where it stands.",
      doHere: "Read the list. Press Connect where it offers one.",
      bots: "The status of each source is read live.",
      person: "A person signs in to each provider. Nothing is typed into this room."
    },
    accounts: {
      what: "Applicants and clients, held or active.",
      doHere: "Activate or suspend an account.",
      bots: "The portal records who did it and when.",
      person: "A person decides. Nothing is sent to the client from here."
    },
    registrations: {
      what: "Your supervision, membership and registration numbers, and the providers your privacy notice names.",
      doHere: "Fill in what applies and save the whole form. It is optional and you can come back at any time.",
      bots: "Company facts such as your number, registered office and directors come from Companies House, so you are not asked for them.",
      person: "Our team checks what you enter against the public register before it is shown to clients or on the website."
    },
    regreview: {
      what: "The checks on each practice's declared registrations.",
      doHere: "Compare each registration with the public register and record the check.",
      bots: "The bots show what each practice declared.",
      person: "A person records the check before anything is shown to anyone."
    },
    terms: {
      what: "The agreements for your practice.",
      doHere: "Read each one and press Read and accept.",
      bots: "The portal keeps a record of who accepted which version, and when. If a document changes, it asks again.",
      person: "Only the practice owner can accept the data processing agreement, because it is the owner's legal commitment. Other staff can read it.",
      client: { what: "The terms for your engagement.", doHere: "Read them and press accept.", bots: "We record which version you accepted, and when.", person: "You accept. If the terms change, you are asked again." }
    },
    account: {
      what: "Who you are signed in as, your two-step sign-in and your password.",
      doHere: "Set up two-step sign-in, or ask for an emailed link to reset your password.",
      bots: "The portal emails the reset link.",
      person: "You must set up two-step sign-in yourself on your phone. It is needed before you connect a source. Staff logins are added by our team."
    },
    kyc: {
      what: "Identity, address, business and screening checks for each applicant and client.",
      doHere: "Review the files, run a check again if needed, and record your decision with a note.",
      bots: "The bots run the business check and the screening, and show the source behind each result.",
      person: "A person decides on ID and address, and clears any screening match, because those are judgements. Your email is recorded with each decision."
    },
    recovery: {
      what: "Checks for money your clients may be owed or may owe, such as corporation tax, capital allowances, VAT and import duty, plus R&D and grants.",
      doHere: "Open the book to see counts by type. Open one client to see each finding, its working and what is needed to confirm it.",
      bots: "The bots look through the filed accounts we hold and work out indicative findings.",
      person: "A person confirms every finding. Every amount is indicative. Nothing is a claim, and nothing is sent to HMRC, a funder or the client from here."
    },
    newclients: {
      what: "Each new client's onboarding checklist, from the first day to the welcome summary.",
      doHere: "Work the clients who are stuck first. Tick manual steps and save the handover sheet.",
      bots: "The bots tick steps they can see have happened.",
      person: "A person ticks the manual steps and makes any introduction."
    }
  };

  // Which room for what: the overlaps people ask about. room is a room id; the title is read from ROOMS, never typed twice.
  var WHICH = [
    { need: "See every client's deadlines grouped by urgency, and get chase wording", room: 'board', note: "Clients and compliance. This is the working view." },
    { need: "See the same deadlines as one plain table", room: 'deadlines', note: "Filing deadlines. Same dates, no columns." },
    { need: "Add, import or remove clients", room: 'clients', note: "Clients. It is the only room that changes your client list." },
    { need: "Ask for a draft filing", room: 'filing', note: "Filing drafts. You ask, our team drafts." },
    { need: "Approve a draft we have prepared", room: 'filingapprove', note: "Filing approvals. You approve, nothing is filed until filing is on." },
    { need: "Connect accounting software and HMRC", room: 'connections', note: "Connections. Connect, test and disconnect happen here." },
    { need: "Connect your email workspace", room: 'connections', note: "The Connect your workspace card in Connections." },
    { need: "See what each account unlocks before you connect it", room: 'sources', note: "Connect your sources. It lists only. You connect in Connections." }
  ];

  var STEPS = [
    "Accept your terms.",
    "Choose what your bots do, if that room is there.",
    "Connect your accounting software and HMRC.",
    "Connect your email workspace.",
    "Add or import your clients.",
    "Add your staff.",
    "Check today's deadlines."
  ];

  function plain(x) { return JSON.parse(JSON.stringify(x)); }
  function byId(rooms) { var o = {}; (rooms || []).forEach(function (r) { o[r.id] = r; }); return o; }

  // The rooms this login can open, in registry order, using the same rule as the navigation (RoomsRegistry.visibleTabs).
  // role: 'practice' | 'client' | other; ent: the /api/me entitlement. Rooms that are in the registry but not shown to this login are never returned.
  // opts.rooms / opts.groups let a test or a caller pass its own lists; the browser passes nothing and gets the live registry.
  function visibleRooms(role, ent, opts) {
    opts = opts || {};
    var rooms = opts.rooms || Registry.ROOMS, vis = opts.visibleTabs || Registry.visibleTabs;
    var tabs = rooms.map(function (r) { return [r.tab, r.title]; });
    var allowed = vis(tabs, role, ent).map(function (t) { return t[0]; });
    return rooms.filter(function (r) { return allowed.indexOf(r.tab) !== -1; });
  }

  // One entry for display: the room's own title and group from the registry, plus the guide wording (the client version for a client login).
  function entryFor(room, role, groupTitle) {
    var g = GUIDE[room.id]; if (!g) return null;
    var c = role === 'client' && g.client ? g.client : g;
    return { id: room.id, tab: room.tab, title: room.title, group: room.group, groupTitle: groupTitle || '', what: c.what, doHere: c.doHere, bots: c.bots, person: c.person, status: g.status || 'live', note: g.note || '' };
  }

  // Entries the login can see, grouped like the portal. A room with no guide wording is returned in `missing` (the test fails on it; the screen never hides it silently).
  // The autonomy room is shown only when it is in the registry: this branch works whether or not that room has landed.
  function guideFor(role, ent, opts) {
    opts = opts || {};
    var groups = opts.groups || Registry.GROUPS, vis = visibleRooms(role, ent, opts), missing = [];
    var out = groups.map(function (g) {
      var entries = [];
      vis.filter(function (r) { return r.group === g.id; }).forEach(function (r) { var e = entryFor(r, role, g.title); if (e) entries.push(e); else missing.push(r.id); });
      return { id: g.id, title: g.title, entries: entries };
    }).filter(function (g) { return g.entries.length > 0; });
    return { groups: out, missing: missing };
  }

  // Search: every word typed must appear somewhere in the entry (title, group, or wording). Empty search keeps everything.
  function filterGuide(groups, text) {
    var words = String(text == null ? '' : text).toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return groups;
    return groups.map(function (g) {
      return { id: g.id, title: g.title, entries: g.entries.filter(function (e) {
        var hay = [e.title, e.groupTitle, e.what, e.doHere, e.bots, e.person, e.note, e.status === 'coming' ? 'coming' : ''].join(' ').toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      }) };
    }).filter(function (g) { return g.entries.length > 0; });
  }

  // The overlap table, limited to rooms this login can open.
  function whichFor(role, ent, opts) {
    var vis = byId(visibleRooms(role, ent, opts));
    return WHICH.filter(function (w) { return vis[w.room]; }).map(function (w) { return { need: w.need, room: w.room, title: vis[w.room].title, tab: vis[w.room].tab, note: w.note }; });
  }

  return { GUIDE: GUIDE, WHICH: WHICH, STEPS: STEPS, visibleRooms: visibleRooms, guideFor: guideFor, filterGuide: filterGuide, whichFor: whichFor, entryFor: entryFor, plain: plain };
});
