// The concierge's tools. Each run() returns a JSON string for the model and may add an
// "action" (a button the page shows: a partner link, the application form, a booking link).
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { sellableProducts, stripeReady } from './payments.js';
import { getServices, formatPrice, loadPartners, livePartners, findLivePartner } from './catalog.js';

export const NEEDS = [
  'start_company', 'payroll', 'bookkeeping_vat', 'banking', 'insurance',
  'accounting_software', 'funding', 'online_setup', 'hr_staff', 'international', 'other',
];
const BUSINESS_TYPES = ['limited_company', 'sole_trader', 'partnership', 'not_started', 'unknown'];
const HANDOFF_REASONS = ['complex_question', 'complaint', 'regulated_advice', 'asked_for_person', 'funding_not_limited_company', 'other'];

const OWN_SERVICES_BY_NEED = {
  start_company: ['formation', 'plan_launch', 'operating_layer'],
  payroll: ['plan_employer', 'payroll_payslip', 'addon_expenses'],
  bookkeeping_vat: ['addon_books', 'plan_growth'],
  banking: ['account_card'],
  online_setup: ['addon_online', 'addon_domain'],
};
const PARTNER_CATEGORY_BY_NEED = {
  banking: 'banking', insurance: 'insurance', accounting_software: 'software', funding: 'funding', online_setup: 'online', hr_staff: 'hr', payroll: 'hr',
};

export const DISCLOSURE = 'Accountapoint may earn a commission if you sign up through this link. The provider decides whether to accept you.';

const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

export const toolDefinitions = [
  {
    name: 'find_options',
    description:
      "Look up what can meet a visitor's need: Accountapoint's own services with current prices, and partner offers whose links are live. Call this before naming any service, price or partner.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        need: { type: 'string', enum: NEEDS, description: 'The main thing the visitor needs.' },
        business_type: { type: 'string', enum: BUSINESS_TYPES, description: "The visitor's business type, or unknown if they haven't said." },
      },
      required: ['need', 'business_type'],
      additionalProperties: false,
    },
  },
  {
    name: 'partner_link',
    description:
      'Get the tracked sign-up link for one live partner returned by find_options. The page shows it to the visitor as a button with the commission notice. Only call it after the visitor has said they want to look at that partner.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { partner_id: { type: 'string', description: 'The id from find_options.' } },
      required: ['partner_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'start_application',
    description: "Show the visitor the button to Accountapoint's own application form for its services.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: { need: { type: 'string', enum: NEEDS } },
      required: ['need'],
      additionalProperties: false,
    },
  },
  {
    name: 'checkout_link',
    description:
      "Show the visitor a button to pay for one of Accountapoint's own services on Stripe's secure checkout page. Use the product_key from find_options (only those with can_pay_online true), and only after the visitor has said they want to go ahead.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: { product_key: { type: 'string', description: 'The product_key from find_options.' } },
      required: ['product_key'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_contact',
    description:
      "Save the visitor's contact details so the team can follow up. Only call it after the visitor has typed their details and clearly agreed to be contacted. Never ask for bank, card, ID or password details.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        email: { type: 'string' },
        phone: { type: 'string', description: 'Empty string if not given.' },
        business_name: { type: 'string', description: 'Empty string if not given.' },
        need: { type: 'string', enum: NEEDS },
        summary: { type: 'string', description: 'One or two sentences on what they need, for the adviser.' },
        consent_given: { type: 'boolean', description: 'True only if the visitor agreed to be contacted.' },
      },
      required: ['name', 'email', 'phone', 'business_name', 'need', 'summary', 'consent_given'],
      additionalProperties: false,
    },
  },
  {
    name: 'hand_to_person',
    description:
      'Pass the conversation to a person on the team: for complaints, anything needing regulated advice, funding for anyone other than a limited company, questions you cannot answer from find_options, or when the visitor asks for a person.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        reason: { type: 'string', enum: HANDOFF_REASONS },
        summary: { type: 'string', description: 'What the visitor needs, for the person picking this up.' },
      },
      required: ['reason', 'summary'],
      additionalProperties: false,
    },
  },
];

