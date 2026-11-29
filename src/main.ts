import './style.css';
import { extract, type Rules } from './extract.ts';
import { checklist, parseRepoUrl, parseVideoUrl, type Item, type RepoFacts, type VideoFacts } from './check.ts';
import { EXAMPLE } from './example.ts';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
const KEY = 'preflight:v1';
const ticks: Record<string, boolean> = (() => { try { return JSON.parse(localStorage.getItem(KEY + ':ticks') ?? '{}'); } catch { return {}; } })();

$('#app').innerHTML = `
<header class="hero">
  <div class="wrap">
    <p class="eyebrow">✈️ Preflight</p>
    <h1>Catch hackathon submission mistakes <span>before the judges do.</span></h1>
    <p class="lede">Unlisted video when the rules said public. No licence file. A repo created before the start date. An eligibility clause buried in section 3. Paste the rules, add your links, and Preflight checks the fine print for you, quoting every rule it finds.</p>
  </div>
</header>
<main class="wrap">
  <section class="card">
    <h2><span class="n">1</span> Paste the hackathon’s rules</h2>
    <p class="muted">Open the hackathon’s overview <b>and</b> its “Rules” page on Devpost, select all (⌘A / Ctrl+A), copy, and paste both below. Nothing is uploaded: the rules are read in your browser.</p>
    <textarea id="rules" rows="9" placeholder="Paste the overview and Official Rules text here…"></textarea>
    <div class="row"><button class="btn ghost" id="example">Try an example</button><span class="muted small" id="found"></span></div>
  </section>

  <section class="card">
    <h2><span class="n">2</span> Your submission links</h2>
    <div class="links">
      <label>Code repository <input id="repo" placeholder="https://github.com/you/project" autocomplete="off"></label>
      <label>Demo video <input id="video" placeholder="https://youtu.be/…" autocomplete="off"></label>
    </div>
    <button class="btn" id="run">Run preflight check</button>
  </section>

  <section id="results" aria-live="polite"></section>

  <section class="card about">
    <h2>How it works</h2>
    <p class="muted">Devpost pages follow a standard template, so Preflight reads them with explainable patterns, not a black-box model. Every item quotes the sentence it came from, the answer is the same every time, and there’s no API key or cost. Then it checks your links live: GitHub’s public API for visibility, licence and creation date, and YouTube’s public page for visibility and length.</p>
    <p class="muted">It’s a second pair of eyes, not legal advice: always read the official rules yourself. <a href="https://github.com/shineyrbl-byte/preflight" target="_blank" rel="noreferrer">Source and test results on GitHub</a>.</p>
  </section>
</main>`;

// ----------------------------------------------------------- persistence (per-viewer convenience only)
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  if (saved.rules) $<HTMLTextAreaElement>('#rules').value = saved.rules;
  if (saved.repo) $<HTMLInputElement>('#repo').value = saved.repo;
  if (saved.video) $<HTMLInputElement>('#video').value = saved.video;
} catch { /* storage blocked */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ rules: $<HTMLTextAreaElement>('#rules').value, repo: $<HTMLInputElement>('#repo').value, video: $<HTMLInputElement>('#video').value })); } catch { /* ignore */ } };

// ----------------------------------------------------------- live facts
async function repoFacts(url: string): Promise<RepoFacts | null> {
  if (!url.trim()) return null;
  const p = parseRepoUrl(url);
  if (!p) return { ok: false, host: null, reason: 'bad-url' };
  if (p.host !== 'github.com') return { ok: false, host: p.host, reason: 'not-github' };
  try {
    const r = await fetch(`https://api.github.com/repos/${p.owner}/${p.name}`, { headers: { Accept: 'application/vnd.github+json' } });
    if (r.status === 404) return { ok: false, host: 'GitHub', reason: 'not-found-or-private' };
    if (r.status === 403 || r.status === 429) return { ok: false, host: 'GitHub', reason: 'rate-limited' };
    const d = await r.json();
    let hasReadme = false;
    try { hasReadme = (await fetch(`https://api.github.com/repos/${p.owner}/${p.name}/readme`, { method: 'GET' })).ok; } catch { /* ignore */ }
    return { ok: true, host: 'GitHub', fullName: d.full_name, private: d.private, license: d.license?.spdx_id ?? null, createdAt: d.created_at, pushedAt: d.pushed_at, hasReadme, description: d.description };
  } catch {
    return { ok: false, host: 'GitHub', reason: 'network' };
  }
}

