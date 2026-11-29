// Preflight's rules extractor. Deterministic and explainable: every field comes with the sentence it was read from.
// Devpost pages (the overview and the Official Rules) follow a standard template, so careful patterns beat a black box here:
// no API keys, no cost, the same answer every time, and a reviewer can see exactly why.

export type Cited<T> = { value: T; source: string | null };

export type Rules = {
  deadline: Cited<string | null>;           // ISO UTC
  start: Cited<string | null>;              // ISO UTC, start of the submission period when stated
  studentsOnly: Cited<boolean>;
  orgRequired: Cited<string | null>;        // e.g. "AWS Partner Network (APN)"
  teamMax: Cited<number | null>;
  newOnly: Cited<boolean | null>;           // true: new projects only · false: existing allowed if updated · null: not stated
  repo: {
    required: Cited<boolean>;
    visibility: Cited<'public' | 'private' | null>;
    license: Cited<boolean>;
    hosts: Cited<string[]>;
    shareWith: Cited<string[]>;
  };
  video: {
    required: Cited<'yes' | 'or-walkthrough' | 'no'>;
    maxMinutes: Cited<number | null>;
    platforms: Cited<string[]>;
    public: Cited<boolean>;
  };
  extras: { item: string; source: string }[];
};

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const num = (s: string) => (/^\d+$/.test(s) ? Number(s) : WORDS[s.toLowerCase()] ?? NaN);

/** Lines, then sentences: Devpost text arrives as a mix of short lines ("Students only") and long paragraphs. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const l = line.trim();
    if (!l) continue;
    // split on sentence ends, but not inside "e.g." or numbers like "3.5"
    for (const s of l.split(/(?<=[a-z0-9)”"'][.;!?])\s+(?=[A-Z(“"])/)) if (s.trim()) out.push(s.trim());
  }
  return out;
}

const find = (ss: string[], re: RegExp, not?: RegExp) => ss.find((s) => re.test(s) && !(not && not.test(s))) ?? null;

/** Sentences about a topic, plus the continuation lines right after them ("The video portion of the Submission:" →
 *  "should be less than three (3) minutes" → "must be uploaded to YouTube…"): rules often split one requirement across lines. */
function withContext(ss: string[], topic: RegExp, follow = 3): string[] {
  const keep = new Set<number>();
  ss.forEach((s, i) => {
    if (!topic.test(s)) return;
    keep.add(i);
    for (let k = 1; k <= follow && i + k < ss.length; k++) {
      const n = ss[i + k]!;
      if (/^(it|this|they|the video|the repository|must|should|be |is |and |or |include|a link|upload)/i.test(n) || /^[a-z]/.test(n)) keep.add(i + k);
      else break;
    }
  });
  return [...keep].sort((a, b) => a - b).map((i) => ss[i]!);
}

/** True when a sentence is a condition for a bonus or special prize, not for entering at all. */
const prizeCondition = (ss: string[], s: string) => {
  const i = ss.indexOf(s);
  const near = ss.slice(Math.max(0, i - 2), i + 1).join(' ');
  return /bonus prize|special prize|to be considered for|to qualify\b|prize only/i.test(near);
};

// ------------------------------------------------------------------ deadline

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthIdx = (m: string) => MONTHS.indexOf(m.slice(0, 3).toLowerCase());

/** US Pacific offset (hours behind UTC) for a date: DST from the 2nd Sunday of March to the 1st Sunday of November. */
export function pacificOffset(y: number, m: number, d: number): number {
  const nthSunday = (month: number, n: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return 1 + ((7 - first) % 7) + 7 * (n - 1);
  };
  const t = Date.UTC(y, m, d);
  const start = Date.UTC(y, 2, nthSunday(2, 2)), end = Date.UTC(y, 10, nthSunday(10, 1));
  return t >= start && t < end ? 7 : 8;
}

function to24(h: number, ampm: string) {
  const pm = ampm.toLowerCase().startsWith('p');
  return h % 12 + (pm ? 12 : 0);
}

export function deadline(ss: string[], text: string): Cited<string | null> {
  // 1) the Devpost overview line: "Deadline 12 Dec 2026 @ 1:30am GMT+5:30" (may span two lines)
  const m1 = text.match(/Deadline\s*\n?\s*(\d{1,2}) (\w{3,9}) (\d{4}) @ (\d{1,2}):(\d{2}) ?(am|pm) GMT([+-])(\d{1,2}):(\d{2})/i);
  if (m1) {
    const [, d, mon, y, h, mi, ap, sign, oh, om] = m1;
    const off = (sign === '+' ? 1 : -1) * (Number(oh) * 60 + Number(om));
    const utc = Date.UTC(Number(y), monthIdx(mon!), Number(d), to24(Number(h), ap!), Number(mi)) - off * 60000;
    return { value: new Date(utc).toISOString().replace('.000', ''), source: m1[0].replace(/\s+/g, ' ') };
  }
  // 2) Official Rules: "Submission Period: Nov 2, 2026 (7:00 am Pacific Time) – Dec 11, 2026 (12:00 pm Pacific Time)"
  const sp = find(ss, /Submission Period\s*:/i);
  if (sp) {
    const parts = [...sp.matchAll(/(\w{3,9})\.? (\d{1,2}), (\d{4}) \((\d{1,2}):(\d{2}) ?(am|pm) (Pacific|Eastern) Time\)/gi)];
    const last = parts[parts.length - 1];
    if (last) {
      const [, mon, d, y, h, mi, ap, zone] = last;
      const mIdx = monthIdx(mon!);
      const off = zone!.toLowerCase() === 'pacific' ? pacificOffset(Number(y), mIdx, Number(d)) : pacificOffset(Number(y), mIdx, Number(d)) - 3;
      const utc = Date.UTC(Number(y), mIdx, Number(d), to24(Number(h), ap!) + off, Number(mi));
      return { value: new Date(utc).toISOString().replace('.000', ''), source: sp };
    }
  }
  return { value: null, source: null };
}

