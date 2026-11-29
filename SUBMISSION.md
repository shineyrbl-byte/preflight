# Devpost submission: Silicon Valley Buildathon 2026

> ✅ Submitted 29 Nov 2026 · solo entry · results on 21 Dec 2026.

**Project name:** Preflight

**Tagline:** Catch hackathon submission mistakes before the judges do: paste the rules, and every requirement is quoted and your repo and video are checked live.

**Links**
- Try it: https://preflight-mu-lake.vercel.app
- Code: https://github.com/shineyrbl-byte/preflight
- Video: https://youtu.be/AtX7hpvzTmE (unlisted; this hackathon doesn't require public)

**Image gallery (from ~/Downloads, in order):** preflight-1-cover, 2-the-problem, 3-cited-checklist, 4-unlisted-caught, 5-traps, 6-how-testing-shaped-it

**Built with:** typescript, vite, vercel, github-api, youtube-data-api, oembed

**Team:** solo (Avisha Srivastava: idea, build, testing)

---

## About the project (paste into "Story")

## Inspiration
In one week of hackathons I nearly lost three entries to fine print:
- **QNX:** the rules said the video "must be uploaded to YouTube and made public", and mine was **unlisted**.
- **AWS:** entry was only open to people "employed by or authorized to act on behalf of an organization that has registered with the AWS Partner Network". I'm a student, and the clause was buried in section 3.
- **Repos:** one hackathon wanted a **private** repo shared with two reviewer emails, while the next wanted a **public** repo with a licence GitHub can detect.

Thousands of students submit to hackathons every month, and these mistakes cost real prizes.

## What it does
**Preflight is a pre-submission check for hackathons.**
1. **Paste the rules** (the overview and the Official Rules page). Preflight extracts:
   - the deadline in your time zone, with US daylight saving handled
   - eligibility traps: students only, organisation requirements, team size
   - new-projects-only rules
   - repository rules: required, public or private, licence, allowed hosts, who to share with
   - video rules: required or a walkthrough is enough, length limit, platform, public visibility
   - other deliverables: architecture diagram, HLD, build instructions, team roles…
2. **Add your repo and video links.** It checks them live:
   - GitHub API: visibility, licence, creation date, README
   - YouTube Data API: public, unlisted or private, and length
3. **Get a checklist:** pass, fail with how to fix it, warn, or tick off yourself. **Every item quotes the exact rule it came from.**

## How I built it
- **The key choice:** explainable patterns, not a black-box model. Devpost pages follow a standard template, so each detector is small and readable and returns its answer with the source sentence. That means no API keys, no cost, the same answer every time, and a user can verify any item in one click.
- **Stack:** TypeScript and Vite. One Vercel edge function reads YouTube; GitHub checks run in your browser. The rules you paste never leave your browser.
- **Tests:** 18 unit tests, built from real near-misses, plus an accuracy scorer against hand-labelled real hackathons.

## How testing shaped it
1. **Building a test corpus:** Devpost returned **403** after the first automated page. So **pasting became the main input**, and raw pages stay local out of respect for the organisers' content.
2. **Extractor v1:** **83 of 90 fields** right on 6 real hackathons. Each of the 7 misses was a real pattern:
   - "All members must be students **to qualify**" was a *bonus-prize* condition, not an entry rule.
   - Video rules split across lines ("should be less than three (3) minutes", then "must be… made publicly visible on YouTube").
   - Repo hosts were in a later sentence.
   - "Limitation of liability" legal text looked like a "limitations" deliverable.
   - "A demo or visual walkthrough" never uses the word "video".

   Fixing them gave 90/90 on those 6. They were tuned on, so I don't claim that as general accuracy.
3. **On the deployed site, YouTube showed my server "confirm you're not a bot"**, and v1 reported that as "video is private": a false alarm. Now it uses the YouTube Data API, falls back to oEmbed, and **asks you to confirm instead of guessing** when it can't tell.
4. **With the Data API:** exact results. My Pulsekeeper demo came back public at 2:24, and my Glint demo came back **unlisted** at 1:05, correctly caught.

## Challenges
- Turning legal-style text into reliable checks without overfitting.
- Making deadline maths correct across time zones and daylight saving.
- Being honest when a fact can't be verified.

## Accomplishments
It caught real mistakes in my own past submissions: an unlisted video, and an old repo with no licence that was created before the event.

## What's next
- Test on more held-out hackathons.
- A browser extension that runs on the Devpost page itself.
- GitLab, Bitbucket and Vimeo checks.
- Reminders before the deadline.

## Built with / credits
TypeScript, Vite, Vercel, the GitHub REST API, the YouTube Data API v3 and YouTube oEmbed. Developed with Claude Code as a coding assistant. Voiceover is macOS text-to-speech. No third-party assets.