async function videoFacts(url: string): Promise<VideoFacts | null> {
  if (!url.trim()) return null;
  const p = parseVideoUrl(url);
  if (!p.id) return p.platform ? { ok: false, platform: p.platform, reason: 'not-youtube' } : { ok: false, platform: null, reason: 'bad-url' };
  try {
    const r = await fetch(`/api/youtube?id=${p.id}`);
    return (await r.json()) as VideoFacts;
  } catch {
    return { ok: false, platform: 'YouTube', reason: 'network' };
  }
}

// ----------------------------------------------------------- rendering
const ICON: Record<string, string> = { pass: '✓', fail: '✕', warn: '!', todo: '○', info: 'i' };

function render(rules: Rules, items: Item[], checked: boolean) {
  const groups = [...new Set(items.map((i) => i.group))];
  const nFail = items.filter((i) => i.status === 'fail').length, nWarn = items.filter((i) => i.status === 'warn').length;
  const nTodo = items.filter((i) => i.status === 'todo' && !ticks[i.title]).length;
  const verdict = !checked ? '' : nFail ? `<div class="verdict bad">✕ ${nFail} problem${nFail > 1 ? 's' : ''} to fix before you submit</div>`
    : nWarn ? `<div class="verdict warn">! ${nWarn} thing${nWarn > 1 ? 's' : ''} to double-check</div>`
    : `<div class="verdict ok">✓ No problems found${nTodo ? `, ${nTodo} item${nTodo > 1 ? 's' : ''} left to tick` : ''}</div>`;
  $('#results').innerHTML = `<div class="card">${verdict}
    ${groups.map((g) => `<h3>${esc(g)}</h3><ul class="items">${items.filter((i) => i.group === g).map((i) => {
      const done = i.status === 'todo' && ticks[i.title];
      return `<li class="item ${done ? 'pass' : i.status}">
        <span class="ic" aria-hidden="true">${done ? ICON.pass : ICON[i.status]}</span>
        <div class="body"><div class="t">${esc(i.title)}${i.status === 'todo' ? ` <label class="tick"><input type="checkbox" data-tick="${esc(i.title)}" ${done ? 'checked' : ''}> done</label>` : ''}</div>
          ${i.detail ? `<div class="d">${esc(i.detail)}</div>` : ''}
          ${i.rule ? `<details><summary>Why: the rule says</summary><blockquote>${esc(i.rule)}</blockquote></details>` : ''}</div></li>`;
    }).join('')}</ul>`).join('')}
    ${!rules.deadline.value && !rules.repo.required.value && rules.video.required.value === 'no' && !rules.extras.length ? '<p class="muted">Not much found. Did you paste the overview <b>and</b> the Rules page?</p>' : ''}
  </div>`;
}

function rulesNow(): Rules { return extract($<HTMLTextAreaElement>('#rules').value); }

function preview() {
  const text = $<HTMLTextAreaElement>('#rules').value;
  if (!text.trim()) { $('#found').textContent = ''; $('#results').innerHTML = ''; return; }
  const r = rulesNow();
  const n = [r.deadline.value, r.studentsOnly.value || null, r.orgRequired.value, r.teamMax.value, r.repo.required.value || r.repo.visibility.value, r.video.required.value !== 'no' ? 1 : null].filter(Boolean).length + r.extras.length;
  $('#found').textContent = `Found ${n} rule${n === 1 ? '' : 's'} so far`;
  render(r, checklist(r, $<HTMLInputElement>('#repo').value, null, $<HTMLInputElement>('#video').value, null), false);
}

let last: { items: Item[]; rules: Rules } | null = null;
async function run() {
  save();
  const btn = $<HTMLButtonElement>('#run');
  btn.disabled = true; btn.textContent = 'Checking…';
  const r = rulesNow();
  const repoUrl = $<HTMLInputElement>('#repo').value, videoUrl = $<HTMLInputElement>('#video').value;
  const [rf, vf] = await Promise.all([repoFacts(repoUrl), videoFacts(videoUrl)]);
  const items = checklist(r, repoUrl, rf, videoUrl, vf);
  last = { items, rules: r };
  render(r, items, true);
  btn.disabled = false; btn.textContent = 'Run preflight check';
  $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('#rules').addEventListener('input', () => { save(); preview(); });
$('#example').addEventListener('click', () => { $<HTMLTextAreaElement>('#rules').value = EXAMPLE; save(); preview(); });
$('#run').addEventListener('click', run);
document.addEventListener('change', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLInputElement>('[data-tick]');
  if (!t) return;
  ticks[t.dataset.tick!] = t.checked;
  try { localStorage.setItem(KEY + ':ticks', JSON.stringify(ticks)); } catch { /* ignore */ }
  if (last) render(last.rules, last.items, true);
});
preview();

(window as unknown as { preflight: unknown }).preflight = { extract, checklist };
