// Kejadian bercabang jalur Erection Girder (Level 1 sampai 6). Kejadian membaca hasil Rencana Angkat di keadaan
// permainan (state.lift): utilisasi crane, tekanan tanah, batas angin, dan rigging. Keputusan yang memaksa angkatan
// di luar batas aman memicu kejadian berantai sampai girder jatuh (id "<level>_runtuh").
import { ERECTIONS } from './scn-erection.js';
import { commonEvents } from './events-infra.js';
import { EQUIP, MATS, SEQS, STABS, CAMBERS, SF_MIN, DEV_MAX, liftCalc, cleanLift, methodFits, seqFits, pctU } from './lift.js';

const hasRisk = (s, id) => s.plan.risks.includes(id);
const act = (s, id) => s.acts.find((x) => x.id === id);
const active = (s, id) => { const a = act(s, id); return !!a && a.started && a.progress < 1; };
const ready = (s, id) => { const a = act(s, id); return !!a && a.progress < 1 && a.deps.every((d) => act(s, d).progress >= 0.9999); };
const prog = (s, id) => (act(s, id) || { progress: 0 }).progress;
const cover = (s, mat) => ({ rendah: 0, sedang: 1, tinggi: 2 })[s.plan.buffers[mat]];
const rp = (v) => (v >= 1000 ? `Rp${(v / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} miliar` : `Rp${v} jt`);

/** Pilihan urutan, stabilisasi, dan camber yang dicoba untuk sebuah alat (kosong bila level bukan balance cantilever). */
function cantOptions(spec, eq) {
  if (!spec.cant) return [{}];
  return Object.keys(SEQS).filter((q) => seqFits(q, eq)).flatMap((seq) => Object.keys(STABS).flatMap((stab) => Object.keys(CAMBERS).map((camber) => ({ seq, stab, camber }))));
}

/** Konfigurasi aman termurah yang tersedia di level ini (dipakai saat alat harus diganti di tengah jalan). */
export function safestAlt(spec, cur, keep = {}) {
  let best = null;
  for (const equip of spec.equip) for (const method of spec.methods) {
    if (!methodFits(method, EQUIP[equip])) continue;
    for (const { r } of spec.radii) for (const mat of Object.keys(MATS)) for (const cant of cantOptions(spec, EQUIP[equip])) {
      const rig = spec.rigs.includes('spreader') && spec.girder.length > 25 ? 'spreader' : spec.rigs[0];
      const lift = cleanLift(spec, { ...cur, equip, method, radius: r, mat, rig, ...cant, ...keep });
      if (keep.equip && lift.equip !== keep.equip) continue;
      const c = liftCalc(spec, lift);
      // aman dengan sedikit cadangan: utilisasi di bawah batas, tanah, rigging, dan batas angin memenuhi
      if (c.reject || c.util > c.eq.crit - 0.03 || !c.groundOk || !c.rigOk || c.wind < spec.windRef || (c.bal && (!c.balOk || !c.camberOk))) continue;
      if (!best || c.cost < best.c.cost) best = { lift, c };
    }
  }
  return best;
}

