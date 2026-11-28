# SubLocal

Local-first transcription and subtitle editor for macOS, Windows, and Linux.

Drop in a video or audio file, get a timestamped transcript and subtitles — generated **entirely on your machine**. No uploads, no account, no per-minute fees.

## What it does

- **Transcribes locally** with Whisper (via `@huggingface/transformers` + ONNX).
- **Edits** the transcript: fix text, nudge start/end times, split and merge segments, shift all timing to fix drift.
- **Plays the media in sync** — click a segment or timestamp to jump to that moment, with a live caption preview.
- **Exports** `SRT`, `WebVTT`, and plain-text transcripts.
- **Burns subtitles into the video** with ffmpeg, using the selected caption style.

Supported input: MP4, MOV, MKV, WebM, AVI, M4V, MP3, WAV, M4A, AAC, FLAC, OGG, Opus.

## How it works

```
Renderer (React)  ──IPC──▶  Main process
                            ├─ ffmpeg (ffmpeg-static)  → 16 kHz mono PCM
                            └─ Whisper (transformers.js / onnxruntime-node)
                                      ↓
                            segments ──▶ editor / SRT / burn-in
```

- **No native compilation is required.** `onnxruntime-node` ships prebuilt N-API binaries and `ffmpeg-static` ships a prebuilt ffmpeg, so `npm install` is enough on all three platforms.
- Models are downloaded once from the Hugging Face Hub and cached in the app's `userData/models` folder. After that the app works offline.
- Media is streamed to the UI through a privileged `media://` protocol (supports range requests, so seeking works).

## Requirements

- Node.js 20+ and npm (built/tested with Node 26, npm 11).
- Internet on first transcription (to download the Whisper model).

## Develop

```bash
npm install
npm run dev
```

## Build

```bash
npm run build          # compiles main / preload / renderer to out/
npm run start          # preview the production build

npm run dist:mac       # .dmg (arm64 + x64)
npm run dist:win       # NSIS installer (x64)
npm run dist:linux     # AppImage + .deb
```

Artifacts are written to `release/`.

> Cross-building: Windows `.exe` installers generally need to be built on Windows, and Linux artifacts on Linux (or via Docker). macOS `.dmg` must be built on macOS. Use CI (e.g. GitHub Actions with a matrix) for all three.

## Project layout

```
src/
  main/       Electron main process — window, IPC, ffmpeg, Whisper
  preload/    contextBridge API exposed to the renderer
  renderer/   React UI
  shared/     types shared across processes
scripts/
  smoke.mjs   standalone check of the ffmpeg + Whisper pipeline
```

## Notes & limitations

- Caption preview in the app is approximate; the burned-in output is authoritative.
- Word-level timestamps are not exposed yet — segments are chunk-level, with split tools to refine.
- Large models are slower on CPU. `base.en` is the default balance; `tiny.en` is fastest, `small.en` most accurate.
- Code signing / notarization is not configured. For distribution you'll want an Apple Developer ID, a Windows code-signing certificate, and (optionally) a Linux signing setup.

## Roadmap ideas

- Word-level timestamps and a karaoke-style preview.
- Batch queue (transcribe a folder overnight).
- Speaker diarization.
- Built-in model manager (download/remove models from the settings screen).
- Drag-and-drop of multiple files, and an "auto-transcribe on open" option.