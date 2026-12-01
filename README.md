# Accountapoint concierge

An AI concierge and partner-offers page for Accountapoint, built as its own Azure Static Web App
so it can never touch the main site (accountapoint-website). **Never deploy this repo to the main site's
Static Web App** — republishing that app without its original `api` folder would remove Maya, the forms and the portal.

- `app/` — the Business tools page (chat widget, own services, partner offers). No cookies, no trackers.
- `api/` — Azure Functions (Node 20):
  - `POST /api/chat` — one concierge turn (Claude Messages API with tools)
  - `GET /api/partners` — partner offers whose links are live
  - `GET /api/go/{partner}` — logs a click (no IP, no cookie) and redirects to the partner's tracking link
  - `GET /api/health` — uptime check
- `tests/` — tests using a scripted stand-in for Claude, so they cost nothing: `cd api && npm install && npm test`

## How the concierge works

The concierge runs on the Claude Messages API (`claude-opus-5-5`) with five tools:
`find_options` (own services with live prices from the main site's `/api/offer`, plus live partners),
`partner_link`, `start_application`, `save_contact` (only with consent) and `hand_to_person`.
It never gives regulated advice, never asks for bank, card or ID details, only offers funding partners to limited
companies, and every partner button carries the commission notice.

## Turning a partner on

Each partner in `api/src/lib/partners.json` starts as `"status": "pending"`. When the affiliate network approves you,
paste the tracking link into `url` and set `"status": "live"`. Only partners with a live `https://` link are ever shown.

## Go-live steps (done by an account owner)

1. **Azure** → Create a resource → Static Web App → Free or Standard plan, region West Europe.
   Source: GitHub, this repo, branch `main`. Build preset: Custom. App location `app`, API location `api`, output location blank.
2. Static Web App → **Environment variables**:

   | Name | Required | What |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | yes | From console.anthropic.com. Set a monthly spend limit there. |
   | `BOOKING_URL` | no | A Calendly / Microsoft Bookings link for "Book a call" |
   | `AZURE_TABLES_CONNECTION` | no | Storage account connection string; leads and clicks go to tables `conciergeleads` and `partnerclicks` |
   | `HUBSPOT_TOKEN` | recommended | HubSpot → Settings → Integrations → Private apps → create one with scope `crm.objects.contacts.write`, copy its token. Every lead becomes a HubSpot contact (lead status New, need in the Message field). |
   | `LEAD_WEBHOOK_URL` | no | Make / n8n webhook to receive each lead |
   | `CONTACT_EMAIL` | no | Defaults to info@accountapoint-ai.com |
   | `CONCIERGE_EFFORT` | no | `low` (default), `medium` or `high` |
   | `RATE_LIMIT_PER_MINUTE` | no | Messages per visitor per minute, default 12 |

3. Open `https://<app>.azurestaticapps.net/api/health` — it should show `"keySet": true`.
4. **Squarespace DNS** → add `CNAME partners → <app>.azurestaticapps.net`, then in Azure → Custom domains add
   `partners.accountapoint-ai.com`.
5. Link to `https://partners.accountapoint-ai.com` from the main site's menu.

## Running locally

```
cd api && npm install
npm i -g @azure/static-web-apps-cli azure-functions-core-tools@4
swa start app --api-location api   # with ANTHROPIC_API_KEY in api/local.settings.json
```
