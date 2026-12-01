// HTTP endpoints for the Static Web App's managed API (Azure Functions, Node 20+).
//   POST /api/chat           one concierge turn
//   GET  /api/partners       the live partner offers for the Business tools page
//   GET  /api/go/{partner}   logs a click and redirects to the partner's tracking link
//   GET  /api/pay/{product} starts Stripe Checkout for one of our own services
//   POST /api/stripe-webhook records paid sales (and failed subscription payments)
//   GET  /api/products       what can be paid for online right now
//   POST /api/maya/chat      Maya, the chat on every page of the main site, answered by the concierge
//   POST /api/capture        the site's interest and contact forms, saved as leads
//   GET  /api/offer          the price feed, read from the original back end
//   GET  /api/health         uptime check
import { app } from '@azure/functions';
import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { config } from '../lib/config.js';
import { runConcierge, BadRequest } from '../lib/agent.js';
import { livePartners, findLivePartner, getServices } from '../lib/catalog.js';
import { createStore } from '../lib/store.js';
import { DISCLOSURE } from '../lib/tools.js';
import { normaliseTurns, captureToLead } from '../lib/site.js';
import { stripeReady, sellableProducts, createCheckout, verifyStripeSignature, saleFromEvent } from '../lib/payments.js';

const store = createStore();
const json = (status, body) => ({ status, jsonBody: body, headers: { 'Cache-Control': 'no-store' } });