// ------------------------------------------------------------------ eligibility

export function studentsOnly(ss: string[]): Cited<boolean> {
  const re = /^Students only$|\b(only|exclusively) open to (current |enrolled )?students\b|must be (a )?(current |enrolled )?students?\b/i;
  const s = ss.find((x) => re.test(x) && !prizeCondition(ss, x)) ?? null;
  return { value: !!s, source: s };
}

export function orgRequired(ss: string[]): Cited<string | null> {
  const s = find(ss, /(employed by|authorized to act on behalf of) an? (organization|company)[^.;]*registered with/i)
    ?? find(ss, /your organization (is|must be)[^.]*(partner|member)/i);
  if (!s) return { value: null, source: null };
  const m = s.match(/registered with (?:the )?([A-Z][\w&.\- ]+?(?: \([A-Z]{2,}\))?)(?: and|;|,|\.|$)/) ?? s.match(/part of (?:the )?([A-Z][\w&.\- ]+?(?: \([A-Z]{2,}\))?)(?:\.|,|$)/);
  return { value: m ? m[1]!.trim() : 'a specific organization', source: s };
}

export function teamMax(ss: string[]): Cited<number | null> {
  for (const [re, g] of [
    [/maximum (?:of )?(\w+) (?:participants|members|people) per team/i, 1],
    [/teams? of up to (\w+)/i, 1],
    [/\bone to (\w+) (?:people|members|participants)/i, 1],
    [/up to (\w+) (?:team )?members/i, 1],
  ] as const) {
    const s = find(ss, re);
    if (s) { const n = num(s.match(re)![g]!); if (!Number.isNaN(n)) return { value: n, source: s }; }
  }
  return { value: null, source: null };
}

export function newOnly(ss: string[]): Cited<boolean | null> {
  const existing = find(ss, /existing project[^.]*(welcome|allowed|eligible)|existed prior to[^.]*significantly updated|significantly updated during/i);
  if (existing) return { value: false, source: existing };
  const fresh = find(ss, /New Projects Only|must be newly created|new repository,? created during the Submission Period|created during the (submission|hackathon) period/i);
  if (fresh) return { value: true, source: fresh };
  return { value: null, source: null };
}

// ------------------------------------------------------------------ repository

const REPO = /\b(repo|repository|repositories|source code)\b/i;

export function repo(ss: string[]): Rules['repo'] {
  const rs = ss.filter((s) => REPO.test(s));
  const optional = /encouraged|optional|where available|if (you have|available)|source code or|or clear build instructions/i;
  const reqS = rs.find((s) => /(provide|submit|include|a url to|link to|url to your)[^.]*\b(repo|repository)\b|repository must|\brepo must/i.test(s) && !optional.test(s)) ?? null;
  const priv = rs.find((s) => /\bmust be private\b|\bprivate (repo|repository)\b|it must be private/i.test(s)) ?? null;
  const pub = rs.find((s) => /\b(must be|be) public\b|public (code )?(repo|repository|url)|publicly (available|accessible)/i.test(s) && !/private/i.test(s)) ?? null;
  const lic = rs.find((s) => /licen[cs]e/i.test(s) && /open.?source|license file|licen[cs]e file/i.test(s)) ?? null;
  const hostS = rs.find((s) => /GitHub|GitLab|Bitbucket/i.test(s) && !optional.test(s)) ?? null;
  let hosts: string[] = [];
  if (hostS) {
    const neg = hostS.match(/\(NOT ([^)]*)\)/i)?.[1] ?? '';
    hosts = ['GitHub', 'GitLab', 'Bitbucket'].filter((h) => new RegExp(h, 'i').test(hostS) && !new RegExp(h, 'i').test(neg));
  }
  const shareS = ss.find((s) => /shared? with/i.test(s) && /@/.test(s)) ?? null;
  const shareWith = shareS ? [...new Set(shareS.match(/[\w.+-]+@[\w-]+\.[\w.]+[a-z]/gi) ?? [])] : [];
  return {
    required: { value: !!reqS, source: reqS },
    visibility: priv ? { value: 'private', source: priv } : pub ? { value: 'public', source: pub } : { value: null, source: null },
    license: { value: !!lic, source: lic },
    hosts: { value: hosts, source: hosts.length ? hostS : null },
    shareWith: { value: shareWith, source: shareS },
  };
}

