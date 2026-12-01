// Where leads, handoffs and partner clicks are recorded.
// Azure Table Storage when AZURE_TABLES_CONNECTION is set, plus an optional webhook
// (Make, n8n) and HubSpot contacts for leads and handoffs. Without either, records go to the log only.
import { TableClient } from '@azure/data-tables';
import { config } from './config.js';

const tables = new Map();

async function table(name) {
  if (!config.tablesConnection) return null;
  if (!tables.has(name)) {
    const client = TableClient.fromConnectionString(config.tablesConnection, name);
    try {
      await client.createTable();
    } catch (err) {
      if (err?.statusCode !== 409) throw err; // 409 = table already exists
    }
    tables.set(name, client);
  }
  return tables.get(name);
}

async function sendWebhook(kind, record) {
  if (!config.leadWebhookUrl) return;
  try {
    await fetch(config.leadWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, ...record }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // A failed webhook must not lose the lead: it is still in the table or the log.
  }
}

// Creates or updates the visitor as a HubSpot contact (matched on email), marked as a new lead,
// with what they need in the contact's Message field. Records without an email are skipped.
export function hubspotContact(record) {
  const [firstname, ...rest] = (record.name || '').split(/\s+/);
  const properties = {
    email: record.email,
    firstname: firstname || '',
    lastname: rest.join(' '),
    lifecyclestage: record.kind === 'sale' ? 'customer' : 'lead',
    message: `[Concierge ${record.kind}${record.need ? `: ${record.need}` : ''}${record.reason ? `: ${record.reason}` : ''}] ${record.summary || ''} (ref ${record.ref || ''})`.slice(0, 1000),
  };
  if (record.kind !== 'sale') properties.hs_lead_status = record.kind === 'payment_failed' ? 'ATTEMPTED_TO_CONTACT' : 'NEW';
  if (record.kind === 'sale') properties.message = `[Paid] ${record.product} ${(record.amountPence / 100).toFixed(2)} ${(record.currency || '').toUpperCase()} (Stripe ${record.id})`;
  if (record.kind === 'payment_failed') delete properties.lifecyclestage;
  if (record.phone) properties.phone = record.phone;
  if (record.businessName) properties.company = record.businessName;
  return { inputs: [{ idProperty: 'email', id: record.email, properties }] };
}

async function sendHubspot(record, log) {
  if (!config.hubspotToken || !record.email) return;
  try {
    const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.hubspotToken}` },
      body: JSON.stringify(hubspotContact(record)),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) log.error?.(`[hubspot] ${r.status} ${(await r.text()).slice(0, 300)}`);
  } catch (err) {
    log.error?.(`[hubspot] ${err?.message}`); // the lead is still in the table or the log
  }
}

export function createStore({ log = console } = {}) {
  return {
    async saveLead(record) {
      const t = await table('conciergeleads');
      if (t) await t.createEntity({ partitionKey: record.kind, rowKey: record.id, ...record });
      else log.info?.(`[lead] ${JSON.stringify(record)}`);
      await Promise.all([sendWebhook(record.kind, record), sendHubspot(record, log)]);
    },
    async saveSale(record) {
      const t = await table('sales');
      // Stripe can send the same event twice; upsert on the Stripe id so a sale is only recorded once.
      if (t) await t.upsertEntity({ partitionKey: record.kind, rowKey: record.id, ...record }, 'Replace');
      else log.info?.(`[sale] ${JSON.stringify(record)}`);
      await Promise.all([sendWebhook(record.kind, record), sendHubspot(record, log)]);
    },
    async saveClick(record) {
      const t = await table('partnerclicks');
      if (t) await t.createEntity({ partitionKey: record.partner, rowKey: record.id, ...record });
      else log.info?.(`[click] ${JSON.stringify(record)}`);
    },
  };
}
