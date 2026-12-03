// Radar Tren Desain: inspirasi visual minggu ini dari RSS gratis (tanpa API key, tanpa kredit Apify).
//  Behance (proyek pilihan) · Pinterest (akun kurator + board tim) · Dribbble (lewat akun Pinterest resminya) · blog desain.
//  Opsional: Gemini melihat gambarnya dan merangkum 3–4 tema visual + angle GODA (butuh GEMINI_API_KEY).
// Tambah board Pinterest tim di BOARDS: tempel link board apa adanya, contoh 'https://id.pinterest.com/godaindonesia/tren-poster/'.
import { writeFile, mkdir } from 'node:fs/promises';

const GEMINI = process.env.GEMINI_API_KEY, MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const OUT = new URL('../data/radar-desain.json', import.meta.url);
const BOARDS = [];
const SOURCES = [
  { src: 'Behance', name: 'Behance · proyek pilihan', url: 'https://www.behance.net/feeds/projects' },
  { src: 'Dribbble', name: 'Dribbble', url: 'https://www.pinterest.com/dribbble/feed.rss' },
  { src: 'Pinterest', name: 'Behance di Pinterest', url: 'https://www.pinterest.com/behance/feed.rss' },
  { src: 'Pinterest', name: 'Creative Bloq', url: 'https://www.pinterest.com/creativebloq/feed.rss' },
  ...BOARDS.map((b) => ({ src: 'Pinterest', name: 'Board tim · ' + b.replace(/\/+$/, '').split('/').pop(), url: b.replace(/\/+$/, '') + '.rss' })),
  { src: 'Blog', name: 'Abduzeedo', url: 'https://abduzeedo.com/rss.xml' },
  { src: 'Blog', name: 'Designboom', url: 'https://www.designboom.com/feed/' },
  { src: 'Blog', name: 'Creative Boom', url: 'https://www.creativeboom.com/feed/' },
];
const PER = 12;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

const decode = (t = '') => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const tag = (x, t) => decode((x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || '').trim();
const strip = (t) => t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
function parse(xml, s) {
  return xml.split(/<item[\s>]/).slice(1).map((x) => {
    const body = decode(x);
    const img = (x.match(/<(?:enclosure|media:content|media:thumbnail)[^>]*url="([^"]+)"/) || body.match(/<img[^>]*src=["']([^"']+)/) || [])[1] || '';
    return { src: s.src, from: s.name, title: strip(tag(x, 'title')).slice(0, 140), url: strip(tag(x, 'link')), img: img.replace('/236x/', '/564x/'), date: new Date(tag(x, 'pubDate') || Date.now()).toISOString() };
  }).filter((i) => i.img && i.url && Date.now() - new Date(i.date) < 45 * 864e5).slice(0, PER);   // buang yang lebih tua dari 45 hari
}

const items = [], status = [];
for (const s of SOURCES) {
  try {
    const r = await fetch(s.url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const got = parse(await r.text(), s); items.push(...got); status.push({ name: s.name, src: s.src, n: got.length });
  } catch (e) { console.warn(`⚠ ${s.name}: ${e.message}`); status.push({ name: s.name, src: s.src, n: 0, error: e.message }); }
}
// selang-seling antar sumber supaya tampilan "Semua" tidak didominasi satu situs
const groups = SOURCES.map((s) => items.filter((i) => i.from === s.name)), mixed = [];
for (let k = 0; k < PER; k++) groups.forEach((g) => g[k] && mixed.push(g[k]));
items.splice(0, items.length, ...mixed);
items.forEach((it, i) => (it.id = 'd' + i));

// opsional: Gemini melihat ±20 gambar (4 per sumber) lalu merangkum tema visual
let themes = [];
if (GEMINI && items.length) {
  const pick = SOURCES.flatMap((s) => items.filter((i) => i.from === s.name).slice(0, 4)).slice(0, 20);
  const parts = [];
  for (const it of pick) {
    try { const r = await fetch(it.img, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) }); if (!r.ok) continue;
      const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0]; if (!mime.startsWith('image/')) continue;
      parts.push({ text: `[${it.id}] ${it.from}: ${it.title}` }, { inline_data: { mime_type: mime, data: Buffer.from(await r.arrayBuffer()).toString('base64') } }); } catch {}
  }
  const prompt = `Kamu art director untuk GODA, brand sepeda & motor listrik Indonesia (KV promo, poster dealer, feed IG, banner e-commerce).
Di atas ada gambar karya desain terbaru minggu ini dari Behance, Dribbble, Pinterest, dan blog desain, masing-masing dengan id [dX].
Kelompokkan jadi 3–4 TEMA VISUAL yang muncul berulang (gaya, warna, tipografi, teknik). Jangan mengarang tema yang tidak terlihat di gambar.
Balas JSON: {"tema":[{"nama","ciri","contoh":["dX",...],"cocok_goda","angle_goda"}]}
- nama: 2–3 kata bahasa Indonesia; ciri: 1 kalimat (warna/tipografi/teknik yang terlihat); contoh: 2–4 id gambar; cocok_goda: 0–100; angle_goda: 1 kalimat ide konkret untuk materi GODA.`;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI },
      body: JSON.stringify({ contents: [{ parts: [...parts, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }) });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
    const out = JSON.parse((await r.json()).candidates?.[0]?.content?.parts?.[0]?.text || '{}');
    themes = (out.tema || []).map((t) => ({ name: t.nama, what: t.ciri, examples: (t.contoh || []).filter((id) => items.some((i) => i.id === id)), score: Number(t.cocok_goda) || 0, angle: t.angle_goda || '' }));
  } catch (e) { console.warn('⚠ Gemini: ' + e.message); }
}

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), ai: themes.length > 0, sources: status, themes, items }, null, 1));
console.log(`radar-desain.json: ${status.map((s) => `${s.name} ${s.n}`).join(' · ')} · tema AI: ${themes.length}`);
if (!items.length) process.exit(1);
