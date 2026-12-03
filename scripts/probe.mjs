// Diagnosa actor lagu tren: tampilkan jumlah & contoh item mentah. Jalan lewat workflow "Probe actor" (manual).
const TOKEN = process.env.APIFY_TOKEN;
async function run(id, input) {
  const r = await fetch(`https://api.apify.com/v2/acts/${id}/run-sync-get-dataset-items?timeout=240&clean=true`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(input) });
  const t = await r.text();
  console.log(`\n=== ${id} ${JSON.stringify(input)} → HTTP ${r.status}`);
  try { const j = JSON.parse(t); console.log(`items: ${Array.isArray(j) ? j.length : 'bukan array'}`); console.log(JSON.stringify(Array.isArray(j) ? j.slice(0, 3) : j).slice(0, 2000)); }
  catch { console.log(t.slice(0, 800)); }
}
await run('eunit~tiktok-trends-scraper', { trendTypes: ['sounds'], regions: ['ID'], period: '7', maxItems: 8, soundChartType: 'breakout' });
await run('eunit~tiktok-trends-scraper', { trendTypes: ['sounds'], regions: ['ID'], period: '7', maxItems: 8, soundChartType: 'popular' });
