// Vercel serverless function: GET /api/youtube?id=VIDEO_ID
// Browsers can't read YouTube pages (CORS), so this reads the public watch page and returns only the facts
// Preflight needs: title, length, and whether the video is public, unlisted or private. No API key needed.
export const config = { runtime: 'edge' };

export default async function handler(req: Request): Promise<Response> {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (!/^[\w-]{11}$/.test(id)) return json({ ok: false, platform: 'YouTube', reason: 'bad-url' }, 400);
  let html = '';
  try {
    const r = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Preflight/1.0; +https://github.com/shineyrbl-byte/preflight)', 'accept-language': 'en' },
    });
    html = await r.text();
  } catch {
    return json({ ok: false, platform: 'YouTube', reason: 'network' }, 502);
  }
  const pick = (re: RegExp) => html.match(re)?.[1];
  const status = pick(/"playabilityStatus":\{"status":"(\w+)"/);
  const reason = pick(/"playabilityStatus":\{"status":"\w+","reason":"([^"]+)"/);
  if (status && status !== 'OK') {
    const priv = /private/i.test(reason ?? '') || status === 'LOGIN_REQUIRED';
    return json({ ok: false, platform: 'YouTube', reason: priv ? 'private' : 'unavailable', message: reason ?? status });
  }
  const seconds = Number(pick(/"lengthSeconds":"(\d+)"/) ?? NaN);
  const unlisted = pick(/"isUnlisted":(true|false)/);
  const title = (pick(/"videoDetails":\{"videoId":"[\w-]{11}","title":"((?:[^"\\]|\\.)*)"/) ?? '').replace(/\\u0026/g, '&').replace(/\\"/g, '"');
  if (Number.isNaN(seconds) || unlisted === undefined) return json({ ok: false, platform: 'YouTube', reason: 'unavailable', message: 'Could not read the video page' });
  return json({ ok: true, platform: 'YouTube', id, title, seconds, unlisted: unlisted === 'true', status: 'OK' });
}
