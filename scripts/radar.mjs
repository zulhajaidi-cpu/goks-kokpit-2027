// Radar Tren GODA v2: cari tren FORMAT yang lagi banyak dibuat orang di TikTok Indonesia, bukan sekadar video ber-views tinggi.
//  1. Hashtag TikTok Creative Center (ID, 7 hari)        → actor automation-lab/tiktok-trends-scraper  (±$0,06)
//  2. Lagu Creative Center Indonesia: 20 Popular + 20 Breakout (melonjak), dengan perubahan peringkat,
//     grafik tren & contoh video → actor burbn/tiktok-trending-sounds ($0,005/lagu, ±$0,20)
//  3. 8 lagu Breakout teratas: total video pemakai + contoh 7 hari terakhir → actor xmolodtsov/tiktok-sound-scraper (±$0,12)
//  4. (opsional) Gemini menilai: jenis format, apa yang orang lakukan, cocok GODA 0–100, angle GODA, aman/tidak.
// Jalan Senin & Kamis (±$3,5/bulan, masih di kredit gratis Apify $5). Butuh APIFY_TOKEN; GEMINI_API_KEY opsional.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const APIFY = process.env.APIFY_TOKEN, GEMINI = process.env.GEMINI_API_KEY, MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
if (!APIFY) { console.error('APIFY_TOKEN belum diisi (GitHub → Settings → Secrets → Actions).'); process.exit(1); }
const OUT = new URL('../data/radar.json', import.meta.url);
const TRENDS = 'automation-lab~tiktok-trends-scraper', CHART = 'burbn~tiktok-trending-sounds', SOUNDS = 'xmolodtsov~tiktok-sound-scraper';

