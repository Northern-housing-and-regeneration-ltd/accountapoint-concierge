// Accountapoint onboarding: the rules of the form, with no page code in it, so the browser and the tests run the same lines.
// Four ways in: an existing limited company, a new company we form, a sole trader, and a sole trader who wants to become a company
// (which follows the new company path). Everything the form asks, checks, uploads and reviews depends on that first choice.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.APFlow = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // UK VAT registration threshold: taxable turnover over any rolling 12 months. Source: https://www.gov.uk/vat-registration/when-to-register
  // (GOV.UK read 19 Nov 2026; it gave no change date). Change it here and the page copy follows.
  const VAT_THRESHOLD_GBP = 90000;
  const VAT_SOURCE = 'https://www.gov.uk/vat-registration/when-to-register';
  const money = (n) => '£' + Number(n).toLocaleString('en-GB');

  const KINDS = [
    ['existing', 'I already have a limited company', 'Tell us the company number and we look it up.'],
    ['new', 'I need a new company', 'We form it and give it a registered office address.'],
    ['sole', 'I am a sole trader', 'Not a company. You trade as yourself.'],
    ['sole_to_ltd', 'I am a sole trader and want to become a limited company', 'We form the company for you.']
  ];
  const KIND_KEYS = KINDS.map((k) => k[0]);
  const pathOf = (kind) => (kind === 'existing' ? 'existing' : kind === 'new' || kind === 'sole_to_ltd' ? 'new' : kind === 'sole' ? 'sole' : null);
  const ENTITY = { existing: 'existing_company', new: 'new_company', sole: 'sole_trader' };

  const SERVICES = [['formation', 'New UK company', 'Formed and registered for you'], ['payroll', 'Payroll', 'Wage slips, RTI and pensions'], ['expenses', 'Expenses', 'Receipts, approvals, mileage'], ['accounts', 'Bookkeeping & VAT', 'Monthly, Making Tax Digital'], ['cosec', 'Company secretarial', 'Registers and filings'], ['banking', 'Business banking', 'Introductions'], ['intl', 'International', 'Staff or companies abroad'], ['digital', 'Website, email & phone', 'On the same invoice']];
  // A sole trader is not a company: no formation, no company secretarial. A company we are forming always includes formation.
  function servicesFor(kind) {
    const p = pathOf(kind);
    if (p === 'sole') return SERVICES.filter((s) => s[0] !== 'formation' && s[0] !== 'cosec');
    if (p === 'existing') return SERVICES.filter((s) => s[0] !== 'formation');
    return SERVICES;
  }
  const cleanServices = (kind, list) => {
    const ok = servicesFor(kind).map((s) => s[0]);
    const out = (Array.isArray(list) ? list : []).filter((k) => ok.includes(k));
    if (pathOf(kind) === 'new' && !out.includes('formation')) out.unshift('formation');
    return out;
  };

  const STEP = { business: 'Your business', you: 'About you', services: 'People & services', people: 'Directors & owners', docs: 'Documents', review: 'Review & sign' };
  function stepsFor(kind) {
    const p = pathOf(kind);
    if (p === 'sole') return [['business', 'Your business'], ['you', 'About you and services'], ['docs', 'Documents'], ['review', 'Review & sign']];
    if (p === 'new') return [['business', 'Your new company'], ['you', 'About you'], ['services', 'People & services'], ['people', 'Directors & shareholders'], ['docs', 'Documents'], ['review', 'Review & sign']];
    return Object.keys(STEP).map((k) => [k, k === 'business' && p === 'existing' ? 'Your company' : k === 'people' ? 'Directors & owners' : STEP[k]]);
  }

  const s = (x) => String(x == null ? '' : x).trim();
  const isDirector = (p) => /^director( and shareholder)?$/i.test(String(p && p.role || '').trim()); // the exact roles the page offers: free text such as 'not a director' is not a role
  const isShareholder = (p) => /^(shareholder|director and shareholder)$/i.test(String(p && p.role || '').trim());
  const personName = (p, i) => (p && p.name) || 'Person ' + (i + 1);
  // What counts as a number the person typed: finite, not negative.
  const MAX_PEOPLE = 20; // the server keeps no more than this
  const pct = (x) => { const t = String(x == null ? '' : x).trim(); return /^[0-9]+(\.[0-9]+)?$/.test(t) && t.length <= 8 ? Number(t) : NaN; }; // the same whole-string rule as the server: digits, one optional decimal point, at most 8 characters
  const ownTotal = (people) => (people || []).reduce((a, p) => { const n = pct(p && p.own); return a + (Number.isFinite(n) && n > 0 ? n : 0); }, 0);
  const near = (a, b) => Math.abs(a - b) < 0.0001;

  // Where Companies House already shows a registered office we do not ask for one, or for proof of it.
  const officeKnown = (D) => !!(D.biz && D.biz.ch && D.biz.ch.found && D.biz.ch.address && D.biz.ch.for === s(D.biz.number).toUpperCase());
  // A company that does not exist yet cannot be VAT registered, so that option is not offered when we form it.
  const vatOptions = (kind) => (pathOf(kind) === 'new' ? ['handle', 'later'] : ['handle', 'later', 'registered']);

  function docsFor(D) {
    const p = pathOf(D.kind), people = D.people || [], out = [];
    if (p === 'sole') {
      out.push({ key: 'id', kind: 'id', title: 'Photo ID', hint: 'Passport or driving licence. A photo from your phone is fine.', req: true });
      out.push({ key: 'addr', kind: 'address', title: 'Proof of your address', hint: 'A utility bill or bank statement from the last 3 months, showing the address you gave us.', req: true });
      return out;
    }
    // Identity documents: every director, and anyone who owns more than 25% or has control (the same people the page says are identity checked).
    const dirs = people.map((x, i) => [x, i]).filter(([x]) => isDirector(x) || /control/i.test(String(x.role || '')) || pct(x.own) > 25);
    (dirs.length ? dirs : people.map((x, i) => [x, i]).slice(0, 1)).forEach(([x, i]) => {
      out.push({ key: 'id-' + i, kind: 'id', title: 'Photo ID: ' + personName(x, i), hint: 'Passport or driving licence. A photo from your phone is fine.', req: true });
      if (p === 'new') out.push({ key: 'addr-' + i, kind: 'address', title: 'Proof of home address: ' + personName(x, i), hint: 'A utility bill or bank statement from the last 3 months, showing the home address you gave us.', req: true });
    });
    if (p === 'existing') {
      if (!officeKnown(D)) out.push({ key: 'office', kind: 'address', title: 'Proof of registered office', hint: 'A letter from Companies House or a recent bill sent to the company at its registered office.', req: true });
      out.push({ key: 'payroll', kind: 'other', title: 'Latest payroll report', hint: 'Optional. Helps us move your payroll history across.', req: false });
      out.push({ key: 'accounts', kind: 'accounts', title: 'Last year-end accounts', hint: 'Optional. Or we can fetch them from Companies House.', req: false });
    }
    return out;
  }

  const UK_POSTCODE = /^(?:GIR ?0AA|[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2})$/i;
  const UK_MOBILE = (x) => { const n = String(x || '').replace(/[\s()-]/g, ''); return /^(?:\+44|0)7\d{9}$/.test(n) || /^\+[1-9]\d{7,14}$/.test(n); };
  const EMAIL = /^\S+@\S+\.\S+$/;
  const CO_NUMBER = /^([0-9]{8}|[A-Z]{2}[0-9]{6})$/i;
  const vatNumberOk = (x) => /^(GB)?[0-9]{9}([0-9]{3})?$/.test(String(x || '').replace(/\s+/g, '').toUpperCase());
  const utrOk = (x) => /^[0-9]{10}$/.test(String(x || '').replace(/\s+/g, ''));

  // validate(key, D): {ok, errors: {fieldId: message}, first: id to focus}. Pure; the page shows the messages.
  function validate(key, D) {
    const e = {}, add = (id, m) => { if (!(id in e)) e[id] = m; };
    const b = D.biz || {}, y = D.you || {}, p = pathOf(D.kind), people = D.people || [];
    if (key === 'business') {
      if (!p) add('kind', 'Choose what you are setting up.');
      else {
        if (p === 'existing') {
          if (!s(b.name)) add('bizName', 'Enter the company name.');
          if (!CO_NUMBER.test(s(b.number))) add('bizNo', 'Enter an 8-character company number, such as 12345678 or SC123456.');
          if (!officeKnown(D)) {
            if (!s(b.addr1)) add('addr1', 'Enter the first line of the registered office address.');
            if (!s(b.city)) add('city', 'Enter the town or city.');
            if (!UK_POSTCODE.test(s(b.postcode))) add('postcode', 'Enter a UK postcode, such as M1 1AE.');
          }
        }
        if (p === 'new') {
          if (!s((b.preferredNames || [])[0])) add('pname0', 'Enter the company name you would like.');
        }
        if (p === 'sole') {
          if (!s(b.name)) add('bizName', 'Enter the name you trade under. Your own name is fine.');
          if (!s(b.addr1)) add('addr1', 'Enter the first line of your address.');
          if (!s(b.city)) add('city', 'Enter the town or city.');
          if (!UK_POSTCODE.test(s(b.postcode))) add('postcode', 'Enter a UK postcode, such as M1 1AE.');
          if (b.hmrc !== 'yes' && b.hmrc !== 'no') add('hmrc', 'Tell us whether you are registered as self-employed with HMRC.');
          if (b.hmrc === 'yes' && !utrOk(b.utr)) add('utr', 'Enter your 10-digit Unique Taxpayer Reference (UTR).');
          if (b.hmrc === 'no' && b.hmrcPlan !== 'us' && b.hmrcPlan !== 'self') add('hmrcPlan', 'Choose whether we register you with HMRC or you will register yourself.');
        }
        if (!s(b.industry)) add('industry', 'Choose the closest industry.');
        if (!vatOptions(D.kind).includes(b.vatIntent)) add('vatIntent', 'Choose one of the VAT options.');
        if (b.vatIntent === 'registered' && !vatNumberOk(b.vatNumber)) add('vatNumber', 'Enter your VAT number: 9 digits, with or without GB in front.');
      }
    }
    if (key === 'you') {
      if (!s(y.first)) add('first', 'Enter your first name.');
      if (!s(y.last)) add('last', 'Enter your last name.');
      if (p !== 'sole' && !s(y.role)) add('role', 'Enter your role.');
      if (!UK_MOBILE(y.phone)) add('phone', 'Enter a mobile number: UK such as 07700 900123, or international starting with + and the country code, such as +353 85 123 4567.');
      if (!EMAIL.test(s(y.email))) add('email', 'Enter an email address, such as name@company.co.uk.');
    }
    if ((key === 'services' && p !== 'sole') || (key === 'you' && p === 'sole')) {
      if (!cleanServices(D.kind, (D.team || {}).services).length) add('svc', 'Choose at least one service.');
    }
    if (key === 'people') {
      people.forEach((x, i) => {
        if (!s(x.name)) add('pn' + i, 'Enter the full name.');
        if (p === 'new') {
          if (!s(x.addr1)) add('pa' + i, 'Enter the first line of the home address.');
          if (!s(x.city)) add('pc' + i, 'Enter the town or city.');
          if (!UK_POSTCODE.test(s(x.postcode))) add('pp' + i, 'Enter a UK postcode, such as M1 1AE.');
          if (!x.svcSame) {
            if (!s(x.sAddr1)) add('psa' + i, 'Enter the first line of the address for post.');
            if (!UK_POSTCODE.test(s(x.sPostcode))) add('psp' + i, 'Enter a UK postcode, such as M1 1AE.');
          }
        }
        const raw = s(x.own), n = pct(raw);
        if (raw && !Number.isFinite(n)) add('po' + i, 'Enter a number, such as 50.');
        else if (Number.isFinite(n) && (n < 0 || n > 100)) add('po' + i, 'Enter a percentage from 0 to 100.');
        else if (p === 'new' && isShareholder(x) && !(n > 0)) add('po' + i, 'Enter what this person will own, from 0.01 to 100.');
      });
      const total = p === 'new' ? ownTotal(people.filter(isShareholder)) : ownTotal(people); // a company we form: only shareholders own shares
      if (p === 'new') {
        if (!people.some(isDirector)) add('people', 'A company needs at least one director. Set one person’s role to Director.');
        else if (!people.some(isShareholder)) add('people', 'A company needs at least one shareholder. Set one person’s role to Shareholder or Director and shareholder.');
        else if (!near(total, 100)) add('people', 'Shareholdings must add up to exactly 100%. They add up to ' + Math.round(total * 100) / 100 + '%.');
      } else if (total > 100 + 1e-9) add('people', 'Ownership adds up to more than 100%. Check the percentages.');
      if (!people.length) add('people', 'Add at least one person.');
      if (people.length > MAX_PEOPLE) add('people', 'You can list up to ' + MAX_PEOPLE + ' people. Remove the extra rows.');
    }
    if (key === 'docs') {
      const miss = docsFor(D).filter((d) => d.req && !((D.docs || {})[d.key] || []).length);
      if (miss.length) add('docs', 'Still needed: ' + miss.map((d) => d.title).join('; ') + '. You can add the optional files later.');
    }
    if (key === 'review') {
      const a = D.agree || {};
      if (!a.terms || !a.checks) add('agree', 'Tick both required boxes to continue.');
      if (s(a.sig).length < 4 || !s(a.sig).includes(' ')) add('sig', 'Type your first and last name to sign.');
    }
    return { ok: !Object.keys(e).length, errors: e, first: Object.keys(e)[0] || null };
  }

  const cap = (x, n) => s(x).slice(0, n);
  // What is sent. Only what the chosen path asks: values typed on another path and then left behind never reach the server.
  function payload(D) {
    const p = pathOf(D.kind), b = D.biz || {}, y = D.you || {}, t = D.team || {}, a = D.agree || {};
    const biz = { industry: cap(b.industry, 80), website: cap(b.website, 200), vatIntent: vatOptions(D.kind).includes(b.vatIntent) ? b.vatIntent : '' };
    if (biz.vatIntent === 'registered') biz.vatNumber = cap(s(b.vatNumber).replace(/\s+/g, ''), 20).toUpperCase();
    let people = [];
    if (p === 'existing') {
      Object.assign(biz, { name: cap(b.name, 160), number: cap(b.number, 10).toUpperCase(), notFormed: false });
      if (officeKnown(D)) Object.assign(biz, { office: cap(b.ch.address, 300), officeFrom: 'companies_house' });
      else Object.assign(biz, { addr1: cap(b.addr1, 120), addr2: cap(b.addr2, 120), city: cap(b.city, 80), postcode: cap(b.postcode, 10).toUpperCase(), officeFrom: 'applicant' });
    } else if (p === 'new') {
      const names = (b.preferredNames || []).map((x) => cap(x, 160)).filter(Boolean).slice(0, 3);
      Object.assign(biz, { name: names[0] || '', preferredNames: names, notFormed: true, registeredOfficeBy: 'accountapoint' });
    } else if (p === 'sole') {
      Object.assign(biz, { name: cap(b.name, 160), notFormed: false, addr1: cap(b.addr1, 120), addr2: cap(b.addr2, 120), city: cap(b.city, 80), postcode: cap(b.postcode, 10).toUpperCase(), hmrc: b.hmrc === 'yes' ? 'yes' : 'no' });
      if (b.hmrc === 'yes') biz.utr = cap(s(b.utr).replace(/\s+/g, ''), 12); // spaces come out before the length cap, as in utrOk
      else { biz.hmrcPlan = b.hmrcPlan === 'us' || b.hmrcPlan === 'self' ? b.hmrcPlan : ''; biz.registerWithHmrc = b.hmrcPlan === 'us'; }
    }
    if (p === 'sole') people = [{ name: (cap(y.first, 80) + ' ' + cap(y.last, 80)).trim(), role: 'Sole trader', own: '100', dob: cap(y.dob, 10), nationality: cap(y.nationality, 40) }]; // the sole trader is the one person ID and address checks attach to
    if (p !== 'sole') {
      people = (D.people || []).slice(0, 20).map((x) => {
        const o = { name: cap(x.name, 120), role: cap(x.role, 60), own: cap(x.own, 8), dob: cap(x.dob, 10), nationality: cap(x.nationality, 40) };
        if (p === 'new') Object.assign(o, { addr1: cap(x.addr1, 120), addr2: cap(x.addr2, 120), city: cap(x.city, 80), postcode: cap(x.postcode, 10).toUpperCase(), svcSame: !!x.svcSame }, x.svcSame ? {} : { sAddr1: cap(x.sAddr1, 120), sCity: cap(x.sCity, 80), sPostcode: cap(x.sPostcode, 10).toUpperCase() });
        if (p === 'new' && !isShareholder(x)) o.own = ''; // only shareholders own shares: a number typed against a director who is not one is not submitted
        return o;
      });
    }
    return {
      kind: KIND_KEYS.includes(D.kind) ? D.kind : '', entityType: ENTITY[p] || '', becomingLimited: D.kind === 'sole_to_ltd',
      biz, you: { first: cap(y.first, 80), last: cap(y.last, 80), role: p === 'sole' ? 'Sole trader' : cap(y.role, 80), phone: cap(s(y.phone).replace(/[\s()-]/g, ''), 20), email: cap(y.email, 254) },
      team: { staff: cap(t.staff, 8), freq: t.freq, abroad: t.abroad, services: cleanServices(D.kind, t.services) }, people,
      agree: { terms: !!a.terms, checks: !!a.checks, marketing: !!a.marketing, sig: cap(a.sig, 120) }
    };
  }

  const VAT_LABEL = { handle: 'We register you and run it', later: 'Not yet: we tell you when you need to', registered: 'Already registered' };
  function reviewRows(D) {
    const p = pathOf(D.kind), b = D.biz || {}, y = D.you || {}, t = D.team || {}, people = D.people || [], si = stepsFor(D.kind).map((x) => x[0]);
    const at = (k) => Math.max(0, si.indexOf(k));
    const svc = cleanServices(D.kind, t.services).map((k) => (SERVICES.find((x) => x[0] === k) || [])[1]).filter(Boolean).join(', ') || 'None chosen';
    const join = (...a) => a.filter(Boolean).join(', ');
    const rows = [['Setting up', (KINDS.find((k) => k[0] === D.kind) || [])[1] || '', at('business')]];
    if (p === 'existing') {
      rows.push(['Company', b.name + ' · ' + s(b.number).toUpperCase(), at('business')]);
      const office = officeKnown(D) ? b.ch.address + ' (from Companies House)' : join(b.addr1, b.city, s(b.postcode).toUpperCase());
      if (office) rows.push(['Registered office', office, at('business')]);
    }
    if (p === 'new') {
      rows.push(['Company names, in order', (b.preferredNames || []).map(s).filter(Boolean).join(' / '), at('business')]);
      rows.push(['Registered office', 'We give the company one when we form it', at('business')]);
    }
    if (p === 'sole') {
      rows.push(['Trading name', b.name, at('business')]);
      rows.push(['Address', join(b.addr1, b.city, s(b.postcode).toUpperCase()), at('business')]);
      rows.push(['HMRC self-employed', b.hmrc === 'yes' ? 'Registered, UTR ' + s(b.utr) : b.hmrcPlan === 'us' ? 'Not yet: we register you' : 'Not yet: you will register yourself', at('business')]);
    }
    rows.push(['VAT', (VAT_LABEL[b.vatIntent] || '') + (b.vatIntent === 'registered' && b.vatNumber ? ' · ' + s(b.vatNumber).toUpperCase() : ''), at('business')]);
    rows.push(['Account owner', y.first + ' ' + y.last + (p === 'sole' ? '' : ' · ' + y.role), at('you')], ['Email', y.email, at('you')]);
    rows.push(['People on payroll', t.staff || 'None yet', p === 'sole' ? at('you') : at('services')], ['Services', svc, p === 'sole' ? at('you') : at('services')]);
    if (p !== 'sole') rows.push([p === 'new' ? 'Directors & shareholders' : 'Directors & owners', people.map((x) => x.name + (x.own ? ' (' + s(x.own) + '%)' : '')).join(', '), at('people')]);
    const up = docsFor(D).filter((d) => ((D.docs || {})[d.key] || []).length).length;
    rows.push(['Documents', up + ' uploaded', at('docs')]);
    return rows.filter((r) => r[1] !== '' && r[1] != null);
  }

  // Wording for the last screens, so "(to be formed)" and an empty address row never appear.
  function afterCopy(kind, name) {
    const p = pathOf(kind);
    if (p === 'sole') return { check: 'We will check your photo ID and address', third: 'Identity checks', thirdSub: 'We tell you by email when they are complete' };
    if (p === 'new') return { check: 'We will check the people you listed and your company name, then form ' + name, third: 'Name check and identity checks', thirdSub: 'We tell you by email when the company is formed' };
    return { check: 'We will check ' + name + ' and the people you listed', third: 'Company and identity checks', thirdSub: 'We tell you by email when they are complete' };
  }

  // A Companies House answer is used only while everything it depended on is unchanged: it is still the latest lookup, still the existing-company path, still the number
  // that was asked about, the applicant is still on the business step and has not reached the login screen. Otherwise a late answer would redraw a later screen.
  const lookupAnswerUsable = (c) => !!c && c.seq === c.current && pathOf(c.kind) === 'existing' && c.number === c.answeredFor && c.stepKey === 'business' && !c.loginPhase;

  // The business name that goes into the signing text, the confirmation and the lead: taken from the selected path, exactly as payload() does. A new company is its first preferred
  // name; switching from an existing company must not leave that company's name behind (D.biz.name survives a path switch).
  const businessName = (D) => {
    const b = D.biz || {}, first = (b.preferredNames || []).map((x) => String(x == null ? '' : x).trim()).find(Boolean) || '';
    return pathOf(D.kind) === 'new' ? first : String(b.name == null ? '' : b.name).trim();
  };

  // The sign-up record kept in the site-capture inbox when the login could not be created (no password, no files, no date of birth, nationality or home address).
  // Always complete JSON: optional parts are dropped and named in `trimmed` instead of cutting the text mid-record, and a sole trader's person is kept.
  const fallbackMessage = (pl, cap) => {
    const max = cap || 3900, head = 'Sign-up application (login not created)\n';
    const slimPeople = (pl.people || []).map((x) => ({ name: x.name, role: x.role, own: x.own }));
    const obj = Object.assign({}, pl, { people: slimPeople });
    if (obj.entityType === 'sole_trader' && obj.biz) { obj.biz = Object.assign({}, obj.biz); ['addr1', 'addr2', 'city', 'postcode', 'utr'].forEach((k) => { delete obj.biz[k]; }); }
    const trimmed = [];
    for (const k of ['agree', 'team', 'preferredNames', 'office']) {
      if ((head + JSON.stringify(obj)).length <= max) break;
      if (k in obj) { delete obj[k]; trimmed.push(k); obj.trimmed = trimmed.slice(); } // the marker counts toward the size, so it is set before the next check
    }
    if ((head + JSON.stringify(obj)).length > max) {
      let keep = slimPeople.slice(0, 20), out;
      for (;;) {
        const min = { entityType: obj.entityType, kind: obj.kind, biz: { name: obj.biz && obj.biz.name }, you: obj.you, people: keep, trimmed: trimmed.concat('rest', keep.length < slimPeople.length ? 'people' : []) };
        out = head + JSON.stringify(min);
        if (out.length <= max || !keep.length) return out;
        keep = keep.slice(0, -1); // drop the last person until the whole message fits: always whole JSON, never cut
      }
    }
    return head + JSON.stringify(obj);
  };

  return { fallbackMessage, businessName, lookupAnswerUsable, VAT_THRESHOLD_GBP, VAT_SOURCE, VAT_THRESHOLD_TEXT: money(VAT_THRESHOLD_GBP), KINDS, KIND_KEYS, pathOf, ENTITY, SERVICES, servicesFor, cleanServices, stepsFor, docsFor, validate, payload, reviewRows, afterCopy, officeKnown, vatOptions, MAX_PEOPLE, ownTotal, isDirector, isShareholder, vatNumberOk, utrOk };
});
