# SubLocal — selling setup guide

This walks you from nothing to taking real payments with **fully automatic** licence
delivery. Follow it top to bottom; it takes about 45 minutes plus build time.

**What you get at the end:** a customer clicks Buy → pays → Polar emails them a key →
they paste it into the app → it activates. Refunds and chargebacks revoke access
automatically. No server, no database, nothing to maintain.

---

## 0. What you need first

- A **Polar account** (free) — <https://polar.sh/signup>
- Your app already builds (`npm run build` works)
- The private key you generated earlier at `~/.sublocal-license/private.pem` — **back this up**

> **You don't need a server.** Polar's licence API is called directly from the app using a
> public endpoint that needs no secret token, so it's safe to ship.

---

## 1. Create your Polar account

1. Go to <https://polar.sh/signup> and sign up.
2. Complete the onboarding — Polar is a **merchant of record**, so they'll ask for your
   business details and a payout method (bank transfer via Stripe).
3. ⚠️ **Check that your country is supported for payouts.** Polar pays out via Stripe.
   Find the supported-countries page in their docs during onboarding. If Australia isn't
   listed, stop here and use the [alternative route](#12-alternative-if-polar-cant-pay-you).
4. In the dashboard, create an **Organization** for your business (e.g. "SubLocal").
   Personal accounts work too, but an organization looks more trustworthy on the receipt.

---

## 2. Create your product

1. In the Polar dashboard go to **Catalog → Products → Create Product**.
2. Fill it in:
   - **Name:** `SubLocal`
   - **Description:** *Local transcription and subtitle editor. Runs entirely on your
     machine — no uploads, no per-minute fees.*
   - **Pricing:** **One-time purchase**, price **A$49.99** (the lifetime plan)
   - Optionally also create a second product: **Monthly subscription, A$4.99 AUD** — see
     [Two plans](#two-plans-subscription--lifetime) below
3. Save. Leave the checkout link handy — you'll need it in step 4.

> **On the price:** A$49.99 (roughly US$33) is a fair, defensible number. The closest
> comparable, MacWhisper, sells for €39–€79 one-time. You can run a launch discount
> (e.g. `A$29` for the first month via a Polar discount code) to gather reviews, then raise it.

---

## 3. Create the licence key benefit

This is what makes Polar generate and email keys automatically.

1. Go to **Catalog → Benefits → Create Benefit**.
2. **Type:** `License Keys`
3. Configure:
   - **Description:** `SubLocal licence`
   - **Key prefix:** `SUBL` (optional but nice)
   - ✅ **Limit Activations** → set to **3** (this is your 3-device limit)
   - Leave **Expires** OFF (one-time purchase = perpetual licence)
   - Leave **Limit Usage** OFF
4. Save.
5. Now **attach the benefit to your product**: open the product from step 2 →
   **Benefits** → add the licence-key benefit you just created.
6. Save the product.

> If you forget to enable **Limit Activations**, activation still works — the app detects
> the `403` and falls back to a plain validation. You just won't get device counting.

---

## Two plans: subscription + lifetime

You can sell both at once. The app handles either automatically — a monthly key and a lifetime key
both unlock the same app.

### In Polar

1. Create a second product: **SubLocal Monthly**, **Subscription**, **A$4.99 AUD / month**.
2. Give it a **License Keys** benefit. Its own benefit is fine — the app deliberately does **not**
   send `benefit_id` when validating, so a key from either product unlocks the app. (Polar's
   `benefit_id` filter exists to stop a key for one product unlocking a *different* product; here
   every product unlocks this app, so the filter isn't wanted.)
3. Copy the monthly product's checkout link.
4. Add it to the ⚙️ CONFIGURE ME block:

```ts
const CHECKOUT_URL_MONTHLY = process.env.SUBLOCAL_CHECKOUT_URL_MONTHLY || 'https://buy.polar.sh/polar_cl_...'
const PRICE_LABEL_MONTHLY = process.env.SUBLOCAL_PRICE_LABEL_MONTHLY || 'A$4.99/month'
```

Leave `CHECKOUT_URL_MONTHLY` empty and the app shows only the one-off option — nothing breaks.

### What happens when a subscription ends

Polar marks the key expired. The app re-checks every few days and, on an explicit "not valid"
answer, marks the licence inactive. The app keeps working for anything already transcribed; it just
stops starting new transcriptions.

### On the website

Set `checkoutUrlMonthly` in `site/index.html`. If it's empty, the monthly pricing card is removed
automatically, so the page can never advertise a plan you can't sell.

## 4. Copy your three values

You need three things. In the Polar dashboard:

| What | Where to find it | Example |
|---|---|---|
| **Organization ID** | **Settings → Identifiers** (or the org switcher) | `b1c2d3e4-...` |
| **Benefit ID** | **Catalog → Benefits →** your licence benefit | `f5e6d7c8-...` |
| **Checkout link** | Your product → **Share → Copy checkout link** | `https://buy.polar.sh/polar_cl_...` |

Keep these three strings — they're not secrets, but you need them exactly.

---

## 5. Paste them into the app

Open `src/main/license.ts` and find the block marked **⚙️ CONFIGURE ME** near the top:

```ts
/** Polar → Settings → Identifiers → Organization ID */
const POLAR_ORGANIZATION_ID = process.env.SUBLOCAL_POLAR_ORGANIZATION_ID || ''
/** Polar → Catalog → Benefits → your License Keys benefit → ID */
const POLAR_BENEFIT_ID = process.env.SUBLOCAL_POLAR_BENEFIT_ID || ''
/** Your Polar checkout link (Product → Share → Copy checkout link) */
const CHECKOUT_URL = process.env.SUBLOCAL_CHECKOUT_URL || ''
/** Shown on the Buy button. Set the same price in your Polar product. */
const PRICE_LABEL = process.env.SUBLOCAL_PRICE_LABEL || 'A$49.99'
```

Paste your values between the quotes:

```ts
const POLAR_ORGANIZATION_ID = process.env.SUBLOCAL_POLAR_ORGANIZATION_ID || 'b1c2d3e4-....'
const POLAR_BENEFIT_ID      = process.env.SUBLOCAL_POLAR_BENEFIT_ID      || 'f5e6d7c8-....'
const CHECKOUT_URL          = process.env.SUBLOCAL_CHECKOUT_URL          || 'https://buy.polar.sh/polar_cl_....'
const PRICE_LABEL           = process.env.SUBLOCAL_PRICE_LABEL           || 'A$49.99'
```

That's it. As soon as both IDs are present the app switches from "offline keys only" to
Polar automatically — the **Buy** button appears and the Licence dialog shows *Polar*.

**Until you do this, the app still works** — it just accepts offline keys only and hides
the Buy button. So you can ship before Polar is ready.

---

## 6. Test it in the sandbox first (strongly recommended)

Polar has a sandbox so you can go through a real purchase without spending money.

1. In Polar, switch the dashboard to **Sandbox** mode (toggle in the sidebar).
2. Repeat steps 2–4 in the sandbox — sandbox products, benefits and IDs are **separate**.
3. In `src/main/license.ts` temporarily point the API at the sandbox:

   ```ts
   const POLAR_API = process.env.SUBLOCAL_POLAR_API || 'https://sandbox-api.polar.sh'
   ```

4. Paste the **sandbox** org ID, benefit ID and checkout link into the constants.
5. Run the app:

   ```bash
   npm run dev
   ```

6. In the app: **Licence → Buy** → complete the sandbox checkout with a test card
   (Polar's sandbox shows you the test details) → copy the key from the sandbox receipt
   or the customer portal → paste it into the app → **Activate**.
7. You should see **✓ Licensed** in the header, and *Licensed to …* in the dialog.
8. Press **Deactivate on this device**, then re-activate — that exercises the activation
   limit properly.
9. When you're happy, **switch the constants back to the live values** from step 5.

> Sandbox API version: if activation fails with a message mentioning the API version, set
> `POLAR_VERSION` in the same block to whatever the sandbox docs specify. The app also
> retries once without the version header automatically, so this is rarely needed.

---

## 7. Build and test the real thing

1. Make sure the constants hold your **live** org/benefit/checkout values.
2. Build:

   ```bash
   npm run build
   npm start        # quick sanity check of the production build
   ```

3. Buy your own product for real (or issue yourself a 100% discount code in Polar).
   Confirm the key arrives by email and activates.
4. Issue a refund to yourself in Polar and confirm the app shows the licence as no longer
   active the next time it re-checks (within ~3 days, or immediately if you delete
   `license.json` and re-enter the key).

---

## 8. Package for your users

```bash
npm run dist:mac     # .dmg  (build on macOS)
npm run dist:win     # .exe  (build on Windows, or CI)
npm run dist:linux   # AppImage + .deb (build on Linux, or CI)
```

Artifacts land in `release/`.

⚠️ **These builds are unsigned** (you decided to skip the certificates). Expect:

- **macOS:** Gatekeeper will block it. Tell users to **right-click → Open**, or run
  `xattr -cr /Applications/SubLocal.app`. You also can't auto-update on macOS.
- **Windows:** SmartScreen shows "Windows protected your PC" → **More info** → **Run anyway**.

Put those two sentences in your download page and your README. It'll save you a lot of
support email.

---

## 9. Day-to-day operations

All of this is in the Polar dashboard — no code:

| Task | Where |
|---|---|
| See sales and get paid | **Balances / Payouts** |
| Find a customer's key | **Sales** → open the order |
| Disable a leaked/abused key | **Catalog → Benefits →** the licence → find the key → disable |
| Raise the device limit | Edit the benefit's activation limit |
| Issue a refund | **Sales** → the order → Refund (access revokes automatically) |
| Reset someone's activations | The customer can do it themselves in the Polar customer portal |

---

## 10. Pricing, and when to change plans

- Polar **Starter** is free: **5% + 50¢** per sale, plus **+1.5%** for cards issued
  outside the US.
- On an **A$49.99** sale to a non-US card you net roughly **A$46**.
- Past roughly **$1,379/month** in sales, Polar's **$20/mo Pro** plan (3.8% + 40¢) is
  cheaper. Don't switch before then.

**Recommended price:** **A$49.99 AUD one-time**, or **A$4.99 AUD/month**. The lifetime plan
pays for itself after about 10 months of the monthly plan, which is a fair nudge.

---

## 11. Shipping a paid major version later

The licence system has a version gate built in:

- `LICENSE_MAJOR` in `src/main/license.ts` is currently **1**.
- Licences are activated with a `major_version: 1` condition, so every v1.x build accepts
  them.
- When you ship a paid **v2**, bump `LICENSE_MAJOR` to `2`. Existing keys stop validating
  and customers need an upgrade key. Create a second Polar product (e.g. "SubLocal
  upgrade", $25) for that.

> Do this only for a genuinely major release. It's a real ask of your customers.

---

## 12. Alternative if Polar can't pay you

If Polar doesn't support payouts in your country, use the **offline keys** you already
have plus a payment provider:

1. Sell via **Stripe** (or Stripe Managed Payments).
2. Add a **webhook** (a small Cloudflare Worker is enough) that, on a successful payment,
   runs the same signing logic as `scripts/make-license.mjs` and emails the key.
3. Put your private key in the worker as a secret.

This is cheaper (≈2.9% + 30¢) but you own the infrastructure and the key sits on a
server. Everything else in this guide is unchanged — the app already supports it.

---

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Buy button missing | `CHECKOUT_URL` is empty in `src/main/license.ts` |
| "Could not reach the licence server" | No internet, or `POLAR_API` points at the sandbox while you're using live IDs (or vice-versa) |
| "This licence key is not valid" | Wrong product — the key belongs to a different Polar benefit/org |
| Activation refused with a 403 | The benefit has no activation limit; the app falls back automatically, but set **Limit Activations** to get the 3-device cap |
| Key activates but the app shows trial | You're running a build with empty org/benefit IDs — rebuild after editing the constants |
| Licence suddenly "no longer active" | The order was refunded, charged back, or the key was disabled in Polar |

---

## Quick reference: what changed in the code

| File | Role |
|---|---|
| `src/main/license.ts` | The whole licence system — **the ⚙️ CONFIGURE ME block is the only thing you edit** |
| `src/shared/license.ts` | Types + trial length (`TRIAL_MINUTES`, currently 120) |
| `src/renderer/src/components/LicenseModal.tsx` | The Licence dialog |
| `scripts/make-license.mjs` | Issues offline keys (still works, and is your backup plan) |
| `~/.sublocal-license/private.pem` | Your signing key — **back it up, never commit it** |
