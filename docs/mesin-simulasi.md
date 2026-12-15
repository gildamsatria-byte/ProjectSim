# Mesin simulasi (js/engine.js)

Semua fungsi di `engine.js` murni terhadap DOM: menerima dan mengubah objek keadaan biasa. Satuan biaya Rp jt,
waktu minggu.

## API utama

| Fungsi | Kegunaan |
|---|---|
| `buildSchedule(plan)` | Jadwal rencana: durasi dan biaya per mode, mulai/selesai (forward pass), float dan jalur kritis (backward pass) |
| `planSummary(plan)` | Biaya langsung, stok pengaman, kontingensi, BIM, total, tanggal selesai, daftar periksa, kesiapan |
| `effectivePlan(role, plan)` | Mengganti modul di luar wewenang peran dengan rencana bawaan skenario |
| `newGame(role, plan)` | Membuat keadaan permainan dan memilih kejadian minggu pertama |
| `decide(state, i)` | Menerapkan opsi ke-i dari kejadian saat ini dan mencatatnya di log |
| `advanceWeek(state)` | Menjalankan satu minggu (gagal bila kejadian belum diputuskan) |
| `makeReady(state, cid)` | Membereskan satu hambatan di look-ahead |
| `indicators(state)` | PV, EV, AC, SPI, CPI, EAC, progres |
| `score(state)` | Komponen skor, bobot, total, nilai, momen kunci |
| `optionStatus(state, opt)` | Apakah opsi terbuka, beserta alasan bila terkunci |

## Perencanaan

- Durasi paket = `round(dur x durF)`, minimal 1. Biaya = `round(cost x costF x directF BIM)`.
- Hubungan antarpaket hanya Finish to Start (`deps`).
- Total rencana = biaya langsung + stok pengaman + kontingensi + biaya BIM. Rencana valid bila total <= nilai kontrak.
- Kesiapan = persen dari 4 butir daftar periksa yang terpenuhi.

## Satu minggu (advanceWeek)

Untuk setiap paket yang belum selesai dan semua pendahulunya tuntas:

```
laju = modFactor x moraleF x leanF x (lembur ? 1,25 : 1) / durasi
moraleF = 1 + (moral - 70) / 200
leanF   = 0,7 bila masih ada hambatan terbuka
        x 0,75 bila paket bisa dikerjakan tetapi tidak masuk komitmen mingguan
AC     += progres x biaya paket x (lembur ? 1,15 : 1)
```

- `modFactor` adalah hasil kali semua pengubah produktivitas aktif dari kejadian (`mods`), masing-masing berlaku
  beberapa minggu.
- Penerus boleh mulai di sisa minggu yang sama bila pendahulunya selesai di tengah minggu.
- Hambatan yang masih terbuka pada paket yang dikerjakan dibereskan mendadak satu per minggu: biaya Rp15 jt, atau
  0,4 persen nilai kontrak untuk clash tersembunyi (dicatat sebagai rework).
- Lembur menambah kelelahan 1 per minggu, tanpa lembur berkurang 1.
- Permainan selesai bila semua paket tuntas atau mencapai `maxWeeks(state)`, yaitu yang terbesar dari 40 dan
  1,5 x batas waktu.

## Rekaman tindakan

Setiap tindakan pemain dicatat di `state.actions` agar permainan bisa diputar ulang (`js/replay.js`):

| Tindakan | Dicatat oleh | Isi |
|---|---|---|
| `['d', i]` | `decide` | Memilih opsi ke-i |
| `['m', cid]` | `makeReady` | Membereskan hambatan |
| `['w', lembur, komitmen]` | `advanceWeek` | Menjalankan minggu: lembur 0/1 dan daftar paket komitmen (atau `null`) |

Mesin ini deterministik (tidak ada bilangan acak), jadi rencana + rekaman yang sama selalu menghasilkan keadaan dan
skor yang sama. Jangan menambah `Math.random()` atau waktu sistem ke mesin, karena itu merusak validasi skor di server.

## Kejadian

`pickEvent` memilih kejadian minggu berikutnya dengan urutan:

1. Kejadian lanjutan (`chain`) yang sudah jatuh tempo.
2. Kejadian pertama di daftar skenario yang belum terjadi, bukan `chainOnly`, berada dalam jendela `week`, dan
   syarat `when(state)` terpenuhi.

Maksimal satu kejadian per minggu, dan setiap kejadian hanya terjadi sekali. Urutan di berkas kejadian menentukan
prioritas.

`decide` menerapkan dampak opsi (`cost`, `quality`, `owner`, `morale`, `incidents`, `stockout`, `fatigue`,
`contract`, `deadline`, `mods`, `flags`, `chain`) dan mencatat di log: pilihan, umpan balik, materi, dampak, tingkat
kerugian (`harm`), alternatif yang lebih baik bila ada, dan opsi yang terkunci karena kurang perencanaan.

## EVM

```
PV(w) = jumlah biaya paket x clamp((w - mulai) / durasi, 0, 1)
EV    = jumlah biaya paket x progres
SPI   = EV / PV       CPI = EV / AC       EAC = BAC / CPI
```

BAC adalah biaya langsung rencana. Riwayat PV, EV, AC per minggu disimpan di `state.history` untuk kurva S.

## Lean

| Parameter (`LEAN` di data.js) | Nilai |
|---|---|
| `lookahead` | 3 minggu (+2 dengan BIM 4D/5D) |
| `capacity` | 2 hambatan per minggu (+1 dengan BIM 4D/5D) |
| `blockedF` | 0,7 |
| `unplannedF` | 0,75 |
| `reactiveCost` | Rp15 jt |
| `doneRatio` | 0,85 |

PPC = jumlah komitmen tuntas / jumlah komitmen, dihitung dari seluruh minggu. Komitmen yang gagal dicatat beserta
penyebabnya (jenis hambatan, gangguan lapangan, atau produktivitas tim).

## Skor

```
keterlambatan = max(0, minggu selesai - batas waktu)
denda         = min(keterlambatan x penaltyPerWeek, 5% kontrak)
total biaya   = AC + stok pengaman + BIM + denda
margin %      = (kontrak - total biaya) / kontrak x 100
```

Komponen skor dijelaskan di [panduan pemain](panduan-pemain.md#5-debriefing-dan-skor). Bila ada data PPC, semua bobot
peran dikali 0,9 dan komponen `lean` mendapat bobot 10. Momen kunci adalah entri log dengan `harm` terbesar. Pada
skenario besar, biaya di `harm` dibagi `SCENARIO.costScale` (nilai kontrak dibanding Level 1) supaya ukuran kerugian
setara antarlevel.
