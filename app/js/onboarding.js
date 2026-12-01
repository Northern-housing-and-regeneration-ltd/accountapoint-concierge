// Accountapoint onboarding. External file so the page runs under a CSP with no 'unsafe-inline' script.
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
  const KEY = 'ap-onboarding-draft';
  const F = window.APFlow; // the rules of the form live in /js/onboarding-flow.js so the tests run the same lines
  const SERVICES = F.SERVICES;
  const ICON_UP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>';
  // People rules. The same rules run again on the server (api/src/lib/kyc.js cleanPeople); api/tests/ap-kyc-dob.test.js fails if the two drift.
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const needsDob = (p) => /control/i.test(String(p.role || '')) || Number(p.own) > 25;
  const dobError = (p) => {
    const d = String(p.dob || '').trim(); if (!d) return needsDob(p) ? 'Enter a date of birth for anyone who owns or controls more than 25%.' : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d)) || new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) !== d) return 'Enter a real date of birth.';
    const t = todayIso(), y = +t.slice(0, 4), age = y - +d.slice(0, 4) - (d.slice(5) > t.slice(5) ? 1 : 0);
    return d > t || age < 16 || age > 110 ? 'Enter a real date of birth (a director must be at least 16).' : '';
  };
  const ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12l5 5 9-10"/></svg>';

  const params = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
  const blankPerson = () => ({ name: '', role: 'Director', own: '', dob: '', nationality: '', addr1: '', addr2: '', city: '', postcode: '', svcSame: true, sAddr1: '', sCity: '', sPostcode: '' });
  const blank = { step: 0, kind: '', biz: { name: '', number: '', preferredNames: ['', '', ''], addr1: '', addr2: '', city: '', postcode: '', vatIntent: '', vatNumber: '', hmrc: '', utr: '', hmrcPlan: '', ch: null, industry: '', website: '' }, you: { first: '', last: '', role: '', email: '', phone: '', dob: '', nationality: '' }, team: { staff: '', freq: 'monthly', abroad: 'no', services: [] }, people: [blankPerson()], docs: {}, agree: { terms: false, checks: false, marketing: false, sig: '' } };
  let D = Object.assign(JSON.parse(JSON.stringify(blank)), store.get(KEY) || {});
  D.biz = Object.assign(JSON.parse(JSON.stringify(blank.biz)), D.biz);
  D.people = (D.people && D.people.length ? D.people : [blankPerson()]).map((p) => Object.assign(blankPerson(), p));
  if (!F.KIND_KEYS.includes(D.kind)) { D.kind = D.biz.notFormed ? 'new' : (D.biz.number || D.biz.name) ? 'existing' : ''; D.step = 0; } // a draft saved before the first question existed: keep what was typed, but start again at the business step so the new required answers are collected
  D.docs = {}; // chosen files cannot be restored from a saved draft, so documents are always chosen again in this visit
  const steps = () => F.stepsFor(D.kind), key = () => (steps()[D.step] || steps()[0])[0];
  D.step = Math.min(D.step || 0, Math.max(0, steps().findIndex((x) => x[0] === 'docs'))); // a reload past the documents step goes back to it, so required files cannot be skipped
  try { localStorage.removeItem(KEY); } catch (e) {} // drafts used to live in localStorage; they now stay only for this browser tab (sessionStorage)
  // Prefill only. No invite banner: ?adviser= / ?ref= used to print any text as an invitation, which anyone could spoof, and nothing here can check a practice.
  const invite = { company: params.get('company'), name: params.get('name'), email: params.get('email') };
  if (invite.company && !D.biz.name) D.biz.name = invite.company;
  if (invite.email && !D.you.email) D.you.email = invite.email;
  if (invite.name && !D.you.first) { const p = invite.name.split(' '); D.you.first = p[0]; D.you.last = p.slice(1).join(' '); }
  (function fromQuote() {
    const svc = params.get('services'); if (svc && !D.team.services.length) D.team.services = svc.split(',').filter((k) => SERVICES.some((s) => s[0] === k));
    const sf = params.get('staff'); if (sf && !D.team.staff && sf !== '0') D.team.staff = sf;
    const fr = params.get('freq'); if (fr && ['weekly', 'fortnightly', 'monthly'].includes(fr)) D.team.freq = fr;
    if (params.get('new') === '1' && !D.kind) D.kind = 'new';
    const ph = params.get('phone'); if (ph && !D.you.phone) D.you.phone = ph;
  })();
  const save = () => { if (store.set(KEY, D)) $('#saved').hidden = false; };
  const CH_LOOKUP = window.AP_CH_LOOKUP || '/api/ch-lookup'; // our own live Companies House function, same one the site-capture pages use

  function nav() {
    const S = steps();
    $('#stepsNav').innerHTML = S.map(([, s], i) => `<li class="${i < D.step ? 'done' : i === D.step ? 'cur' : ''}"><i>${i < D.step ? '✓' : i + 1}</i>${esc(s)}</li>`).join('');
    $('#kicker').textContent = `Step ${D.step + 1} of ${S.length} · ${S[D.step][1]}`;
    $('#mobStep').textContent = `${D.step + 1} / ${S.length}`;
    $('#barI').style.width = ((D.step + 1) / S.length * 100) + '%';
    $('#back').classList.toggle('invisible', !D.step);
    $('#nextBtn').textContent = D.step === S.length - 1 ? 'Continue to create your login' : 'Continue';
  }
  const fld = (id, label, val, o = {}) => `<div class="${o.full ? 'full' : ''}"><label class="l" for="${id}">${label}${o.req ? ' <em>*</em>' : ''}</label><input class="field" id="${id}" name="${id}" type="${o.type || 'text'}" value="${esc(val)}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.auto ? `autocomplete="${o.auto}"` : ''} ${o.mode ? `inputmode="${o.mode}"` : ''} aria-describedby="${id}-err">${o.hint ? `<p class="hint">${o.hint}</p>` : ''}<p class="err" id="${id}-err"></p></div>`;
  const seg = (name, val, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${val === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const cards = (name, val, opts, cls) => `<div class="opts ${cls || ''}" role="radiogroup" aria-describedby="${name}-err">${opts.map(([v, t, sub]) => `<label class="opt"><input type="radio" name="${name}" value="${v}" ${val === v ? 'checked' : ''}><b>${t}</b><span>${sub}</span></label>`).join('')}</div><p class="err" id="${name}-err"></p>`;
  const INDUSTRIES = ['Construction & trades', 'Engineering & manufacturing', 'Professional services', 'Technology & software', 'Retail & e-commerce', 'Hospitality', 'Logistics & haulage', 'Health & care', 'Recruitment & staffing', 'Property', 'Creative & media', 'Other'];
  const industry = () => `<div><label class="l" for="industry">Industry <em>*</em></label><select class="field" id="industry" aria-describedby="industry-err"><option value="">Choose one</option>${INDUSTRIES.map((x) => `<option ${D.biz.industry === x ? 'selected' : ''}>${x}</option>`).join('')}</select><p class="err" id="industry-err"></p></div>`;
  const addrFields = (b, lead) => `${fld('addr1', lead, b.addr1, { req: 1, full: 1, auto: 'address-line1', ph: 'Building and street' })}${fld('addr2', 'Address line 2', b.addr2, { full: 1, auto: 'address-line2' })}${fld('city', 'Town or city', b.city, { req: 1, auto: 'address-level2' })}${fld('postcode', 'Postcode', b.postcode, { req: 1, auto: 'postal-code' })}`;
  // VAT: never a yes/no the person cannot truthfully answer. Nothing is preselected.
  const vatBlock = () => {
    const b = D.biz, opts = [['handle', 'Yes, register us and run it', 'We register for VAT and then do your VAT returns.'], ['later', 'Not yet, tell me when I need to', `We watch your sales against the ${F.VAT_THRESHOLD_TEXT} limit and tell you in good time.`]];
    if (F.vatOptions(D.kind).includes('registered')) opts.push(['registered', 'I am already registered', 'You give us your VAT number.']);
    return `<div class="full"><label class="l">Do you want us to handle VAT for you? <em>*</em></label>${cards('vatIntent', b.vatIntent, opts)}
      <p class="hint">You must register for VAT once your taxable sales pass ${F.VAT_THRESHOLD_TEXT} in any 12 months (<a href="${F.VAT_SOURCE}" target="_blank" rel="noopener noreferrer">GOV.UK</a>). A business that sells mostly to other VAT-registered businesses can register sooner, to claim back the VAT it pays on its costs.</p></div>
      ${b.vatIntent === 'registered' ? fld('vatNumber', 'VAT number', b.vatNumber, { req: 1, ph: 'e.g. GB123456789', hint: 'A member of our team checks this number when we review your application.' }) : ''}`;
  };
  const personBlock = (p, i, isNew) => `<div class="person"><div><label class="l" for="pn${i}">Full name <em>*</em></label><input class="field" id="pn${i}" data-p="${i}" data-k="name" value="${esc(p.name)}" autocomplete="name" aria-describedby="pn${i}-err"><p class="err" id="pn${i}-err"></p></div>
        <div><label class="l" for="pr${i}">Role</label><select class="field" id="pr${i}" data-p="${i}" data-k="role">${(isNew ? ['Director', 'Shareholder', 'Director and shareholder'] : ['Director', 'Shareholder', 'Director and shareholder', 'Person with significant control']).map((r) => `<option ${p.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
        <div><label class="l" for="po${i}">Ownership %</label><input class="field" id="po${i}" data-p="${i}" data-k="own" inputmode="decimal" value="${esc(p.own)}" placeholder="0" aria-describedby="po${i}-err"><p class="err" id="po${i}-err"></p></div>
        <div><label class="l" for="pd${i}">Date of birth${needsDob(p) ? ' <em>*</em>' : ''}</label><input class="field" id="pd${i}" data-p="${i}" data-k="dob" type="date" min="1900-01-01" max="${todayIso()}" value="${esc(p.dob)}" autocomplete="bday"><span class="hint" id="pd${i}-h">${needsDob(p) ? 'Required for anyone who owns or controls more than 25%.' : 'Helps us check the right person. Optional for directors who own 25% or less.'}</span></div>
        <div><label class="l" for="pt${i}">Nationality</label><input class="field" id="pt${i}" data-p="${i}" data-k="nationality" value="${esc(p.nationality)}" maxlength="40" placeholder="e.g. British" autocomplete="off"></div>
        ${D.people.length > 1 ? `<button class="x" type="button" data-rm="${i}" aria-label="Remove person ${i + 1}">✕</button>` : '<span></span>'}
        ${isNew ? `<div class="full pfull"><p class="hint">Home address. Companies House holds this on a private record.</p><div class="grid">${[['pa', 'addr1', 'Home address, first line', 'address-line1', 1], ['pc', 'city', 'Town or city', 'address-level2'], ['pp', 'postcode', 'Postcode', 'postal-code']].map(([id, k, l, au, full]) => `<div class="${full ? 'full' : ''}"><label class="l" for="${id}${i}">${l} <em>*</em></label><input class="field" id="${id}${i}" data-p="${i}" data-k="${k}" value="${esc(p[k])}" autocomplete="${au}" aria-describedby="${id}${i}-err"><p class="err" id="${id}${i}-err"></p></div>`).join('')}</div>
          <label class="check"><input type="checkbox" id="ps${i}" data-p="${i}" data-k="svcSame" ${p.svcSame ? 'checked' : ''}><span>Use the company's registered office as my address for post. That address is public, so this keeps your home address off the register.</span></label>
          ${p.svcSame ? '' : `<div class="grid">${[['psa', 'sAddr1', 'Address for post, first line', 1], ['psp', 'sPostcode', 'Postcode']].map(([id, k, l, full]) => `<div class="${full ? 'full' : ''}"><label class="l" for="${id}${i}">${l} <em>*</em></label><input class="field" id="${id}${i}" data-p="${i}" data-k="${k}" value="${esc(p[k])}" aria-describedby="${id}${i}-err"><p class="err" id="${id}${i}-err"></p></div>`).join('')}</div>`}</div>` : ''}</div>`;
  const servicesCard = () => { const t = D.team; return `<div class="card"><label class="l m0">Services you are interested in <em>*</em></label><div class="opts" id="svcOpts">${F.servicesFor(D.kind).map(([k, n, s]) => `<label class="opt"><input type="checkbox" name="svc" value="${k}" ${t.services.includes(k) || (F.pathOf(D.kind) === 'new' && k === 'formation') ? 'checked' : ''} ${F.pathOf(D.kind) === 'new' && k === 'formation' ? 'disabled' : ''}><b>${n}</b><span>${s}</span></label>`).join('')}</div><p class="err" id="svc-err" tabindex="-1"></p></div>`; };
  const staffCard = () => { const t = D.team; return `<div class="card"><div class="grid">
        ${fld('staff', 'People on payroll', t.staff, { mode: 'numeric', ph: 'e.g. 40', hint: 'Leave blank if you have no staff yet.' })}
        <div><label class="l">How often do you pay?</label>${seg('freq', t.freq, [['weekly', 'Weekly'], ['fortnightly', 'Fortnightly'], ['monthly', 'Monthly']])}</div>
        <div class="full"><label class="l">Anyone working outside the UK?</label>${seg('abroad', t.abroad, [['no', 'No'], ['yes', 'Yes'], ['soon', 'In the next year']])}</div></div></div>`; };
  const youCard = (sole) => `<div class="card"><div class="grid">
        ${fld('first', 'First name', D.you.first, { req: 1, auto: 'given-name' })}
        ${fld('last', 'Last name', D.you.last, { req: 1, auto: 'family-name' })}
        ${sole ? '' : fld('role', 'Your role', D.you.role, { req: 1, ph: 'e.g. Managing Director', auto: 'organization-title' })}
        ${fld('phone', 'Mobile number', D.you.phone, { req: 1, type: 'tel', auto: 'tel', mode: 'tel', ph: '07…' })}
        ${fld('email', 'Work email', D.you.email, { req: 1, full: 1, type: 'email', auto: 'email', hint: 'Your login details and account updates come here.' })}
      ${sole ? `${fld('dob', 'Date of birth', D.you.dob, { req: 1, type: 'date', auto: 'bday', hint: 'We check your identity against this.' })}${fld('nationality', 'Nationality', D.you.nationality, { ph: 'e.g. British' })}` : ''}
      </div></div>`;

  const VIEW = {
    business: () => { const b = D.biz, p = F.pathOf(D.kind);
      const head = { existing: ['Tell us about your company', 'We look your company up at Companies House and fill in what it already shows.'], new: ['Your new company', 'We form the company for you. Nothing here presumes it exists yet.'], sole: ['Tell us about your business', 'You are a sole trader, so there is no company. We need your trading details.'] }[p] || ['What are you setting up?', 'Choose one. The rest of the form fits your answer.'];
      let body = '';
      if (p === 'existing') body = `${fld('bizName', 'Company name', b.name, { req: 1, full: 1, auto: 'organization', ph: 'e.g. Halden Engineering Ltd' })}
        <div class="full"><label class="l" for="bizNo">Company number <em>*</em></label><div class="lookup"><input class="field" id="bizNo" name="bizNo" value="${esc(b.number)}" placeholder="8 characters, e.g. 12345678 or SC123456" aria-describedby="bizNo-err chOut"><button class="btn btn-s" type="button" id="chLook">Look it up</button></div><p class="hint">Find it on your certificate of incorporation or on Companies House.</p><p class="err" id="bizNo-err"></p><p class="note-info" id="chOut" role="status" aria-live="polite" ${b.ch ? '' : 'hidden'}>${esc(chMessage())}</p></div>
        ${F.officeKnown(D) ? `<div class="full"><span class="l">Registered office</span><p class="sub">${esc(b.ch.address)}</p><p class="hint">From Companies House, so you do not need to prove it.</p></div>` : addrFields(b, 'Registered office address')}`;
      if (p === 'new') body = `<div class="full note-info" role="note">We will give the company a registered office address as part of formation. You do not need one.</div>
        ${[0, 1, 2].map((i) => fld('pname' + i, i === 0 ? 'Company name you would like' : i === 1 ? 'Second choice' : 'Third choice', (b.preferredNames || [])[i] || '', { req: i === 0, full: 1, ph: i === 0 ? 'e.g. Halden Engineering Ltd' : 'Optional', hint: i === 0 ? 'Give up to three, in order. We check each against Companies House before we form the company.' : '' })).join('')}
        ${D.kind === 'sole_to_ltd' ? '<div class="full note-info" role="note">You stay a sole trader until the company is formed. We form the company first, then go through moving your trade across with you.</div>' : ''}`;
      if (p === 'sole') body = `${fld('bizName', 'Trading name', b.name, { req: 1, full: 1, ph: 'Your own name is fine', hint: 'The name you trade under.' })}
        ${addrFields(b, 'Home or business address')}
        <div class="full"><label class="l">Are you registered as self-employed with HMRC? <em>*</em></label>${seg('hmrc', b.hmrc, [['yes', 'Yes'], ['no', 'No, not yet']])}<p class="err" id="hmrc-err"></p></div>
        ${b.hmrc === 'yes' ? fld('utr', 'Unique Taxpayer Reference (UTR)', b.utr, { req: 1, mode: 'numeric', ph: '10 digits', hint: 'HMRC sent it to you when you registered.' }) : ''}
        ${b.hmrc === 'no' ? `<div class="full"><label class="l">Who registers you as self-employed? <em>*</em></label>${seg('hmrcPlan', b.hmrcPlan, [['us', 'Please register me'], ['self', 'I will register myself']])}<p class="err" id="hmrcPlan-err"></p></div>` : ''}`;
      return `<div><h1>${head[0]}</h1><p class="sub mt8">${head[1]}</p></div>
      <div class="card"><div class="full"><label class="l" id="kindL">What are you setting up? <em>*</em></label>${cards('kind', D.kind, F.KINDS, 'two')}</div></div>
      ${p ? `<div class="card"><div class="grid">${body}${industry()}${vatBlock()}${fld('website', 'Website', b.website, { ph: 'Optional', auto: 'url', type: 'url' })}</div></div>` : ''}`; },
    you: () => { const sole = F.pathOf(D.kind) === 'sole';
      return `<div><h1>About you</h1><p class="sub mt8">You will be the account owner. We send your login details to this email address.</p></div>${youCard(sole)}${sole ? `<div><h2 class="h2">Your people and what you need</h2><p class="sub mt8">Choose everything you might want. Nothing is switched on until your adviser confirms it with you.</p></div>${staffCard()}${servicesCard()}` : ''}`; },
    services: () => `<div><h1>Your people and what you need</h1><p class="sub mt8">Choose everything you might want. Nothing is switched on until your adviser confirms it with you.</p></div>${staffCard()}${servicesCard()}`,
    people: () => { const isNew = F.pathOf(D.kind) === 'new';
      return `<div><h1>${isNew ? 'Directors and shareholders' : 'Directors and owners'}</h1><p class="sub mt8">${isNew ? 'Add every director and every shareholder. A company needs at least one director and shareholdings that add up to 100%. We check the identity of each director.' : 'Add every director and anyone who owns or controls more than 25% of the company. We check the identity of each person listed.'}</p></div>
      <div class="card" id="peopleCard">${D.people.map((p, i) => personBlock(p, i, isNew)).join('')}
        <button class="add" type="button" id="addP">+ Add another person</button><p class="err" id="people-err" tabindex="-1"></p>
        <p class="hint" id="ownSum"></p></div>`; },
    docs: () => { const items = F.docsFor(D);
      return `<div><h1>Documents</h1><p class="sub mt8">${F.pathOf(D.kind) === 'sole' ? 'We need one photo ID and one proof of your address.' : 'Upload what we need for each person. You can also send the rest to your adviser later.'}</p></div>
      <div class="card">${items.map((d) => `<label class="drop ${D.docs[d.key] ? 'has' : ''}" for="doc-${d.key}" data-drop="${d.key}"><input type="file" class="file-in" id="doc-${d.key}" data-doc="${d.key}" multiple accept=".pdf,.jpg,.jpeg,.png">${D.docs[d.key] ? ICON_OK : ICON_UP}<div><b>${esc(d.title)}${d.req ? ' <em class="req">*</em>' : ''}</b><span>${D.docs[d.key] ? esc(D.docs[d.key].join(', ')) : esc(d.hint)}</span></div></label>`).join('')}<p class="err" id="docs-err" tabindex="-1"></p>
      <p class="hint">Files are sent over an encrypted connection and used only to set up your account and carry out these checks.</p></div>`; },
    review: () => { const rows = F.reviewRows(D), who = F.businessName(D) || 'the business';
      return `<div><h1>Check and sign</h1><p class="sub mt8">Make sure everything is right, then sign to submit your application.</p></div>
      <div class="card review">${rows.map(([k, v, st]) => `<div class="rv"><span>${esc(k)}</span><span>${esc(v)}</span><button type="button" data-goto="${st}">Change</button></div>`).join('')}</div>
      <div class="card">
        <label class="check"><input type="checkbox" id="aTerms" ${D.agree.terms ? 'checked' : ''}><span>I agree that Accountapoint can use these details to assess this application. Terms of business are agreed before any service starts. <em class="req">*</em></span></label>
        <label class="check"><input type="checkbox" id="aChecks" ${D.agree.checks ? 'checked' : ''}><span>${F.pathOf(D.kind) === 'sole' ? 'I confirm the details are mine and correct, and I agree to identity and anti-money-laundering checks on me.' : 'I confirm I am authorised to act for the company, and I agree to identity and anti-money-laundering checks on the people listed.'} <em class="req">*</em></span></label>
        <label class="check"><input type="checkbox" id="aMkt" ${D.agree.marketing ? 'checked' : ''}><span>Send me occasional updates from Accountapoint. Optional; you can change this any time.</span></label>
        <p class="err" id="agree-err" tabindex="-1"></p>
        <div><label class="l" for="sig">Type your full name to sign <em>*</em></label><input class="field sig" id="sig" value="${esc(D.agree.sig)}" placeholder="${esc((D.you.first + ' ' + D.you.last).trim() || 'Your full name')}" autocomplete="off" aria-describedby="sig-err"><p class="hint">Signed ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} on behalf of ${esc(who)}.</p><p class="err" id="sig-err"></p></div>
      </div>`; }
  };
  function chMessage() {
    const c = D.biz.ch; if (!c) return '';
    if (c.found) return `Found: ${c.title || D.biz.name}${c.status ? ' (' + c.status + ')' : ''}. We have filled in the name and registered office.`;
    return c.failed ? 'We could not reach Companies House just now. Enter the registered office yourself; we check it when we review your application.' : 'No company found with that number. Check it, or enter the details yourself and we will check them.';
  }
  const normNumber = (raw) => { const c = String(raw || '').replace(/\s+/g, '').toUpperCase(); return /^\d{1,8}$/.test(c) ? c.padStart(8, '0') : /^[A-Z]{2}\d{6}$/.test(c) ? c : ''; };
  let lookingUp = 0;
  async function lookup() {
    collect(); const n = normNumber(D.biz.number), out = $('#chOut'), btn = $('#chLook');
    if (!n) { bad('bizNo', 'Enter an 8-character company number, such as 12345678 or SC123456.'); $('#bizNo').focus(); return; }
    D.biz.number = n; const seq = ++lookingUp; btn.disabled = true; out.hidden = false; out.textContent = 'Looking up…';
    let ch = { found: false, failed: true, for: n };
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      let j = null;
      try { const r = await fetch(`${CH_LOOKUP}?action=search&q=${encodeURIComponent(n)}`, { signal: ctl.signal }); j = r.ok ? await r.json().catch(() => null) : null; } finally { clearTimeout(timer); } // the timer covers reading the body too
      if (j && Array.isArray(j.results)) { const hit = j.results.find((x) => String(x.company_number || '').toUpperCase() === n); ch = hit ? { found: true, for: n, title: String(hit.title || '').slice(0, 160), status: String(hit.status || '').slice(0, 40), address: String(hit.address || '').slice(0, 300) } : { found: false, for: n }; }
    } catch (x) { /* timeout or network: handled as unreachable below */ }
    if (!F.lookupAnswerUsable({ seq, current: lookingUp, kind: D.kind, number: normNumber(D.biz.number), answeredFor: n, stepKey: key(), loginPhase: !!PW })) { const b2 = $('#chLook'); if (b2) b2.disabled = false; return; } // the number was edited while the answer was on its way
    D.biz.ch = ch; if (ch.found && ch.title) D.biz.name = ch.title; save(); render();
  }
  function render() {
    nav();
    $('#stepBody').innerHTML = `<div class="stack22">${VIEW[key()]()}</div>`;
    $('#actions').hidden = false;
    wire(); window.scrollTo(0, 0);
    const first = $('#stepBody input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), #stepBody select');
    if (first && !first.value) first.focus({ preventScroll: true });
  }
  function wire() {
    const k = key();
    $$('#stepBody input, #stepBody select').forEach((el) => el.addEventListener('input', () => { el.removeAttribute('aria-invalid'); const e = document.getElementById((el.id || el.name) + '-err'); if (e) e.textContent = ''; ['people', 'svc', 'agree'].forEach((g) => { const ge = document.getElementById(g + '-err'); if (ge) ge.textContent = ''; }); collect(); save(); }));
    $$('#stepBody input[type=radio]').forEach((el) => el.addEventListener('change', () => { collect(); save(); if (['kind', 'hmrc', 'vatIntent'].includes(el.name)) render(); }));
    if (k === 'business') {
      const lb = $('#chLook'); if (lb) lb.addEventListener('click', lookup);
      const no = $('#bizNo'); if (no) no.addEventListener('input', () => { lookingUp++; const lb2 = $('#chLook'); if (lb2) lb2.disabled = false; if (D.biz.ch && D.biz.ch.for !== normNumber(no.value)) { D.biz.ch = null; save(); render(); const n2 = $('#bizNo'); if (n2) { n2.focus(); n2.setSelectionRange(n2.value.length, n2.value.length); } } });
    }
    if (k === 'people') {
      const sum = () => { const t = F.ownTotal(D.people); $('#ownSum').textContent = t ? `Ownership listed: ${Math.round(t * 100) / 100}%${t > 100 ? '. This adds up to more than 100%' : ''}` : ''; };
      $('#addP').addEventListener('click', () => { collect(); if (D.people.length >= F.MAX_PEOPLE) { $('#people-err').textContent = `You can list up to ${F.MAX_PEOPLE} people.`; return; } D.people.push(blankPerson()); save(); render(); $('#pn' + (D.people.length - 1)).focus(); });
      $$('[data-rm]').forEach((b) => b.addEventListener('click', () => { collect(); D.people.splice(+b.dataset.rm, 1); Object.keys(D.docs).forEach((dk) => { if (/^(id|addr)-/.test(dk)) { delete D.docs[dk]; delete FILES[dk]; } }); /* person documents are keyed by position, so they are chosen again */ save(); render(); }));
      $$('[data-k=svcSame]').forEach((c) => c.addEventListener('change', () => { collect(); save(); render(); }));
      $$('#peopleCard input').forEach((el) => el.addEventListener('input', () => { collect(); sum(); })); sum();
    }
    if (k === 'docs') {
      const add = (k, files) => { if (!files || !files.length) return; const ok = Array.from(files).filter((f) => /\.(pdf|jpe?g|png)$/i.test(f.name) && f.size <= 10 * 1024 * 1024); if (ok.length !== files.length) { $('#docs-err').textContent = 'Each file must be a PDF, JPG or PNG of 10 MB or less.'; return; } FILES[k] = ok; D.docs[k] = ok.map((f) => f.name); save(); render(); };
      $$('[data-doc]').forEach((inp) => inp.addEventListener('change', () => add(inp.dataset.doc, inp.files)));
      $$('[data-drop]').forEach((dz) => { ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); })); ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); })); dz.addEventListener('drop', (e) => add(dz.dataset.drop, e.dataTransfer.files)); });
    }
    if (k === 'review') $$('[data-goto]').forEach((b) => b.addEventListener('click', () => { collect(); D.step = +b.dataset.goto; save(); render(); }));
  }
  const v = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const radio = (n, d) => { const el = $(`input[name="${n}"]:checked`); return el ? el.value : d; };
  function collect() {
    const k = key();
    if (k === 'business') {
      const kind = radio('kind', D.kind);
      if (kind !== D.kind) { lookingUp++; D.kind = kind; D.team.services = F.cleanServices(kind, D.team.services); D.step = 0; }
      const b = D.biz, o = {};
      if ($('#bizName')) o.name = v('bizName'); if ($('#bizNo')) o.number = v('bizNo').toUpperCase();
      if ($('#pname0')) o.preferredNames = [v('pname0'), v('pname1'), v('pname2')];
      ['addr1', 'addr2', 'city'].forEach((x) => { if ($('#' + x)) o[x] = v(x); }); if ($('#postcode')) o.postcode = v('postcode').toUpperCase();
      if ($('#industry')) o.industry = v('industry'); if ($('#website')) o.website = v('website');
      o.vatIntent = radio('vatIntent', b.vatIntent); if ($('#vatNumber')) o.vatNumber = v('vatNumber').toUpperCase();
      o.hmrc = radio('hmrc', b.hmrc); if ($('#utr')) o.utr = v('utr'); if ($('input[name="hmrcPlan"]')) o.hmrcPlan = radio('hmrcPlan', b.hmrcPlan);
      Object.assign(b, o);
    }
    if (k === 'you' && F.pathOf(D.kind) === 'sole' && ((D.you.first && D.you.first !== v('first')) || (D.you.last && D.you.last !== v('last')))) { delete D.docs.id; delete D.docs.addr; delete FILES.id; delete FILES.addr; } // a different name is a different person: the sole trader's documents are chosen again
    if (k === 'you') Object.assign(D.you, { first: v('first'), last: v('last'), role: $('#role') ? v('role') : D.you.role, phone: v('phone'), email: v('email'), dob: $('#dob') ? v('dob') : D.you.dob, nationality: $('#nationality') ? v('nationality') : D.you.nationality });
    if (k === 'you' || k === 'services') {
      if ($('#staff')) Object.assign(D.team, { staff: v('staff'), freq: radio('freq', D.team.freq), abroad: radio('abroad', D.team.abroad) });
      if ($('#svcOpts')) D.team.services = $$('input[name=svc]:checked').map((x) => x.value);
    }
    if (k === 'people') $$('#peopleCard [data-p]').forEach((el) => { const pi = +el.dataset.p; if (el.dataset.k === 'name' && D.people[pi].name && D.people[pi].name !== el.value.trim()) { delete D.docs['id-' + pi]; delete D.docs['addr-' + pi]; delete FILES['id-' + pi]; delete FILES['addr-' + pi]; } /* a different name is a different person: their documents are chosen again */ D.people[+el.dataset.p][el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
    if (k === 'review') Object.assign(D.agree, { terms: $('#aTerms').checked, checks: $('#aChecks').checked, marketing: $('#aMkt').checked, sig: v('sig') });
  }
  function bad(id, msg) { const el = document.getElementById(id); if (el) el.setAttribute('aria-invalid', 'true'); const e = document.getElementById(id + '-err'); if (e) e.textContent = msg; return false; }
  function valid() {
    const r = F.validate(key(), D);
    if (key() === 'people') D.people.forEach((p, i) => { const e = dobError(p); if (e) { r.errors['pd' + i] = e; r.ok = false; r.first = r.first || 'pd' + i; if (!r.errors.people) r.errors.people = e; } }); // same rules as the server (kyc.cleanPeople)
    if (key() === 'you' && F.pathOf(D.kind) === 'sole') { const e = dobError({ role: 'Sole trader', own: '100', dob: D.you.dob }); if (e) { r.errors.dob = e; r.ok = false; r.first = r.first || 'dob'; } } // same date of birth rules as the server (kyc.cleanPeople)
    if (r.ok) return true;
    Object.entries(r.errors).forEach(([id, msg]) => bad(id, msg));
    const f = document.getElementById(r.first) || $(`input[name="${r.first}"]`) || document.getElementById(r.first + '-err') || (r.first === 'svc' ? $('input[name=svc]') : null);
    if (f) f.focus();
    return false;
  }
  const FILES = {};
  const liveFiles = () => { const keys = new Set(F.docsFor(D).map((d) => d.key)); return Object.entries(FILES).filter(([k]) => keys.has(k)); }; // only files the application still asks for: a removed person's documents are never sent
  async function submit() {
    const btn = $('#nextBtn'); btn.disabled = true; btn.textContent = 'Submitting…';
    const acct = { email: D.you.email.toLowerCase(), first: D.you.first, last: D.you.last, role: D.you.role, company: F.businessName(D), notFormed: F.pathOf(D.kind) === 'new', staff: +D.team.staff || 0, services: F.cleanServices(D.kind, D.team.services) };
    setTimeout(() => done(acct), 400);
  }
  // Document kinds as the upload endpoint knows them. Photo ID and proof of address are required, so a failed one is retried here by kind
  // (same /api/upload kind as the first attempt) instead of leaving the applicant to find the Documents tab.
  // A director's documents carry the person in the file name (p1-, p2-: the position on the application, the same keys the checks use), so the upload route, which knows only a kind, still says whose file it is.
  const personTag = (k) => { const m = /^(?:id|addr)-(\d+)$/.exec(String(k)); return m ? 'p' + (+m[1] + 1) + '-' : ''; };
  const stashKey = (k) => ({ id: 'id', addr: 'address', office: 'address' }[String(k).split('-')[0]] || String(k)); // the document stash knows 'id', 'address', 'accounts', 'payroll'
  const BASE = { id: ['id', 'Photo ID'], addr: ['address', 'Proof of home address'], address: ['address', 'Proof of address'], office: ['address', 'Proof of registered office'], accounts: ['accounts', 'Year-end accounts'], payroll: ['other', 'Payroll report'] };
  const base = (k) => BASE[String(k).split('-')[0]] || ['other', 'Document'], kindOf = (k) => base(k)[0], labelOf = (k) => base(k)[1]; // keys are 'id', 'id-0', 'addr-1', 'office'...
  async function sendDoc(k, f) {
    try { const r = await fetch(`/api/upload?kind=${encodeURIComponent(kindOf(k))}&name=${encodeURIComponent(personTag(k) + f.name)}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f }); return r.ok; } catch (x) { return false; }
  }
  function showFailedDocs(pending) {
    const left = () => pending.filter(Boolean).length, needed = () => pending.some((p) => p && (kindOf(p[0]) === 'id' || kindOf(p[0]) === 'address'));
    const draw = () => {
      $('#pwF').innerHTML = `<div class="note-bad" role="alert">Your account is created, but ${left() === 1 ? 'one document' : left() + ' documents'} did not upload. Try again below, or sign in and add ${left() === 1 ? 'it' : 'them'} in the Documents tab; ${needed() ? 'your application is not complete until we have your photo ID and proof of address' : 'your required identity documents are received, so you can also add optional files later'}.</div>
        <ul class="retry">${pending.map((p, i) => p ? `<li><b>${esc(labelOf(p[0]))}</b>: ${esc(p[1].name)} <button class="btn" type="button" data-retry="${i}">Try again</button> <span class="note" id="rs${i}" role="status"></span></li>` : '').join('')}</ul>
        <a class="btn btn-p" href="/portal.html">Open my portal</a>`;
      $$('[data-retry]').forEach((btn) => btn.addEventListener('click', async () => {
        const i = +btn.dataset.retry, st = document.getElementById('rs' + i); btn.disabled = true; st.textContent = 'Uploading…';
        if (await sendDoc(pending[i][0], pending[i][1])) { pending[i] = null; if (!left()) { location.href = '/portal.html'; return; } draw(); } else { btn.disabled = false; st.textContent = 'Still did not upload. Check your connection and try again.'; }
      }));
    };
    draw();
  }
  // Fallback record of the application (no password, no files) in the site-capture inbox, same endpoint and payload shape as app.js capture().
  async function captureApplication() {
    try {
      const pl = F.payload(D);
      const msg = F.fallbackMessage(pl, 3900);
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(window.AP_CAPTURE || '/api/capture', {
        signal: ctl.signal, method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_slug: 'accountapoint', source: 'site:accountapoint:signup-application', name: (D.you.first + ' ' + D.you.last).trim(), email: D.you.email, phone: D.you.phone || '', organisation: F.businessName(D), message: msg, website: '', company_website: '', consent: true, page: location.pathname })
      });
      const j = await r.json().catch(() => ({}));
      clearTimeout(timer);
      return !!(r.ok && j.ok);
    } catch (x) { return false; }
  }
  function done(a) {
    const copy = F.afterCopy(D.kind, a.company), nFiles = liveFiles().reduce((n, [, fs]) => n + fs.length, 0);
    $('#stepsNav').innerHTML = steps().map(([, s]) => `<li class="done"><i>✓</i>${esc(s)}</li>`).join('');
    $('#kicker').textContent = 'Last step · create your login'; $('#barI').style.width = '100%'; $('#actions').hidden = true;
    $('#stepBody').innerHTML = `<div class="done"><div class="tick">${ICON_OK}</div><h1>Thank you, ${esc(a.first)}. One last step.</h1>
      <p class="sub">Press the button and we'll email you a link to set your password. Nobody can set a password for you: only that link, sent to your address, can. Once you have used it, sign in to reach your client portal. ${esc(copy.check)}; your portal opens fully once those checks are complete.</p>
      <p class="note-info" id="obFiles">${nFiles ? 'The ' + (nFiles === 1 ? 'file' : nFiles + ' files') + ' you picked earlier are not stored yet. They are uploaded after you sign in; if you need to confirm your email first, add them from the Documents tab once you are signed in.' : 'You can add documents from the Documents tab once you are signed in.'}</p>
      <div id="pwF" class="pwf">
        <div><label class="l" for="obEm">Email</label><input class="field" id="obEm" value="${esc(a.email)}" readonly autocomplete="username"></div>
        <p class="err" id="ob-err" role="alert"></p>
        <button class="btn btn-p" id="obGo" type="submit">Create my login</button>
      </div>
      <div class="timeline mt22"><div class="on"><b>Application ready</b><span>Sent to us when you create your login above</span></div><div class="on"><b>Portal access</b><span>Sign in any time at accountapoint-ai.com</span></div><div><b>${esc(copy.third)}</b><span>${esc(copy.thirdSub)}</span></div><div><b>Your services</b><span>Nothing is switched on until you confirm it with us</span></div></div></div>`;
    window.scrollTo(0, 0);
    setTimeout(() => { const f = $('#obGo'); if (f) f.focus(); }, 50);
    PW = async () => {
      const er = $('#ob-err');
      er.textContent = ''; const b = $('#obGo'); b.disabled = true; b.textContent = 'Creating your account…';   // no password is chosen or sent here: it is set from the link we email
      const fail = (m) => { er.innerHTML = m; b.disabled = false; b.textContent = 'Create my login'; };
      let res = null, data = {};
      try { res = await fetch('/api/signup', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app: F.payload(D) }) }); data = await res.json().catch(() => ({})); } catch (x) { res = null; }
      if (res && res.status === 409) return fail(esc(data.error) + ' <a href="/portal.html#signin">Go to sign in</a>');
      if (res && res.status >= 400 && res.status < 500 && res.status !== 404) return fail(esc(data.error || 'Something went wrong. Please check your details.'));
      if (res && res.ok) {
        try { sessionStorage.removeItem(KEY); } catch (x) {} // the account exists now; the draft holds nothing more to recover
        if (data.confirm) { // sign-up never opens a session (by design), so nothing can be uploaded yet: keep the files in this browser and the portal uploads them on first sign-in
          const entries = liveFiles().flatMap(([k, fs]) => fs.map((f) => [k, f]));
          const stash = window.ApDocStash ? await window.ApDocStash.save(D.you.email, entries.map(([k, f]) => [stashKey(k), personTag(k) ? new File([f], personTag(k) + f.name, { type: f.type }) : f])) : { ok: false, stored: 0 };
          const docsNote = !entries.length ? '' : stash.ok
            ? ` Your photo ID and proof of address are saved in this browser only, for up to 7 days, and upload automatically the first time you sign in here. Use the same browser.`
            : ` We could not keep your documents in this browser, so you will add your photo ID and proof of address in the Documents tab after signing in.`;
          // FL-5139: say where it went (masked), how long it lasts, where to look, and what to do if nothing arrives (Forgot password sends a fresh link)
          const em = String(D.you.email || ''), at = em.lastIndexOf('@'), masked = at > 0 ? em.charAt(0) + '***@' + em.slice(at + 1) : 'your email address';
          $('#pwF').innerHTML = `<div class="note-ok" role="status" tabindex="-1" id="pwSent">We've emailed you a link to set your password. Use it, then sign in. It went to <b>${esc(masked)}</b>. It only works for a limited time, so use it soon. Check spam or junk if it's not there in a minute. If it never arrives or has expired, use Forgot password on the sign-in page for a fresh link.${esc(docsNote)}</div><a class="btn btn-p" href="/portal.html#signin">Go to sign in</a>`; try { $('#pwSent').focus(); } catch (x) { /* focus is a courtesy */ } return;
        }
        const list = liveFiles().flatMap(([k, fs]) => fs.map((f) => [k, f]));
        const failed = [];
        for (let i = 0; i < list.length; i++) {
          const [k, f] = list[i]; b.textContent = `Uploading documents (${i + 1} of ${list.length})…`;
          if (!(await sendDoc(k, f))) failed.push([k, f]);
        }
        if (failed.length) return showFailedDocs(failed);
        b.textContent = 'Opening your portal…'; location.href = '/portal.html'; return;
      }
      // Our sign-up service is down, not yet switched over (404) or failing (5xx), or the network dropped: keep the application so nothing is lost.
      // The password is never sent here; we email the applicant to finish setting up the login.
      if (await captureApplication()) {
        try { sessionStorage.removeItem(KEY); } catch (x) {}
        $('#pwF').innerHTML = `<div class="note-ok" role="status">We've received your application and will email you to finish setting up your login.</div><a class="btn btn-p" href="/index.html">Back to the home page</a>`; return;
      }
      return fail(res ? esc(data.error || 'We could not create your account. Please try again.') : 'Network problem. Please check your connection and try again.');
    };
  }
  let PW = null;
  $('#f').addEventListener('submit', (e) => {
    e.preventDefault(); if (PW) return PW(); collect();
    if (!valid()) return;
    if (D.step === steps().length - 1) return submit();
    D.step++; save(); render();
  });
  $('#back').addEventListener('click', () => { collect(); D.step = Math.max(0, D.step - 1); save(); render(); });
  render();
})();