// Runs one tool call. ctx carries the conversation reference, the store and the actions list.
export async function runTool(name, input, ctx) {
  const args = input && typeof input === 'object' ? input : {};
  switch (name) {
    case 'find_options': {
      const need = NEEDS.includes(args.need) ? args.need : 'other';
      const services = await getServices(ctx.fetch);
      const keys = OWN_SERVICES_BY_NEED[need] || [];
      const payable = stripeReady() && ctx.payments !== false ? (await sellableProducts(ctx.fetch)).map((p) => p.key) : [];
      const own = services
        .filter((s) => keys.includes(s.product_key))
        .map((s) => ({ product_key: s.product_key, service: s.label, price: formatPrice(s), price_confirmed: s.status === 'confirmed', can_pay_online: payable.includes(s.product_key) }));
      const category = PARTNER_CATEGORY_BY_NEED[need];
      const partners = category
        ? livePartners(ctx.partners || loadPartners())
            .filter((p) => p.category === category)
            .map((p) => ({ partner_id: p.id, name: p.name, summary: p.summary, regulated: p.regulated }))
        : [];
      const notes = [];
      if (need === 'funding' && args.business_type !== 'limited_company') {
        notes.push('Funding partners can only be offered to limited companies here. For anyone else, use hand_to_person with reason funding_not_limited_company.');
      }
      if (need === 'banking') notes.push("Accountapoint's own account and card is still being set up; say so if you mention it.");
      if (category && partners.length === 0) notes.push('No partner links in this category are live yet. Offer to save their details or pass them to a person.');
      if (!own.length && !partners.length) notes.push('Nothing listed for this need. Offer to pass them to a person.');
      return JSON.stringify({ own_services: own, partners, notes });
    }

    case 'partner_link': {
      const partner = findLivePartner(str(args.partner_id, 60), ctx.partners || loadPartners());
      if (!partner) return JSON.stringify({ error: 'That partner is not live. Only use partner ids returned by find_options.' });
      const url = `/api/go/${encodeURIComponent(partner.id)}?ref=${encodeURIComponent(ctx.ref)}`;
      ctx.actions.push({ type: 'partner', label: `Go to ${partner.name}`, url, disclosure: DISCLOSURE });
      return JSON.stringify({ shown_to_visitor: true, partner: partner.name, disclosure: DISCLOSURE });
    }

    case 'checkout_link': {
      const key = str(args.product_key, 60);
      const product = stripeReady() ? (await sellableProducts(ctx.fetch)).find((p) => p.key === key) : null;
      if (!product) return JSON.stringify({ error: 'That service cannot be paid for online yet. Use start_application instead.' });
      ctx.actions.push({ type: 'pay', label: `Pay for ${product.label}`, url: `/api/pay/${encodeURIComponent(product.key)}?ref=${encodeURIComponent(ctx.ref)}` });
      return JSON.stringify({ shown_to_visitor: true, service: product.label, note: "Payment is taken on Stripe's secure page." });
    }

    case 'start_application': {
      ctx.actions.push({ type: 'apply', label: 'Start your application', url: config.onboardingUrl });
      return JSON.stringify({ shown_to_visitor: true });
    }

    case 'save_contact': {
      if (args.consent_given !== true) return JSON.stringify({ error: 'Not saved: the visitor has not agreed to be contacted.' });
      const email = str(args.email, 200);
      if (!isEmail(email)) return JSON.stringify({ error: 'Not saved: that email address does not look complete. Ask the visitor to check it.' });
      const record = {
        kind: 'lead', id: randomUUID(), ref: ctx.ref, createdAt: new Date().toISOString(),
        name: str(args.name, 120), email, phone: str(args.phone, 40), businessName: str(args.business_name, 160),
        need: NEEDS.includes(args.need) ? args.need : 'other', summary: str(args.summary, 1000),
      };
      ctx.contact = record;
      await ctx.store.saveLead(record);
      return JSON.stringify({ saved: true, reference: record.id.slice(0, 8) });
    }

    case 'hand_to_person': {
      const record = {
        kind: 'handoff', id: randomUUID(), ref: ctx.ref, createdAt: new Date().toISOString(),
        reason: HANDOFF_REASONS.includes(args.reason) ? args.reason : 'other', summary: str(args.summary, 1000),
        email: ctx.contact?.email || '', name: ctx.contact?.name || '',
      };
      await ctx.store.saveLead(record);
      ctx.handoff = true;
      if (config.bookingUrl) ctx.actions.push({ type: 'booking', label: 'Book a call with an adviser', url: config.bookingUrl });
      ctx.actions.push({ type: 'email', label: `Email ${config.contactEmail}`, url: `mailto:${config.contactEmail}` });
      return JSON.stringify({
        passed_to_team: true,
        contact_saved: Boolean(ctx.contact),
        booking_link_shown: Boolean(config.bookingUrl),
        tip: ctx.contact ? 'The team has their details.' : 'Offer to save their contact details so the team can reply.',
      });
    }

    default:
      return JSON.stringify({ error: `Unknown tool ${name}` });
  }
}
