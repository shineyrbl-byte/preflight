// Scores the extractor against the hand-labelled corpus: field by field, page by page.
//   npm run accuracy      (writes docs/accuracy.json; raw pages live in corpus/raw, which is not committed)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { extract } from '../src/extract.ts';

type Label = Record<string, any>;
const labels: Record<string, Label> = JSON.parse(readFileSync('corpus/labels.json', 'utf8'));
const eq = (a: unknown, b: unknown) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a) === JSON.stringify(Array.isArray(b) ? [...b].sort() : b);

export function score() {
  const rows: any[] = [];
  let ok = 0, total = 0;
  for (const [slug, L] of Object.entries(labels)) {
    const path = `corpus/raw/${slug}.txt`;
    if (!existsSync(path)) continue;
    const r = extract(readFileSync(path, 'utf8'));
    const got: Record<string, unknown> = {
      deadline_utc: r.deadline.value, students_only: r.studentsOnly.value, org_required: r.orgRequired.value, team_max: r.teamMax.value,
      new_only: r.newOnly.value, 'repo.required': r.repo.required.value, 'repo.visibility': r.repo.visibility.value, 'repo.license': r.repo.license.value,
      'repo.hosts': r.repo.hosts.value, 'repo.share_with': r.repo.shareWith.value, 'video.required': r.video.required.value,
      'video.max_minutes': r.video.maxMinutes.value, 'video.platforms': r.video.platforms.value, 'video.public': r.video.public.value,
      extras: r.extras.map((e) => e.item),
    };
    const want: Record<string, unknown> = {
      deadline_utc: L.deadline_utc, students_only: L.students_only, org_required: L.org_required, team_max: L.team_max, new_only: L.new_only,
      'repo.required': L.repo.required, 'repo.visibility': L.repo.visibility, 'repo.license': L.repo.license, 'repo.hosts': L.repo.hosts,
      'repo.share_with': L.repo.share_with, 'video.required': L.video.required, 'video.max_minutes': L.video.max_minutes,
      'video.platforms': L.video.platforms, 'video.public': L.video.public, extras: L.extras,
    };
    const misses: string[] = [];
    for (const k of Object.keys(want)) {
      total++;
      if (eq(got[k], want[k])) ok++;
      else misses.push(`${k}: got ${JSON.stringify(got[k])}, want ${JSON.stringify(want[k])}`);
    }
    rows.push({ slug, fields: Object.keys(want).length, correct: Object.keys(want).length - misses.length, misses });
  }
  return { ok, total, rows };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = score();
  for (const r of s.rows) {
    console.log(`${r.slug.padEnd(16)} ${r.correct}/${r.fields}`);
    for (const m of r.misses) console.log('   ✘', m);
  }
  console.log(`TOTAL ${s.ok}/${s.total} fields (${((100 * s.ok) / s.total).toFixed(1)}%)`);
  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/accuracy.json', JSON.stringify({ when: new Date().toISOString(), ...s }, null, 1));
}
