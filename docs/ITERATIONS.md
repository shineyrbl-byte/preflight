# How testing shaped Preflight

| # | What I tested | What happened | What changed |
|---|---|---|---|
| 1 | Fetching rules pages from devpost.com for a test corpus | 1 page loaded, then **403 Forbidden** for every page (bot protection) | Stopped automated fetching. **Paste the rules text** became the main input; a server-side URL fetch can't be relied on. |
| 2 | Extractor v1 on 6 hand-labelled hackathons (90 fields) | **83/90 (92.2%)**. AWS's APN trap, private repo and shared emails were all right first time. | See the 7 misses below |
| 3 | The 7 misses | (a) "All members must be students **to qualify**" was a bonus-prize condition, not an entry rule. (b) "should be less than three (3) minutes" and "must be uploaded to YouTube and made public" sit on lines **after** the one that says "video". (c) Repo hosts were in a later sentence than the first repo mention. (d) "Limitation of liability" legal text looked like a "limitations" deliverable. (e) "a demo or visual walkthrough" never uses the word "video". | Context windows (continuation lines), a prize-condition filter, prefer the repo sentence that names hosts, a tighter "limitations" pattern, walkthrough detection |
| 4 | Extractor v2 on the same 6 | **90/90**: tuned on these pages, so this is not a generalisation claim | Next: held-out pages that were never used for tuning |
