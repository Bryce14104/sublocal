# SubLocal

Local-first transcription and subtitle editor for macOS, Windows, and Linux.

Drop in a video or audio file and get a timestamped transcript and subtitles — generated **entirely on your machine**. No uploads, no account, no per-minute fees.

## Features

### Transcription engine
- **Local Whisper** via `@huggingface/transformers` (ONNX) — nothing leaves your machine.
- **In-app model manager** — download, switch, and delete accuracy tiers without a terminal:
  | Tier | Model | Size |
  |---|---|---|
  | Fastest | Tiny (English / Multilingual) | ~40 MB |
  | Balanced | Base (English / Multilingual) | ~77 MB |
  | Accurate | Small (English / Multilingual) | ~260 MB |
  | Studio | Large-v3 Turbo (Multilingual, word timestamps) | ~1 GB |
- **90+ languages** with auto-detect, plus **Translate to English** for foreign audio.
- **Custom vocabulary — enforced, not just hinted** — every term is spelled exactly as you type it in the final transcript (so *github* → *GitHub*). Near-misses are matched automatically (*kubernets* → *Kubernetes*, *postgres* → *PostgreSQL*, *sub local* → *SubLocal*), and `heard => Correct` rules force an exact replacement. You can also re-apply vocabulary to a transcript you already have.
- **Word-level timings** with the Studio model (karaoke-style caption highlighting).
- Models are cached in your app-data folder and work **offline** after the first download.

### Input
- **Direct video/audio support** — MP4, MOV, MKV, WebM, AVI, M4V, MP3, WAV, M4A, AAC, FLAC, OGG, Opus (decoded with bundled ffmpeg — no manual conversion).
- **Drag & drop** single files, multiple files, or whole folders.
- **Batch queue** — add many files or a folder, choose an output folder, and transcribe them all in one run.

### Editing & playback
- Synced player: click a segment or timestamp to seek, with a live caption preview.
- **Karaoke word highlighting** when word-level timings are available.
- **Playback speed** (0.75×–2×) and keyboard-first proofreading.
- **Find & replace all** across the transcript.
- Split / merge / delete segments, edit text and timings, and shift all timing to fix drift.

### Export
- **Subtitles** — `.srt`, `.vtt`, with **max characters per line** and **max lines per caption** controls.
- **Documents** — `.txt`, `.md` with optional timestamps and speaker labels.
- **Markers** — `.csv` (timed markers) and `.fcpxml` (Final Cut Pro markers).
- **Burned-in captions** — render a captioned `.mp4` with ffmpeg, with style presets.

### Keyboard shortcuts
| Key | Action |
|---|---|
| `Space` | Play / pause |
| `←` / `→` | Back / forward 3 s |
| `[` / `]` | Slower / faster playback |
| `Cmd/Ctrl + F` | Toggle find & replace |

## How it works

```
Renderer (React)  ──IPC──▶  Main process
                            ├─ ffmpeg (ffmpeg-static)      → 16 kHz mono PCM
                            ├─ Whisper (transformers.js / onnxruntime-node)
                            └─ HF Hub downloader           → <userData>/models
                                      ↓
                            segments ──▶ editor / SRT / VTT / FCPXML / burn-in
```

- **No native compilation.** `onnxruntime-node` ships prebuilt N-API binaries and `ffmpeg-static` ships a prebuilt ffmpeg, so `npm install` is enough on all three platforms.
- The model cache mirrors the Hugging Face repo layout, so models are shared between the app and `transformers.js`.
- Media streams to the UI through a privileged `media://` protocol (supports range requests, so seeking works).

## Requirements

- Node.js 20+ and npm (built/tested with Node 26, npm 11).
- Internet on first use of each model.

## Develop

```bash
npm install
npm run dev

npm test                 # unit tests (node:test) for the shared format / timing / vocabulary logic
npm run typecheck        # type-check main, renderer and tests
```

> This npm version blocks package install scripts by default. The required approvals are already
> recorded in `package.json` under `allowScripts` (electron, ffmpeg-static, onnxruntime-node).

## Build

```bash
npm run build            # compile main / preload / renderer to out/
npm run start            # preview the production build

npm run dist:mac         # .dmg for the current Mac's architecture
npm run dist:mac:arm64   # .dmg for Apple Silicon
npm run dist:mac:x64     # .dmg for Intel Macs
npm run dist:win         # NSIS installer (x64)
npm run dist:linux       # AppImage + .deb
```

Artifacts are written to `release/`. Windows and Linux builds need those platforms (or CI) —
see [RELEASING.md](RELEASING.md).

## Installing (what your users need to do)

The builds are **unsigned** — code-signing certificates cost hundreds per year, so they're
skipped for now. That means macOS and Windows show a warning on first launch. **Put these
instructions on your download page.** Without them, people assume the app is broken or
malicious and ask for a refund.

### macOS

Gatekeeper blocks unsigned apps. The user will see *"SubLocal is damaged and can't be opened"*
— that's not damage, it's the quarantine flag.

**Easiest:** right-click the app → **Open** → **Open** again.

**If that fails** (or it says "damaged"), open **Terminal** and run:

```bash
xattr -cr /Applications/SubLocal.app
```

Then open the app normally. This clears the quarantine flag macOS adds to downloaded files.

### Windows

SmartScreen shows *"Windows protected your PC"*. Click **More info** → **Run anyway**.