async function actor(id, input) {
  const res = await fetch(`https://api.apify.com/v2/acts/${id}/run-sync-get-dataset-items?timeout=290&clean=true`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${APIFY}` }, body: JSON.stringify(input) });
  if (!res.ok) throw new Error(`${id}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const num = (...v) => { for (const x of v) { const n = Number(x); if (x !== null && x !== '' && x !== undefined && Number.isFinite(n)) return n; } return null; };
const str = (...v) => v.find((x) => typeof x === 'string' && x.trim()) || '';
const safe = async (label, fn, fallback) => { try { return await fn(); } catch (e) { console.warn(`⚠ ${label}: ${e.message}`); return fallback; } };

const prev = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{}'));
const prevCount = Object.fromEntries((prev.formats || []).map((f) => [f.id, { n: f.videoCount, at: prev.updatedAt }]));

// 1 · hashtag
const hashtags = await safe('hashtag', async () => (await actor(TRENDS, { trendType: 'hashtag', countryCode: 'ID', period: 7, maxResults: 30 })).map((h, i) => ({
  rank: num(h.rank, h.listRank, i + 1), name: str(h.name, h.hashtagName).replace(/^#/, ''), views: num(h.videoViews, h.views), posts: num(h.publishedVideoCount, h.posts),
  trend: str(h.trendStage, h.trend, h.trendDirection), momentum: num(h.momentumPct), url: str(h.hashtagUrl, h.url) })), []);

// 2 · lagu tren Creative Center: Popular & Breakout
const chart = async (rank_type) => (await actor(CHART, { country_code: 'ID', period: '7', rank_type, new_on_board: 'false', commercial_music: 'false', page: 1, maxResults: 20, limit: 20 }))
  .map((x) => ({ ...x, _chart: rank_type === 'surging' ? 'breakout' : 'popular' }));
const rows = [...await safe('lagu breakout', () => chart('surging'), []), ...await safe('lagu popular', () => chart('popular'), [])];
const sounds = [];
for (const x of rows) {
  const id = String(x.clip_id || x.song_id || ''); if (!id) continue;
  let s = sounds.find((y) => y.id === id);
  if (!s) sounds.push(s = { id, name: str(x.title), author: str(x.author), cover: str(x.cover), play: str(x.music_url), commercial: !!x.is_commercial,
    url: str(x.link) || `https://www.tiktok.com/music/x-${id}`, charts: {}, trendLine: (x.trend || []).map((t) => num(t.value)).filter((v) => v != null),
    examples: (x.related_videos || []).map((v) => ({ url: `https://www.tiktok.com/@tiktok/video/${v.item_id}`, cover: str(v.cover_uri) })).filter((v) => /\d/.test(v.url)).slice(0, 6) });
  s.charts[x._chart] = { rank: num(x.rank), diff: num(x.rank_diff), type: num(x.rank_diff_type) };   // type: 1 naik, 2 turun, 3 tetap, 4 baru
}
// fallback kalau grafik lagu kosong: suara dari Explore
if (!sounds.length) (await safe('suara explore', () => actor(TRENDS, { trendType: 'sound', countryCode: 'ID', period: 7, maxResults: 15 }), [])).forEach((x, i) =>
  x.soundId && sounds.push({ id: String(x.soundId), name: str(x.name), author: str(x.soundAuthor), cover: str(x.soundCover), play: str(x.soundPlayUrl), commercial: !!x.isCommercial,
    url: `https://www.tiktok.com/music/x-${x.soundId}`, charts: { explore: { rank: num(x.rank, i + 1) } }, trendLine: [], examples: x.exampleVideoUrl ? [{ url: x.exampleVideoUrl, cover: '' }] : [] }));

// 3 · berapa banyak orang memakai suara itu + contoh video minggu ini
const top = sounds.filter((x) => x.charts.breakout).sort((x, y) => x.charts.breakout.rank - y.charts.breakout.rank).slice(0, 8);
if (top.length < 8) top.push(...sounds.filter((x) => !top.includes(x)).slice(0, 8 - top.length));
const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
const items = top.length ? await safe('video per suara', () => actor(SOUNDS, { musics: top.map((s) => s.id), resultsPerPage: 6, oldestPostDate: since }), []) : [];
const byId = {};
for (const v of items) {
  const sid = String(v.musicMeta?.musicId || v.searchMusic?.id || v.musicId || ''); if (!sid) continue;
  const g = (byId[sid] ||= { count: null, videos: [] });
  g.count = g.count ?? num(v.searchMusic?.videoCount, v.musicMeta?.videoCount);
  const url = str(v.webVideoUrl, v.videoUrl); if (!url) continue;
  g.videos.push({ url, cover: str(v.videoMeta?.coverUrl, v.coverUrl), views: num(v.playCount, v.views), text: str(v.text, v.caption).slice(0, 160),
    created: str(v.createTimeISO, v.createdAt), author: str(v.authorMeta?.name, v.authorUsername), tags: (v.hashtags || []).map((h) => h.name || h).filter(Boolean).slice(0, 6) });
}
const formats = sounds.map((s) => {
  const g = byId[s.id] || { count: null, videos: [] }, p = prevCount[s.id];
  return { ...s, videoCount: g.count, growth: g.count != null && p?.n != null ? g.count - p.n : null, growthSince: p?.at || null,
    videos: (g.videos.length ? g.videos.sort((a, b) => (b.views || 0) - (a.views || 0)) : s.examples).slice(0, 6) };
});

// 4 · penilaian AI (Gemini, opsional)
let ai = false;
if (GEMINI && (formats.length || hashtags.length)) {
  const brief = {
    formats: formats.map((f) => ({ id: f.id, lagu: f.name, pembuat: f.author, grafik: f.charts, total_video: f.videoCount, tambah_sejak_lalu: f.growth,
      contoh_caption: f.videos.map((v) => v.text).filter(Boolean).slice(0, 5), hashtag_contoh: [...new Set(f.videos.flatMap((v) => v.tags))].slice(0, 10) })),
    hashtags: hashtags.filter((h) => h.trend !== 'declining').map((h) => ({ name: h.name, trend: h.trend, momentum: h.momentum })),
  };
  const prompt = `Kamu analis tren konten untuk GODA, brand sepeda & motor listrik Indonesia (target: komuter, mahasiswa, keluarga muda, ojol).
Tugasmu: dari data tren TikTok Indonesia minggu ini (grafik.breakout = lagu yang sedang melonjak, grafik.popular = lagu paling banyak dipakai), kenali FORMAT konten yang sedang banyak ditiru orang (misal dance, lipsync, drama/horor, POV, transisi, meme audio, storytelling), lalu nilai apakah GODA bisa ikut dengan cara yang wajar dan tidak maksa.
Topik sensitif (bullying, tragedi, politik, SARA, duka, konten anak) tandai aman=false dan skor 0.
Balas JSON: {"formats":[{"id","format","apa_yang_dilakukan","cocok_goda","angle_goda","aman"}],"hashtags":[{"name","relevan","angle_goda"}]}
- format: salah satu dari Dance, Lipsync, Drama/Horor, POV, Transisi, Meme audio, Storytelling, Edukasi, Lainnya
- apa_yang_dilakukan: 1 kalimat, apa yang orang lakukan di video dengan suara ini
- cocok_goda: 0–100; angle_goda: 1 kalimat ide konkret GODA (boleh kosong kalau tidak cocok); relevan: true/false.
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
    formats.forEach((f) => { const x = fa[f.id]; if (x) f.ai = { format: x.format, what: x.apa_yang_dilakukan, score: num(x.cocok_goda), angle: x.angle_goda, safe: x.aman !== false }; });
    hashtags.forEach((h) => { const x = ha[h.name]; if (x) h.ai = { relevant: !!x.relevan, angle: x.angle_goda || '' }; });
  }
}

const out = { version: 2, updatedAt: new Date().toISOString(), country: 'ID', ai, source: 'TikTok via Apify' + (ai ? ' + Gemini' : ''), formats, hashtags };
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify(out, null, 1));
console.log(`radar.json v2: ${formats.length} format (${formats.filter((f) => f.videoCount != null).length} dengan jumlah video), ${hashtags.length} hashtag, AI: ${ai ? 'ya' : 'tidak'}`);
if (!formats.length && !hashtags.length) process.exit(1);
