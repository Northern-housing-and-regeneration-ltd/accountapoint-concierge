/* Accountapoint — marketing site behaviour */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; };
  const gbp = (n, dp = 0) => '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  // Orbit label placement: beside the node when it fits, otherwise above/below it (never over the node).
  function labelPlacement(px, py, tw, W, cx, cy) {
    const right = px >= cx;
    const lx = px + (right ? 10 : -10);
    if (right ? lx + tw > W - 6 : lx - tw < 6) {
      return { align: 'center', x: Math.min(Math.max(px, tw / 2 + 6), W - 6 - tw / 2), y: py + (py < cy ? -13 : 13) };
    }
    return { align: right ? 'left' : 'right', x: lx, y: py };
  }
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3200);
  }
  /* AI: Maya, served by the site-chat function through the gateway (maya.js). No key or prompt lives in the browser. */
  const chatReply = window.Maya.chatReply, aiErr = window.Maya.aiErr;
  window.AP = { $, $$, esc, gbp, toast, chatReply, aiErr, store };

  /* theme */
  const root = document.documentElement;
  const saved = store.get('ap-theme');
  const prefersDark = () => { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } };
  const applyTheme = (t) => { root.setAttribute('data-theme', t); const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#09131F' : '#F4F8FD'); };
  /* a saved choice wins; otherwise follow the device setting, and keep following it until the visitor picks */
  applyTheme(saved === 'dark' || saved === 'light' ? saved : 'dark'); /* galaxy look: dark unless the visitor picked light */
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => { /* default stays dark */ }); } catch (e) { /* older browsers */ }
  function toggleTheme() {
    const cur = root.getAttribute('data-theme') || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    applyTheme(next); store.set('ap-theme', next);
  }
  window.AP.toggleTheme = toggleTheme;
  $('#themeBtn').addEventListener('click', toggleTheme);

  /* stock photography: hotlinked from Unsplash on the live site; the branded panel shows wherever images are blocked */
  const U = (id, w) => 'https://images.unsplash.com/photo-' + id + '?auto=format&fit=crop&w=' + (w || 1200) + '&q=70';
  const IMG = (k) => 'img/' + k + '.webp';
  const PHOTOS = {
    towers: IMG('towers'), crew: IMG('crew'), receipt: IMG('receipt'), skyline: IMG('london'), laptop: IMG('calc'),
    office: IMG('meeting'), travel: IMG('travel'), meeting: IMG('meeting'), signing: IMG('signing'), calc: IMG('calc'),
    card: IMG('card'), guernsey: IMG('guernsey'), startup: IMG('startup'), shop: IMG('startup'), hotel: IMG('hotel'),
    nyc: IMG('nyc'), handshake: IMG('handshake'), london: IMG('london'), phone: IMG('phone'), cabin: IMG('cabin')
  };
  window.AP.U = U; window.AP.IMG = IMG;
  $$('img[data-ph]').forEach((img) => {
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    img.src = PHOTOS[img.dataset.ph] || '';
  });

  /* stack strip */
  const stripItems = ['HMRC RTI', 'Companies House', 'Making Tax Digital', 'Auto-enrolment pensions', 'Pay by bank', 'Card, Apple Pay and Google Pay', 'Payment links', 'Subscriptions', 'Automatic profit splits', 'Accountapoint Visa card', 'Staff and wage cards', 'Cloud accounting', 'Business funding', 'Google Workspace', 'Credit checks', 'ID verification', 'Guernsey registry'];
  $('#strip').innerHTML = stripItems.map((s) => `<span>${esc(s)}</span>`).join('');

  /* clock */
  function tick() {
    const d = new Date();
    const t = d.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour12: false });
    const zone = d.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', timeZoneName: 'short' }).split(' ').pop();
    $('#mapClock').textContent = t + ' ' + zone + ' · London';
  }
  tick(); setInterval(tick, 1000);

  /* hero infrastructure map */
  (function map() {
    const cv = $('#mapCanvas'); const ctx = cv.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nodes = [
      { l: 'HMRC · RTI', g: 'gov' }, { l: 'Companies House', g: 'gov' }, { l: 'Pensions', g: 'gov' },
      { l: 'Payments', g: 'fin' }, { l: 'The card', g: 'fin' }, { l: 'Profit splits', g: 'fin' },
      { l: 'Accounting software', g: 'ops' }, { l: 'Payroll engine', g: 'ops' }, { l: 'Expenses', g: 'ops' },
      { l: 'Guernsey', g: 'int' }, { l: 'Your clients', g: 'you' }, { l: 'Client portal', g: 'you' }
    ];
    const col = { gov: '#86C9F2', fin: '#6FD3A4', ops: '#A3AFBB', int: '#F0C27A', you: '#3FA9E8' };
    let W = 0, H = 0, dpr = 1, packets = [], t0 = performance.now();
    function size() {
      const r = cv.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function pos(i, t) {
      const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2 + t * 0.00003;
      const rx = W < 420 ? W * 0.30 : W * 0.38, ry = H * 0.36;
      return { x: W / 2 + Math.cos(a) * rx, y: H / 2 - 8 + Math.sin(a) * ry };
    }
    function spawn() {
      const i = Math.floor(Math.random() * nodes.length);
      packets.push({ i, p: 0, out: Math.random() < 0.5, sp: 0.004 + Math.random() * 0.006 });
    }
    function draw(now) {
      const t = reduce ? 0 : now - t0;
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2 - 8;
      // rings
      ctx.strokeStyle = 'rgba(134,201,242,.12)'; ctx.lineWidth = 1;
      [0.18, 0.28].forEach((k) => { ctx.beginPath(); ctx.ellipse(cx, cy, W * k, H * k * 0.95, 0, 0, Math.PI * 2); ctx.stroke(); });
      // spokes
      nodes.forEach((n, i) => {
        const p = pos(i, t);
        const g = ctx.createLinearGradient(cx, cy, p.x, p.y);
        g.addColorStop(0, 'rgba(63,169,232,.55)'); g.addColorStop(1, 'rgba(63,169,232,.08)');
        ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke();
      });
      // packets
      if (!reduce) {
        if (Math.random() < 0.12 && packets.length < 26) spawn();
        packets = packets.filter((k) => k.p <= 1);
        packets.forEach((k) => {
          k.p += k.sp; const p = pos(k.i, t); const f = k.out ? k.p : 1 - k.p;
          const x = cx + (p.x - cx) * f, y = cy + (p.y - cy) * f;
          ctx.fillStyle = col[nodes[k.i].g]; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        });
      }
      // nodes
      const fs = W < 420 ? 9.5 : 11.5;
      ctx.font = `500 ${fs}px "IBM Plex Mono", ui-monospace, monospace`;
      nodes.forEach((n, i) => {
        const p = pos(i, t);
        ctx.fillStyle = isDark() ? '#0C1A2B' : '#FFFFFF'; ctx.strokeStyle = col[n.g]; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const right = p.x >= cx; ctx.textAlign = right ? 'left' : 'right'; ctx.textBaseline = 'middle';
        ctx.fillStyle = isDark() ? '#C9DAEA' : '#17304A';
        const lp = labelPlacement(p.x, p.y, ctx.measureText(n.l).width, W, cx, cy);
        ctx.textAlign = lp.align; ctx.fillText(n.l, lp.x, lp.y);
      });
      // hub
      const pulse = reduce ? 0 : (Math.sin(t / 600) + 1) / 2;
      ctx.fillStyle = `rgba(63,169,232,${0.10 + pulse * 0.08})`; ctx.beginPath(); ctx.arc(cx, cy, 44 + pulse * 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#17375E'; ctx.strokeStyle = '#3FA9E8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '700 13px "IBM Plex Sans", system-ui, sans-serif'; ctx.fillText('YOUR', cx, cy - 6);
      ctx.fillStyle = '#3FA9E8'; ctx.fillText('BRAND', cx, cy + 9);
      if (!reduce) requestAnimationFrame(draw);
    }
    size(); addEventListener('resize', () => { size(); if (reduce) draw(0); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (reduce) draw(0); });
    requestAnimationFrame(draw);
  })();

  /* services */
  const SERVICES = [
    ['Formation & company', ['UK limited company incorporation', 'Limited liability partnership (LLP)', 'Public limited company (PLC)', 'Registered office address', 'Director service address', 'Company secretarial retainer', 'Statutory registers and PSC records', 'Confirmation statements', 'Share allotments and transfers', 'Director appointments and resignations', 'Change of name, articles or office', 'Board minutes and resolutions', 'Dividend and solvency paperwork', 'Certificates of incorporation and good standing', 'Companies House filings', 'Identity verification', 'Strike-off, dissolution and restoration', 'Bank and KYC document packs', 'Apostille and legalisation', 'Trademark guidance', 'Powers of attorney']],
    ['Payroll & people', ['Weekly, fortnightly and monthly payroll', 'Gross-to-net and wage slips', 'RTI submissions to HMRC', 'PAYE registration', 'Auto-enrolment assessment', 'Pension file submission', 'Statutory pay: SSP, SMP, SPP', 'Year-end and P60s', 'P11D and benefits in kind', 'Salary sacrifice arrangements', 'Global and multi-country payroll', 'Multi-currency disbursement', 'Rotational and shift-pattern payroll', 'Site allowances and hazard pay', 'Employment status review', 'Off-payroll working (IR35) support', 'Permanent establishment review', 'Payroll migration and YTD transfer']],
    ['Accounting & compliance', ['Bookkeeping', 'Year-end accounts', 'Management accounts', 'VAT registration', 'VAT returns (Making Tax Digital)', 'Corporation tax returns', 'Self assessment', 'Creditors and debtors schedules', 'Cash-flow reporting', 'Accounts software with individual logins', 'Ledger setup and migration', 'Financial forecasting', 'Audit liaison', 'Economic substance reporting', 'Companies House annual compliance']],
    ['Expenses & spend', ['Employee expense claims', 'Receipt capture and OCR', 'Mileage tracking at HMRC rates', 'Approval workflows', 'Reimbursement through payroll', 'Corporate card issuing and controls', 'Per-diem and subsistence policies', 'Client rechargeable expenses', 'Project and cost-centre coding', 'VAT recovery on expenses', 'Policy setup and spend limits', 'Duplicate and anomaly flagging', 'Month-end expense reporting', 'Integration to the ledger', 'Subscription and supplier spend review']],
    ['Banking & funding', ['Business account with the Accountapoint Visa card', 'Staff cards for teams of 20+', 'Wage cards, with each employee\'s agreement', 'Embedded checkout: pay by bank, card, Apple Pay, Google Pay', 'Payment links in invoices', 'Subscriptions and recurring billing', 'Automatic reseller profit splits', 'Business bank account introductions', 'Multi-currency accounts', 'Merchant and card processing', 'Direct debit collection', 'Payment gateway setup', 'Business loans and working capital', 'Invoice and asset finance', 'Commercial mortgages', 'Grant matching', 'Credit checking and limits', '30-day account terms', 'Utility and cost-reduction review', 'Foreign exchange', 'Treasury and reconciliation', 'Credit insurance introductions']],
    ['Offshore & international', ['Guernsey company incorporation', 'Guernsey registered office', 'Guernsey resident agent', 'Annual validation and returns', 'Beneficial ownership records', 'Economic substance support', 'Annual renewal and good standing', 'Constitution and member changes', 'Migration in or out, where permitted', 'Cross-border structuring support', 'Notarial and certified copy sets', 'International bank account packs']],
    ['Digital & office', ['Domain registration', 'Web hosting', 'Website design and build', 'Business email and workspace', 'SSL and security', 'Dedicated phone number', 'Switchboard and call routing', 'Departments and voicemail', 'Directory registration', 'Mail forwarding', 'Full secretarial service', 'CRM and business software', 'HR software', 'Reporting and dashboards', 'Human-assisted AI strategy']]
  ];
  const total = SERVICES.reduce((a, s) => a + s[1].length, 0);
  $('#svcTabs').innerHTML = SERVICES.map((s, i) => `<button class="tab" role="tab" type="button" id="svt${i}" aria-selected="${i === 0}" data-i="${i}">${esc(s[0])}</button>`).join('');
  function showSvc(i) {
    $$('#svcTabs .tab').forEach((t) => t.setAttribute('aria-selected', String(+t.dataset.i === i)));
    const s = SERVICES[i];
    $('#svcPanel').innerHTML = `<div class="svc" role="tabpanel" aria-labelledby="svt${i}">${s[1].map((x) => `<div>${esc(x)}</div>`).join('')}</div><p class="svc-count">${s[1].length} services in ${esc(s[0]).toLowerCase()} · ${total} across the menu</p>`;
  }
  $('#svcTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) showSvc(+b.dataset.i); });
  showSvc(0);

  /* payroll calculator */
  let freq = 12;
  function hupd() {
    const n = +$('#hp').value, per = n * 2;
    $('#hpv').textContent = n; $('#hcm').textContent = gbp(per); $('#hcy').textContent = gbp(per * freq);
  }
  if ($('#hp')) {
  $('#hp').addEventListener('input', hupd);
  $('#hf').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    freq = +b.dataset.v; $$('#hf button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); hupd();
  });
  hupd(); }

  /* partner calculator */
  function eupd() {
    const c = +$('#pc').value, s = +$('#ps').value, sl = c * s;
    $('#pcv').textContent = c; $('#psv').textContent = s; $('#pslips').textContent = sl.toLocaleString('en-GB');
    $('#pm').textContent = gbp(sl * 0.5); $('#py').textContent = gbp(sl * 0.5 * 12);
  }
  if ($('#pc')) { $('#pc').addEventListener('input', eupd); $('#ps').addEventListener('input', eupd); eupd(); }

  /* provider directory: generic services; only providers we hold an agreement with are named */
  const PARTNERS = [
    ['Accountapoint business account', 'Banking', 'UK business account with the Accountapoint Visa debit card.', ''],
    ['Staff and wage cards', 'Banking', 'Accountapoint cards for teams of more than 20, with wages paid onto a card only if each employee agrees.', ''],
    ['Multi-currency accounts', 'Banking', 'Hold, convert and pay in major currencies.', ''],
    ['Pay by bank', 'Payments', 'Clients pay straight from their bank account, instantly and without card fees.', ''],
    ['Card, Apple Pay and Google Pay', 'Payments', 'Card and wallet payments in your branded checkout.', ''],
    ['Payment links and subscriptions', 'Payments', 'A pay link on every invoice, and monthly services billed automatically.', ''],
    ['Direct debit collection', 'Payments', 'Recurring and one-off collections from your clients\' customers.', ''],
    ['HMRC customs duty recovery', 'Claims & recovery', 'Check whether duty paid on imports can be reclaimed from HMRC, and prepare the claim.', ''],
    ['Leyton SME Recover', 'Claims & recovery', 'Introduction to Leyton for research and development relief and capital allowance claims by smaller companies.', ''],
    ['Begbies Traynor', 'Claims & recovery', 'Introduction to Begbies Traynor for corporate recovery, rescue and members\' voluntary liquidation.', ''],
    ['Business funding', 'Funding', 'Loans, working capital and grants through an FCA-authorised credit broker.', ''],
    ['Cloud accounting software', 'Accounting software', 'Ledgers connected to payroll, bank feeds and expenses.', ''],
    ['Consolidated reporting', 'Reporting', 'Group reporting across several companies and ledgers.', ''],
    ['CRM and marketing', 'Growth software', 'Sales pipeline, email marketing and SEO tools.', ''],
    ['HR software', 'HR', 'Holidays, absence, rotas and employment documents.', ''],
    ['Business phone numbers', 'Telephony', 'UK numbers, call routing, departments and voicemail.', ''],
    ['Google Workspace', 'Web & workspace', 'Business email, calendar and documents on your own domain.', 'workspace.google.com'],
    ['Web hosting and domains', 'Web & workspace', 'UK hosting, domain registration and SSL.', ''],
    ['Credit checks and credit insurance', 'Credit & risk', 'Company credit reports, monitoring and trade credit insurance.', ''],
    ['ID verification and screening', 'Identity', 'Identity, right-to-work, sanctions and PEP checks.', ''],
    ['Print and equipment', 'Print & equipment', 'Business cards, stationery, signage, laptops and phones.', '']
  ];
  const cats = ['All'].concat([...new Set(PARTNERS.map((p) => p[1]))]);
  let pcat = 'All', showAll = false;
  $('#pFilter').innerHTML = cats.map((c) => `<button class="fbtn" type="button" data-c="${esc(c)}" aria-pressed="${c === 'All'}">${esc(c)} <span class="mono muted">${c === 'All' ? PARTNERS.length : PARTNERS.filter((p) => p[1] === c).length}</span></button>`).join('');
  function renderPartners() {
    let list = PARTNERS.filter((p) => pcat === 'All' || p[1] === pcat);
    const more = $('#pMore'); if (more) { more.hidden = !(pcat === 'All' && !showAll); if (pcat === 'All' && !showAll) list = list.slice(0, 8); }
    $('#pDir').innerHTML = list.map((p) => `<div class="pcard"><span class="cat">${esc(p[1])}</span><span class="wm">${esc(p[0])}</span><p>${esc(p[2])}</p>${p[3] ? `<a href="https://${esc(p[3])}" target="_blank" rel="noopener">${esc(p[3].split('/')[0])} ↗</a>` : ''}</div>`).join('');
  }
  $('#pFilter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    pcat = b.dataset.c; $$('#pFilter button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); renderPartners();
  });
  renderPartners();
  if ($('#pMore')) $('#pMore').addEventListener('click', () => { showAll = true; renderPartners(); });

  /* copy buttons */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const v = b.dataset.copy;
    const done = () => { b.textContent = 'Copied'; setTimeout(() => (b.textContent = 'Copy'), 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(v).then(done).catch(() => selectSib(b));
    } else selectSib(b);
  });
  function selectSib(b) {
    const s = b.parentElement.querySelector('span'); const r = document.createRange(); r.selectNodeContents(s);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast('Address selected. Press Ctrl+C to copy.');
  }

  /* quick quote: tap answers, live price, contact last */
  (function quickQuote() {
    const root = $('#advisor'); if (!root) return;
    const st = { stage: 'trading', staff: 13, freq: 1, needs: ['payroll', 'expenses'], spend: 100000, time: 'Morning' };
    const RWD = window.AP.REWARDS || { aviosPerPound: 3, cashbackPerPound: 0.03 };
    window.apQ = (b) => {
      const grp = b.closest('[data-q]'), q = grp.dataset.q;
      if (q === 'needs') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); st.needs = $$('button[aria-pressed="true"]', grp).map((x) => x.dataset.v); }
      else { $$('button', grp).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); st[q] = ['staff', 'freq', 'spend'].includes(q) ? +b.dataset.v : b.dataset.v; }
      if (q === 'staff' && st.staff > 0 && !st.needs.includes('payroll')) { st.needs.push('payroll'); const t = $('[data-q="needs"] [data-v="payroll"]'); if (t) t.setAttribute('aria-pressed', 'true'); }
      calc();
    };
    /* Prices come from window.APOffer (offer.js: /api/offer, set by Accountapoint in the portal). Until it loads, or if it never does, these built-in prices apply: same figures, same maths. */
    const O = window.APOffer, FB = { formation: 24900, operating_layer: 9900, plan_employer: 4500, payroll_payslip: 200, addon_expenses: 4500, addon_books: 14900, addon_online: 2200, addon_domain: 1800, account_card: 1499 };
    const NEED_KEY = { admin: 'operating_layer', payroll: 'payroll_payslip', expenses: 'addon_expenses', books: 'addon_books', online: 'addon_online', banking: 'account_card' };
    const hiddenKey = (k) => !!O && O.state(k) === 'hidden';
    function lines() {
      const L = []; let mo = 0, one = 0, quote = false, opt = false;
      /* a priced line: null when the item is hidden (the line is left out); opt marks "from" and "to be confirmed" */
      const P = (key) => { if (hiddenKey(key)) return null; const i = O && O.item(key); const o = !!i && i.status === 'option'; if (o) opt = true; return { pence: i ? i.amount_pence : FB[key], opt: o }; };
      const money = (p) => gbp(p / 100, p % 100 ? 2 : 0);
      const txt = (x, t) => (x.opt ? 'from ' : '') + t;
      const add = (label, key, unit, to) => { const x = P(key); if (!x) return false; L.push([label, txt(x, money(x.pence) + unit)]); if (to === 'mo') mo += x.pence / 100; else one += x.pence / 100; return true; };
      if (st.stage === 'new') {
        if (!add('Company formation', 'formation', ' one-off', 'one')) { L.push(['Company formation', 'Quoted']); quote = true; }
        add('Registered office & company admin', 'operating_layer', ' / mo', 'mo');
      } else if (st.needs.includes('admin')) add('Registered office & company admin', 'operating_layer', ' / mo', 'mo');
      if (st.needs.includes('payroll') && st.staff > 0) {
        const base = P('plan_employer'); /* the Employer plan base, as the plan card and Maya state it; whether it applies to every payroll quote is for the founder to confirm */
        if (base) { L.push(['Employer plan (payroll base)', txt(base, money(base.pence) + ' / mo')]); mo += base.pence / 100; }
        const x = P('payroll_payslip');
        if (x) { const p = Math.round(st.staff * (x.pence / 100) * st.freq); L.push([`Payroll · ${st.staff >= 250 ? '250+' : '~' + st.staff} people`, txt(x, gbp(p) + ' / mo')]); mo += p; }
      }
      if (st.needs.includes('expenses')) add('Expenses & receipts', 'addon_expenses', ' / mo', 'mo');
      if (st.needs.includes('books')) add('Bookkeeping & VAT', 'addon_books', ' / mo', 'mo');
      if (st.needs.includes('online')) { add('Domain, hosting & phone number', 'addon_online', ' / mo', 'mo'); add('Domain registration', 'addon_domain', ' one-off', 'one'); }
      if (st.needs.includes('banking')) add('Business account & Visa card', 'account_card', ' / mo', 'mo');
      if (st.staff > 20 && !hiddenKey('account_card')) L.push(['Staff & wage cards', 'Available', 'free']);
      if (st.needs.includes('abroad')) { L.push(['International payroll & review', 'Quoted']); quote = true; }
      L.push(['Client portal & your adviser', 'Included', 'free']);
      return { L, mo: Math.round(mo * 100) / 100, one: Math.round(one * 100) / 100, quote, opt };
    }
    /* a hidden product cannot be picked: its tile goes and it leaves the selection */
    function syncNeeds() {
      Object.keys(NEED_KEY).forEach((n) => { if (!hiddenKey(NEED_KEY[n])) return; const t = $(`[data-q="needs"] [data-v="${n}"]`); if (t) { t.hidden = true; t.setAttribute('aria-pressed', 'false'); } st.needs = st.needs.filter((x) => x !== n); });
    }
    function calc() {
      const { L, mo, one, quote, opt } = lines();
      const from = opt ? 'from ' : '';
      const fq = $('#qqFreq'); if (fq) fq.hidden = !(st.staff > 0);
      const dp = mo % 1 ? 2 : 0; $('#qqMo').textContent = from + gbp(mo, dp);
      $('#qqBarMo').textContent = from + gbp(mo, dp);
      $('#qqOne').textContent = [one ? `+ ${gbp(one)} one-off` : '', quote ? 'Some work is quoted separately' : '', opt ? 'Prices marked from are to be confirmed' : ''].filter(Boolean).join(' · ');
      $('#qqLines').innerHTML = L.map((l) => `<li class="${l[2] || ''}"><span>${esc(l[0])}</span><b>${esc(l[1])}</b></li>`).join('');
      const av = st.spend * 12 * RWD.aviosPerPound, cb = st.spend * 12 * RWD.cashbackPerPound;
      $('#qqAv').textContent = Math.round(av).toLocaleString('en-GB');
      $('#qqCb').textContent = gbp(cb);
      const net = cb - mo * 12;
      $('#qqNet').innerHTML = net > 0 ? `If the cashback rate is confirmed, it could cover your fees, with <b>${gbp(net)}</b> a year to spare.` : `If the cashback rate is confirmed, it would cover about <b>${Math.round(cb / Math.max(1, mo * 12) * 100)}%</b> of your fees.`;
    }
    window.apQNext = () => { $('#qqPrice').hidden = true; $('#qqContact').hidden = false; $('#qqName').focus(); };
    $('#qqBack').addEventListener('click', () => { $('#qqContact').hidden = true; $('#qqPrice').hidden = false; });
    $('#qqContact').addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = $('#qqName').value.trim(), em = $('#qqEmail').value.trim(), ph = $('#qqPhone').value.replace(/[\s()-]/g, ''), co = $('#qqCo').value.trim();
      const err = (m, id) => { $('#qqErr').textContent = m; if (id) $(id).focus(); };
      if (!n) return err('Add your name.', '#qqName');
      if (!/^\S+@\S+\.\S+$/.test(em)) return err('Add an email address, such as you@company.co.uk.', '#qqEmail');
      if (st.time !== 'Email only' && !/^(?:\+44|0)7\d{9}$/.test(ph)) return err('Add a UK mobile number so we can call, or choose Email only.', '#qqPhone');
      if (!$('#qqAgree').checked) return err('Please tick the box to agree to us contacting you about this enquiry.', '#qqAgree');
      $('#qqErr').textContent = '';
      const { L, mo, one, opt } = lines(); const ref = 'Q-' + Math.random().toString(36).slice(2, 6).toUpperCase();
      const lead = { ref, n, em, ph, co, time: st.time, ...st, mo, one, at: new Date().toISOString() };
      /* the next working day: a request sent on Friday, Saturday or Sunday is called back on Monday (bank holidays are not checked) */
      const callDay = (d = new Date()) => ([0, 5, 6].includes(d.getDay()) ? 'on Monday' : 'tomorrow');
      const first = n.split(' ')[0];
      const MAP = { payroll: 'payroll', expenses: 'expenses', books: 'accounts', admin: 'cosec', banking: 'banking', online: 'digital', abroad: 'intl' };
      const svc = st.needs.map((k) => MAP[k]).concat(st.stage === 'new' ? ['formation'] : [], ['payments']);
      /* carry the quote into the application: js/onboarding.js prefills services, staff, pay frequency and "new company" from these (payments is not an application service, so it is left out) */
      const FREQ = { 1: 'monthly', 2.17: 'fortnightly', 4.33: 'weekly' };
      const qs = new URLSearchParams({ services: svc.filter((k) => k !== 'payments').join(',') });
      if (st.staff > 0) { qs.set('staff', String(st.staff)); if (FREQ[st.freq]) qs.set('freq', FREQ[st.freq]); }
      if (st.stage === 'new') qs.set('new', '1');
      const ob = '/onboarding.html?' + qs.toString();
      $('#qqContact').hidden = true; const d = $('#qqDone'); d.hidden = false;
      const cap = await window.AP.capture({ topic: 'quote', consent: $('#qqAgree').checked, name: n, email: em, company: co, phone: ph, call: st.time, quote: ref + ' · ' + (opt ? 'from ' : '') + gbp(mo, mo % 1 ? 2 : 0) + ' a month' + (one ? ' + ' + gbp(one) + ' one-off' : '') + (opt ? ' (some prices to be confirmed)' : ''), services: L.map((l) => l[0] + ' (' + l[1] + ')').join('; ') });
      const sendStep = cap.saved ? '' : `<a class="btn btn-sig" href="${esc(cap.mailto)}" target="_blank" rel="noopener">Send us your quote by email</a><p class="ap-sx-small">One tap: the email is written for you, so we can follow up.</p>`;
      d.innerHTML = `<p class="qq-k">Quote ${esc(ref)}</p><h3>Thanks, ${esc(first)}. ${cap.saved ? 'We have your quote request.' : 'Here is your quote.'}</h3>
        <p>${opt ? 'From ' : ''}${gbp(mo, mo % 1 ? 2 : 0)} a month${one ? ` + ${gbp(one)} one-off` : ''}${opt ? ', with some prices still to be confirmed' : ''}. ${!cap.saved ? 'Send us the email below and we will reply with your quote in writing.' : st.time === 'Email only' ? 'We will only contact you by email.' : `Daniel will call you ${callDay()} ${st.time === 'Morning' ? 'morning' : 'afternoon'} to answer any questions.`}</p>
        ${sendStep}<a class="btn ${cap.saved ? 'btn-sig' : 'btn-g'}" href="${esc(ob)}">Ready now? Start with Accountapoint</a>
        <p class="ap-sx-small">Takes a few minutes.</p>`;
    });
    const bar = $('#qqBar'), out = $('.qq-out');
    if ('IntersectionObserver' in window) {
      let inSec = false, outVis = false;
      const upd = () => { bar.hidden = !(inSec && !outVis); };
      new IntersectionObserver(([en]) => { inSec = en.isIntersecting; upd(); }, { threshold: 0.05 }).observe($('.qq-form'));
      new IntersectionObserver(([en]) => { outVis = en.isIntersecting; upd(); }, { threshold: 0.15 }).observe(out);
    }
    bar.addEventListener('click', () => out.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    if (O) O.on(() => { syncNeeds(); calc(); }); /* the offer arrived: recalculate from it */
    calc();
  })();

  /* Maya (maya.js) is the one chat implementation: the portal reuses it through window.AP.makeChat */
  window.AP.makeChat = window.Maya.makeChat;
  if ($('#log')) { const desk = window.Maya.makeChat($('#log'), $('#q'), $('#askBtn'));
  $('#sugg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { desk.ask(b.textContent); $('#sugg').hidden = true; } }); }

  /* rewards: earn rates live here, used by the site and the portal */
  const REWARDS = { aviosPerPound: 3, cashbackPerPound: 0.03, excluded: ['HMRC'] };
  window.AP.REWARDS = REWARDS;
  $$('.rw-avios').forEach((e) => (e.textContent = REWARDS.aviosPerPound));
  $$('.rw-cash').forEach((e) => (e.textContent = Math.round(REWARDS.cashbackPerPound * 100) + '%'));
  function rwUpd() {
    const m = +$('#rwSpend').value;
    $('#rwSpendV').textContent = gbp(m);
    $('#rwA').textContent = (m * 12 * REWARDS.aviosPerPound).toLocaleString('en-GB');
    $('#rwC').textContent = gbp(m * 12 * REWARDS.cashbackPerPound);
  }
  $('#rwSpend').addEventListener('input', rwUpd); rwUpd();

  /* reseller profit share: 85% of profit after costs */
  const SHARE = 0.85;
  function pcUpd() {
    const r = +$('#pcRev').value, c = Math.min(+$('#pcCost').value, r), p = Math.max(0, r - c);
    $('#pcRevV').textContent = gbp(r); $('#pcCostV').textContent = gbp(c);
    $('#pcProfit').textContent = gbp(p); $('#pcYou').textContent = gbp(p * SHARE); $('#pcUs').textContent = gbp(p - p * SHARE);
  }
  if ($('#pcRev')) { $('#pcRev').addEventListener('input', pcUpd); $('#pcCost').addEventListener('input', pcUpd); pcUpd(); }

  /* checkout demo: pay by bank first; nothing is charged */
  (function checkoutDemo() {
    const box = $('#coDemo'); if (!box) return;
    const NAMES = { bank: 'by bank', card: 'by card', apple: 'with Apple Pay', google: 'with Google Pay' };
    let m = 'bank';
    const btns = $$('.co-methods button', box);
    function sel(b) { m = b.dataset.m; btns.forEach((x) => { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; }); $('#coPay').textContent = 'Pay £318.00 ' + NAMES[m]; }
    window.apPay = sel;
    box.addEventListener('keydown', (e) => {
      if (!e.target.closest('.co-methods')) return;
      const i = btns.indexOf(document.activeElement); if (i < 0) return;
      let j = null; if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % btns.length; if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + btns.length) % btns.length;
      if (j !== null) { e.preventDefault(); sel(btns[j]); btns[j].focus(); }
    });
    sel(btns[0]);
  })();

  /* interest capture while services are being set up.
     On the site's own hosting the form posts to the host's form handler;
     anywhere else it prepares an email to info@accountapoint-ai.com, so no sign-up is lost. */
  const INBOX = 'info@accountapoint-ai.com';
  const TOPICS = {
    reseller: ['Become a reseller', 'We are working on setting up the reseller programme. Leave your details and we will contact you to get you started.'],
    checkout: ['Branded checkout', 'We are working on setting up checkout and payments. Leave your email and we will get in touch when it opens.'],
    card: ['The Accountapoint card', 'We are working on setting up the business account and cards. Leave your email and we will tell you when you can order.'],
    readytotrade: ['Ready to Trade package', 'Tell us about the client or the practice and we will say what the package would include and how it carries your brand. Nothing is charged.'],
    funding: ['Claims, loans and grants check', 'Tell us the client and we will list the claims, loans and grants worth checking. If you are a practice such as DBS Corporate Accountants, put your practice name below so the client is linked to you. Nothing is filed or charged.'],
    quote: ['Quote request', '']
  };
  async function capture(fields) {
    try {
      const msg = Object.entries(fields).filter(([k, v]) => v && !['name', 'email', 'company', 'phone', 'consent'].includes(k)).map(([k, v]) => k + ': ' + v).join('\n');
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(window.AP_CAPTURE || '/api/capture', {
        signal: ctl.signal, method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_slug: 'accountapoint', source: 'site:accountapoint:' + (fields.topic || 'interest'), name: fields.name || '', email: fields.email || '', phone: fields.phone || '', organisation: fields.company || '', message: msg, website: '', company_website: '', consent: fields.consent === true, page: location.pathname })
      });
      const j = await r.json().catch(() => ({}));
      clearTimeout(timer);
      if (r.ok && j.ok) return { saved: true };
    } catch (e) {}
    const body = Object.entries(fields).filter(([, v]) => v).map(([k, v]) => k.charAt(0).toUpperCase() + k.slice(1) + ': ' + v).join('\n');
    return { saved: false, mailto: 'mailto:' + INBOX + '?subject=' + encodeURIComponent((fields.topic === 'quote' ? 'Quote request ' + (fields.quote || '') : 'Register interest: ' + ((TOPICS[fields.topic] || [fields.topic])[0])).trim()) + '&body=' + encodeURIComponent(body + '\n') };
  }
  window.AP.capture = capture;
  const inBox = $('#interest');
  let inLast = null;
  function inOpen(topic, from) {
    inLast = from || null;
    const t = TOPICS[topic] || TOPICS.reseller;
    $('#inT').textContent = t[0]; $('#inMsg').textContent = t[1]; $('#inTopic').value = topic;
    $('#inForm').hidden = false; $('#inDone').hidden = true; $('#inErr').textContent = ''; $('#inAgree').checked = false;
    inBox.hidden = false; document.body.classList.add('locked'); setTimeout(() => $('#inEmail').focus(), 30);
  }
  function inClose() { inBox.hidden = true; document.body.classList.remove('locked'); if (inLast) inLast.focus(); }
  window.apInterest = (b) => inOpen(b.dataset.interest, b);
  inBox.addEventListener('click', (e) => { if (e.target === inBox || e.target.closest('[data-in-close]')) inClose(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !inBox.hidden) inClose(); });
  $('#inForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#inEmail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { $('#inErr').textContent = 'Add an email address, such as you@company.co.uk.'; $('#inEmail').focus(); return; }
    if (!$('#inAgree').checked) { $('#inErr').textContent = 'Please tick the box to agree to us contacting you about this enquiry.'; $('#inAgree').focus(); return; }
    const btn = $('#inForm button[type=submit]'); btn.disabled = true;
    const res = await capture({ topic: $('#inTopic').value, consent: $('#inAgree').checked, name: $('#inName').value.trim(), email, company: $('#inCo').value.trim() });
    btn.disabled = false;
    const d = $('#inDone'); $('#inForm').hidden = true; d.hidden = false;
    d.innerHTML = res.saved
      ? `<h3>Thanks, you are on the list.</h3><p class="muted">We will email ${esc(email)} when it opens.</p><button class="btn btn-s" type="button" data-in-close>Close</button>`
      : `<h3>One last step: send the email.</h3><p class="muted">We have written it for you with your details. Press send in your email app and we will reply.</p><a class="btn btn-p" href="${esc(res.mailto)}" target="_blank" rel="noopener">Open the email</a><p class="small muted">Or email <b>${INBOX}</b> yourself.</p><button class="btn btn-s" type="button" data-in-close>Close</button>`;
    const f = d.querySelector('a,button'); if (f) f.focus();
  });

  /* page routing: the home page (#top), the product in full (#morePage) and What we do (#whatPage) are views of one document; a hash picks the view that holds its target */
  const home = $('#top'), what = $('#whatPage'), more = $('#morePage');
  function route() {
    const h = location.hash.slice(1);
    if (h === 'main') return; /* the skip link: stay on the current view, the browser moves focus to <main> */
    const tgt = h && document.getElementById(h);
    const onWhat = h === 'what-we-do' || !!(tgt && tgt.closest('#whatPage'));
    const onMore = !onWhat && (h === 'the-product' || !!(tgt && tgt.closest('#morePage')));
    const changed = onWhat !== !what.hidden || onMore !== !more.hidden;
    what.hidden = !onWhat; more.hidden = !onMore; home.hidden = onWhat || onMore;
    if (changed && (h === 'what-we-do' || h === 'the-product')) window.scrollTo(0, 0);
    if (h && h !== 'portal' && h !== 'what-we-do' && h !== 'the-product' && h !== 'signin') { const el = document.getElementById(h); if (el) requestAnimationFrame(() => el.scrollIntoView()); }
    $$('.nav nav a').forEach((a) => a.toggleAttribute('aria-current', (onWhat || onMore) && a.getAttribute('href') === '#' + (h || 'top')));
  }
  addEventListener('hashchange', route); route();
  $$('a[href="#top"]').forEach((a) => a.addEventListener('click', () => { if (!what.hidden || !more.hidden) { what.hidden = true; more.hidden = true; home.hidden = false; } }));

  /* mobile menu */
  const mnav = $('#mnav'), mbtn = $('#mnavBtn');
  mbtn.addEventListener('click', () => { mnav.hidden = !mnav.hidden; mbtn.setAttribute('aria-expanded', String(!mnav.hidden)); });
  mnav.addEventListener('click', (e) => { if (e.target.closest('a,button')) { mnav.hidden = true; mbtn.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || mnav.hidden) return;
    e.preventDefault(); mnav.hidden = true; mbtn.setAttribute('aria-expanded', 'false'); mbtn.focus();
  });

  /* desktop menu: every link stays reachable; links that do not fit on the row move into "More" so the header never runs past the right edge */
  (function fitNavSetup() {
    const nav = $('.nav nav'); if (!nav) return;
    const links = [...nav.querySelectorAll(':scope > a')];
    const more = document.createElement('div'); more.className = 'nav-more';
    more.innerHTML = '<button type="button" aria-haspopup="true" aria-expanded="false">More <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="nav-more-list" hidden></div>';
    nav.appendChild(more); nav.classList.add('fit-on');
    const btn = more.querySelector('button'), list = more.querySelector('.nav-more-list');
    const close = () => { if (more.contains(document.activeElement)) btn.focus(); list.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); list.hidden = !list.hidden; btn.setAttribute('aria-expanded', String(!list.hidden)); });
    list.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('click', (e) => { if (!more.contains(e.target)) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    const row = nav.parentElement;
    /* links are right-aligned, so overflow spills LEFT (behind the logo) where scrollWidth cannot see it: measure the real edges */
    const overflowing = () => {
      const items = [...nav.children].filter((e) => e.offsetWidth > 0); if (!items.length) return false;
      const box = nav.getBoundingClientRect();
      return items[0].getBoundingClientRect().left < box.left - 1 || items[items.length - 1].getBoundingClientRect().right > box.right + 1
        || row.scrollWidth > row.clientWidth + 1;
    };
    function fitNav() {
      close();
      links.forEach((a) => nav.insertBefore(a, more));
      more.classList.remove('on');
      if (getComputedStyle(nav).display === 'none') return;
      if (!overflowing()) return;
      more.classList.add('on');
      /* Client login always stays on the row; the other links fold into More from the end */
      const keep = (el) => el.getAttribute('href') === '/portal.html';
      for (let i = links.length - 1; i >= 0 && overflowing(); i--) if (!keep(links[i])) list.insertBefore(links[i], list.firstChild);
      links.filter(keep).forEach((el) => nav.appendChild(el));
    }
    let raf = 0; const queue = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitNav); };
    addEventListener('resize', queue);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
    addEventListener('load', queue);
    fitNav();
  })();

  /* live site search */
  const SS = [
    ['Reseller programme', 'Sell under your brand and keep 85% of the profit', '#programme', 'Section'],
    ['Sample reseller site', 'What your clients see', '#sample', 'Section'],
    ['Ready to Trade package', 'A new client\'s whole business, ready to trade in your name', '#ready-to-trade', 'Section'],
    ['Claims, loans and grants', 'Check what a client may be owed or able to borrow', '#funding', 'Section'],
    ['Checkout', 'Pay by bank, card, Apple Pay, Google Pay, payment links, subscriptions', '#checkout', 'Section'],
    ['The Accountapoint card', 'Business account and Visa card; staff and wage cards', '#card', 'Section'],
    ['What we do', 'How each service works and why it helps', '#what-we-do', 'Page'],
    ['Services', 'The six jobs you can sell', '#services', 'Section'],
    ['Pricing', 'Account & card, Launch, Employer, Growth and International', '#pricing', 'Section'],
    ['Client portal', 'Approvals, payments, cards, deadlines and documents', '#platform', 'Section'],
    ['Rewards', 'Points and cashback on payments, rates subject to confirmation', '#rewards', 'Section'],
    ['Quick quote', 'Price a client in four taps', '#advisor', 'Tool'],
    ['Providers', 'Banking, payments, software and more', '#partners', 'Section'],
    ['Sell your practice', 'Practice acquisitions and succession', '#acquisition', 'Section'],
    ['Questions', 'Branding, payouts, payments, cards', '#faq', 'Section'],
    ['Talk to us', 'Daniel Lamont, Andrew McCulley and contact emails', '#contact', 'Section'],
    ['Full service list', 'Every service we offer, by area', '#full-list', 'Page'],
  ].concat(SERVICES.flatMap((s) => s[1].map((x) => [x, s[0], '#full-list', 'Service', SERVICES.indexOf(s)])))
   .concat(PARTNERS.map((p) => [p[0], p[1] + ' · ' + p[2], '#partners', 'Provider']));
  let ssSel = 0, ssItems = [];
  const hl = (t, q) => { if (!q) return esc(t); const i = t.toLowerCase().indexOf(q); return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); };
  function ssRender() {
    const q = $('#ssIn').value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    ssItems = (q ? SS.filter((s) => words.every((w) => (s[0] + ' ' + s[1]).toLowerCase().includes(w))) : SS.slice(0, 12))
      .sort((x, y) => (y[0].toLowerCase().startsWith(q) ? 1 : 0) - (x[0].toLowerCase().startsWith(q) ? 1 : 0)).slice(0, 10);
    ssSel = Math.min(ssSel, Math.max(0, ssItems.length - 1));
    $('#ssList').innerHTML = ssItems.map((s, i) => `<li role="option" data-ss="${i}" aria-selected="${i === ssSel}"><div class="ss-t"><b>${hl(s[0], words[0] || '')}</b><span>${esc(s[1])}</span></div><small>${s[3]}</small></li>`).join('') || `<li class="muted">Nothing matches “${esc(q)}”. Try the AI price check instead.</li>`;
    $('#ssCount').textContent = q ? `${ssItems.length} result${ssItems.length === 1 ? '' : 's'}` : 'Popular';
  }
  function ssOpen() { $('#siteSearch').hidden = false; $('#ssIn').value = ''; ssSel = 0; ssRender(); $('#ssIn').focus(); }
  function ssClose() { $('#siteSearch').hidden = true; }
  function ssGo(s) {
    ssClose();
    if (s[3] === 'Service') { location.hash = 'full-list'; setTimeout(() => { showSvc(s[4]); document.getElementById('full-list').scrollIntoView(); }, 30); return; }
    if (location.hash === s[2]) { const el = document.getElementById(s[2].slice(1)); if (el) el.scrollIntoView(); } else location.hash = s[2].slice(1);
  }
  $('#siteSearchBtn').addEventListener('click', ssOpen);
  $('#ssIn').addEventListener('input', () => { ssSel = 0; ssRender(); });
  $('#ssIn').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { ssSel = Math.min(ssSel + 1, ssItems.length - 1); ssRender(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { ssSel = Math.max(ssSel - 1, 0); ssRender(); e.preventDefault(); }
    if (e.key === 'Enter' && ssItems[ssSel]) ssGo(ssItems[ssSel]);
  });
  $('#ssList').addEventListener('click', (e) => { const li = e.target.closest('[data-ss]'); if (li) ssGo(ssItems[+li.dataset.ss]); });
  $('#siteSearch').addEventListener('click', (e) => { if (e.target.id === 'siteSearch') ssClose(); });
  document.addEventListener('keydown', (e) => {
    const portalOpen = false;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !portalOpen) { e.preventDefault(); $('#siteSearch').hidden ? ssOpen() : ssClose(); }
    if (e.key === '/' && !portalOpen && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); ssOpen(); }
    if (e.key === 'Escape' && !$('#siteSearch').hidden) ssClose();
  });
})();

/* privacy notice: informational only, because the site sets no cookies and loads no trackers */
(function () {
  const box = document.getElementById('consent'), ok = document.getElementById('consentOk');
  if (!box || !ok) return;
  let seen = null; try { seen = localStorage.getItem('ap-notice'); } catch (e) { /* storage blocked: show it each visit */ }
  if (!seen) box.hidden = false;
  ok.addEventListener('click', () => { box.hidden = true; try { localStorage.setItem('ap-notice', '1'); } catch (e) { /* ignore */ } });
})();

/* Buttons declare their action as data-action="apQ" (etc.) instead of an inline onclick, so the CSP needs no 'unsafe-inline'.
   Only the four page actions are callable; each receives the clicked element, as the old onclick="fn(this)" did. */
(function () {
  const ACTIONS = ['apInterest', 'apPay', 'apQ', 'apQNext'];
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-action]');
    if (!el) return;
    const name = el.getAttribute('data-action');
    if (ACTIONS.includes(name) && typeof window[name] === 'function') window[name](el);
  });
})();
