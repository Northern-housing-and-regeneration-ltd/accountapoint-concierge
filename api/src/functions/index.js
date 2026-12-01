// HTTP endpoints for the Static Web App's managed API (Azure Functions, Node 20+).
//   POST /api/chat           one concierge turn
//   GET  /api/partners       the live partner offers for the Business tools page
//   GET  /api/go/{partner}   logs a click and redirects to the partner's tracking link
//   GET  /api/health         uptime check
import { app } from '@azure/functions';
import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { config } from '../lib/config.js';
import { runConcierge, BadRequest } from '../lib/agent.js';
import { livePartners, findLivePartner } from '../lib/catalog.js';
import { createStore } from '../lib/store.js';
import { DISCLOSURE } from '../lib/tools.js';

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

app.http('health', {
  route: 'health',
  methods: ['GET'],
  authLevel: 'anonymous',
  handler: async () => json(200, { ok: true, product: 'accountapoint-concierge', model: config.model, keySet: Boolean(process.env.ANTHROPIC_API_KEY) }),
});
