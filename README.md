# Accountapoint website (new) and concierge

The public website for accountapoint-ai.com, copied page for page from the live site on 1 Dec 2026, with a subtle
galaxy finish (`app/css/galaxy.css`, dark by default), Maya upgraded to the Claude concierge, partner links,
Stripe checkout and HubSpot leads. It runs on its own Static Web App, **accountapoint-concierge**.

**The client portal and sign-up stay on the original Static Web App (accountapoint-website)**, whose back-end source
is lost: `/portal.html` and `/onboarding.html` redirect there (`app/staticwebapp.config.json`), and the price feed
is read from it (`LEGACY_ORIGIN`). **Never deploy this repo to accountapoint-website** — republishing that app
without its original `api` folder would delete the portal and sign-up back end.

- `app/` — the Business tools page (chat widget, own services, partner offers). No cookies, no trackers.
- `api/` — Azure Functions (Node 20):
  - `POST /api/chat` — one concierge turn (Claude Messages API with tools)
  - `GET /api/partners` — partner offers whose links are live
  - `GET /api/go/{partner}` — logs a click (no IP, no cookie) and redirects to the partner's tracking link
  - `GET /api/products` — which of our own services can be paid for online right now
  - `GET /api/pay/{product}` — starts Stripe Checkout (hosted by Stripe; card details never reach us)
  - `POST /api/stripe-webhook` — records paid sales and failed subscription payments, and marks the buyer as a customer in HubSpot
  - `POST /api/maya/chat` — Maya on the main pages, answered by the concierge (no voice)
  - `POST /api/capture` — the site's interest and contact forms, saved as leads (table, HubSpot, webhook)
  - `GET /api/offer` — the price list, read from the original back end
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

3. **Stripe** (payments, paid out to the bank account in Stripe → Settings → Business → Bank accounts):
   - Developers → API keys → copy the **Secret key** (or create a restricted key with Checkout Sessions: Write) into `STRIPE_SECRET_KEY`. Use the `sk_test_` key first, the `sk_live_` key on launch day.
   - Developers → Webhooks → Add endpoint `https://partners.accountapoint-ai.com/api/stripe-webhook`, events
     `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.payment_failed`.
     Copy its **Signing secret** (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
   - Set `SITE_URL` to `https://partners.accountapoint-ai.com`.
   - The £249 company formation can be paid for straight away. For monthly plans or per-payslip billing, create the
     product with a recurring price in Stripe → Product catalogue, then add its Price id to `STRIPE_PRICES`, e.g.
     `{"plan_employer":"price_123","addon_books":"price_456"}`. Until then those services show Apply instead of Pay now.
   - When a terms page exists, set `TERMS_URL` and Stripe adds a required "I agree to the terms" tick-box
     (also add the URL in Stripe → Settings → Public details).
4. Open `https://<app>.azurestaticapps.net/api/health` — it should show `"keySet": true`, `"stripeSet": true` and `"webhookSet": true`.
5. **Squarespace DNS** → add `CNAME partners → <app>.azurestaticapps.net`, then in Azure → Custom domains add
   `partners.accountapoint-ai.com`.
6. Link to `https://partners.accountapoint-ai.com` from the main site's menu.

## Running locally

```
cd api && npm install
npm i -g @azure/static-web-apps-cli azure-functions-core-tools@4
swa start app --api-location api   # with ANTHROPIC_API_KEY in api/local.settings.json
```
