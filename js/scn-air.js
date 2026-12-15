// Jalur Bendungan & Tanggul Air, Level 3 sampai 7. Level 1 adalah "Bendungan Irigasi" (scn-bendungan.js)
// dan Level 2 adalah "Tanggul Laut Teluk Jakarta" (scn-seawall.js).
// Setiap level dibangkitkan dari parameter (tipe bendungan, durasi dan bobot paket) supaya jadwal, biaya,
// material, risiko, hambatan lean, dan clash BIM konsisten dan mudah diseimbangkan.
// Semua angka biaya dalam juta rupiah (Rp jt), waktu dalam minggu.
import { costed, forward, buffer, rpMiliar } from './scn-util.js';

const BASE = 45900; // nilai kontrak Level 1 (bendungan irigasi), acuan skala biaya

/**
 * type: weir (bendung gerak) | earth (urugan tanah) | rockfill (urugan batu inti tegak) | cfrd (urugan batu muka beton) | rcc (beton padat giling)
 * view: ukuran model 3D (tinggi tubuh, panjang puncak).
 */
const LEVELS = [
  {
    key: 'bendung3', level: 3, type: 'weir',
    short: 'Bendung gerak + irigasi', title: 'Bendung Gerak dan Saluran Induk Irigasi',
    location: 'Indramayu, Jawa Barat', owner: 'Balai Besar Wilayah Sungai',
    contract: 78000, slack: 2, height: 9,
    focus: 'Bendung gerak dengan pintu radial di sungai yang tetap mengalir, dikerjakan bertahap di balik cofferdam. Saluran induk 14 km berjalan paralel dan harus siap saat pintu diuji.',
    view: { h: 9, crest: 90 },
    acts: [
      ['W1', 'Mobilisasi, jalan kerja, dan cofferdam tahap 1', 3, 5, []],
      ['W2', 'Saluran pengelak dan cofferdam tahap 2', 4, 8, ['W1']],
      ['W3', 'Galian pondasi, tiang, dan lantai hulu', 6, 13, ['W2']],
      ['W4', 'Tubuh bendung dan pilar pintu', 8, 20, ['W3']],
      ['W5', 'Pintu radial, hoist, dan jembatan operasi', 5, 14, ['W4']],
      ['W7', 'Kolam olak dan tanggul banjir hilir', 5, 10, ['W3']],
      ['W8', 'Bangunan pengambilan dan kantong lumpur', 5, 9, ['W3']],
      ['W11', 'Saluran induk 14 km dan bangunan bagi', 14, 17, ['W1']],
      ['W9', 'Penutupan pengelak, uji operasi pintu, dan serah terima', 3, 4, ['W5', 'W7', 'W8', 'W11']],
    ],
  },
  {
    key: 'bendungan4', level: 4, type: 'earth',
    short: 'Urugan tanah 45 m', title: 'Bendungan Urugan Tanah Homogen 45 m',
    location: 'Sumedang, Jawa Barat', owner: 'Balai Besar Wilayah Sungai',
    contract: 140000, slack: 2, height: 45,
    focus: 'Timbunan tanah dipadatkan lapis demi lapis dengan kadar air terkendali. Musim hujan, uji kepadatan, dan pelimpah samping yang harus selesai sebelum pengisian menjadi tantangan utama.',
    view: { h: 24, crest: 130 },
    acts: [
      ['W1', 'Mobilisasi, jalan akses, dan borrow area', 3, 4, []],
      ['W2', 'Terowongan pengelak dan cofferdam', 6, 11, ['W1']],
      ['W3', 'Galian pondasi dan grouting tirai', 6, 11, ['W2']],
      ['W4', 'Timbunan tubuh sampai elevasi +15 m', 6, 14, ['W3']],
      ['W5', 'Timbunan tubuh sampai elevasi +30 m', 6, 14, ['W4']],
      ['W6', 'Timbunan sampai puncak, rip-rap, dan jalan puncak', 5, 12, ['W5']],
      ['W7', 'Pelimpah samping (side channel) beton', 9, 15, ['W1']],
      ['W8', 'Menara pengambilan dan saluran pengeluaran', 6, 9, ['W7']],
      ['W9', 'Penutupan pengelak, pengisian awal, dan instrumentasi', 3, 4, ['W6', 'W8']],
    ],
  },
  {
    key: 'bendungan5', level: 5, type: 'rockfill',
    short: 'Urugan batu inti 70 m', title: 'Bendungan Urugan Batu Inti Tegak 70 m',
    location: 'Bogor, Jawa Barat', owner: 'Balai Besar Wilayah Sungai',
    contract: 230000, slack: 1, height: 70,
    focus: 'Zona inti lempung, filter, dan batu harus naik bersamaan. Quarry dan crushing plant memasok jutaan meter kubik batu, sementara inti lempung tidak boleh dipadatkan saat hujan.',
    view: { h: 30, crest: 150 },
    acts: [
      ['W1', 'Mobilisasi, jalan akses, dan base camp', 3, 4, []],
      ['W11', 'Quarry batu dan crushing plant', 6, 7, ['W1']],
      ['W2', 'Terowongan pengelak dan cofferdam', 8, 10, ['W1']],
      ['W3', 'Galian pondasi, grouting konsolidasi, dan tirai', 8, 11, ['W2']],
      ['W4', 'Timbunan inti, filter, dan batu sampai +25 m', 7, 13, ['W3', 'W11']],
      ['W5', 'Timbunan zona sampai +50 m', 7, 13, ['W4']],
      ['W6', 'Timbunan sampai puncak, parapet, dan jalan puncak', 6, 11, ['W5']],
      ['W7', 'Pelimpah beton bergerbang', 10, 14, ['W1']],
      ['W8', 'Terowongan pengambilan dan katup', 7, 8, ['W2']],
      ['W9', 'Penutupan pengelak, pengisian awal, dan instrumentasi', 3, 4, ['W6', 'W7', 'W8']],
    ],
  },
  {
    key: 'bendungan6', level: 6, type: 'cfrd',
    short: 'CFRD 100 m', title: 'Bendungan Urugan Batu Muka Beton (CFRD) 100 m',
    location: 'Aceh Tengah', owner: 'Balai Wilayah Sungai Sumatera',
    contract: 340000, slack: 1, height: 100,
    focus: 'Timbunan batu dipadatkan dengan vibro roller berat, lalu pelat muka beton dicor dengan slip form di lereng hulu. Plinth, perimetric joint, dan retak pelat muka menentukan kedap air bendungan.',
    view: { h: 36, crest: 160 },
    acts: [
      ['W1', 'Mobilisasi, jalan akses, dan base camp', 3, 4, []],
      ['W11', 'Quarry, crushing plant, dan batching plant', 6, 7, ['W1']],
      ['W2', 'Terowongan pengelak dua jalur dan cofferdam', 8, 10, ['W1']],
      ['W3', 'Galian pondasi, plinth, dan grouting tirai', 8, 11, ['W2']],
      ['W4', 'Timbunan batu zona utama sampai +50 m', 8, 14, ['W3', 'W11']],
      ['W5', 'Timbunan batu sampai puncak', 8, 14, ['W4']],
      ['W6', 'Pelat muka beton slip form dan parapet', 6, 11, ['W5']],
      ['W7', 'Pelimpah beton bergerbang dan peredam energi', 12, 14, ['W1']],
      ['W8', 'Terowongan pengambilan, katup, dan pipa irigasi', 8, 8, ['W2']],
      ['W9', 'Penutupan pengelak, pengisian awal, dan instrumentasi', 4, 4, ['W6', 'W7', 'W8']],
    ],
  },
  {
    key: 'bendungan7', level: 7, type: 'rcc',
    short: 'RCC 120 m + PLTA', title: 'Bendungan Beton RCC 120 m dan PLTA 2 x 55 MW',
    location: 'Sulawesi Selatan', owner: 'Kementerian PUPR dan PLN',
    contract: 520000, slack: 1, height: 120,
    focus: 'Beton padat giling dicor tanpa henti lapis 30 cm dengan pendinginan agregat. Suhu beton, sambungan lapis, pintu pelimpah, pipa pesat, dan commissioning PLTA harus selesai serentak sebelum impounding.',
    view: { h: 42, crest: 150 },
    acts: [
      ['W1', 'Mobilisasi, jalan akses, dan base camp', 3, 4, []],
      ['W11', 'Batching dan cooling plant RCC, quarry agregat', 6, 7, ['W1']],
      ['W2', 'Terowongan pengelak dan cofferdam RCC', 9, 9, ['W1']],
      ['W3', 'Galian pondasi batuan dan grouting', 9, 10, ['W2']],
      ['W4', 'RCC lapis bawah sampai +40 m', 8, 13, ['W3', 'W11']],
      ['W5', 'RCC sampai +80 m dan galeri inspeksi', 8, 13, ['W4']],
      ['W6', 'RCC sampai puncak +120 m dan mercu pelimpah', 8, 12, ['W5']],
      ['W7', 'Pintu pelimpah dan peredam energi', 7, 9, ['W5']],
      ['W8', 'Pipa pesat dan rumah pembangkit PLTA', 12, 15, ['W3']],
      ['W9', 'Penutupan pengelak, impounding, dan commissioning PLTA', 5, 5, ['W6', 'W7', 'W8']],
    ],
  },
];

