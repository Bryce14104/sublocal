# Getting SubLocal's first users

A practical, zero-budget plan. The product is done; this is about distribution.

---

## Who we're targeting (the beachhead)

**Privacy-conscious Mac users who are tired of subscriptions and uploads.**
Concretely: podcasters, YouTubers, journalists, students and researchers on macOS who
have heard of Whisper/MacWhisper but don't want another monthly fee or to upload their
audio to a server.

Why this audience first:
- They **understand and value** "nothing leaves your machine" — it's a buying reason, not a feature.
- They are **least put off by an unsigned build** (they know indie apps).
- Your **wedge is real**: MacWhisper is a great app but Mac-only and paid; Otter/Descript
  charge by the minute and upload everything. You offer *no uploads + buy once + it also
  runs on Windows and Linux*.

Don't market to "everyone who needs transcription". Pick these people and talk only to them
for the first 100 users.

### One-line pitch (use everywhere)
> **SubLocal — private transcription for your Mac. No uploads, no subscription. Buy once, own it forever.**

Alternates:
- "Transcribe interviews and video **without uploading them anywhere**."
- "Whisper on your own machine, in a nice app. **Pay once.** Also runs on Windows and Linux."

---

## The install videos (macOS first)

The unsigned-build warning is your biggest conversion leak, so a 60-second install video is
the highest-value asset you can make. **Record it on your own machine** (see below) — then
set it in the site `CONFIG` and it appears automatically.

### macOS — primary (60–75s, silent, on-screen captions)

| Time | On screen | Caption |
|---|---|---|
| 0:00–0:05 | The download page; cursor picks the right `.dmg` | "Download the right build" |
| 0:05–0:12 | Open `.dmg`, drag **SubLocal → Applications** | "Drag it to Applications" |
| 0:12–0:20 | Double-click it; macOS says *"damaged"* / blocks it | "macOS will warn you. That's normal — it's an unsigned indie app." |
| 0:20–0:33 | Right-click → **Open** → **Open** | "Right-click the app → Open → Open" |
| 0:33–0:45 | If still blocked: Terminal, paste `xattr -cr /Applications/SubLocal.app`, Enter | "Or run this one line" |
| 0:45–1:05 | App opens; drag a file in; click Transcribe; result appears | "Free 30-minute trial. No account." |
| 1:05–1:12 | Export SRT / burn in subtitles | "Export subtitles, or burn them in" |

End card text: **"SubLocal — pay once, works offline. sublocal.netlify.app"**

### Windows — secondary (25–30s)
Download `.exe` → *"Windows protected your PC"* → **More info → Run anyway** → app opens.

### Linux — tertiary (10–15s)
```bash
chmod +x SubLocal-*.AppImage && ./SubLocal-*.AppImage
# or:  sudo dpkg -i sublocal_*_amd64.deb
```

### How to record
1. **QuickTime Player → File → New Screen Recording** (built-in on macOS).
2. Do a dry run first, then record clean (hide the cursor chaos; go slowly).
3. Record macOS here, and Windows on a Windows machine (or a VM) for the second clip.
4. Save the raw `.mov` files and send them over — the repo already bundles `ffmpeg`, so they
   can be trimmed, compressed (H.264, ~3–5 MB) and captioned into a web-friendly MP4.
5. Host either as a local file in `site/` **or** upload to YouTube and use the *embed* URL.

### Put it on the site
In `site/index.html` → the `CONFIG` block:
```js
installVideo: 'install-macos.mp4',   // or 'https://www.youtube.com/embed/XXXXXXXX'
installPoster: 'og.png'
```
Leave `installVideo: ''` to hide the video block. (The block already exists and is
hidden until you set this.)

---

## Where to get users (in order)

### Week 1 — be helpful where the pain already is (free, highest signal)
Search Reddit/forums for the *exact* phrases your buyers use and answer genuinely. Mention
SubLocal only where it's actually the answer. Always read the sub's self-promo rules.
- **Search terms:** "MacWhisper alternative", "transcribe interviews offline",
  "transcription without subscription", "whisper GUI mac", "burn subtitles into video".
- **Subreddits:** r/MacApps, r/podcasting, r/VideoEditing, r/editors, r/NewTubers,
  r/selfhosted, r/PrivacyGuides, r/LocalLLaMA, r/Transcription, r/SideProject, r/macapps.
