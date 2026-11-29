# Releasing SubLocal

## Why builds run in CI

You're on a Mac, so you can only build the macOS app locally. **Windows `.exe` and Linux
`.AppImage` files have to be built on those platforms.** GitHub Actions does that for free.

The workflow lives at `.github/workflows/release.yml` and builds all three platforms in parallel.

## One-time setup

1. **Create a GitHub repository.** Go to <https://github.com/new>, name it `sublocal`, and
   choose **Public** or **Private** (see the note below).
2. **Push this project to it.** From the project folder:

   ```bash
   git remote add origin https://github.com/Bryce14104/sublocal.git
   git branch -M main
   git push -u origin main
   ```

   GitHub will ask you to sign in the first time.

## Cutting a release

```bash
git tag v1.0.0
git push origin v1.0.0
```

That triggers the workflow. When it finishes (10–15 minutes), you'll have a release at
`https://github.com/Bryce14104/sublocal/releases` containing the `.dmg`, `.exe` and `.AppImage`.

You can also run the workflow manually from the **Actions** tab without tagging — it'll
produce downloadable artifacts, but no public release.

## Then point the website at it

Once the first release exists, set the download URL in `site/index.html`:

```js
downloadUrl: 'https://github.com/Bryce14104/sublocal/releases/latest'
```

The **Download free** button reappears automatically. Re-upload the `site` folder to Netlify.

## ⚠️ Public or private — this matters

GitHub release assets on a **private** repo **cannot be downloaded by the public** — they need
a GitHub login. So:

| Repo visibility | Downloads work? | Source is… |
|---|---|---|
| **Public** | ✅ Yes | visible to everyone |
| **Private** | ❌ No | private |

If you make it public, anyone can read the source — including the licence check, which is the
one thing standing between your app and people using it for free. In practice most buyers won't
compile an Electron app from source, but it does make bypassing trivial for anyone who wants to.

**Your options:**

1. **Public repo (simplest).** Downloads work immediately, costs nothing. Accept the small piracy
   risk while you're starting out.
2. **Private repo + a second public repo** that holds only the binaries. Your source stays private.
3. **Private repo + Cloudflare R2** for the files (free: 10 GB storage, no egress fees). The most
   "correct" setup, but the most steps.

Start with option 1 if you just want it working. You can move to 2 or 3 later without changing the
app — only the `downloadUrl` on the site changes.

## ⚠️ macOS: Apple Silicon only

The macOS build is **arm64 only** (M-series Macs). This is deliberate, not laziness:

`onnxruntime-node` — the runtime that executes the Whisper speech model — **ships no Intel
(`darwin/x64`) binary.** Building an Intel Mac app would package arm64 native modules and then
fail the moment someone tried to transcribe anything. Shipping a broken download is worse than
not shipping one.

So Intel Macs are currently unsupported. Supporting them would need a different inference
runtime, which is a substantial change. Every Mac sold since late 2020 is Apple Silicon, so the
addressable market is mostly covered.

If you later want to verify this yourself: `find node_modules/onnxruntime-node -name "*.node"`
shows `darwin/arm64` but no `darwin/x64`.

## Version numbers

`package.json` has `"version": "0.1.0"`. Bump it before tagging so the release matches:

- `0.1.x` — bug fixes
- `0.2.0` — new features
- `1.0.0` — the first "proper" release

Tag names should match: `git tag v0.1.0`.

## Signing (you're skipping it for now)

The builds are **unsigned**, so:

- **macOS:** users must **right-click → Open**, or run `xattr -cr /Applications/SubLocal.app`.
- **Windows:** SmartScreen shows "Windows protected your PC" → **More info** → **Run anyway**.

Put both of those on your download page — it saves a lot of support emails. If you add an Apple
Developer ID or a Windows certificate later, set the relevant secrets in the repo and remove
`CSC_IDENTITY_AUTO_DISCOVERY: false` from the workflow.