const BODY_MAT = {
  weir: 'Beton bendung, besi, dan pintu baja',
  earth: 'Tanah timbunan dari borrow area',
  rockfill: 'Lempung inti, filter, dan batu',
  cfrd: 'Batu timbunan dan beton pelat muka',
  rcc: 'Semen, fly ash, dan agregat RCC',
};

function build(c) {
  const k = c.contract / BASE;
  const S = (v) => Math.max(1, Math.round(v * k));
  const direct = c.contract * (0.917 + 0.002 * c.level); // level makin tinggi, ruang biaya makin sempit (tetap muat untuk kontingensi 5% dan BIM penuh)
  const acts = costed(c.acts.map(([id, name, dur, w, deps]) => ({ id, name, dur, w, deps })), direct);
  const fw = forward(acts);
  const deadline = fw.finish + c.slack;
  const has = (id) => acts.some((a) => a.id === id);
  const role = {
    prep: 'W1', divert: 'W2', found: 'W3', body: ['W4', 'W5', 'W6'].filter(has), spill: 'W7', intake: 'W8', close: 'W9',
    extra: has('W11') ? 'W11' : null,
  };
  // bendung gerak: W5 adalah pintu (mekanikal), bukan timbunan
  const fill = c.type === 'weir' ? ['W4'] : role.body;
  const concrete = [role.found, role.spill, role.intake, ...(c.type === 'rcc' || c.type === 'weir' ? fill : []), ...(c.type === 'cfrd' ? ['W6'] : [])];

  const scenario = {
    id: c.key, key: c.key, level: c.level,
    short: c.short,
    tagline: c.focus,
    title: c.title,
    location: c.location,
    owner: c.owner,
    contract: c.contract,
    deadline,
    penaltyPerWeek: Math.round(c.contract * 0.007),
    costScale: k,
    brief: [
      `${c.title}, ${c.location}.`,
      `Nilai kontrak ${rpMiliar(c.contract)}, durasi ${deadline} minggu. Denda keterlambatan 1 permil nilai kontrak per hari.`,
      `Biaya langsung rencana awal sekitar ${rpMiliar(Math.round(acts.reduce((s, a) => s + a.cost, 0) / 1000) * 1000)}. Sisanya untuk stok pengaman, kontingensi, BIM, dan keuntungan.`,
      c.focus,
    ],
  };

  const materials = [
    { id: 'tubuh', name: BODY_MAT[c.type], usedBy: c.type === 'weir' ? ['W4', 'W5'] : role.body, levels: buffer(S, 70, 160) },
    { id: 'beton', name: 'Semen, besi, dan beton struktur', usedBy: [...new Set(concrete)], levels: buffer(S, 55, 125) },
    { id: 'mekanikal', name: c.type === 'rcc' ? 'Pintu, katup, turbin, dan generator' : 'Pintu air, katup, dan hoist', usedBy: c.type === 'weir' ? ['W5', role.intake] : [role.intake, ...(c.type === 'rcc' ? [role.spill] : [])], levels: buffer(S, 35, 80) },
  ];

  const risks = [
    { id: 'r_banjir', name: 'Banjir melimpasi cofferdam', response: 'Cofferdam dengan tinggi jagaan banjir 25 tahunan dan peringatan dini hulu' },
    { id: 'r_tanah', name: 'Batuan pondasi lebih lemah atau retak dari data', response: 'Bor inti tambahan dan uji lugeon sebelum grouting' },
    { id: 'r_material', name: c.type === 'rcc' || c.type === 'weir' ? 'Pasokan semen dan agregat terhambat' : 'Volume dan mutu material timbunan kurang', response: c.type === 'rcc' || c.type === 'weir' ? 'Kontrak pemasok cadangan dan silo semen tambahan' : 'Borrow area dan quarry cadangan diuji lebih awal' },
    { id: 'r_cuaca', name: 'Hujan panjang menghentikan penimbunan dan pengecoran', response: 'Penutup timbunan, drainase sementara, dan jadwal kerja musim kemarau' },
    { id: 'r_k3', name: 'Kecelakaan alat berat dan kerja di terowongan', response: 'Inspeksi alat harian, ventilasi terowongan, dan pengatur lalu lintas alat' },
    { id: 'r_sosial', name: 'Pembebasan lahan genangan dan relokasi warga', response: 'Tim sosial bersama Pemda dan pendampingan warga terdampak' },
    { id: 'r_bim', name: 'Clash pipa, galeri, dan tulangan', response: 'Koordinasi model BIM sebelum pengecoran' },
    { id: 'r_kas', name: 'Pembayaran termin terlambat', response: 'Fasilitas kredit modal kerja' },
    { id: 'r_mekanikal', name: 'Keterlambatan pintu, katup, atau turbin', response: 'Inspeksi pabrik dan jadwal pengiriman bertahap' },
  ];
  if (c.type === 'rcc' || c.type === 'cfrd') risks.splice(4, 0, { id: 'r_suhu', name: c.type === 'rcc' ? 'Suhu beton RCC terlalu tinggi dan retak termal' : 'Retak pelat muka beton', response: c.type === 'rcc' ? 'Cooling plant, es serpih, dan cor malam hari' : 'Joint, tulangan anti retak, dan curing basah' });

  const defaultPlan = {
    modes: Object.fromEntries(acts.map((a) => [a.id, 'normal'])),
    buffers: { tubuh: 'sedang', beton: 'sedang', mekanikal: 'sedang' },
    risks: [],
    contingencyPct: 5,
    bim: 'tanpa',
  };

  const CT = {
    W1: [{ type: 'izin', name: 'Izin pinjam pakai kawasan hutan dan lokasi borrow area terbit' }, { type: 'alat', name: 'Alat berat dan genset dimobilisasi' }],
    W2: [{ type: 'gambar', name: 'Desain pengelak untuk banjir rencana disetujui' }, { type: 'alat', name: c.type === 'weir' ? 'Sheet pile cofferdam dan pompa siap' : 'Jumbo drill dan bahan peledak berizin siap' }],
    W3: [{ type: 'inspeksi', name: 'Pemetaan geologi galian pondasi diterima ahli geologi' }, { type: 'material', name: 'Semen grouting dan pompa grout tersedia' }],
    W4: [{ type: 'inspeksi', name: c.type === 'rcc' || c.type === 'weir' ? 'Trial mix dan uji suhu beton lolos' : 'Timbunan uji (trial embankment) lolos' }, { type: 'alat', name: c.type === 'rcc' ? 'Conveyor dan vibro roller RCC siap' : c.type === 'weir' ? 'Bekisting pilar dan crane siap' : 'Vibro roller dan sheep foot roller siap' }],
    W5: [{ type: 'material', name: c.type === 'weir' ? 'Daun pintu radial dan hoist tiba' : `${BODY_MAT[c.type]} untuk zona tengah tersedia` }, { type: 'tenaga', name: 'Operator alat shift malam dipastikan' }],
    W6: [{ type: 'gambar', name: c.type === 'cfrd' ? 'Detail joint pelat muka dan waterstop disetujui' : 'Detail puncak, parapet, dan instrumentasi disetujui' }, { type: 'alat', name: c.type === 'cfrd' ? 'Slip form lereng dan winch siap' : 'Alat pemadat dan finishing puncak siap' }],
    W7: [{ type: 'gambar', name: 'Uji model hidraulik pelimpah diterima' }, { type: 'material', name: 'Besi dan beton pelimpah tersedia' }],
    W8: [{ type: 'material', name: c.type === 'rcc' ? 'Pipa pesat baja dan turbin tiba' : 'Katup dan pintu pengambilan tiba' }, { type: 'inspeksi', name: 'Uji las dan tekanan pipa diterima' }],
    W9: [{ type: 'izin', name: 'Izin pengisian awal dari Komisi Keamanan Bendungan' }, { type: 'inspeksi', name: 'Instrumentasi piezometer dan settlement terpasang dan terbaca' }],
    W11: [{ type: 'izin', name: c.type === 'weir' ? 'Lahan trase saluran induk bebas' : 'Izin quarry dan bahan peledak terbit' }, { type: 'alat', name: c.type === 'weir' ? 'Excavator dan alat lining saluran siap' : 'Crusher dan batching plant dirakit' }],
  };
  const constraints = Object.fromEntries(acts.map((a) => [a.id, CT[a.id]]));

  // Posisi clash di model 3D (koordinat model bendungan, lihat view3d.js kitDam)
  const H = c.view.h;
  const clashes = [
    { act: role.found, name: 'Lubang grouting menabrak galeri drainase pondasi', pos: [0, 0.5, 0] },
    { act: role.body[0], name: c.type === 'rcc' ? 'Pipa pendingin RCC menabrak galeri inspeksi' : c.type === 'weir' ? 'Angkur pintu radial menabrak tulangan pilar' : 'Pipa piezometer menabrak zona filter', pos: [-c.view.crest / 6, H * 0.35, 0] },
    { act: role.spill, name: 'Tulangan mercu pelimpah menabrak alur pintu', pos: [c.view.crest / 2 + 6, H * 0.8, 0] },
    { act: role.intake, name: c.type === 'rcc' ? 'Pipa pesat menabrak saluran kabel rumah pembangkit' : 'Pipa pengeluaran menabrak ruang katup', pos: [-c.view.crest / 2 + 6, H * 0.3, H] },
  ];

  const dam = { ...c, role, deadline, schedule: fw, k };
  return { scenario, activities: acts, materials, risks, defaultPlan, constraints, clashes, dam };
}

export const DAM_LEVELS = LEVELS.map((c) => c.key);
export const DAMS = Object.fromEntries(LEVELS.map((c) => [c.key, build(c)]));
