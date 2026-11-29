import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extract } from '../src/extract.ts';
import { checklist, parseRepoUrl, parseVideoUrl, type RepoFacts, type VideoFacts } from '../src/check.ts';

const QNX = `Deadline
16 Dec 2026 @ 12:30am GMT+5:30
Submit a new repository, created during the Submission Period.
A URL to your public code repository on GitHub, GitLab, or Bitbucket.
The repository must be public and open source, with an open-source license file detectable at the top of the repository page (About section).
A demonstration video, under three (3) minutes. It should show the project functioning, must be uploaded to YouTube and made public.`;
const AWS = `The Hackathon IS open to: Individuals who are employed by or authorized to act on behalf of an organization that has registered with the AWS Partner Network (APN) and signed the APN Terms;
Provide a URL to your code repository for judging and testing on either GitHub or GitLab. The repository must be private and must be shared with testing@devpost.com and aws-msp@amazon.com.`;

const repo = (o: Partial<Extract<RepoFacts, { ok: true }>> = {}): RepoFacts => ({ ok: true, host: 'GitHub', fullName: 'me/p', private: false, license: 'MIT', createdAt: '2026-11-29T00:00:00Z', pushedAt: '2026-11-29T00:00:00Z', hasReadme: true, description: null, ...o });
const vid = (o: Partial<Extract<VideoFacts, { ok: true }>> = {}): VideoFacts => ({ ok: true, platform: 'YouTube', id: 'QIpSZ84Xz1k', title: 'demo', seconds: 143, unlisted: false, status: 'OK', ...o });
const now = new Date('2026-12-01T00:00:00Z');
const fails = (items: ReturnType<typeof checklist>) => items.filter((i) => i.status === 'fail').map((i) => i.title);

test('the QNX trap: an unlisted video fails, with the rule quoted', () => {
  const items = checklist(extract(QNX), 'https://github.com/me/p', repo(), 'https://youtu.be/QIpSZ84Xz1k', vid({ unlisted: true }), now);
  const f = items.find((i) => /UNLISTED/.test(i.title));
  assert.equal(f?.status, 'fail');
  assert.match(f!.rule!, /made public/);
  assert.deepEqual(fails(checklist(extract(QNX), 'https://github.com/me/p', repo(), 'https://youtu.be/QIpSZ84Xz1k', vid(), now)), []);
});

test('missing or unrecognised licence fails when the rules need one', () => {
  assert.ok(fails(checklist(extract(QNX), 'https://github.com/me/p', repo({ license: null }), '', null, now)).some((t) => /licence/.test(t)));
  assert.ok(fails(checklist(extract(QNX), 'https://github.com/me/p', repo({ license: 'NOASSERTION' }), '', null, now)).some((t) => /licence/.test(t)));
});

test('over-length video fails a strict limit', () => {
  assert.ok(fails(checklist(extract(QNX), '', null, 'https://youtu.be/QIpSZ84Xz1k', vid({ seconds: 200 }), now)).some((t) => /over the 3-minute limit/.test(t)));
});

test('the AWS trap: eligibility warning, and a public repo fails a private rule', () => {
  const items = checklist(extract(AWS), 'https://github.com/me/p', repo(), '', null, now);
  assert.ok(items.some((i) => i.group === 'Eligibility' && /AWS Partner Network/.test(i.title)));
  assert.ok(fails(items).some((t) => /PUBLIC, but the rules say private/.test(t)));
  const priv = checklist(extract(AWS), 'https://github.com/me/p', { ok: false, host: 'GitHub', reason: 'not-found-or-private' }, '', null, now);
  assert.ok(priv.some((i) => i.status === 'pass' && /private/.test(i.title)));
  assert.ok(priv.some((i) => i.status === 'todo' && /testing@devpost.com/.test(i.title)));
});

test('repo created before the submission period fails a new-projects-only rule', () => {
  const rules = extract('Submission Period: Nov 2, 2026 (7:00 am Pacific Time) – Dec 11, 2026 (12:00 pm Pacific Time)\nNew Projects Only : Projects must be newly created by the Entrant after the start of the Hackathon Submission Period.\nProvide a public URL to your code repository on GitHub.');
  assert.ok(fails(checklist(rules, 'https://github.com/me/p', repo({ createdAt: '2026-10-01T00:00:00Z' }), '', null, now)).some((t) => /before the submission period/.test(t)));
});

test('URL parsing', () => {
  assert.deepEqual(parseRepoUrl('https://github.com/shineyrbl-byte/pulsekeeper.git'), { host: 'github.com', owner: 'shineyrbl-byte', name: 'pulsekeeper' });
  assert.equal(parseVideoUrl('https://www.youtube.com/watch?v=QIpSZ84Xz1k&t=3').id, 'QIpSZ84Xz1k');
  assert.equal(parseVideoUrl('https://youtube.com/shorts/QIpSZ84Xz1k').id, 'QIpSZ84Xz1k');
  assert.equal(parseVideoUrl('https://vimeo.com/123').platform, 'Vimeo');
});

test('when YouTube hides visibility and length, ask the user instead of guessing', () => {
  const items = checklist(extract(QNX), '', null, 'https://youtu.be/QIpSZ84Xz1k', vid({ unlisted: null, seconds: null }), now);
  assert.ok(items.some((i) => i.status === 'todo' && /Public \(not Unlisted\)/.test(i.title)));
  assert.ok(items.some((i) => i.status === 'todo' && /under 3 minutes/.test(i.title)));
  assert.deepEqual(fails(items), []);
});
