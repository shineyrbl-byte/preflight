// Vercel serverless function: GET /api/youtube?id=VIDEO_ID → title, length, public/unlisted/private.
//
// Three sources, best first (learned the hard way: YouTube shows data-centre IPs a "confirm you're not a bot" page,
// which an early version misread as "private"):
//   1. YouTube Data API v3 (if YOUTUBE_API_KEY is set): exact privacyStatus and duration. Free quota.
//   2. The public watch page: works from many networks, but can be bot-checked.
//   3. oEmbed: works from servers; tells "exists and viewable by link" from "private / missing", not public vs unlisted.
// When visibility or length can't be verified, the facts say null and the checklist asks the user to confirm.
export const config = { runtime: 'edge' };

type Facts = { ok: true; platform: 'YouTube'; id: string; title: string; seconds: number | null; unlisted: boolean | null; status: 'OK'; source: string }
  | { ok: false; platform: 'YouTube'; reason: 'private' | 'unavailable' | 'bad-url' | 'network'; message?: string };

const json = (body: Facts, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function isoSeconds(d: string): number | null {
  const m = d.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? (Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0)) : null;
}

async function viaDataApi(id: string, key: string): Promise<Facts | null> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${id}&key=${key}`);
  if (!r.ok) return null;
  const d = (await r.json()) as { items?: { snippet: { title: string }; contentDetails: { duration: string }; status: { privacyStatus: string } }[] };
  const v = d.items?.[0];
  if (!v) return { ok: false, platform: 'YouTube', reason: 'unavailable', message: 'No public or unlisted video with this ID (it may be private or deleted).' };
  if (v.status.privacyStatus === 'private') return { ok: false, platform: 'YouTube', reason: 'private' };
  return { ok: true, platform: 'YouTube', id, title: v.snippet.title, seconds: isoSeconds(v.contentDetails.duration), unlisted: v.status.privacyStatus === 'unlisted', status: 'OK', source: 'YouTube Data API' };
}

async function viaWatchPage(id: string): Promise<Facts | null> {
  const r = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, { headers: { 'accept-language': 'en', 'user-agent': 'Mozilla/5.0' } });
  const html = await r.text();
  const pick = (re: RegExp) => html.match(re)?.[1];
  const status = pick(/"playabilityStatus":\{"status":"(\w+)"/);
  const reason = pick(/"playabilityStatus":\{"status":"\w+","reason":"([^"]+)"/) ?? '';
  if (/not a bot|unusual traffic|sign in to confirm/i.test(reason) || !status) return null; // bot check: fall back
  if (status !== 'OK') return { ok: false, platform: 'YouTube', reason: /private/i.test(reason) ? 'private' : 'unavailable', message: reason || status };
  const seconds = Number(pick(/"lengthSeconds":"(\d+)"/) ?? NaN);
  const unlisted = pick(/"isUnlisted":(true|false)/);
  const title = (pick(/"videoDetails":\{"videoId":"[\w-]{11}","title":"((?:[^"\\]|\\.)*)"/) ?? '').replace(/\\u0026/g, '&').replace(/\\"/g, '"');
  if (Number.isNaN(seconds) || unlisted === undefined) return null;
  return { ok: true, platform: 'YouTube', id, title, seconds, unlisted: unlisted === 'true', status: 'OK', source: 'watch page' };
}

async function viaOembed(id: string): Promise<Facts> {
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`);
  if (r.status === 401 || r.status === 403) return { ok: false, platform: 'YouTube', reason: 'private' };
  if (!r.ok) return { ok: false, platform: 'YouTube', reason: 'unavailable', message: 'This video is unavailable' };
  const d = (await r.json()) as { title: string };
  return { ok: true, platform: 'YouTube', id, title: d.title, seconds: null, unlisted: null, status: 'OK', source: 'oEmbed' };
}

export default async function handler(req: Request): Promise<Response> {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^[\w-]{11}$/.test(id)) return json({ ok: false, platform: 'YouTube', reason: 'bad-url' }, 400);
  try {
    const key = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.YOUTUBE_API_KEY;
    if (key) { const f = await viaDataApi(id, key); if (f) return json(f); }
    const w = await viaWatchPage(id);
    if (w) return json(w);
    return json(await viaOembed(id));
  } catch {
    return json({ ok: false, platform: 'YouTube', reason: 'network' }, 502);
  }
}
