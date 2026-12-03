// Diagnosa: video seminggu terakhir per kata kunci format (proxy ID) → bahasa, contoh teratas, klaster caption/suara, sisa kredit.
const TOKEN = process.env.APIFY_TOKEN, H = { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` };
const Q = ['tren joget', 'tren horor', 'tren pov', 'tren drama', 'template capcut', 'tren transisi'];
const r = await fetch('https://api.apify.com/v2/acts/clockworks~tiktok-scraper/run-sync-get-dataset-items?timeout=280&clean=true', { method: 'POST', headers: H,
  body: JSON.stringify({ searchQueries: Q, searchSection: '/video', videoSearchSorting: 'MOST_RELEVANT', videoSearchDateFilter: 'PAST_WEEK', resultsPerPage: 15, proxyCountryCode: 'ID' }) });
const items = await r.json();
console.log('HTTP', r.status, 'items', Array.isArray(items) ? items.length : JSON.stringify(items).slice(0, 500));
if (Array.isArray(items)) {
  console.log('field query:', JSON.stringify(Object.fromEntries(['searchQuery', 'input', 'searchHashtag'].map((k) => [k, items[0]?.[k]]))));
  const by = {};
  for (const v of items) (by[v.searchQuery || v.input || '?'] ||= []).push(v);
  for (const [q, vs] of Object.entries(by)) {
    const lang = {}; vs.forEach((v) => (lang[v.textLanguage] = (lang[v.textLanguage] || 0) + 1));
    console.log(`\n## ${q}: ${vs.length} video, bahasa ${JSON.stringify(lang)}`);
    vs.filter((v) => v.textLanguage === 'id').sort((a, b) => b.playCount - a.playCount).slice(0, 5)
      .forEach((v) => console.log(`  ${v.playCount} | ${v.musicMeta?.musicName?.slice(0, 40)} | ${(v.text || '').replace(/\s+/g, ' ').slice(0, 110)}`));
  }
  const cap = {}, mus = {};
  for (const v of items) { const c = (v.text || '').toLowerCase().replace(/#\S+|@\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 28); if (c.length > 8) (cap[c] ||= new Set()).add(v.authorMeta?.name);
    const m = v.musicMeta; if (m?.musicId) (mus[m.musicName + ' · ' + m.musicAuthor] ||= new Set()).add(v.authorMeta?.name); }
  console.log('\nklaster caption ≥2 kreator:', Object.entries(cap).filter(([, s]) => s.size > 1).map(([c, s]) => `${s.size}× "${c}"`).join(' | '));
  console.log('klaster suara ≥2 kreator:', Object.entries(mus).filter(([, s]) => s.size > 1).map(([c, s]) => `${s.size}× ${c}`).join(' | '));
}
const lim = await (await fetch('https://api.apify.com/v2/users/me/limits', { headers: H })).json();
console.log('\nkredit bulan ini: $' + lim.data?.current?.monthlyUsageUsd?.toFixed(2), 'dari $' + lim.data?.limits?.maxMonthlyUsageUsd);
