// Uji selebrasi lulus level: ucapan dan jadwal kembang api (gambarnya butuh peramban).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAMA_MS, celebrateText, makeShow } from '../js/celebrate.js';

test('ucapan menyebut level dan skor; percobaan tidak disebut lulus', () => {
  assert.equal(celebrateText({ level: 3, total: 91 }).title, 'Lulus Level 3');
  assert.ok(celebrateText({ level: 7, total: 91, last: true, path: 'Jalur Gedung Tinggi' }).sub.includes('Jalur Gedung Tinggi'));
  assert.ok(!celebrateText({ level: 7, total: 91, last: true, path: 'x', trial: true }).title.includes('Lulus'));
});

test('semua kembang api padam sebelum selebrasi hilang, dan level terakhir lebih meriah', () => {
  for (const rnd of [() => 0, () => 0.5, () => 0.999]) {
    const biasa = makeShow({ rnd }), akhir = makeShow({ last: true, rnd });
    assert.ok(akhir.length > biasa.length);
    for (const r of [...biasa, ...akhir]) {
      assert.ok((r.t0 + r.rise + r.life) * 1000 <= LAMA_MS);
      assert.ok(r.x > 0 && r.x < 1 && r.y > 0 && r.y < 0.5);
    }
  }
});