// Simple per-visitor limit. Each function instance keeps its own count, which is enough
// to stop one visitor running up the bill; it is not a security boundary.
const hits = new Map();
function rateLimited(key) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > config.rateLimitPerMinute;
}
const visitorKey = (req) => (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();

app.http('chat', {
  route: 'chat',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (req, context) => {
    if (rateLimited(visitorKey(req))) return json(429, { error: 'rate', message: 'Too many messages. Please wait a minute.' });
    let body;
    try {
      body = await req.json();
    } catch {
      return json(400, { error: 'bad_request', message: 'Send JSON.' });
    }
    const ref = typeof body?.ref === 'string' && /^[a-f0-9-]{36}$/.test(body.ref) ? body.ref : randomUUID();
    try {
      const result = await runConcierge({ messages: body?.messages, ref, store, log: context });
      return json(200, { ok: true, ...result });
    } catch (err) {
      if (err instanceof BadRequest) return json(400, { error: 'bad_request', message: err.message });
      if (err instanceof Anthropic.RateLimitError) return json(503, { error: 'busy', message: 'The concierge is busy. Please try again shortly.' });
      if (err instanceof Anthropic.APIError) {
        context.error(`[chat] Claude API error ${err.status}: ${err.message}`);
        return json(502, { error: 'upstream', message: 'The concierge is unavailable right now.' });
      }
      context.error(`[chat] ${err?.stack || err}`);
      return json(500, { error: 'server', message: 'Something went wrong.' });
    }
  },
});

app.http('partners', {
  route: 'partners',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async () => {
    const partners = livePartners().map(({ id, name, category, summary, regulated }) => ({
      id, name, category, summary, regulated, href: `/api/go/${id}`,
    }));
    return { status: 200, jsonBody: { partners, disclosure: DISCLOSURE }, headers: { 'Cache-Control': 'public, max-age=300' } };
  },
});

app.http('go', {
  route: 'go/{partner}',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async (req, context) => {
    const partner = findLivePartner(req.params.partner);
    if (!partner) return { status: 302, headers: { Location: '/' } };
    const ref = (req.query.get('ref') || '').replace(/[^a-f0-9-]/gi, '').slice(0, 36);
    try {
      // No IP address or cookie is stored: just which partner, when, and the chat reference if any.
      await store.saveClick({ id: randomUUID(), partner: partner.id, ref, at: new Date().toISOString() });
    } catch (err) {
      context.error(`[go] click not logged: ${err?.message}`);
    }
    return { status: 302, headers: { Location: partner.url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } };
  },
});

const siteUrlFor = (req) => config.siteUrl || new URL(req.url).origin;

app.http('products', {
  route: 'products',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async () => {
    const products = stripeReady() ? (await sellableProducts()).map(({ key, label, mode }) => ({ key, label, mode, href: `/api/pay/${key}` })) : [];
    return { status: 200, jsonBody: { products }, headers: { 'Cache-Control': 'public, max-age=300' } };
  },
});

app.http('pay', {
  route: 'pay/{product}',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async (req, context) => {
    const fallback = { status: 302, headers: { Location: config.onboardingUrl, 'Cache-Control': 'no-store' } };
    if (!stripeReady()) return fallback;
    if (rateLimited(`pay:${visitorKey(req)}`)) return json(429, { error: 'rate', message: 'Please wait a minute and try again.' });
    const ref = (req.query.get('ref') || '').replace(/[^a-f0-9-]/gi, '').slice(0, 36);
    try {
      const url = await createCheckout(String(req.params.product || '').slice(0, 60), { ref, siteUrl: siteUrlFor(req) });
      if (!url) return fallback; // not sellable online yet: send them to the application form instead
      return { status: 303, headers: { Location: url, 'Cache-Control': 'no-store' } };
    } catch (err) {
      context.error(`[pay] ${err?.message}`);
      return fallback;
    }
  },
});

app.http('stripeWebhook', {
  route: 'stripe-webhook',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (req, context) => {
    const raw = await req.text();
    if (!verifyStripeSignature(raw, req.headers.get('stripe-signature'), config.stripeWebhookSecret)) {
      return { status: 400, body: 'bad signature' };
    }
    let event;
    try { event = JSON.parse(raw); } catch { return { status: 400, body: 'bad json' }; }
    const sale = saleFromEvent(event);
    if (sale) {
      try {
        await store.saveSale(sale);
      } catch (err) {
        context.error(`[stripe] sale not saved ${sale.id}: ${err?.message}`);
        return { status: 500, body: 'retry' }; // Stripe retries for up to three days
      }
    }
    return { status: 200, jsonBody: { received: true } };
  },
});

app.http('maya', {
  route: 'maya/chat',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (req, context) => {
    let body;
    try { body = await req.json(); } catch { return json(400, { ok: false, error: 'bad_request' }); }
    if (body?.speak) return json(404, { ok: false, error: 'no_voice' }); // Maya shows "Voice unavailable"
    if (rateLimited(visitorKey(req))) return json(429, { ok: false, error: 'rate_limited' });
    const messages = normaliseTurns(body?.messages);
    if (!messages.length) return json(400, { ok: false, error: 'bad_request' });
    const ref = typeof body?.ref === 'string' && /^[a-f0-9-]{36}$/.test(body.ref) ? body.ref : randomUUID();
    try {
      const out = await runConcierge({ messages, ref, store, log: context });
      return json(200, { ok: true, text: out.reply, handoff: out.handoff, actions: out.actions, ref: out.ref, sources: [] });
    } catch (err) {
      if (err instanceof BadRequest) return json(400, { ok: false, error: 'bad_request' });
      if (err instanceof Anthropic.RateLimitError) return json(503, { ok: false, error: 'slow_down' });
      context.error(`[maya] ${err?.status || ''} ${err?.message}`);
      return json(502, { ok: false, error: 'upstream' });
    }
  },
});

app.http('capture', {
  route: 'capture',
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (req, context) => {
    if (rateLimited(`cap:${visitorKey(req)}`)) return json(429, { ok: false, error: 'rate_limited' });
    let body;
    try { body = await req.json(); } catch { return json(400, { ok: false, error: 'bad_request' }); }
    const lead = captureToLead(body);
    if (lead === null) return json(200, { ok: true }); // honeypot: pretend it worked
    if (lead.error) return json(400, { ok: false, error: lead.error });
    try {
      await store.saveLead(lead);
      return json(200, { ok: true, reference: lead.id.slice(0, 8) });
    } catch (err) {
      context.error(`[capture] ${err?.message}`);
      return json(500, { ok: false, error: 'server' }); // the page then offers an email instead
    }
  },
});

app.http('offer', {
  route: 'offer',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async () => {
    const items = await getServices();
    return { status: 200, jsonBody: { as_of: new Date().toISOString(), items }, headers: { 'Cache-Control': 'public, max-age=300' } };
  },
});

app.http('health', {
  route: 'health',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async () => json(200, { ok: true, product: 'accountapoint-concierge', model: config.model, keySet: Boolean(process.env.ANTHROPIC_API_KEY), stripeSet: stripeReady(), webhookSet: Boolean(config.stripeWebhookSecret) }),
});
