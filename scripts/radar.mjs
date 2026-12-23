// Radar Tren GODA v3: apa yang lagi BANYAK DIBUAT orang di TikTok Indonesia minggu ini, dikelompokkan per format.
//  1. Per format (joget, horor, POV, drama, template CapCut, transisi): cari video 7 hari terakhir
//     → actor clockworks/tiktok-scraper (±$0,005/video, 6×20 video ≈ $0,60)
//     Dari tiap kelompok: hashtag & suara yang dipakai ≥2 kreator berbeda = nama tren yang sedang ditiru.
//  2. Hashtag naik TikTok Creative Center (ID, 7 hari) → actor automation-lab/tiktok-trends-scraper (±$0,06)
//  3. (opsional) Gemini merangkum tiap format: tren apa, orang ngapain, cocok GODA 0–100, angle, aman/tidak.
// Jalan tiap Minggu malam (±$2,7/bulan dari kredit gratis Apify $5). Butuh APIFY_TOKEN; GEMINI_API_KEY opsional.
// Ganti/ tambah kata kunci di FORMATS kalau mau memantau format lain (tiap format ±$0,10 per tarikan).
import { writeFile, mkdir } from 'node:fs/promises';
import { isLocal, saveCovers, topVideos, usefulHashtag } from './radar-lib.mjs';

const APIFY = process.env.APIFY_TOKEN, GEMINI = process.env.GEMINI_API_KEY, MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
if (!APIFY) { console.error('APIFY_TOKEN belum diisi (GitHub → Settings → Secrets → Actions).'); process.exit(1); }
const OUT = new URL('../data/radar.json', import.meta.url);
const COVER_URL = 'https://zulhajaidi-cpu.github.io/goks-kokpit-2027/data/covers/';
const FORMATS = [
  { id: 'joget', label: 'Joget / dance', q: 'tren joget' },
  { id: 'horor', label: 'Horor', q: 'tren horor' },
  { id: 'pov', label: 'POV / skit', q: 'tren pov' },
  { id: 'drama', label: 'Drama pendek', q: 'drama pendek indonesia' },
  { id: 'capcut', label: 'Template CapCut', q: 'template capcut' },
  { id: 'transisi', label: 'Transisi', q: 'tren transisi' },
];
const PER = 20;

async function actor(id, input) {
  const res = await fetch(`https://api.apify.com/v2/acts/${id}/run-sync-get-dataset-items?timeout=290&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${APIFY}` }, body: JSON.stringify(input) });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const num = (...v) => { for (const x of v) { const n = Number(x); if (x !== null && x !== '' && x !== undefined && Number.isFinite(n)) return n; } return null; };
const str = (...v) => v.find((x) => typeof x === 'string' && x.trim()) || '';
const safe = async (label, fn, fallback) => { try { return await fn(); } catch (e) { console.warn(`⚠ ${label}: ${e.message}`); return fallback; } };

// hashtag umum yang tidak menjelaskan tren apa pun
const GENERIC = /^(fy|for(you|u)|4u|viral|trend|tren|beranda|masuk|xyz|capcut$|tiktok|dance$|joget$|horor$|drama$|pov$|transisi$|template|pioneer|capcutpioneer|creatorsearch|ramein|jj$|video|fypage|explore|kontenkreator|bismillah)/i;

// 1 · video per format
const raw = await safe('video per format', () => actor('clockworks~tiktok-scraper', {
  searchQueries: FORMATS.map((f) => f.q), searchSection: '/video', videoSearchSorting: 'MOST_RELEVANT', videoSearchDateFilter: 'PAST_WEEK', resultsPerPage: PER }), []);
const formats = FORMATS.map((f) => {
  const vids = raw.filter((v) => v.searchQuery === f.q && isLocal(v));
  const tagMap = {}, sndMap = {};
  for (const v of vids) {
    const who = v.authorMeta?.name || v.id;
    for (const h of v.hashtags || []) { const n = String(h.name || h).toLowerCase(); if (n && !GENERIC.test(n)) (tagMap[n] ||= new Set()).add(who); }
    const m = v.musicMeta; if (m?.musicId) (sndMap[m.musicId] ||= { name: str(m.musicName), author: str(m.musicAuthor), play: str(m.playUrl), who: new Set() }).who.add(who);
  }
  const rank = (map) => Object.entries(map).map(([k, x]) => [k, x instanceof Set ? x : x.who]).filter(([, s]) => s.size > 1).sort((a, b) => b[1].size - a[1].size);
  return {
    id: f.id, label: f.label, query: f.q, count: vids.length, creators: new Set(vids.map((v) => v.authorMeta?.name)).size,
    tags: rank(tagMap).slice(0, 6).map(([name, s]) => ({ name, creators: s.size })),
    sounds: rank(sndMap).slice(0, 3).map(([id, s]) => ({ id, name: sndMap[id].name, author: sndMap[id].author, play: sndMap[id].play, creators: s.size, url: `https://www.tiktok.com/music/x-${id}` })),
    videos: topVideos(vids).map((v) => ({ url: str(v.webVideoUrl), cover: str(v.videoMeta?.coverUrl), views: num(v.playCount),
      text: str(v.text).replace(/\\u[0-9a-f]{4}/gi, '').replace(/\s+/g, ' ').slice(0, 160), author: str(v.authorMeta?.name), created: str(v.createTimeISO) })),
  };
}).filter((f) => f.creators > 1);   // satu kreator bukan tren