- **Forums/Discords:** Premiere / Final Cut / DaVinci communities, podcasting Discords.

### Week 2 — launch once, properly
- **Show HN** — title: *"Show HN: Local, no-upload transcription for Mac, Windows and Linux"*.
  The local/privacy angle fits HN perfectly. Expect blunt feedback — that's useful.
- **Product Hunt** — needs a 30–60s demo GIF/video and a sharp tagline. Ask a few real
  friends to be early supporters (never fake upvotes).
- Secondary: Indie Hackers, Lobsters, Tildes, r/SideProject, r/IMadeThis.

### Weeks 3–4 — compounding
- **Short demo clips** (drag → transcribe → export SRT → burn subtitles) on X, Bluesky,
  YouTube Shorts, TikTok, Instagram. This demo sells itself.
- **Build in public** — you have a genuine story (a young dev shipping real software).
  Post progress; the story travels further than the product.
- **SEO long-tail pages**: "transcribe audio offline on Windows", "free alternative to Otter",
  "burn subtitles into MP4 for free", plus a **/vs-macwhisper** comparison page.
- **Direct outreach** — 20–30 podcasters/YouTubers whose shows are about exactly this.
  Offer a free lifetime key for an honest mention. Personalised, one at a time.
- **Directories**: AlternativeTo, Slant, MacUpdate, Softpedia, and relevant "awesome-*"
  / privacy lists on GitHub.

---

## Turning interest into the first sales

- **Launch discount**: Polar → your product → Discounts → create a code (e.g. `LAUNCH40`,
  40% off, limited to the first 50). Add a small "launch offer" line near the Buy button.
- **Free keys for reviewers**: 10–20 lifetime keys to people in the niche. Use
  `node scripts/make-license.mjs --name "Name" --email ...` (offline keys) or Polar's
  dashboard. Cheap, and reviews are what convert later visitors.
- **Testimonial**: the first time anyone says something nice, ask to quote them and add a
  short testimonials row to the site.

## Measure it
- **GitHub release download counts** — a free funnel metric you already have. Check daily.
- Add **privacy-friendly analytics** (Plausible/Umami) to the site.
- Ask every early buyer: **"how did you hear about us?"** — cheapest research there is.

## When to pay for code signing
Only once the numbers justify it:
- ~100+ downloads, 10–20 trial users, **3–5 sales**, and some positive comments.
- Then an Apple Developer ID (~A$150/yr) + notarization directly lifts conversion on the
  traffic you've already proven. Before that, it's a cost with no data behind it.

**Until then: ads = no, paid signing = not yet, being helpful + short demos = yes.**

---

## Copy-paste templates

### Reddit / forum reply (when someone asks for an offline tool)
> If you want it fully offline, I built **SubLocal** for exactly this — it runs Whisper on
> your own machine, so nothing gets uploaded, and it's a one-time purchase rather than a
> per-minute subscription. There's a free 30-minute trial so you can check the accuracy on
> your own files: sublocal.netlify.app. (Disclosure: it's my app — happy to answer anything
> about how it works.)

### Show HN
> **Show HN: SubLocal — local, no-upload transcription for Mac/Windows/Linux**
>
> I built a desktop app that turns video/audio into transcripts and subtitles using Whisper,
> running entirely on your machine. Nothing is uploaded, there's no account, and it's a
> one-time purchase instead of a subscription.
>
> It's an Electron app; the model runs in a separate process (Whisper via transformers.js +
> onnxruntime), and it also does styled subtitle burn-in to MP4. Builds are produced by a
> public GitHub Actions workflow.
>
> Free 30-minute trial, then A$49.99 once. Mac/Windows/Linux. I'd love honest feedback,
> especially on accuracy vs. the cloud tools you've used.

### Cold email to a podcaster/YouTuber
> Subject: Free lifetime key — offline transcription for your show
>
> Hi {name}, I make **SubLocal**, a Mac/Windows app that transcribes audio and turns it into
> subtitles **entirely offline** — nothing is uploaded, and it's pay-once rather than a
> subscription. I'd love to give you a free lifetime key; if it's useful and you feel like
> mentioning it, great, and if not there's no obligation. Happy to send a key for {specific
> thing they do}. — {you}