### Linux

Nothing needed. `chmod +x SubLocal-*.AppImage` and run it.

### Reassuring nervous users

Worth saying on your download page: the builds are produced by the public CI workflow in
this repository, so anyone can verify the binaries came from this source.

## Project layout

```
src/
  main/       Electron main — window, IPC, ffmpeg, Whisper, model cache, batch, licensing
  preload/    contextBridge API exposed to the renderer
  renderer/   React UI
  shared/     types + formatting/export/licence logic (used by both processes)
test/         unit tests for the shared logic (run with `npm test`)
site/
  index.html  the marketing/landing page (static, no build step)
scripts/
  smoke.mjs        standalone check of the ffmpeg + Whisper pipeline
  make-license.mjs issues offline licence keys
```

## Docs

- **[SETUP.md](SETUP.md)** — how to set up selling: Polar account, product, licence keys, sandbox
  testing, packaging, and day-to-day operations.
- **[FOR-PARENTS.md](FOR-PARENTS.md)** — a plain-English explanation for a parent or guardian who
  needs to own the payment account.
- **[site/README.md](site/README.md)** — how to configure and host the landing page.
- **[RELEASING.md](RELEASING.md)** — how to build and publish releases for all three platforms
  via GitHub Actions (including the public-vs-private repo tradeoff).

## Not implemented yet (and why)

These are deliberately deferred rather than half-built:

- **Speaker diarization** — needs dedicated speaker-embedding + clustering models; a weak version would be worse than none.
- **Local LLM summaries / chapters** — needs a multi-GB text model and prompt plumbing; a natural next step.
- **Live mic / system-audio recording** — system-audio capture is very platform-specific.
- **Watch folders** — needs a persistent watcher + settings screen.
- **Confidence highlighting** — the ONNX pipeline doesn't expose per-word confidence.
- **Cross-device license sync** — needs a backend/account service.
- **GPU acceleration** — `onnxruntime-node` runs on CPU; WebGPU would require moving inference into the renderer.
- **`.docx` / `.pdf` export** — `.txt`/`.md` cover most needs without extra dependencies.
- **Global transcript search library** — needs a persistent local index.

## Licensing

SubLocal ships with a working licence system: a **free trial** (30 minutes of audio), then a
one-time key to keep transcribing. Everything else — playback, editing, exporting — stays
available, so an expired trial never holds your work hostage.

Two backends sit behind one interface:

| Provider | How it works | Use for |
|---|---|---|
| `offline` (default) | Ed25519-signed keys verified locally with a public key embedded in the app. No server, works forever offline. | One-time / lifetime licences, or selling before your store is set up |
| `polar` | Activate/validate/deactivate against Polar's public licence API. Polar is the merchant of record (handles global tax), generates and emails keys, enforces the device limit, and revokes on refunds. | The recommended automated route |

**Setting up Polar is a one-file change.** See **[SETUP.md](SETUP.md)** for the full
step-by-step walkthrough. The short version: create a Polar product and a *License Keys*
benefit, then paste three values into the **⚙️ CONFIGURE ME** block at the top of
`src/main/license.ts`:

```ts
const POLAR_ORGANIZATION_ID = process.env.SUBLOCAL_POLAR_ORGANIZATION_ID || ''  // Settings → Identifiers
const POLAR_BENEFIT_ID      = process.env.SUBLOCAL_POLAR_BENEFIT_ID      || ''  // Catalog → Benefits
const CHECKOUT_URL          = process.env.SUBLOCAL_CHECKOUT_URL          || ''  // Product → Share
const PRICE_LABEL           = process.env.SUBLOCAL_PRICE_LABEL           || 'A$49.99'
```

Until those IDs are set, the app runs in offline-key mode (the Buy button is hidden), so
you can ship before your store is ready.

### Issuing offline keys

The keypair was generated into `~/.sublocal-license/` (outside the repo). The **private key**
(`private.pem`, mode 600) signs licences; the matching public key is embedded in
`src/main/license.ts`.

```bash
# Lifetime licence, all v1.x updates
node scripts/make-license.mjs --name "Jane Doe" --email jane@example.com

# Licence that expires on a date
node scripts/make-license.mjs --name "Acme Ltd" --expires 2027-01-01
```

Paste the printed key into the app's **Licence** dialog.

> ⚠️ **Back up `~/.sublocal-license/private.pem` and never commit or share it.** Anyone with it can
> mint licences. If you lose it you cannot issue keys that existing installs will accept — you'd
> have to ship a new build with a new public key.

### Behaviour

- The key is stored encrypted via Electron `safeStorage` (OS keychain) where available.
- An unvalidated provider licence keeps working for **30 days offline** — a paying customer is
  never locked out by a dropped connection.
- Validation failures only downgrade on an explicit "not valid" answer, never on a network error.
- Licences carry a `major` field, which is the hook for **paid major-version upgrades** (a v1 key
  keeps working through all 1.x; a v2 release can require a new key).

## Notes

- Burned-in captions are written as a real ASS file whose script resolution matches the video,
  so font sizes and margins are in true pixels — the in-app preview matches the export, at any
  resolution. (ffmpeg's built-in SRT→ASS path assumes a 384×288 canvas and would scale the text
  far too large.)
- Code signing / notarization is not configured. For distribution you'll want an Apple Developer ID and a Windows code-signing certificate.