// ------------------------------------------------------------------ video

export function video(ss: string[]): Rules['video'] {
  const vs = withContext(ss, /\bvideo\b/i);
  const alt = ss.find((s) => /video or (visual )?walkthrough|walkthrough or (a )?video|video or (a )?visual walkthrough|demo or (a )?visual walkthrough|visual walkthrough/i.test(s)) ?? null;
  const req = vs.find((s) => /(include|submit|provide|upload)[^.]*\b(demo|demonstration) video|demonstration video|demo video:/i.test(s) && !/or (visual )?walkthrough/i.test(s)) ?? null;
  const lenRe = /(less than|under|about|no (?:longer|more) than|maximum of|max(?:imum)?|up to|at most|shorter than) (\w+)(?: \((\d+)\))? minutes?/i;
  const lenS = vs.find((s) => lenRe.test(s)) ?? null;
  let maxMinutes: number | null = null;
  if (lenS) { const m = lenS.match(lenRe)!; maxMinutes = num(m[3] ?? m[2]!); if (Number.isNaN(maxMinutes)) maxMinutes = null; }
  const platS = vs.find((s) => /YouTube|Vimeo|Youku|Facebook Video/i.test(s)) ?? null;
  const platforms = platS ? ['YouTube', 'Vimeo', 'Youku'].filter((p) => new RegExp(p, 'i').test(platS)) : [];
  const pubS = vs.find((s) => /publicly visible|make it public|made public|publicly (available|accessible)|set to public/i.test(s)) ?? null;
  return {
    required: req ? { value: 'yes', source: req } : alt ? { value: 'or-walkthrough', source: alt } : { value: 'no', source: null },
    maxMinutes: { value: maxMinutes, source: lenS },
    platforms: { value: platforms, source: platS },
    public: { value: !!pubS, source: pubS },
  };
}

// ------------------------------------------------------------------ other deliverables

const EXTRAS: [string, RegExp][] = [
  ['architecture diagram', /architecture diagram/i],
  ['high-level design doc', /\bHLD\b|high[- ]level design/i],
  ['build and run instructions', /build and run instructions/i],
  ['testing access', /access must be provided[^.]*(judging|testing)|testing instructions/i],
  ['team members', /(list your team|all team members|each (team )?member'?s? (role|contributed)|what each team member contributed)/i],
  ['limitations', /(describe|include|explain|list)[^.]*\blimitations\b|\blimitations?:|failure case|and any limitations/i],
  ['screenshots', /screenshots/i],
  ['AI disclosure', /AI assistance|AI tools? (you )?used|disclose[^.]*AI/i],
  ['credit reused assets', /credit reused|credit (any )?(third-party|reused)/i],
];

export function extras(ss: string[]): Rules['extras'] {
  const out: Rules['extras'] = [];
  for (const [item, re] of EXTRAS) {
    const s = find(ss, re, /bonus prize/i);
    if (s) out.push({ item, source: s });
  }
  return out;
}

export function submissionStart(ss: string[]): Cited<string | null> {
  const sp = find(ss, /Submission Period\s*:/i);
  const m = sp?.match(/(\w{3,9})\.? (\d{1,2}), (\d{4}) \((\d{1,2}):(\d{2}) ?(am|pm) (Pacific|Eastern) Time\)/i);
  if (sp && m) {
    const [, mon, d, y, h, mi, ap, zone] = m;
    const mIdx = monthIdx(mon!);
    const off = pacificOffset(Number(y), mIdx, Number(d)) - (zone!.toLowerCase() === 'eastern' ? 3 : 0);
    return { value: new Date(Date.UTC(Number(y), mIdx, Number(d), to24(Number(h), ap!) + off, Number(mi))).toISOString().replace('.000', ''), source: sp };
  }
  // "Build and submit November 8–December 15, 2026."
  const b = find(ss, /(build|submit)[^.]*\b(\w{3,9}) (\d{1,2})\s*[–-]\s*(\w{3,9}) (\d{1,2}), (\d{4})/i);
  const mb = b?.match(/\b([A-Z][a-z]{2,8}) (\d{1,2})\s*[–-]\s*([A-Z][a-z]{2,8}) (\d{1,2}), (\d{4})/);
  if (b && mb && monthIdx(mb[1]!) >= 0) return { value: new Date(Date.UTC(Number(mb[5]), monthIdx(mb[1]!), Number(mb[2]))).toISOString().replace('.000', ''), source: b };
  return { value: null, source: null };
}

export function extract(text: string): Rules {
  const ss = sentences(text);
  return {
    deadline: deadline(ss, text),
    start: submissionStart(ss),
    studentsOnly: studentsOnly(ss),
    orgRequired: orgRequired(ss),
    teamMax: teamMax(ss),
    newOnly: newOnly(ss),
    repo: repo(ss),
    video: video(ss),
    extras: extras(ss),
  };
}