// 2 · hashtag naik
const hashtags = await safe('hashtag', async () => (await actor('automation-lab~tiktok-trends-scraper', { trendType: 'hashtag', countryCode: 'ID', period: 7, maxResults: 30 })).map((h, i) => ({
  rank: num(h.rank, h.listRank, i + 1), name: str(h.name, h.hashtagName).replace(/^#/, ''), views: num(h.videoViews, h.views), posts: num(h.publishedVideoCount, h.posts),
  trend: str(h.trendStage, h.trend, h.trendDirection), momentum: num(h.momentumPct), url: str(h.hashtagUrl, h.url) })).filter(usefulHashtag), []);

// 3 · rangkuman AI (Gemini, opsional)
let ai = false;
if (GEMINI && (formats.length || hashtags.length)) {
  const brief = {
    formats: formats.map((f) => ({ id: f.id, format: f.label, hashtag_ditiru: f.tags, suara_ditiru: f.sounds.map((s) => `${s.name} (${s.creators} kreator)`), caption: f.videos.map((v) => v.text) })),
    hashtags: hashtags.filter((h) => h.trend !== 'declining').map((h) => ({ name: h.name, trend: h.trend, momentum: h.momentum })),
  };
  const prompt = `Kamu analis tren konten untuk GODA, brand sepeda & motor listrik Indonesia (target: komuter, mahasiswa, keluarga muda, ojol).
Data: video TikTok Indonesia 7 hari terakhir per format, dengan hashtag & suara yang dipakai ≥2 kreator berbeda (tanda tren yang sedang ditiru) dan caption video teratas.
Untuk tiap format, sebutkan tren spesifik yang sedang ditiru orang minggu ini (misal "Dance Velocity", "cerita horor kos-kosan berseri"), apa yang orang lakukan, lalu nilai apakah GODA bisa ikut dengan wajar dan tidak maksa.
Topik sensitif (bullying, tragedi, politik, SARA, duka, konten anak) tandai aman=false dan skor 0.
Balas JSON: {"formats":[{"id","tren","apa_yang_dilakukan","cocok_goda","angle_goda","aman"}],"hashtags":[{"name","relevan","angle_goda"}]}
- tren: nama pendek tren spesifiknya; apa_yang_dilakukan: 1 kalimat; cocok_goda: 0–100; angle_goda: 1 kalimat ide konkret GODA (kosong kalau tidak cocok); relevan: true/false.
Data: ${JSON.stringify(brief)}`;
  const out = await safe('Gemini', async () => {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }) });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
    return JSON.parse((await r.json()).candidates?.[0]?.content?.parts?.[0]?.text || '{}');
  }, null);
  if (out) {
    ai = true;
    const fa = Object.fromEntries((out.formats || []).map((x) => [String(x.id), x])), ha = Object.fromEntries((out.hashtags || []).map((x) => [String(x.name).replace(/^#/, ''), x]));
    formats.forEach((f) => { const x = fa[f.id]; if (x) f.ai = { trend: x.tren, what: x.apa_yang_dilakukan, score: num(x.cocok_goda), angle: x.angle_goda, safe: x.aman !== false }; });
    hashtags.forEach((h) => { const x = ha[h.name]; if (x) h.ai = { relevant: !!x.relevan, angle: x.angle_goda || '' }; });
  }
}

// tanpa video, data & sampul minggu lalu dibiarkan (GitHub mengirim email gagal)
if (!formats.length) { console.error('Tidak ada video yang bisa dipakai; data lama dipertahankan.'); process.exit(1); }
const covers = await saveCovers(formats, new URL('../data/covers/', import.meta.url), COVER_URL);
const out = { version: 3, updatedAt: new Date().toISOString(), country: 'ID', ai, source: 'TikTok via Apify' + (ai ? ' + Gemini' : ''), formats, hashtags: hashtags.filter(usefulHashtag) };
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify(out, null, 1));
console.log(`radar.json v3: ${formats.map((f) => `${f.id} ${f.count} video/${f.tags.length} tren`).join(' · ')} · ${covers} sampul · ${out.hashtags.length} hashtag · AI: ${ai ? 'ya' : 'tidak'}`);
