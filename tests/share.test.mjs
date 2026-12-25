// Uji kartu hasil: teks, tautan berbagi, dan pilihan lencana (gambarnya butuh peramban).
import test from 'node:test';
import assert from 'node:assert/strict';
import { APPS, caption, captionFull, cardBadges, shareLinks } from '../js/share.js';
import { achievementById } from '../js/progress.js';
import { achievementById as arsById } from '../arsitek/js/engine.js';

const info = { ...APPS.ps, track: 'Jalur Gedung Tinggi', level: 7, title: 'Gedung 36 Lantai & 4 Basement', role: 'Project Manager', total: 92, grade: 'A', passed: true, badges: [{ icon: '🏅', name: 'Proyek Teladan' }] };

test('teks berbagi memuat level, skor, lencana, dan alamat game', () => {
  const t = captionFull(info);
  for (const s of ['lulus Level 7', '92/100', 'Project Manager', 'Proyek Teladan', 'https://projectsim.octonaut.id/', '#OctonautAcademy']) assert.ok(t.includes(s), s);
  assert.ok(!caption({ ...info, passed: false }).includes('lulus'));
  assert.ok(!caption({ ...info, role: undefined, badges: [] }).includes('undefined'));
});

test('tautan berbagi mengarah ke aplikasi yang dimainkan', () => {
  for (const k of ['ps', 'ars', 'bim']) {
    const l = shareLinks({ ...info, ...APPS[k] });
    assert.equal(new URL(l.linkedin).searchParams.get('url'), APPS[k].url);
    assert.equal(new URL(l.facebook).searchParams.get('u'), APPS[k].url);
    const x = new URL(l.x).searchParams;
    assert.equal(x.get('url'), APPS[k].url);
    assert.ok(x.get('text').includes('Gedung 36 Lantai & 4 Basement') && !x.get('text').includes('https://'));
  }
});

test('lencana di kartu: tanpa "lulus level", yang paling khusus lebih dulu', () => {
  assert.deepEqual(cardBadges(['lulus:gedung36', 'teladan', 'puncak_sempurna', 'tidak_ada'], achievementById).map((b) => b.name), ['Puncak Sempurna', 'Proyek Teladan']);
  assert.deepEqual(cardBadges(['ars-lulus:ars-tapak1', 'ars-taat-krk'], arsById).map((b) => b.name), ['Taat KRK']);
  assert.deepEqual(cardBadges(undefined, achievementById), []);
});
