# Launch pack — ready-to-post copy for SubLocal

Everything here is written to be **copied, pasted and posted** with minimal editing.
Strategy/background lives in `MARKETING.md`; this file is the action.

---

## The one-liner (use it everywhere)

> **SubLocal — private transcription for your Mac. No uploads, no subscription. Buy once, own it forever.**

- Link: **https://sublocal.netlify.app**
- Try: **free 30-minute trial**, no account.
- Price: **A$49.99 once** (or A$4.99/month).
- Why it's different: **nothing is uploaded**, it's **one-time**, and it **also runs on Windows and Linux**.
- Image for posts that need one: **`marketing/social-square.jpg`** (1080×1080). Link previews
  already show the app screenshot automatically via the site's OG tags.

---

## Rules (read once — it protects you from bans)

1. **Read each subreddit's rules** before posting. Some ban any self-promo; post those ones only in their weekly "show your work" thread.
2. **Disclose you're the maker** — every time. People forgive self-promo; they don't forgive hiding it.
3. **Be a person, not a billboard.** Answer the actual question first. Link only if it's genuinely the answer.
4. **Reply to every comment** for the first few hours. That's where the conversions happen.
5. **One post per community, ever** — don't repost if it flops.

---

## The sequence

**Today**
- Redeploy the site on Netlify.
- Create a **launch discount** in Polar (Catalog → Discounts): code `LAUNCH40`, 40% off, max 50 uses. Add a small line near the Buy button.
- Spend 20 min **answering 5 existing threads** (see the search terms below). No links needed yet — just be useful and mention it if it fits.

**Days 3–5 — maker posts**
- r/MacApps, r/SideProject, r/IMadeThis (copy below).

**Week 2 — the big two**
- **Show HN** (Tue–Thu, ~8–10am US Eastern) and **Product Hunt** (12:01am PT).

**Weeks 3+**
- Short demo clips (below) on X/Bluesky/YouTube Shorts/TikTok.
- 20–30 personalised cold emails to podcasters/YouTubers.
- SEO pages (`/vs-macwhisper` is the top pick).

**Search terms to find people to help:**
"MacWhisper alternative", "transcribe interview offline", "transcription without subscription",
"whisper gui mac", "burn subtitles into video", "transcribe podcast free".

---

## Ready-to-post copy

### r/MacApps
**Title:** I made a local transcription app for Mac — no uploads, no subscription

