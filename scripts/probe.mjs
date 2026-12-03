// Diagnosa actor lagu tren: tampilkan jumlah & contoh item mentah. Jalan lewat workflow "Probe actor" (manual).
const TOKEN = process.env.APIFY_TOKEN;
async function run(id, input) {
  const r = await fetch(`https://api.apify.com/v2/acts/${id}/run-sync-get-dataset-items?timeout=200&clean=true`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(input) });
  const t = await r.text();
  console.log(`\n=== ${id} ${JSON.stringify(input)} → HTTP ${r.status}`);
  try { const j = JSON.parse(t); console.log(`items: ${Array.isArray(j) ? j.length : 'bukan array'}`); console.log(JSON.stringify(Array.isArray(j) ? j.slice(0, 2) : j).slice(0, 1500)); }
  catch { console.log(t.slice(0, 800)); }
}
const base = { period: '7', new_on_board: 'false', commercial_music: 'false', page: 1, maxResults: 5, limit: 5 };
await run('burbn~tiktok-trending-sounds', { ...base, country_code: 'ID', rank_type: 'surging' });
await run('burbn~tiktok-trending-sounds', { ...base, country_code: 'ID', rank_type: 'popular' });
await run('burbn~tiktok-trending-sounds', { ...base, country_code: 'US', rank_type: 'popular' });
