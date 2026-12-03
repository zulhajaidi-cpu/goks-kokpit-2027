// Diagnosa: apakah video dari hashtag tren bisa dikelompokkan per suara (banyak kreator pakai suara sama = tren partisipasi).
const TOKEN = process.env.APIFY_TOKEN;
const r = await fetch('https://api.apify.com/v2/acts/clockworks~tiktok-scraper/run-sync-get-dataset-items?timeout=280&clean=true', { method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify({ searchQueries: ['tren terbaru', 'tren joget', 'tren horor', 'tren pov'], searchSection: '/video', videoSearchSorting: 'MOST_RELEVANT', videoSearchDateFilter: 'PAST_WEEK', resultsPerPage: 25, proxyCountryCode: 'ID' }) });
const items = await r.json();
console.log('HTTP', r.status, 'items', Array.isArray(items) ? items.length : JSON.stringify(items).slice(0, 500));
if (!Array.isArray(items)) process.exit(0);
console.log('keys', Object.keys(items[0] || {}).join(','), '\nmusicMeta', JSON.stringify(items[0]?.musicMeta).slice(0, 400));
const age = items.map((v) => (Date.now() - new Date(v.createTimeISO).getTime()) / 864e5);
console.log('umur hari: <7', age.filter((a) => a < 7).length, '<30', age.filter((a) => a < 30).length, '<90', age.filter((a) => a < 90).length);
const g = {};
for (const v of items) { const m = v.musicMeta || {}; const k = m.musicId; if (!k) continue; (g[k] ||= { name: m.musicName, author: m.musicAuthor, orig: m.musicOriginal, a: new Set(), n: 0 }); g[k].a.add(v.authorMeta?.name); g[k].n++; }
Object.values(g).sort((x, y) => y.a.size - x.a.size).slice(0, 15).forEach((x) => console.log(x.a.size, 'kreator |', x.name, '|', x.author, '| orig', x.orig));
items.slice(0, 10).forEach((v) => console.log('-', v.searchQuery || v.input, v.textLanguage, v.createTimeISO, v.playCount, (v.text || '').slice(0, 80)));
