// Turns the extracted rules + live facts about your repo and video into a checklist.
// Pure functions: the facts are fetched elsewhere (GitHub API in the browser, YouTube via /api/youtube).
import type { Rules } from './extract.ts';

export type Status = 'pass' | 'warn' | 'fail' | 'todo' | 'info';
export type Item = { group: string; title: string; status: Status; detail: string; rule: string | null };

export type RepoFacts =
  | { ok: true; host: 'GitHub'; fullName: string; private: boolean; license: string | null; createdAt: string; pushedAt: string; hasReadme: boolean; description: string | null }
  | { ok: false; host: string | null; reason: 'not-found-or-private' | 'not-github' | 'bad-url' | 'rate-limited' | 'network' };

export type VideoFacts =
  | { ok: true; platform: 'YouTube'; id: string; title: string; seconds: number | null; unlisted: boolean | null; status: 'OK'; source?: string }
  | { ok: false; platform: string | null; reason: 'private' | 'unavailable' | 'bad-url' | 'not-youtube' | 'network'; message?: string };

const fmtMin = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function parseRepoUrl(url: string): { host: string; owner: string; name: string } | null {
  const m = url.trim().match(/^(?:https?:\/\/)?(?:www\.)?(github\.com|gitlab\.com|bitbucket\.org)\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  return m ? { host: m[1]!.toLowerCase(), owner: m[2]!, name: m[3]! } : null;
}

export function parseVideoUrl(url: string): { platform: 'YouTube'; id: string } | { platform: string | null; id: null } {
  const u = url.trim();
  const m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  if (m) return { platform: 'YouTube', id: m[1]! };
  if (/vimeo\.com/i.test(u)) return { platform: 'Vimeo', id: null };
  return { platform: null, id: null };
}

export function eligibility(r: Rules, now = new Date()): Item[] {
  const out: Item[] = [];
  if (r.orgRequired.value)
    out.push({ group: 'Eligibility', title: `Only for people working for or authorised by ${r.orgRequired.value}`, status: 'warn',
      detail: 'This is easy to miss and usually checked when prizes are paid. If this isn’t you, don’t enter.', rule: r.orgRequired.source });
  if (r.studentsOnly.value)
    out.push({ group: 'Eligibility', title: 'Students only', status: 'info', detail: 'You may be asked to prove enrolment (student email or ID).', rule: r.studentsOnly.source });
  if (r.teamMax.value)
    out.push({ group: 'Eligibility', title: `Teams of up to ${r.teamMax.value}`, status: 'info', detail: 'Every team member must be added on the submission.', rule: r.teamMax.source });
  if (r.deadline.value) {
    const d = new Date(r.deadline.value);
    const hours = (d.getTime() - now.getTime()) / 3.6e6;
    const local = d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    out.push({ group: 'Deadline', title: `Deadline: ${local}`, status: hours < 0 ? 'fail' : hours < 24 ? 'warn' : 'info',
      detail: hours < 0 ? 'The deadline has passed.' : hours < 48 ? `${Math.floor(hours)} hours left. Submit early: Devpost gets slow near the deadline.` : `${Math.floor(hours / 24)} days left (shown in your time zone).`,
      rule: r.deadline.source });
  }
  return out;
}

export function repoItems(r: Rules, url: string, f: RepoFacts | null): Item[] {
  const out: Item[] = [];
  const g = 'Code repository';
  const required = r.repo.required.value;
  if (!url.trim()) {
    if (required) out.push({ group: g, title: 'A code repository is required', status: 'todo', detail: 'Add your repository link to check it.', rule: r.repo.required.source });
    return out;
  }
  const p = parseRepoUrl(url);
  if (!p) return [{ group: g, title: 'That doesn’t look like a GitHub, GitLab or Bitbucket repository link', status: 'fail', detail: 'Use a link like https://github.com/you/project', rule: null }];
  const hostName = p.host.startsWith('github') ? 'GitHub' : p.host.startsWith('gitlab') ? 'GitLab' : 'Bitbucket';
  if (r.repo.hosts.value.length && !r.repo.hosts.value.includes(hostName))
    out.push({ group: g, title: `${hostName} isn’t accepted: use ${r.repo.hosts.value.join(' or ')}`, status: 'fail', detail: 'The rules name the allowed hosts.', rule: r.repo.hosts.source });

  const wantPrivate = r.repo.visibility.value === 'private';
  if (!f) return out;
  if (!f.ok) {
    if (f.reason === 'not-github') out.push({ group: g, title: `Can’t check ${hostName} repositories automatically yet`, status: 'todo', detail: 'Check visibility and licence by hand.', rule: null });
    else if (f.reason === 'not-found-or-private') {
      out.push(wantPrivate
        ? { group: g, title: 'Repository is private ✔', status: 'pass', detail: 'It isn’t publicly visible, as required. Now invite the reviewers (below).', rule: r.repo.visibility.source }
        : { group: g, title: 'Judges can’t see this repository', status: 'fail', detail: 'It’s private or doesn’t exist. Make it public (Settings → General → Danger Zone → Change visibility) and check the link.', rule: r.repo.visibility.source });
    } else if (f.reason === 'rate-limited') out.push({ group: g, title: 'GitHub rate limit reached', status: 'todo', detail: 'Try again in a few minutes.', rule: null });
    else out.push({ group: g, title: 'Couldn’t reach GitHub', status: 'todo', detail: 'Check your connection and try again.', rule: null });
    if (wantPrivate && r.repo.shareWith.value.length)
      out.push({ group: g, title: `Share the private repo with ${r.repo.shareWith.value.join(' and ')}`, status: 'todo', detail: 'Repository → Settings → Collaborators → Add people. Preflight can’t see private invitations, so tick this off yourself.', rule: r.repo.shareWith.source });
    return out;
  }
  if (wantPrivate) out.push({ group: g, title: 'Repository is PUBLIC, but the rules say private', status: 'fail', detail: 'Make it private and share it with the listed reviewers.', rule: r.repo.visibility.source });
  else out.push({ group: g, title: 'Repository is public', status: 'pass', detail: f.fullName, rule: r.repo.visibility.source });
  if (r.repo.license.value)
    out.push(f.license && f.license !== 'NOASSERTION'
      ? { group: g, title: `Open-source licence detected: ${f.license}`, status: 'pass', detail: 'GitHub shows it in the repository’s About section.', rule: r.repo.license.source }
      : { group: g, title: 'No licence GitHub can detect', status: 'fail', detail: f.license === 'NOASSERTION' ? 'A licence file exists, but GitHub can’t identify it. Use a standard text (e.g. MIT) from “Add file → Create new file → LICENSE → Choose a license template”.' : 'Add a LICENSE file (GitHub: Add file → Create new file → name it LICENSE → Choose a license template).', rule: r.repo.license.source });
  if (r.newOnly.value === true && r.start.value) {
    const created = new Date(f.createdAt), start = new Date(r.start.value);
    out.push(created >= start
      ? { group: g, title: `Created during the submission period (${created.toLocaleDateString()})`, status: 'pass', detail: 'New projects only.', rule: r.newOnly.source }
      : { group: g, title: `Created before the submission period (${created.toLocaleDateString()})`, status: 'fail', detail: 'The rules ask for a new project. If you started earlier, explain what you built during the event, or start a fresh repository.', rule: r.newOnly.source });
  } else if (r.newOnly.value === false) {
    out.push({ group: g, title: 'Existing projects are allowed if significantly updated', status: 'info', detail: 'Say what you changed during the submission period.', rule: r.newOnly.source });
  }
  out.push(f.hasReadme
    ? { group: g, title: 'README present', status: 'pass', detail: 'Make sure it has run instructions.', rule: null }
    : { group: g, title: 'No README', status: 'warn', detail: 'Judges look for setup and run instructions first.', rule: null });
  return out;
}

export function videoItems(r: Rules, url: string, f: VideoFacts | null): Item[] {
  const out: Item[] = [];
  const g = 'Demo video';
  const req = r.video.required.value;
  if (!url.trim()) {
    if (req !== 'no') out.push({ group: g, title: req === 'yes' ? 'A demo video is required' : 'A demo video or visual walkthrough is required', status: 'todo', detail: 'Add your video link to check it.', rule: r.video.required.source });
    return out;
  }
  const p = parseVideoUrl(url);
  if (r.video.platforms.value.length && p.platform && !r.video.platforms.value.includes(p.platform))
    out.push({ group: g, title: `${p.platform} isn’t accepted: use ${r.video.platforms.value.join(' or ')}`, status: 'fail', detail: '', rule: r.video.platforms.source });
  if (!f) return out;
  if (!f.ok) {
    if (f.reason === 'private') out.push({ group: g, title: 'Video is PRIVATE: judges can’t watch it', status: 'fail', detail: 'YouTube Studio → Content → Visibility → Public.', rule: r.video.public.source });
    else if (f.reason === 'not-youtube') out.push({ group: g, title: `Can’t check ${f.platform ?? 'this'} videos automatically`, status: 'todo', detail: 'Check visibility and length by hand.', rule: null });
    else if (f.reason === 'bad-url') out.push({ group: g, title: 'That doesn’t look like a YouTube link', status: 'fail', detail: 'Use a link like https://youtu.be/VIDEO_ID', rule: null });
    else out.push({ group: g, title: 'Video unavailable', status: 'fail', detail: f.message ?? 'Check the link.', rule: null });
    return out;
  }
  if (f.unlisted === null)
    out.push(r.video.public.value
      ? { group: g, title: 'Make sure the video is Public (not Unlisted)', status: 'todo', detail: `It plays for anyone with the link ("${f.title}"), but YouTube didn’t let Preflight tell public from unlisted. Check YouTube Studio → Content → Visibility.`, rule: r.video.public.source }
      : { group: g, title: 'Video plays for anyone with the link', status: 'pass', detail: f.title, rule: null });
  else if (r.video.public.value)
    out.push(f.unlisted
      ? { group: g, title: 'Video is UNLISTED, but the rules require public', status: 'fail', detail: 'YouTube Studio → Content → Visibility → Public. (An unlisted link plays, but it isn’t “publicly visible”.)', rule: r.video.public.source }
      : { group: g, title: 'Video is public', status: 'pass', detail: f.title, rule: r.video.public.source });
  else
    out.push({ group: g, title: f.unlisted ? 'Video is unlisted (fine here: anyone with the link can watch)' : 'Video is public', status: 'pass', detail: f.title, rule: null });
  const max = r.video.maxMinutes.value;
  if (f.seconds === null) {
    if (max) out.push({ group: g, title: `Check the length is under ${max} minutes`, status: 'todo', detail: 'YouTube didn’t share the length with Preflight this time.', rule: r.video.maxMinutes.source });
  } else if (max) {
    const lim = max * 60;
    const about = /\babout\b/i.test(r.video.maxMinutes.source ?? '');
    out.push(f.seconds <= lim
      ? { group: g, title: `Length ${fmtMin(f.seconds)}: within the ${max}-minute limit`, status: 'pass', detail: '', rule: r.video.maxMinutes.source }
      : { group: g, title: `Length ${fmtMin(f.seconds)}: over the ${max}-minute ${about ? 'guide' : 'limit'}`, status: about && f.seconds <= lim + 30 ? 'warn' : 'fail',
          detail: 'Judges are often told not to watch past the limit: anything after it may never be seen.', rule: r.video.maxMinutes.source });
  } else {
    out.push({ group: g, title: `Length ${fmtMin(f.seconds)}`, status: 'info', detail: 'No length limit found in the rules.', rule: null });
  }
  return out;
}

export function extraItems(r: Rules): Item[] {
  return r.extras.map((e) => ({ group: 'Also required', title: e.item[0]!.toUpperCase() + e.item.slice(1), status: 'todo' as Status, detail: 'Tick when done.', rule: e.source }));
}

export function checklist(r: Rules, repoUrl: string, repo: RepoFacts | null, videoUrl: string, vid: VideoFacts | null, now = new Date()): Item[] {
  return [...eligibility(r, now), ...repoItems(r, repoUrl, repo), ...videoItems(r, videoUrl, vid), ...extraItems(r)];
}
