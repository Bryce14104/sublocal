# SubLocal — landing page

A single static page. No build step, no dependencies, no framework. Two files:

```
site/
  index.html      the page
  screenshot.png  the hero image
```

## 1. Edit your details

Open `index.html` and scroll to the **✏️ EDIT THIS BLOCK** near the bottom. It's the only thing you
need to change:

```js
const CONFIG = {
  checkoutUrl: 'https://buy.polar.sh/polar_cl_REPLACE_ME',  // your Polar checkout link
  downloadUrl: '#',                                          // where people download the app
  price: 'A$49.99',                                          // must match your Polar product
  supportEmail: 'support@example.com'                        // where customers write to
}
```

- **`checkoutUrl`** — Polar → Catalog → Checkout Links → copy the link.
- **`downloadUrl`** — where the app lives. A **GitHub Releases** page is the standard free option:
  create a repo, upload your `.dmg` / `.exe` / `.AppImage` as a release, and use
  `https://github.com/YOURNAME/sublocal/releases/latest`. Until then you can point it at your
  Polar checkout, or leave it as `#`.
- **`supportEmail`** — use the same address you verified in Polar.

## 2. Host it (free, ~2 minutes)

### Netlify Drop — easiest

1. Go to **<https://app.netlify.com/drop>**
2. **Drag the whole `site` folder** onto the page
3. You get a live URL instantly, like `https://sublocal-abc123.netlify.app`
4. Create a free account to keep it and rename it to something like `sublocal.netlify.app`

### Alternatives

- **Cloudflare Pages** — connect a GitHub repo, or upload directly. Also gives you free custom domains.
- **GitHub Pages** — push the `site` folder to a repo and enable Pages in Settings.
- **Vercel** — `npx vercel` inside the folder.

## 3. Put the URL into Polar

Once it's live, paste the URL into **Polar → the "Add your product website" checklist item**, then
submit for review. Polar's team opens it during review, so make sure the live URL loads before you
submit.

## Custom domain (optional)

A `sublocal.something` domain costs about A$15/year and makes the whole thing look more legitimate
on receipts and in search results. Netlify and Cloudflare Pages both support custom domains for
free — you just point the DNS at them.

## Notes

- The page is **dark-themed to match the app**, so it looks like one product.
- It's **fully responsive** — it works on phones.
- No external fonts or scripts are loaded, so it's fast and works offline.
- The hero screenshot (`screenshot.png`) is a real capture of the app. If you change the app's UI,
  re-capture it so the page stays accurate.