> I got tired of transcription tools that upload your audio and charge by the minute, so I
> built **SubLocal**: it runs Whisper fully on your Mac.
>
> - Drag in any video/audio → transcript + subtitles (SRT/VTT), or burn captions into an MP4
> - **Nothing is uploaded** — no account, works offline after the first model download
> - **One-time price** (A$49.99), not a subscription
> - Also runs on Windows/Linux, if you need that
>
> Free 30-minute trial, no signup: https://sublocal.netlify.app
>
> It's my app, and I'm happy to answer anything about how it works. (One honest note: it isn't
> code-signed yet, so macOS shows the usual "damaged" warning on first launch — right-click → Open,
> or there's a 10-second fix on the site.)

### r/podcasting
**Title:** Something I built for offline transcription (no uploads, one-time price)

> If you ever need transcripts for show notes or captions but don't want your unreleased
> episodes sitting on someone else's server, I built **SubLocal** for Mac/Windows/Linux.
>
> Everything runs on your own machine — no uploads, no per-minute fees, works on a plane.
> It outputs SRT/VTT, plain text/Markdown, or burns styled captions into an MP4.
>
> Free 30-minute trial, no account: https://sublocal.netlify.app
> Disclosure: it's mine. Questions welcome.

### r/VideoEditing
**Title:** Local subtitles + burn-in for Mac/Windows/Linux (no uploads, one-time)

> I make a tool called **SubLocal**: drop in a clip, get SRT/VTT, and it can burn styled
> captions straight into an MP4 with libass — all locally, no cloud, no subscription.
> Handy for private client work that shouldn't leave your machine.
>
> Free 30-minute trial, no account: https://sublocal.netlify.app (my app — feedback welcome).

### r/SideProject / r/IMadeThis
**Title:** I built a privacy-first transcription app — no uploads, buy once

> Shipped **SubLocal**: it turns video/audio into transcripts and subtitles using Whisper on
> your own computer. The bits I care about:
> - **Nothing uploaded, no account, works offline**
> - **One-time price** instead of another subscription
> - Cross-platform (Mac/Windows/Linux), with subtitle burn-in
> - Models run in a separate process so a crash can't take the app down
>
> Free 30-minute trial: https://sublocal.netlify.app — happy to share what I learned about
> running Whisper on-device or anything about the build.

### Show HN
**Title:** Show HN: SubLocal – local, no-upload transcription for Mac/Windows/Linux

> I built a desktop app that turns video/audio into transcripts and subtitles with Whisper,
> running entirely on your machine. Nothing is uploaded, there's no account, and it's a
> one-time purchase instead of a subscription.
>
> It's an Electron app; the model runs in a utility process (transformers.js + onnxruntime)
> so a native failure can't take the app down, and it does styled subtitle burn-in to MP4.
> Builds are produced by a public GitHub Actions workflow.
>
> Free 30-minute trial, then A$49.99 once. Mac/Windows/Linux. I'd love feedback — especially
> on accuracy vs. the cloud tools you've used, and anything about the on-device performance.

### Product Hunt
- **Tagline:** Private, on-device transcription for Mac — no uploads, buy once.
- **Description:** SubLocal turns video and audio into accurate transcripts and subtitles
  using AI that runs on your own machine. No uploads, no account, no per-minute fees — a
  one-time purchase, works offline, on macOS, Windows and Linux.
- **First comment:** "Maker here. I built this because every transcription tool either
  uploaded my files or charged me monthly. SubLocal runs Whisper locally, exports SRT/VTT/text,
  and can burn captions into video. Free 30-minute trial, no signup — would love your feedback."

### X / Bluesky (short)
> Made **SubLocal**: transcription that runs on your own Mac. No uploads, no subscription —
> transcript + subtitles, and it'll burn captions into your video. Free 30-min trial.
> https://sublocal.netlify.app

### Cold email / DM to a podcaster
> Subject: free lifetime key — offline transcription for your show
>
> Hi {name} — I make **SubLocal**, a Mac/Windows app that transcribes audio and makes
> subtitles **entirely offline** (nothing is uploaded) and is pay-once, not a subscription.
> I'd love to give you a free lifetime key for {their show}. If it's useful and you feel like
> mentioning it, great — and if not, no obligation at all. — {you}

---

## The demo clip (the single best asset)

Most channels convert far better with a 15–25s screen clip than with text. Record once:

1. Open SubLocal, drag in a short video → **Transcribe**.
2. Show the transcript appearing, click a line to seek.
3. **Export → SRT**, then **Burn into video** briefly.
4. Export as `.mov` and send it over — it becomes a looping GIF/MP4 for X, Reddit, and the site.

---

## Measuring (so you know what to double down on)

- **GitHub release downloads** — your free funnel metric. Check daily.
- Add privacy-friendly analytics to the site (Plausible/Umami) so you can see which channel
  converts. Recommended for a privacy product.
- Ask every buyer: **"how did you find us?"**

---

## Paid ads (only after organic shows a pulse)

If you want to spend, do it small and target intent, not curiosity:
- **Google Search** — a tiny campaign on exact-match terms like *"macwhisper alternative"*,
  *"offline transcription mac"*, *"transcribe video offline"*. Start ~A$10/day, one ad, one
  landing page. Search intent is the cheapest to convert.
- **Reddit Ads** — target r/podcasting, r/VideoEditing, r/MacApps. Only after your organic post
  in those subs did well (that tells you the message lands).
- **Skip**: Meta/TikTok broad ads for a $49 desktop app with no funnel yet — you'll pay to
  educate people who aren't shopping.
- Always: send ads to a page matching the ad, and add UTM tags so you can see what converts.
