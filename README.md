# ✈️ Preflight

**Catch hackathon submission mistakes before the judges do.**

**Try it → https://preflight-mu-lake.vercel.app** (free, no account; the rules you paste never leave your browser)

> ✅ **Submitted to the Silicon Valley Buildathon 2026** on 29 Nov 2026. Judges: open the [live app](https://preflight-mu-lake.vercel.app), press **Try an example**, then paste any GitHub repo and YouTube link and press **Run preflight check**. The testing story is under [How testing shaped it](#how-testing-shaped-it) and in [`docs/ITERATIONS.md`](docs/ITERATIONS.md).

**▶️ Demo video (1:39) → https://youtu.be/AtX7hpvzTmE**

Hackathons are lost on fine print:
- a demo video that's **unlisted** when the rules say **"publicly visible"**
- a repo with **no licence GitHub can detect**
- a repo created **before** a "new projects only" start date
- an eligibility clause in section 3 that quietly limits entry to employees of a partner company
- a deadline in Pacific Time when you live in India

Preflight reads the rules for you, quotes every rule it finds, and checks your actual repo and video live.

Built for the **Silicon Valley Buildathon 2026**.

![Preflight](docs/gallery/1-cover.png)

## Gallery

| | |
|---|---|
| ![Cited checklist](docs/gallery/3-cited-checklist.png) | ![Unlisted video caught](docs/gallery/4-unlisted-caught.png) |
| ![Traps](docs/gallery/5-traps.png) | ![How testing shaped it](docs/gallery/6-how-testing-shaped-it.png) |

## Why I built it

During one week of hackathons I nearly fell for three of these:
- **Rule:** the QNX rules required the video to be "uploaded to YouTube and made public". **Near-miss:** I uploaded it as **Unlisted**.
- **Rule:** the AWS MSP Hackathon was only open to people "employed by or authorized to act on behalf of an organization that has registered with the AWS Partner Network". **Near-miss:** I'm a student, and only caught it on the full rules page.
- **Rule:** one hackathon wanted a **private** repo shared with two reviewer emails, while the next wanted a **public** repo with a licence in the About section. **Near-miss:** it's easy to mix them up.

## What it does

1. **Paste the hackathon's overview and Rules pages.** Preflight extracts:
   - the **deadline in your time zone**, converting "Dec 11, 2026 (12:00 pm Pacific Time)" with US daylight saving handled
   - **eligibility traps**: students only, organisation requirements, team size
   - whether **new projects only** or existing ones are allowed
   - **repository rules**: required or optional, public or private, licence, allowed hosts, emails to share with
   - **video rules**: required or a walkthrough is enough, length limit, platform, public visibility
   - **other deliverables**: architecture diagram, HLD doc, build instructions, team roles, limitations, AI disclosure…
2. **Add your repo and video links.** Preflight checks them live:
   - **GitHub API:** is it public, does it have a licence GitHub can detect, when was it created, is there a README
   - **YouTube:** is it public, unlisted or private, and how long is it
3. **Get a checklist:** ✓ pass, ✕ fail (with how to fix it), ! warn, ○ tick off yourself. **Every item has "Why: the rule says…"** quoting the exact sentence.

## The design choice: explainable patterns, not a black box

Devpost overview and Official Rules pages follow a standard template. So the extractor (`src/extract.ts`) is a set of small, readable detectors, each returning its answer **with the sentence it came from**. That means:
- no API key, no cost, and the same answer every time
- users can verify each rule in one click
- every miss is debuggable, which mattered (below)

## How testing shaped it

Full log: [`docs/ITERATIONS.md`](docs/ITERATIONS.md).

| # | Test | What I learned | What changed |
|---|---|---|---|
| 1 | Fetching Devpost rules pages for a test corpus | **403 Forbidden** after the first page (bot protection) | **Paste** became the main input. Raw pages stay local and aren't committed, out of respect for the organisers' content. |
| 2 | Extractor v1 vs hand labels, 6 real hackathons, 15 fields each | **83/90 (92.2%)** | 7 misses, each a real pattern: |
| 3 | Fixing the misses | (a) "All members must be students **to qualify**" was a *bonus-prize* condition. (b) Video rules split across lines ("should be less than three (3) minutes", then "must be… made publicly visible on YouTube"). (c) Repo hosts were in a later sentence. (d) "Limitation of liability" legal text looked like a "limitations" deliverable. (e) "a demo or visual walkthrough" never says "video". | Context windows, a prize-condition filter, tighter patterns → **90/90** on these 6 *(tuned, not a generalisation claim)* |
| 4 | The deployed YouTube check, on public, unlisted and nonexistent videos | **From Vercel's servers YouTube served "confirm you're not a bot"**, which v1 reported as **"video is private"**: a false alarm | Three-tier lookup (YouTube Data API, then the watch page, then oEmbed). When visibility or length can't be verified, it **asks the user to confirm** instead of guessing. |

With a YouTube Data API key on the live site, the same three videos come back exactly: public 2:24, **unlisted** 1:05 (caught), and not found.

Scores: [`docs/accuracy.json`](docs/accuracy.json), from `npm run accuracy`.

## Run it

```bash
npm install
npm test            # 18 unit tests: extractor detectors, checker logic built from real near-misses
npm run dev         # http://localhost:5173 (the YouTube check needs the /api function: use `vercel dev`)
npm run accuracy    # extractor vs hand labels (needs the local corpus in corpus/raw)
```

Optional: set `YOUTUBE_API_KEY` (YouTube Data API v3, free quota) in Vercel for exact public/unlisted/private detection and video length.

## Limitations

- **Not legal advice.** It's a second pair of eyes; always read the official rules.
- **Built for Devpost-style pages.** Other platforms' wording may be missed, so check "Why" links and anything marked ○.
- **Small test corpus:** 6 labelled pages, all used for tuning. More held-out pages are needed for an honest accuracy number.
- **Live checks cover GitHub and YouTube only.** GitLab, Bitbucket and Vimeo links are flagged to check by hand.
- **YouTube visibility:** the live site uses the YouTube Data API. Self-hosted copies without a key fall back to oEmbed, which can't tell public from unlisted, so Preflight asks you to confirm.

## Built with

TypeScript, Vite, Vercel (one edge function), the GitHub REST API, YouTube oEmbed and the Data API. Developed with Claude Code as a coding assistant.

## Team

Solo: Avisha Srivastava (idea, build, testing).

## License

MIT
