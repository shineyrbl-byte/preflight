import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extract, pacificOffset, sentences } from '../src/extract.ts';

test('deadline from the overview line, in UTC', () => {
  const r = extract('Deadline\n12 Dec 2026 @ 1:30am GMT+5:30');
  assert.equal(r.deadline.value, '2026-12-11T20:00:00Z');
});

test('deadline from the Submission Period, with US daylight saving', () => {
  assert.equal(pacificOffset(2026, 11, 4), 8);   // December: PST
  assert.equal(pacificOffset(2026, 6, 4), 7);    // July: PDT
  const r = extract('Submission Period: May 1, 2026 (9:00 am Pacific Time) – July 4, 2026 (5:00 pm Pacific Time) ("Submission Period").');
  assert.equal(r.deadline.value, '2026-07-05T00:00:00Z');
});

test('a bonus-prize student condition is not a students-only entry rule', () => {
  const r = extract('To be considered for the Best Student Project Bonus Prize, confirm your school.\nAll members of a submitting team must be students to qualify.');
  assert.equal(r.studentsOnly.value, false);
  assert.equal(extract('Students only').studentsOnly.value, true);
});

test('organisation trap is named with its source', () => {
  const r = extract('The Hackathon IS open to: Individuals who are employed by or authorized to act on behalf of an organization that has registered with the AWS Partner Network (APN) and signed the APN Terms & Conditions;');
  assert.equal(r.orgRequired.value, 'AWS Partner Network (APN)');
  assert.ok(r.orgRequired.source?.includes('employed by'));
});

test('repository: private + shared emails, and "NOT GitLab" exclusions', () => {
  const a = extract('Provide a URL to your code repository on either GitHub or GitLab. The repository must be private and must be shared with testing@devpost.com and team@example.org.');
  assert.equal(a.repo.visibility.value, 'private');
  assert.deepEqual(a.repo.shareWith.value.sort(), ['team@example.org', 'testing@devpost.com']);
  const b = extract('Provide a public URL to your code repository on GitHub (NOT GitLab or BitBucket) for judging. The repository must be public and open source by including an open source license file.');
  assert.deepEqual(b.repo.hosts.value, ['GitHub']);
  assert.equal(b.repo.license.value, true);
  assert.equal(b.repo.visibility.value, 'public');
});

test('optional repositories are not reported as required', () => {
  const r = extract('A public demo, viewable prototype, or repository is strongly encouraged.');
  assert.equal(r.repo.required.value, false);
});

test('video rules split across lines are still read', () => {
  const r = extract('Include a demonstration video of your Project. The video portion of the Submission:\nshould be less than three (3) minutes.\nmust be uploaded to and made publicly visible on YouTube.');
  assert.equal(r.video.required.value, 'yes');
  assert.equal(r.video.maxMinutes.value, 3);
  assert.deepEqual(r.video.platforms.value, ['YouTube']);
  assert.equal(r.video.public.value, true);
});

test('a walkthrough alternative is recognised even without the word video', () => {
  assert.equal(extract('Include a demo or visual walkthrough of the core feature.').video.required.value, 'or-walkthrough');
});

test('legal "limitation of liability" text is not a limitations deliverable', () => {
  assert.equal(extract('12. Limitations of Liability. The Released Parties shall have no liability.').extras.length, 0);
});

test('sentence splitting keeps short lines and splits paragraphs', () => {
  assert.deepEqual(sentences('Students only\nBuild a thing. Then test it.'), ['Students only', 'Build a thing.', 'Then test it.']);
});

test('submission start from the rules or a "build and submit" line', () => {
  assert.equal(extract('Submission Period: Nov 2, 2026 (7:00 am Pacific Time) – Dec 11, 2026 (12:00 pm Pacific Time)').start.value, '2026-11-02T15:00:00Z');
  assert.equal(extract('Build and submit November 8–December 15, 2026.').start.value, '2026-11-08T00:00:00Z');
});
