Local transcription and subtitles for **macOS, Windows and Linux**. Everything runs on your own machine — no uploads, no account, no per-minute fees.

---

## ⬇️ Download

| Platform | File |
|---|---|
| **macOS** — Apple Silicon (M1–M4) | `SubLocal-*-mac-arm64.dmg` |
| **macOS** — Intel | `SubLocal-*-mac-x64.dmg` |
| **Windows** — 64-bit | `SubLocal-*-win-x64.exe` |
| **Linux** — AppImage (any distro) | `SubLocal-*.AppImage` |
| **Linux** — Debian / Ubuntu | `sublocal_*_amd64.deb` |

> **Which Mac do I have?** Apple menu → **About This Mac**. If the chip says **Apple M1 / M2 / M3 / M4**, use the **arm64** file. If it says **Intel**, use the **x64** file.

---

## ⚠️ Read this before opening the app

These builds are **not code-signed yet** — certificates cost a few hundred dollars a year, so they're skipped for now. That means macOS and Windows will warn you on first launch.

**This is expected.** The app is not damaged, and it is not a virus.

Every file here is built automatically by the [public CI workflow](https://github.com/Bryce14104/sublocal/actions) in this repository, so you can see exactly how it was produced.

### macOS

You'll get a security warning, or **"SubLocal is damaged and can't be opened"**.

**Option A — right-click**

1. Right-click (or Control-click) the app
2. Choose **Open**
3. Click **Open** again in the dialog

**Option B — Terminal** — use this if Option A fails, or if it says *"damaged"*

```bash
xattr -cr /Applications/SubLocal.app
```

Then open the app normally. This only clears the "downloaded from the internet" flag macOS adds; it doesn't change the app.

### Windows

1. You'll see **"Windows protected your PC"**
2. Click **More info**
3. Click **Run anyway**

### Linux

```bash
chmod +x SubLocal-*.AppImage
./SubLocal-*.AppImage
```

Or, for the `.deb`:

```bash
sudo dpkg -i sublocal_*_amd64.deb
```

---

## First run

1. **Open the app** — you get a free **120-minute trial**, no account or card needed
2. **Drop in a video or audio file**
3. **Pick a model** — the first one downloads once (40 MB – 1 GB), then everything works offline
4. **Transcribe**, tidy up the wording, and export

Everything runs on your own machine. Nothing is uploaded.

---

## Need help?

- Open an [issue](https://github.com/Bryce14104/sublocal/issues)
- Or email **brycehill14104@icloud.com**
