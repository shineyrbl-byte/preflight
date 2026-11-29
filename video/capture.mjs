// Records the live Preflight site doing real checks, with marks per scene.
import { chromium } from "/Users/avishasrivastava/moss-and-moon/node_modules/playwright/index.mjs";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
const U = "https://preflight-mu-lake.vercel.app/";
const AWS = `Deadline
12 Dec 2026 @ 1:30am GMT+5:30
The Hackathon IS open to: Individuals who are at least the age of majority where they reside as of the time of entry, and who are employed by or authorized to act on behalf of an organization that has registered with the AWS Partner Network (APN) and signed the APN Terms & Conditions;
Provide a URL to your code repository for judging and testing on either GitHub or GitLab. The repository must be private and must be shared with testing@devpost.com and aws-msp@amazon.com.
Include a demonstration video of your Project. The video portion of the Submission: should be about three (3) minutes.
must be uploaded to and made publicly visible on YouTube.
Include an Architecture Diagram.`;
const b = await chromium.launch({ channel: "chrome", headless: false });
const ctx = await b.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1.5, colorScheme: "dark" });
const p = await ctx.newPage();
await p.goto(U);
await p.evaluate(() => localStorage.clear());
await p.reload();
await p.waitForTimeout(800);
rmSync("video/raw", { recursive: true, force: true }); mkdirSync("video/raw", { recursive: true });
const cdp = await ctx.newCDPSession(p);
const frames = [];
cdp.on("Page.screencastFrame", async (f) => {
  const name = `video/raw/f${String(frames.length).padStart(5, "0")}.jpg`;
  writeFileSync(name, Buffer.from(f.data, "base64")); frames.push({ name, t: f.metadata.timestamp });
  await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1140, everyNthFrame: 1 });
const t0 = Date.now(), marks = {};
const mark = (k) => { marks[k] = (Date.now() - t0) / 1000; console.log(k, marks[k]); };
const scrollTo = async (sel, block = "start") => { await p.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ behavior: "smooth", block: b }), [sel, block]); await p.waitForTimeout(900); };
const openWhy = (re) => p.evaluate((src) => { const r = new RegExp(src); const it = [...document.querySelectorAll(".item")].find((i) => r.test(i.querySelector(".t").textContent)); it?.querySelector("details")?.setAttribute("open", ""); it?.scrollIntoView({ behavior: "smooth", block: "center" }); }, re);

await p.waitForTimeout(1500); mark("hero");
await p.waitForTimeout(4000);
mark("paste");
await scrollTo("#rules", "center");
await p.click("#example");
await p.waitForTimeout(2500);
await scrollTo("#results", "start");
await p.waitForTimeout(1500);
await openWhy("Students only");
await p.waitForTimeout(3500);
mark("links");
await scrollTo("#repo", "center");
await p.fill("#repo", "https://github.com/shineyrbl-byte/pulsekeeper");
await p.waitForTimeout(500);
await p.fill("#video", "https://youtu.be/8YDWjDicy8g");
await p.waitForTimeout(800);
await p.click("#run");
await p.waitForSelector(".verdict", { timeout: 20000 }); await p.waitForTimeout(1500);
mark("unlisted");
await openWhy("UNLISTED");
await p.waitForTimeout(5500);
await p.evaluate(() => document.querySelector(".verdict")?.scrollIntoView({ behavior: "smooth", block: "start" }));
await p.waitForTimeout(3500);
mark("oldrepo");
await scrollTo("#repo", "center");
await p.fill("#repo", "https://github.com/shineyrbl-byte/Web-Scraping");
await p.fill("#video", "https://youtu.be/QIpSZ84Xz1k");
await p.click("#run");
await p.waitForSelector(".verdict", { timeout: 20000 }); await p.waitForTimeout(1500);
await openWhy("No licence");
await p.waitForTimeout(4000);
await openWhy("Created before");
await p.waitForTimeout(4000);
mark("aws");
await scrollTo("#rules", "center");
await p.fill("#rules", AWS);
await p.fill("#repo", "https://github.com/shineyrbl-byte/pulsekeeper");
await p.click("#run");
await p.waitForSelector(".verdict", { timeout: 20000 }); await p.waitForTimeout(1200);
await openWhy("AWS Partner");
await p.waitForTimeout(4500);
await openWhy("PUBLIC, but");
await p.waitForTimeout(5000);
mark("end");
await cdp.send("Page.stopScreencast");
marks.t0 = t0 / 1000;
writeFileSync("video/raw/frames.json", JSON.stringify(frames));
writeFileSync("video/marks.json", JSON.stringify(marks, null, 1));
const res = await p.evaluate(() => [document.querySelector(".verdict")?.innerText, ...[...document.querySelectorAll(".item.fail,.item.warn")].map((i) => i.querySelector(".t").innerText)]);
console.log(JSON.stringify(res));
await b.close();
