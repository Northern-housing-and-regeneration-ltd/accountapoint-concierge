// Adapters for the main site's existing front end (maya.js and app.js), so its pages work
// unchanged on this back end: Maya's chat runs on the concierge, and the interest forms
// become leads (table/log, HubSpot, webhook).
import { randomUUID } from 'node:crypto';

const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

// Maya keeps up to 10 turns in the browser and may start with her own reply or repeat a role
// after a failed answer. The concierge needs user-first, alternating turns ending with the user.
export function normaliseTurns(turns) {
  const out = [];
  for (const t of Array.isArray(turns) ? turns : []) {
    const role = t?.role === 'assistant' ? 'assistant' : t?.role === 'user' ? 'user' : null;
    const content = typeof t?.content === 'string' ? t.content.trim().slice(0, 4000) : '';
    if (!role || !content) continue;
    if (!out.length && role === 'assistant') continue;
    if (out.length && out.at(-1).role === role) out.at(-1).content = `${out.at(-1).content}\n\n${content}`.slice(0, 4000);
    else out.push({ role, content });
  }
  while (out.length && out.at(-1).role !== 'user') out.pop();
  return out.slice(-30);
}

// The site's capture payload (app.js interest forms, Maya's hand-off form) as a lead record.
// Returns null for spam (filled honeypot) and an error string for unusable input.
export function captureToLead(body, ref) {
  if (str(body?.company_website)) return null;
  const email = str(body?.email, 200);
  if (!isEmail(email)) return { error: 'email' };
  if (body?.consent !== true && body?.consent !== 'true' && body?.consent !== 'on') return { error: 'consent' };
  const source = str(body?.source, 120) || 'site:accountapoint:interest';
  return {
    kind: 'lead', id: randomUUID(), ref: ref || '', createdAt: new Date().toISOString(),
    name: str(body?.name, 120), email, phone: str(body?.phone, 40), businessName: str(body?.organisation, 160),
    need: source.split(':').pop().slice(0, 40), summary: str(body?.message, 3000) || `Interest from ${str(body?.page, 120) || 'the website'}`,
    source, page: str(body?.page, 200),
  };
}
