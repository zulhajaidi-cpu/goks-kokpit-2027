import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isLocal, saveCovers, topVideos, usefulHashtag } from './radar-lib.mjs';

test('video lokal', () => {
  assert.ok(isLocal({ text: 'ikut tren', textLanguage: 'id' }));
  assert.ok(isLocal({ text: '#pov #fyp', textLanguage: 'un', locationCreated: 'ID' }));
  assert.ok(!isLocal({ text: '#pov #fyp', textLanguage: 'un', locationCreated: 'VN' }));
  assert.ok(!isLocal({ text: 'được', textLanguage: 'id' }));
});

test('hashtag game, rapor, dan yang ditolak AI dibuang', () => {
  const names = ['mlbbdori', 'ambilraport', 'nilairapot', 'prikitiw', 'laporan'].map((name) => ({ name }));
  assert.deepEqual(names.filter(usefulHashtag).map((h) => h.name), ['prikitiw', 'laporan']);
  assert.ok(!usefulHashtag({ name: 'x', ai: { relevant: false } }));
  assert.ok(usefulHashtag({ name: 'x', ai: { relevant: true } }));
});

test('satu kreator satu video, yang tertinggi', () => {
  const v = (id, name, playCount) => ({ id, authorMeta: { name }, playCount });
  assert.deepEqual(topVideos([v(1, 'a', 5), v(2, 'b', 7), v(3, 'a', 9)]).map((x) => x.id), [3, 2]);
});

test('sampul disimpan, yang gagal dikosongkan, yang lama dihapus', async () => {
  const path = await mkdtemp(join(tmpdir(), 'covers-')), dir = pathToFileURL(path + '/');
  await writeFile(join(path, 'lama.jpg'), 'x');
  const video = (id) => ({ url: `https://www.tiktok.com/@a/video/${id}`, cover: `https://cdn/${id}` });
  const formats = [{ videos: [video(1), video(2)] }];
  const get = async (url) => url.endsWith('1') ? new Response('img', { headers: { 'content-type': 'image/jpeg' } }) : new Response('', { status: 403 });
  assert.equal(await saveCovers(formats, dir, 'https://x/', get), 1);
  assert.deepEqual(formats[0].videos.map((v) => v.cover), ['https://x/1.jpg', '']);
  assert.deepEqual(await readdir(path), ['1.jpg']);
  await rm(path, { recursive: true });
});
