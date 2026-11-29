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

## macOS: two builds, two architectures

macOS gets **two** DMGs:

| File | For |
|---|---|
| `SubLocal-x.y.z-mac-arm64.dmg` | Apple Silicon (M1/M2/M3/M4) |
| `SubLocal-x.y.z-mac-x64.dmg` | Intel Macs |

They have to be built on matching runners, because the app bundles native ONNX Runtime
binaries that are CPU-specific. The workflow uses:

- `macos-latest` (Apple Silicon) → `npm run dist:mac:arm64`
- `macos-15-intel` (Intel) → `npm run dist:mac:x64`

GitHub supports the Intel runner until **August 2027**, after which Intel macOS runners
are being retired entirely.

### Why only the Intel build uses an older ONNX Runtime

**Microsoft dropped macOS Intel support in ONNX Runtime 1.24.** 1.23.0 is the last release that
ships a `darwin/x64` binary, and transformers.js pins 1.30.0 — which has no Intel Mac runtime at
all. Without special handling, an Intel build would package arm64 native modules and crash the
moment anyone tried to transcribe.

Rather than downgrading **every** platform, the workflow swaps the runtime in for the Intel job
only:

```yaml
- name: Pin ONNX Runtime for Intel macOS
  if: matrix.onnx
  run: |
    cd "$RUNNER_TEMP"
    npm pack "onnxruntime-node@${{ matrix.onnx }}" >/dev/null
    tar -xzf onnxruntime-node-*.tgz
    rm -rf "$GITHUB_WORKSPACE/node_modules/onnxruntime-node"
    cp -R package "$GITHUB_WORKSPACE/node_modules/onnxruntime-node"
    test -d "$GITHUB_WORKSPACE/node_modules/onnxruntime-node/bin/napi-v6/darwin/x64"
```

So:

| Build | ONNX Runtime |
|---|---|
| macOS Apple Silicon | 1.30.0 (newest) |
| **macOS Intel** | **1.23.0** |
| Windows | 1.30.0 |
| Linux | 1.30.0 |

The step fails loudly if `darwin/x64` isn't present, so a broken Intel build can't ship quietly.
I verified transformers.js 4.3.2 transcribes correctly against 1.23.0.

**If you drop Intel support later:** remove the `macOS-Intel` job and the `onnx` matrix entry.
Every platform then runs the newest runtime.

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
