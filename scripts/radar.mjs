// Radar Tren GODA: tarik tren TikTok Indonesia dari Apify (actor automation-lab/tiktok-trends-scraper)
// lalu simpan ringkas ke data/radar.json untuk Kokpit Konten.
// Jalan: APIFY_TOKEN=xxx node scripts/radar.mjs   (FORCE_VIDEO=1 untuk selalu ambil video)
// Biaya kira-kira (paket gratis $5/bulan): hashtag 30 + suara 20 per hari, video 20 tiap Senin & Kamis ≈ $3–4 per bulan.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const TOKEN = process.env.APIFY_TOKEN;
if (!TOKEN) { console.error('APIFY_TOKEN belum diisi (GitHub → Settings → Secrets → Actions).'); process.exit(1); }
const ACTOR = 'automation-lab~tiktok-trends-scraper';
const OUT = new URL('../data/radar.json', import.meta.url);

async function run(input) {
  const url = `https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?timeout=280&clean=true`;
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(input) });
  if (!res.ok) throw new Error(`Apify ${input.trendType}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const num = (...v) => { for (const x of v) { const n = Number(x); if (Number.isFinite(n) && x !== null && x !== '') return n; } return null; };
const str = (...v) => v.find((x) => typeof x === 'string' && x.trim()) || '';

const mapHashtag = (h, i) => ({ rank: num(h.rank, h.listRank, i + 1), name: str(h.name, h.hashtagName).replace(/^#/, ''), views: num(h.videoViews, h.views), posts: num(h.publishedVideoCount, h.posts),
  trend: str(h.trendStage, h.trend, h.trendDirection), momentum: num(h.momentumPct), url: str(h.hashtagUrl, h.url) });
const mapSound = (s, i) => ({ rank: num(s.rank, i + 1), name: str(s.name, s.title), author: str(s.soundAuthor, s.authorName), cover: str(s.soundCover, s.coverUrl), play: str(s.soundPlayUrl, s.playUrl), commercial: !!s.isCommercial });
const mapVideo = (v, i) => ({ rank: num(v.rank, i + 1), url: str(v.videoUrl, v.url), cover: str(v.videoCoverUrl, v.coverUrl, v.thumbnail), title: str(v.title, v.desc).slice(0, 140),
  views: num(v.playCount, v.views, v.video_views), likes: num(v.likeCountVideo, v.likes), shares: num(v.shareCount, v.shares), author: str(v.authorHandle, v.author?.uniqueId) });

const prev = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const base = { countryCode: 'ID', period: 7 };
const [hashtags, sounds] = await Promise.all([
  run({ ...base, trendType: 'hashtag', maxResults: 30 }).then((r) => r.map(mapHashtag)),
  run({ ...base, trendType: 'sound', maxResults: 20 }).then((r) => r.map(mapSound)),
]);
const wd = new Date(Date.now() + 7 * 3600e3).getUTCDay();   // hari di WIB
let videos = prev.videos || [], videosAt = prev.videosAt || null;
if (process.env.FORCE_VIDEO || wd === 1 || wd === 4 || !videos.length) {
  videos = (await run({ ...base, trendType: 'video', videoSource: 'creativeCenter', videoSortBy: 'views', maxResults: 20 })).map(mapVideo).filter((v) => v.url);
  videosAt = new Date().toISOString();
}
const out = { updatedAt: new Date().toISOString(), country: 'ID', source: 'TikTok Creative Center via Apify', hashtags, sounds, videos, videosAt };
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify(out, null, 1));
console.log(`radar.json: ${hashtags.length} hashtag, ${sounds.length} suara, ${videos.length} video`);