function erectionEvents(key, t) {
  const c = t.erection;
  const spec = t.lift;
  const L = c.level;
  const k = c.contract / 35400; // skala biaya sama dengan jalur Jalan & Jembatan
  const hard = 1 + 0.12 * (L - 1);
  const S = (v) => Math.max(1, Math.round(v * k * hard));
  const fin = c.schedule.finish;
  const at = (f) => Math.max(1, Math.round(fin * f));
  const id = (n) => `${key}_${n}`;
  const E5 = spec.act;
  const W = c.wind;
  const gd = c.girder;
  const night = c.window.night;
  const box = !!c.view.box;
  const cant = c.cant || null; // balance cantilever: barang yang diangkat adalah segmen, bukan girder utuh
  const unit = cant ? 'segmen' : box ? 'bentang' : 'girder';
  const Item = cant ? 'Segmen' : box ? 'Box girder' : 'Girder';
  const E = [];
  const tm = (v) => v.toLocaleString('id-ID');
  /** Urutan dan stabilisasi yang aman untuk alat yang sedang dipakai. */
  const balanced = (s) => ({ stab: 'perancah', seq: seqFits('simultan', EQUIP[s.lift.equip]) ? 'simultan' : 'selang' });
  /** Faktor aman guling bila satu segmen ujung ditambah di satu sisi, di atas selisih yang direncanakan. */
  const extraSf = (s) => s.lift.momentCap / (s.lift.moment + cant.tip * (cant.table + (cant.perArm - 0.5 - SEQS[s.lift.seq].diff) * cant.segLen));

  /* ---------- rencana angkat yang salah sejak awal ---------- */

  E.push({
    id: id('lmi'), title: 'LMI menolak angkatan pertama', from: 'Operator crane', to: ['pelaksana', 'pm', 'gudang'],
    when: (s) => s.lift.reject && ready(s, E5),
    text: (s) => `Saat ${unit} pertama mulai terangkat dari trailer, load moment indicator (LMI) berbunyi dan mengunci gerakan. Beban per alat ${s.lift.perCrane} t, sedangkan kapasitas ${s.lift.name}${s.lift.radius ? ` di radius ${s.lift.radius} m` : ''} hanya ${s.lift.cap} t (${pctU(s.lift.util)}). Malam ini erection tidak bisa jalan.`,
    options: [
      { label: 'Mobilisasi alat yang sesuai hitungan', effect: (s) => {
        const alt = safestAlt(spec, s.liftPlan);
        // alat lama didemobilisasi dan alat baru dimobilisasi serta dirakit: erection berhenti selama itu
        return { cost: alt ? alt.c.eq.mob * alt.c.n + alt.c.weekly : S(400), lift: alt ? alt.lift : {}, unblock: true, liftLog: { lmi: 1, swap: 1 }, mods: [{ acts: [E5], factor: 0, weeks: 1 + (alt ? alt.c.eq.setup : 1) }] };
      }, feedback: 'Keputusan yang benar, tetapi biaya mobilisasi kedua dan malam yang hilang adalah harga dari load chart yang tidak dicek saat perencanaan.', materi: 'angkat' },
      { label: 'Geser crane lebih dekat dan pasang pelat baja', requires: { test: (s) => !!safestAlt(spec, s.liftPlan, { equip: s.liftPlan.equip, method: s.liftPlan.method }), reason: 'Dengan alat ini tidak ada posisi crane yang aman' },
        effect: (s) => { const alt = safestAlt(spec, s.liftPlan, { equip: s.liftPlan.equip, method: s.liftPlan.method }); return { cost: S(30), lift: alt ? alt.lift : {}, unblock: true, liftLog: { lmi: 1 }, mods: [{ acts: [E5], factor: 0.75, weeks: 1 }] }; },
        feedback: 'Radius lebih kecil menaikkan kapasitas. Posisi baru di tanah yang lebih lemah butuh pelat baja yang lebar.', materi: 'angkat' },
      { label: 'Bypass LMI, operator angkat manual', effect: () => ({ unblock: true, flags: { runtuh: 'lmi' }, chain: { id: id('runtuh'), in: 0 } }),
        feedback: 'Mematikan alat pengaman untuk mengangkat beban di atas kapasitas adalah pelanggaran berat K3 pesawat angkat.', materi: 'angkat' },
    ],
  });

  E.push({
    id: id('critical'), title: 'Konsultan menandai angkatan sebagai critical lift', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'],
    when: (s) => s.lift.critical && !s.lift.reject && ready(s, E5),
    text: (s) => `Utilisasi ${s.lift.name} ${pctU(s.lift.util)} melewati batas angkatan normal. Konsultan meminta izin critical lift, uji angkat percobaan, dan batas angin diturunkan menjadi ${s.lift.wind} km/jam.`,
    options: [
      { label: 'Ganti ke konfigurasi yang lebih aman', requires: { role: 'pm' }, effect: (s) => {
        const alt = safestAlt(spec, s.liftPlan);
        return { cost: alt ? Math.round(alt.c.eq.mob * alt.c.n * 0.6) : S(200), lift: alt ? alt.lift : {}, mods: [{ acts: [E5], factor: 0.7, weeks: 1 }] };
      }, feedback: 'Margin kapasitas kembali lapang. Mahal sekarang, tetapi jendela angin dan kecepatan kerja pulih.', materi: 'angkat' },
      { label: 'Ajukan izin critical lift dan uji angkat percobaan', effect: () => ({ cost: S(30), mods: [{ acts: [E5], factor: 0.8, weeks: 1 }] }),
        feedback: 'Prosedur yang benar untuk critical lift. Pekerjaan lebih lambat dan batas angin tetap rendah.', materi: 'angkat' },
      { label: 'Angkat sesuai rencana tanpa izin khusus', effect: () => ({ owner: -10, liftLog: { windViolation: 1 } }),
        feedback: 'Konsultan mencatat pelanggaran prosedur. Margin tipis tanpa pengawasan tambahan menaikkan risiko.', materi: 'angkat' },
    ],
  });

  E.push({
    id: id('amblas'), title: box ? 'Pier sementara gantry turun 3 cm' : 'Dudukan outrigger crane amblas', from: 'Signalman', to: ['pelaksana', 'pm'],
    when: (s) => !s.lift.groundOk && active(s, E5),
    text: (s) => `Saat ${unit} ke-${Math.max(1, Math.round(prog(s, E5) * gd.count))} diayun ke pier, satu ${s.lift.method === 'single' || s.lift.method === 'tandem' ? (EQUIP[s.lift.equip].kind === 'crawler' ? 'sisi track crane' : 'outrigger') : 'tumpuan'} turun 8 cm. Tekanan di bawahnya sekitar ${s.lift.pressure} kPa, padahal daya dukung tanah di posisi itu hanya ${s.lift.allow} kPa. ${gd.name} masih menggantung di hook.`,
    options: [
      { label: 'Pakai data plate load test, perkuat dudukan', requires: { risk: 'r_tanah' },
        effect: () => ({ cost: S(25), lift: { mat: 'baja' }, liftLog: { groundFail: 1 }, mods: [{ acts: [E5], factor: 0.85, weeks: 1 }] }),
        feedback: 'Data uji tanah dari risk register langsung menunjukkan tebal perkuatan yang dibutuhkan.', materi: 'angkat' },
      { label: 'Turunkan beban, ganti alas dengan pelat baja lebar', effect: () => ({ cost: S(60), lift: { mat: 'baja' }, liftLog: { groundFail: 1 }, mods: [{ acts: [E5], factor: 0.6, weeks: 1 }] }),
        feedback: 'Langkah aman. Pelat baja lebar menurunkan tekanan tanah di bawah daya dukung izin.', materi: 'angkat' },
      { label: 'Ganjal dengan balok kayu dan lanjut angkat', effect: (s) => (s.lift.util > 0.7 || s.lift.pressure > s.lift.allow * 1.5
        ? { liftLog: { groundFail: 1 }, flags: { runtuh: 'tanah' }, chain: { id: id('runtuh'), in: 0 } }
        : { liftLog: { groundFail: 1 }, chain: { id: id('miring'), in: 0 } }),
        feedback: 'Mengangkat di atas tanah yang sudah bergerak bisa membuat crane terguling.', materi: 'angkat' },
    ],
  });

  if (!box && !cant) {
    E.push({
      id: id('sling'), title: 'Girder melintir saat diangkat dengan sling miring', from: 'Rigger', to: ['pelaksana', 'pm', 'gudang'],
      when: (s) => !s.lift.rigOk && active(s, E5),
      text: () => `Sling 4 kaki dipasang langsung ke girder ${gd.length} m sehingga sudut sling hanya sekitar 40 derajat. Girder melengkung ke samping dan sayap atasnya tertekan saat diangkat.`,
      options: [
        { label: 'Ganti ke spreader beam dan sling vertikal', effect: () => ({ cost: S(25), lift: { rig: 'spreader' }, liftLog: { slingFail: 1 }, mods: [{ acts: [E5], factor: 0.8, weeks: 1 }] }),
          feedback: 'Spreader beam membuat sling tegak sehingga girder tidak tertekan ke samping. Seharusnya ada di rencana.', materi: 'angkat' },
        { label: 'Lanjut, tambah tagline untuk menahan putaran', effect: () => ({ quality: -10, liftLog: { slingFail: 1 }, chain: { id: id('retak'), in: 1 } }),
          feedback: 'Tagline tidak mengurangi gaya tekan lateral dari sling yang landai.', materi: 'angkat' },
      ],
    });
    E.push({
      id: id('retak'), title: 'Retak rambut di sayap atas girder', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
      text: () => 'Inspeksi setelah erection menemukan retak rambut di sayap atas beberapa girder akibat tekanan sling yang landai.',
      options: [
        { label: 'Injeksi epoxy dan uji ultrasonik', effect: () => ({ cost: S(60), quality: 3, mods: [{ acts: ['E6'], factor: 0.85, weeks: 1 }] }),
          feedback: 'Retak ditangani sesuai prosedur sebelum pelat lantai dicor.', materi: 'mutu' },
        { label: 'Biarkan, retak kecil', effect: () => ({ quality: -15, owner: -10 }),
          feedback: 'Konsultan mencatat cacat girder di dokumen serah terima.', materi: 'mutu' },
      ],
    });
  }

  /* ---------- angin dan cuaca ---------- */

  E.push({
    id: id('angin'), title: `Angin ${W} km/jam di jadwal ${night ? 'erection malam' : 'erection'}`, from: 'Operator crane', to: ['pelaksana', 'pm'],
    when: (s) => active(s, E5) && prog(s, E5) > 0.15 && !s.lift.reject,
    text: (s) => `Anemometer di ujung boom menunjukkan angin ${W} km/jam dengan hembusan. Batas angin di lifting plan Anda ${s.lift.wind} km/jam (bidang angin ${unit} ${s.lift.area} m², ${s.lift.ratio} m² per ton).${night ? ' Izin penutupan hanya berlaku malam ini.' : ''}`,
    options: [
      { label: 'Lanjut, angin masih di bawah batas lifting plan', requires: { test: (s) => s.lift.wind >= W, reason: 'Batas angin lifting plan lebih rendah dari angin saat ini' },
        effect: () => ({ mods: [{ acts: [E5], factor: 0.95, weeks: 1 }] }),
        feedback: 'Lifting plan yang memperhitungkan bidang angin girder memberi ruang kerja yang jelas dan aman.', materi: 'angkat' },
      { label: 'Pakai jadwal angkat cadangan dari prakiraan BMKG', requires: { risk: 'r_angin' },
        effect: () => ({ cost: S(15), mods: [{ acts: [E5], factor: 0.9, weeks: 1 }] }),
        feedback: 'Jadwal cadangan dari risk register memindahkan angkatan ke malam yang tenang.', materi: 'risiko' },
      { label: 'Tunda angkatan, ajukan izin ulang', effect: () => ({ cost: S(35), mods: [{ acts: [E5], factor: 0.7, weeks: 1 }] }),
        feedback: 'Keputusan K3 yang benar. Satu malam kerja dan biaya izin hilang.', materi: 'angkat' },
      { label: 'Tetap angkat, operator berpengalaman', effect: (s) => {
        if (s.lift.wind >= W) return { fatigue: 1 };
        return s.lift.critical || W > s.lift.wind * 1.2
          ? { liftLog: { windViolation: 1 }, flags: { runtuh: 'angin' }, chain: { id: id('runtuh'), in: 0 } }
          : { fatigue: 1, liftLog: { windViolation: 1 }, chain: { id: id('ayun'), in: 0 } };
      }, feedback: 'Mengangkat di atas batas angin lifting plan berarti mengandalkan keberuntungan, bukan hitungan.', materi: 'angkat' },
    ],
  });

  E.push({
    id: id('ayun'), title: `${Item} berayun dan membentur ${cant ? 'ujung kantilever' : 'pierhead'}`, from: 'HSE Officer', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => `Hembusan angin memutar ${unit} yang menggantung. Ujungnya membentur ${cant ? 'segmen yang sudah terpasang' : 'pierhead saat diturunkan'} dan retak. Tidak ada korban, tetapi pengawas menghentikan erection.`,
    options: [
      { label: `Ganti ${cant ? 'segmen' : 'girder'} dan investigasi lifting`, effect: () => ({ cost: S(box ? 900 : 420), morale: -5, mods: [{ acts: [E5], factor: 0.5, weeks: 1 }] }),
        feedback: 'Langkah yang benar, tetapi harga dari mengabaikan batas angin sangat besar.', materi: 'angkat' },
      { label: 'Perbaiki retak dengan epoxy dan pasang', effect: () => ({ cost: S(60), quality: -20, owner: -10 }),
        feedback: 'Murah dan cepat, tetapi konsultan mencatat komponen cacat di jembatan publik.', materi: 'mutu' },
    ],
  });

  E.push({
    id: id('miring'), title: 'Crane miring, girder diturunkan darurat', from: 'HSE Officer', to: ['pm', 'pelaksana'], chainOnly: true,
    text: () => 'Dudukan crane terus turun. Operator berhasil menurunkan girder darurat ke tanah sebelum crane terguling, tetapi boom membentur pier dan seorang rigger terluka ringan.',
    options: [
      { label: 'Hentikan pekerjaan, investigasi, dan perbaiki dudukan', effect: () => ({ incidents: 1, cost: S(250), morale: -8, lift: { mat: 'baja' }, mods: [{ acts: [E5], factor: 0.5, weeks: 2 }] }),
        feedback: 'Pekerjaan pulih dengan alas yang benar, tetapi insiden K3 sudah tercatat.', materi: 'angkat' },
    ],
  });

  /* ---------- girder, bearing, izin, dan alat ---------- */

  E.push({
    id: id('kirim'), title: `${Item} retak saat pengiriman`, from: 'Quality control', to: ['gudang', 'pm', 'pelaksana'],
    when: (s) => active(s, 'E3') && prog(s, 'E3') > 0.4,
    text: (s) => (cant
      ? `Shear key satu segmen pecah setelah trailer melewati jalan rusak. Segmen match-cast hanya cocok dengan pasangannya, jadi penggantinya harus dicetak ulang. ${cover(s, 'girder') >= 1 ? 'Ada segmen siap pasang untuk pier lain di stockyard.' : 'Tidak ada segmen lain yang siap pasang di stockyard.'}`
      : `${box ? 'Satu box girder' : 'Satu girder'} retak di ujung setelah trailer melewati jalan rusak${box ? ' di casting yard' : ''}. ` +
      (cover(s, 'girder') >= 1 ? 'Ada cadangan di stockyard.' : 'Tidak ada cadangan di stockyard.')),
    options: [
      { label: cant ? 'Kerjakan pier lain dengan segmen di stockyard' : 'Pakai girder cadangan di stockyard', requires: { test: (s) => cover(s, 'girder') >= 1, reason: `Butuh stok pengaman ${unit}` },
        effect: () => ({}), feedback: cant ? 'Stok segmen memberi waktu mencetak ulang segmen yang rusak tanpa menghentikan erection.' : 'Stok pengaman menutup girder yang rusak tanpa menunda erection.', materi: 'material' },
      { label: `Klaim pabrik, ${cant ? 'segmen' : 'girder'} pengganti dipercepat`, requires: { risk: 'r_girder' },
        effect: () => ({ cost: S(20), mods: [{ acts: ['E3'], factor: 0.9, weeks: 1 }] }),
        feedback: 'Prosedur inspeksi dan pengangkutan di risk register mempercepat klaim ke pabrik.', materi: 'risiko' },
      { label: `Pesan ${cant ? 'segmen' : 'girder'} pengganti dan tunggu`, effect: () => ({ cost: S(box ? 300 : 120), mods: [{ acts: ['E3'], factor: 0.6, weeks: 2 }] }),
        feedback: 'Mutu aman, tetapi produksi ulang menahan erection.', materi: 'material' },
      { label: 'Perbaiki retak dengan epoxy dan pasang', effect: () => ({ quality: -18, owner: -8 }),
        feedback: `Cepat, tetapi ${cant ? 'segmen' : 'girder'} retak terpasang di jembatan publik.`, materi: 'mutu' },
    ],
  });

  if (L >= 2 && !cant) {
    E.push({
      id: id('bearing'), title: 'Bearing pad tidak rata dengan dudukan girder', from: 'Surveyor', to: ['pelaksana', 'gudang', 'pm'],
      when: (s) => active(s, E5) && prog(s, E5) > 0.3,
      text: () => `Survei elevasi menemukan beda tinggi 6 mm di beberapa bearing seat. Bila ${unit} diletakkan apa adanya, beban tidak terbagi rata ke bearing.`,
      options: [
        { label: 'Shimming pelat baja dari stok', requires: { test: (s) => cover(s, 'bearing') >= 1, reason: 'Butuh stok pengaman bearing dan shim' },
          effect: () => ({ cost: S(8) }), feedback: 'Shim dari stok pengaman membereskan beda elevasi dalam satu malam.', materi: 'material' },
        { label: 'Grouting ulang bearing seat', effect: () => ({ cost: S(40), mods: [{ acts: [E5], factor: 0.8, weeks: 1 }] }),
          feedback: 'Bearing duduk rata, tetapi menunggu grout mengeras memakan malam kerja.', materi: 'mutu' },
        { label: 'Pasang apa adanya', effect: () => ({ quality: -15 }), feedback: 'Bearing yang tidak rata cepat rusak dan menjadi temuan saat serah terima.', materi: 'mutu' },
      ],
    });
  }

  if (L >= 2) {
    E.push({
      id: id('izin'), title: c.view.rail ? 'Window time KAI dibatalkan karena perjalanan tambahan' : 'Izin penutupan jalur dibatalkan mendadak', from: c.view.rail ? 'PT KAI Daop' : 'Dishub dan kepolisian', to: ['pm', 'pelaksana'],
      when: (s) => active(s, E5) || ready(s, E5),
      text: () => c.view.rail ? 'Ada perjalanan KRL tambahan untuk acara besar. Dua window time minggu ini dibatalkan.' : 'Ada kegiatan besar di kota. Penutupan jalur dua malam minggu ini dibatalkan.',
      options: [
        { label: 'Pakai jadwal cadangan yang sudah disepakati', requires: { risk: 'r_izin' }, effect: () => ({ cost: S(10), mods: [{ acts: [E5], factor: 0.9, weeks: 1 }] }),
          feedback: 'Koordinasi sejak awal menyiapkan malam cadangan, jadi erection tetap jalan.', materi: 'risiko' },
        { label: 'Ajukan izin baru dan tunggu', effect: () => ({ cost: S(15), mods: [{ acts: [E5], factor: 0.55, weeks: 1 }] }),
          feedback: 'Aman dan sesuai aturan, tetapi minggu ini hampir tanpa erection.', materi: 'jadwal' },
        { label: c.view.rail ? 'Angkat di sela jadwal kereta' : 'Kerja dengan penutupan sebagian', effect: () => ({ owner: -20, morale: -5, mods: [{ acts: [E5], factor: 0.8, weeks: 1 }] }),
          feedback: c.view.rail ? 'KAI menegur keras dan mengancam mencabut izin kerja.' : 'Kemacetan parah dan keluhan pengguna jalan sampai ke owner.', materi: 'kontrak' },
      ],
    });
  }

  if (L >= 3 && !box && !cant) {
    E.push({
      id: id('lateral'), title: 'Girder pertama belum dibracing, prakiraan angin malam', from: 'Engineer lapangan', to: ['pelaksana', 'pm'],
      when: (s) => active(s, E5) && prog(s, E5) < 0.5,
      text: () => `Girder ${gd.length} m yang ramping mudah terguling ke samping sebelum diafragma dicor. Regu ingin melepas sling secepatnya agar sempat memasang girder berikutnya.`,
      options: [
        { label: 'Ikuti JSA: sling ditahan sampai bracing terpasang', requires: { risk: 'r_k3' }, effect: () => ({ cost: S(10), mods: [{ acts: [E5], factor: 0.95, weeks: 1 }] }),
          feedback: 'JSA yang lengkap sudah menyiapkan bracing dan urutan lepas sling.', materi: 'angkat' },
        { label: 'Pasang bracing sementara langsung setelah landing', effect: () => ({ cost: S(30), mods: [{ acts: [E5], factor: 0.85, weeks: 1 }] }),
          feedback: 'Stabilitas lateral girder terjaga. Satu girder lebih sedikit per malam.', materi: 'angkat' },
        { label: 'Lepas sling dulu, bracing besok', effect: () => ({ chain: { id: id('guling'), in: 0 } }),
          feedback: 'Girder ramping tanpa bracing bisa terguling oleh angin atau getaran.', materi: 'angkat' },
      ],
    });
    E.push({
      id: id('guling'), title: 'Girder terguling di atas pier', from: 'HSE Officer', to: ['pm', 'pelaksana'], chainOnly: true,
      text: () => 'Angin malam memutar girder yang belum dibracing. Girder terguling dan bertumpu miring di pierhead. Tidak jatuh, tetapi harus diangkat ulang dan diperiksa.',
      options: [
        { label: 'Hentikan, angkat ulang, dan investigasi', effect: () => ({ incidents: 1, cost: S(350), morale: -8, mods: [{ acts: [E5], factor: 0.5, weeks: 2 }] }),
          feedback: 'Insiden tercatat. Bracing sementara jauh lebih murah daripada ini.', materi: 'angkat' },
      ],
    });
  }

  if (c.view.rail) {
    E.push({
      id: id('laa'), title: 'Jadwal pemadaman listrik aliran atas (LAA) bergeser', from: 'PT KAI', to: ['pelaksana', 'pm'],
      when: (s) => active(s, E5),
      text: () => 'Pemadaman LAA hanya bisa 90 menit, lebih pendek dari window time. Boom crane harus melintas di atas kabel 1.500 volt.',
      options: [
        { label: 'Ubah urutan: hanya girder sisi luar saat LAA bertegangan', effect: () => ({ cost: S(20), mods: [{ acts: [E5], factor: 0.8, weeks: 1 }] }),
          feedback: 'Jarak aman ke LAA tetap terjaga. Malam ini lebih sedikit girder terpasang.', materi: 'angkat' },
        { label: 'Minta pemadaman tambahan ke KAI', requires: { risk: 'r_izin' }, effect: () => ({ cost: S(15), mods: [{ acts: [E5], factor: 0.9, weeks: 1 }] }),
          feedback: 'Koordinasi yang disiapkan sejak awal membuat KAI mau memberi pemadaman tambahan.', materi: 'risiko' },
        { label: 'Angkat dengan LAA bertegangan', effect: () => ({ incidents: 1, cost: S(150), owner: -25, mods: [{ acts: [E5], factor: 0.5, weeks: 2 }] }),
          feedback: 'Tagline basah menyentuh kabel dan terjadi loncatan listrik. Seorang rigger terluka dan perjalanan kereta terganggu.', materi: 'angkat' },
      ],
    });
  }

  E.push({
    id: id('alat'), title: box ? 'Hidrolik support gantry bocor saat launching' : cant ? 'Silinder hidrolik alat angkat bocor' : 'Selang hidrolik boom crane pecah', from: 'Mekanik alat', to: ['pelaksana', 'gudang', 'pm'],
    when: (s) => active(s, E5) && prog(s, E5) > 0.4,
    text: () => box ? 'Silinder hidrolik support depan gantry bocor ketika gantry maju ke bentang berikutnya. Gantry berhenti di tengah bentang.' : cant ? 'Silinder hidrolik alat angkat bocor sesaat sebelum segmen naik. Beban masih di trailer.' : 'Selang hidrolik boom pecah sesaat sebelum angkatan. Boom tertahan di posisi, girder belum terangkat.',
    options: [
      { label: 'Ganti dari stok suku cadang dan alat cadangan', requires: { risk: 'r_alat' }, effect: () => ({ cost: S(25), mods: [{ acts: [E5], factor: 0.9, weeks: 1 }] }),
        feedback: 'Kontrak alat cadangan dan inspeksi harian dari risk register membuat perbaikan cepat.', materi: 'material' },
      { label: 'Panggil teknisi pabrik', effect: () => ({ cost: S(box ? 120 : 60), mods: [{ acts: [E5], factor: 0.6, weeks: 1 }] }),
        feedback: 'Perbaikan sesuai standar pabrik, tetapi malam kerja hilang.', materi: 'material' },
      { label: box ? 'Launching dengan tekanan hidrolik dikurangi' : 'Tambal sementara dan lanjut angkat', effect: (s) => (box && s.lift.critical
        ? { flags: { runtuh: 'gantry' }, chain: { id: id('runtuh'), in: 0 } }
        : { quality: -8, incidents: box ? 0 : 1, morale: -5 }),
        feedback: 'Alat angkat yang rusak tidak boleh dipakai sampai diperbaiki dan diperiksa ulang.', materi: 'angkat' },
    ],
  });

  /* ---------- balance cantilever: keseimbangan, stressing, camber, dan closure ---------- */

  if (cant) {
    const tilt = (s) => s.lift.sf < 1;
    E.push({
      id: id('imbang'), title: 'Pier table mulai berputar', from: 'Surveyor geometri', to: ['pelaksana', 'pm'],
      when: (s) => !s.lift.balOk && active(s, E5) && prog(s, E5) > 0.2,
      text: (s) => `Sensor kemiringan di pier table bergerak setiap kali satu sisi lebih berat. Pada lengan penuh, momen tak seimbang akan mencapai ${tm(s.lift.moment)} t.m, sedangkan stabilisasi sementara mampu ${tm(s.lift.momentCap)} t.m. Faktor aman guling ${s.lift.sf.toLocaleString('id-ID')}, padahal minimal ${SF_MIN.toLocaleString('id-ID')}.`,
      options: [
        { label: 'Pasang counterweight yang sudah disiapkan, tambah perancah', requires: { risk: 'r_imbang' },
          effect: (s) => ({ cost: S(60), lift: balanced(s), liftLog: { balFail: 1 }, mods: [{ acts: [E5], factor: 0.85, weeks: 1 }] }),
          feedback: 'Counterweight menahan putaran sambil perancah dipasang. Persiapan di risk register menghemat waktu.', materi: 'angkat' },
        { label: 'Hentikan erection, pasang perancah dan ubah urutan', effect: (s) => ({ cost: S(120), lift: balanced(s), liftLog: { balFail: 1 }, mods: [{ acts: [E5], factor: 0.4, weeks: 2 }] }),
          feedback: 'Keputusan yang benar. Lebih murah lagi bila momen tak seimbang sudah dihitung di rencana angkat.', materi: 'angkat' },
        { label: 'Lanjut, segmen berikutnya akan menyeimbangkan', effect: (s) => (tilt(s)
          ? { liftLog: { balFail: 1 }, flags: { runtuh: 'imbang' }, chain: { id: id('runtuh'), in: 0 } }
          : { liftLog: { balFail: 1 }, chain: { id: id('retakpier'), in: 0 } }),
          feedback: 'Momen guling bertambah setiap segmen karena lengannya makin panjang. Menunggu hanya memperbesar bahaya.', materi: 'angkat' },
      ],
    });

    E.push({
      id: id('retakpier'), title: 'Retak di kepala pier dan tendon sementara meregang', from: 'Konsultan pengawas', to: ['pm', 'pelaksana'], chainOnly: true,
      text: () => 'Beban di satu sisi membuka celah di bawah pier table. Kepala pier retak dan dua tendon vertikal sementara meregang melewati batas. Kantilever masih berdiri, tetapi konsultan menghentikan erection.',
      options: [
        { label: 'Seimbangkan, ganti tendon, dan perkuat kepala pier', effect: (s) => ({ incidents: 1, cost: S(320), morale: -6, lift: balanced(s), mods: [{ acts: [E5], factor: 0.4, weeks: 2 }] }),
          feedback: 'Struktur diselamatkan, tetapi biayanya jauh di atas biaya perancah sementara.', materi: 'angkat' },
        { label: 'Injeksi retak dan lanjutkan', effect: (s) => ({ incidents: 1, cost: S(90), quality: -22, owner: -15, lift: balanced(s), mods: [{ acts: [E5], factor: 0.7, weeks: 1 }] }),
          feedback: 'Pier utama membawa cacat permanen dan menjadi temuan berat saat uji laik fungsi.', materi: 'mutu' },
      ],
    });

    E.push({
      id: id('sepihak'), title: 'Trailer segmen sisi kanan tertahan, sisi kiri sudah siap angkat', from: 'Koordinator logistik', to: ['pelaksana', 'gudang', 'pm'],
      when: (s) => active(s, E5) && prog(s, E5) > 0.3 && s.lift.balOk,
      text: (s) => `Satu trailer terjebak di gerbang tol dan baru tiba dua jam lagi. Regu ingin mengangkat segmen kiri dulu supaya malam ini tidak hilang. Rencana Anda mengizinkan selisih ${SEQS[s.lift.seq].diff} segmen antara dua lengan.`,
      options: [
        { label: 'Ambil segmen pasangan dari stockyard', requires: { test: (s) => cover(s, 'girder') >= 1, reason: 'Butuh stok pengaman segmen' }, effect: () => ({ cost: S(8), mods: [{ acts: [E5], factor: 0.95, weeks: 1 }] }),
          feedback: 'Stok segmen siap pasang menjaga kedua lengan tetap seimbang tanpa kehilangan malam kerja.', materi: 'material' },
        { label: 'Tahan angkatan sampai kedua sisi siap', effect: () => ({ cost: S(10), mods: [{ acts: [E5], factor: 0.75, weeks: 1 }] }),
          feedback: 'Benar. Sebagian malam hilang, tetapi keseimbangan pier tidak dipertaruhkan.', materi: 'angkat' },
        { label: 'Angkat sisi kiri dulu, sisi kanan menyusul', effect: (s) => {
          // tambahan satu segmen di satu sisi di atas selisih yang direncanakan
          const sf = extraSf(s);
          if (sf < 1) return { liftLog: { balFail: 1 }, flags: { runtuh: 'sepihak' }, chain: { id: id('runtuh'), in: 0 } };
          if (sf < SF_MIN) return { liftLog: { balFail: 1 }, chain: { id: id('retakpier'), in: 0 } };
          return { owner: -3 };
        }, feedback: 'Satu segmen tambahan di satu sisi menambah momen guling lebih dari 2.600 t.m. Hanya aman bila stabilisasi pier memang dihitung untuk itu.', materi: 'angkat' },
      ],
    });

    E.push({
      id: id('stressing'), title: 'Jalur harus dibuka, tendon segmen belum ditarik', from: 'Pelaksana prategang', to: ['pelaksana', 'pm'],
      when: (s) => active(s, E5) && prog(s, E5) > 0.5,
      text: () => 'Dua segmen sudah menempel dengan epoxy, tetapi jack prategang terlambat datang. Tol harus dibuka satu jam lagi, dan operator ingin melepas alat angkat dari segmen.',
      options: [
        { label: 'Pakai jack dan bar cadangan dari stok', requires: { test: (s) => cover(s, 'bearing') >= 1, reason: 'Butuh stok pengaman epoxy, bar, dan tendon' }, effect: () => ({ cost: S(12) }),
          feedback: 'Bar sementara menekan sambungan epoxy dan tendon kantilever ditarik sebelum alat dilepas.', materi: 'material' },
        { label: 'Tahan alat di segmen, perpanjang penutupan tol', effect: () => ({ cost: S(40), owner: -6, mods: [{ acts: [E5], factor: 0.85, weeks: 1 }] }),
          feedback: 'Owner keberatan, tetapi segmen tidak boleh dilepas sebelum tendon memikul beratnya.', materi: 'angkat' },
        { label: 'Lepas alat, epoxy sudah menempel', effect: () => ({ liftLog: { balFail: 1 }, flags: { runtuh: 'stressing' }, chain: { id: id('runtuh'), in: 0 } }),
          feedback: 'Epoxy segar tidak memikul geser. Segmen harus ditahan alat sampai prategangnya bekerja.', materi: 'angkat' },
      ],
    });

    E.push({
      id: id('camber'), title: 'Elevasi ujung kantilever menyimpang dari camber', from: 'Surveyor geometri', to: ['pelaksana', 'pm'],
      when: (s) => active(s, E5) && prog(s, E5) > 0.65,
      text: (s) => `Survei menunjukkan kedua ujung kantilever akan berselisih sekitar ${s.lift.dev} mm saat bertemu di tengah bentang. Batas selisih untuk closure ${DEV_MAX} mm.`,
      options: [
        { label: 'Koreksi kecil dengan shim di sambungan berikutnya', requires: { test: (s) => s.lift.camberOk, reason: 'Selisih sudah terlalu besar untuk dikoreksi dengan shim' }, effect: () => ({ cost: S(8) }),
          feedback: 'Survei yang rapat menangkap penyimpangan selagi masih bisa diperbaiki dalam satu sambungan.', materi: 'mutu' },
        { label: 'Koreksi bertahap dari model tahapan konstruksi', requires: { risk: 'r_geometri' }, effect: () => ({ cost: S(25), lift: { camber: 'dua' }, mods: [{ acts: [E5], factor: 0.85, weeks: 1 }] }),
          feedback: 'Model tahapan di risk register menunjukkan segmen mana yang harus dikoreksi dan seberapa besar.', materi: 'mutu' },
        { label: 'Hentikan, survei ulang, dan cor sambungan koreksi', effect: () => ({ cost: S(110), lift: { camber: 'dua' }, mods: [{ acts: [E5], factor: 0.5, weeks: 2 }] }),
          feedback: 'Geometri kembali benar, tetapi koreksi besar di tengah jalan mahal dan lama.', materi: 'jadwal' },
        { label: 'Biarkan, tarik dengan dongkrak saat closure', effect: () => ({ quality: -20, owner: -10 }),
          feedback: 'Closure yang dipaksa menyimpan gaya tambahan permanen di gelagar.', materi: 'mutu' },
      ],
    });

    E.push({
      id: id('closure'), title: 'Closure tengah bentang: kapan dicor?', from: 'Engineer lapangan', to: ['pelaksana', 'pm'],
      when: (s) => active(s, 'E9') || ready(s, 'E9'),
      text: () => 'Dua ujung kantilever tinggal berjarak 1,4 m. Siang hari matahari memanaskan lantai atas sehingga ujung kantilever turun beberapa milimeter, lalu naik lagi pada malam hari.',
      options: [
        { label: 'Kunci dengan strongback, cor dini hari saat suhu stabil', effect: () => ({ cost: S(20), mods: [{ acts: ['E9'], factor: 0.95, weeks: 1 }] }),
          feedback: 'Strongback menahan gerak relatif dan suhu stabil menjaga beton muda tidak retak sebelum tendon menerus ditarik.', materi: 'mutu' },
        { label: 'Cor dini hari tanpa strongback', effect: () => ({ quality: -8 }),
          feedback: 'Suhu benar, tetapi kedua ujung masih bisa bergerak dan meretakkan beton muda.', materi: 'mutu' },
        { label: 'Cor siang hari supaya cepat selesai', effect: () => ({ quality: -18, owner: -6 }),
          feedback: 'Gerakan akibat suhu meretakkan closure sebelum beton cukup kuat untuk ditarik.', materi: 'mutu' },
      ],
    });
  }

  /* ---------- girder jatuh ---------- */

  // setelah kecelakaan pekerjaan hanya boleh lanjut dengan rencana angkat baru yang lolos pemeriksaan
  const safeLift = (s) => { const alt = s.plan && s.liftPlan ? safestAlt(spec, s.liftPlan) : null; return alt ? alt.lift : {}; };
  const CAUSE = {
    lmi: (s) => `LMI dimatikan untuk mengangkat ${s.lift.perCrane} t dengan ${s.lift.name}${s.lift.radius ? ` di radius ${s.lift.radius} m` : ''} yang kapasitasnya ${s.lift.cap} t (${pctU(s.lift.util)}).`,
    angin: (s) => `Angkatan dipaksa pada angin ${W} km/jam, di atas batas lifting plan ${s.lift.wind} km/jam, dengan utilisasi ${pctU(s.lift.util)}.`,
    tanah: (s) => `Tekanan ${s.lift.pressure} kPa di atas tanah berdaya dukung ${s.lift.allow} kPa, angkatan dilanjutkan setelah dudukan amblas.`,
    imbang: (s) => `Erection dilanjutkan dengan momen tak seimbang ${tm(s.lift.moment)} t.m di atas stabilisasi pier berkapasitas ${tm(s.lift.momentCap)} t.m (faktor aman ${s.lift.sf.toLocaleString('id-ID')}, minimal 1,5).`,
    sepihak: () => 'Segmen diangkat di satu sisi saja tanpa penyeimbang, melewati kapasitas stabilisasi pier.',
    stressing: () => 'Alat angkat dilepas sebelum tendon kantilever ditarik, sehingga segmen hanya bertahan pada epoxy yang belum mengeras.',
    gantry: (s) => `Launching dilanjutkan dengan hidrolik bocor pada utilisasi gantry ${pctU(s.lift.util)}.`,
  };
  E.push({
    id: id('runtuh'), title: `${Item} jatuh saat erection`, from: 'HSE Officer', to: ['pm', 'pelaksana', 'gudang'], chainOnly: true, collapse: true,
    text: (s) => `${cant ? (['imbang', 'sepihak'].includes(s.flags.runtuh) ? 'Kantilever berputar di atas pier' : s.flags.runtuh === 'stressing' ? 'Sambungan segmen terbuka' : 'Alat angkat kehilangan stabilitas') : `${box ? 'Gantry' : 'Crane'} kehilangan stabilitas`} dan ${unit} ${cant ? '' : `${gd.weight} t `}jatuh ke ${c.view.rail ? 'area rel' : c.window.night ? 'jalur yang sudah ditutup' : 'tepi sungai'}. Area sudah steril sehingga tidak ada korban jiwa, tetapi pekerjaan dihentikan pengawas ketenagakerjaan. Penyebab awal: ${(CAUSE[s.flags.runtuh] || CAUSE.angin)(s)}`,
    options: [
      { label: 'Hentikan pekerjaan dan dukung investigasi penuh', effect: (s) => ({ incidents: 1, cost: S(box ? 2500 : cant ? 1400 : 900), owner: -35, morale: -20, liftLog: { collapse: 1 }, lift: safeLift(s), mods: [{ acts: [E5], factor: 0.3, weeks: 3 }] }),
        feedback: 'Satu-satunya langkah yang benar setelah kecelakaan. Proyek kehilangan komponen jembatan, waktu, kepercayaan owner, dan level ini dinyatakan gagal.', materi: 'angkat' },
      { label: 'Bersihkan cepat dan lanjutkan dengan alat lain', effect: (s) => ({ incidents: 1, cost: S(box ? 2000 : cant ? 1100 : 700), owner: -50, morale: -25, quality: -20, liftLog: { collapse: 1 }, lift: safeLift(s), mods: [{ acts: [E5], factor: 0.4, weeks: 2 }] }),
        feedback: 'Menutup kecelakaan tanpa investigasi memperparah sanksi dan menghilangkan pelajaran yang paling mahal.', materi: 'angkat' },
    ],
  });

  E.push(...commonEvents(key, {
    S, at, id, L, main: ['E2', 'E6'], mainLast: 'E6', finishIds: ['E6', 'E8'], contract: c.contract,
    rainTitle: 'Hujan deras 5 hari saat jadwal cor pier dan pelat',
    rainText: 'Prakiraan cuaca menunjukkan hujan deras selama 5 hari. Pengecoran pier dan pelat lantai sudah dijadwalkan dengan pemasok beton siap pakai.',
    rainBadFeedback: 'Jadwal aman, tetapi air hujan menaikkan faktor air semen dan mutu beton berisiko tidak tercapai.',
    qualityTitle: 'Uji silinder beton di bawah mutu rencana', qualityText: 'Uji tekan umur 28 hari untuk beton yang dicor saat hujan hanya mencapai 80 persen mutu rencana.',
    qualityFix: 'Core drill dan perkuatan FRP',
    changeTitle: 'Owner minta tambahan trotoar dan pagar pengaman', changeText: 'Owner meminta trotoar dan pagar pengaman di kedua sisi jembatan.',
    accidentTitle: `Pekerja terjatuh dari tepi ${cant ? 'kantilever' : 'girder'}`, accidentText: `Seorang pekerja terjatuh dari tepi ${cant ? 'kantilever' : 'girder'} yang belum dipasang lifeline setelah beberapa minggu lembur.`,
  }));
  return E;
}

export const ERECTION_EVENTS = Object.fromEntries(Object.entries(ERECTIONS).map(([key, t]) => [key, erectionEvents(key, t)]));
void rp;
