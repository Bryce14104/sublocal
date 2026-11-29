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
```

> This npm version blocks package install scripts by default. The required approvals are already
> recorded in `package.json` under `allowScripts` (electron, ffmpeg-static, onnxruntime-node).

## Build

```bash
npm run build          # compile main / preload / renderer to out/
npm run start          # preview the production build

npm run dist:mac       # .dmg (arm64 + x64)
npm run dist:win       # NSIS installer (x64)
npm run dist:linux     # AppImage + .deb
```

Artifacts are written to `release/`. Cross-building: build Windows on Windows and Linux on Linux (or CI).

## Project layout

```
src/
  main/       Electron main — window, IPC, ffmpeg, Whisper, model cache, batch runner
  preload/    contextBridge API exposed to the renderer
  renderer/   React UI
  shared/     types + formatting/export logic (used by both processes)
scripts/
  smoke.mjs   standalone check of the ffmpeg + Whisper pipeline
```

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

## Notes

- Burned-in captions are written as a real ASS file whose script resolution matches the video,
  so font sizes and margins are in true pixels — the in-app preview matches the export, at any
  resolution. (ffmpeg's built-in SRT→ASS path assumes a 384×288 canvas and would scale the text
  far too large.)
- Code signing / notarization is not configured. For distribution you'll want an Apple Developer ID and a Windows code-signing certificate.
