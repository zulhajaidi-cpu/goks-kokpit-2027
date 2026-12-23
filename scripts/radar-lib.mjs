// Potongan radar.mjs yang bisa diuji tanpa Apify (node --test scripts/radar-lib.test.mjs).
import { mkdir, rm, writeFile } from 'node:fs/promises';

// video luar negeri ikut terbawa (Vietnam, Korea, Thailand…): buang berdasarkan bahasa & huruf
const FOREIGN = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ฀-๿가-힯぀-ヿ一-鿿؀-ۿ]/i;
// caption yang isinya cuma hashtag tidak punya bahasa ('un'): tetap diterima kalau videonya dibuat di Indonesia
export const isLocal = (v) => !FOREIGN.test(v.text || '') &&
  (['id', 'ms', 'jv', 'su'].includes(v.textLanguage) || (v.textLanguage === 'un' && v.locationCreated === 'ID'));

// hashtag Creative Center yang tidak pernah jadi bahan konten motor listrik: game & urusan rapor sekolah
// ponytail: daftar manual; kalau Gemini aktif, hashtag yang dinilai tidak relevan ikut dibuang
const NOISE = /^(mlbb|mobilelegend|freefire|ffid|epep|pubg|roblox|genshin|valorant|efootball|honorofkings|magicchess)|rapo[rt]/i;
export const usefulHashtag = (h) => !!h.name && !NOISE.test(h.name) && h.ai?.relevant !== false;

// satu kreator satu video (yang paling banyak ditonton), supaya satu akun tidak memenuhi kartu
export function topVideos(vids, max = 6) {
  const seen = new Set();
  return [...vids].sort((a, b) => (b.playCount || 0) - (a.playCount || 0))
    .filter((v) => { const who = v.authorMeta?.name || v.id; return !seen.has(who) && seen.add(who); }).slice(0, max);
}

// Link sampul TikTok kedaluwarsa dalam hitungan jam, jadi gambarnya disimpan di repo dan link-nya diganti.
// Yang gagal diunduh jadi kosong (halaman menampilkan kartu tanpa gambar, bukan gambar rusak).
export async function saveCovers(formats, dir, baseUrl, get = fetch) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  let saved = 0;
  for (const v of formats.flatMap((f) => f.videos)) {
    const src = v.cover, id = v.url.match(/\/video\/(\d+)/)?.[1];
    v.cover = '';
    if (!src || !id) continue;
    try {
      const r = await get(src, { signal: AbortSignal.timeout(15_000) });
      const ext = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[(r.headers.get('content-type') || '').split(';')[0]];
      if (!r.ok || !ext) throw new Error(`HTTP ${r.status} ${r.headers.get('content-type')}`);
      const img = Buffer.from(await r.arrayBuffer());
      if (img.length > 1_000_000) throw new Error('lebih dari 1 MB');
      await writeFile(new URL(`${id}.${ext}`, dir), img);
      v.cover = `${baseUrl}${id}.${ext}`;
      saved++;
    } catch (e) { console.warn(`⚠ sampul ${id}: ${e.message}`); }
  }
  return saved;
}
