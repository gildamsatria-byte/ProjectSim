# Keamanan dan deploy

Project Sim di-host di **Cloudflare Pages**. Folder `functions/` adalah Cloudflare Pages Functions dan tidak berjalan
di GitHub Pages atau server statis biasa.

## Gerbang login

`functions/_middleware.js` berjalan sebelum **setiap** permintaan:

1. `/api/*` diteruskan ke API, yang menangani autentikasinya sendiri.
2. Selain GET dan HEAD ditolak (405).
3. Berkas publik (`/privacy`, favicon, `robots.txt`, gambar hero, huruf halaman login) dikirim tanpa login.
4. Bila `SESSION_SECRET` belum diisi, semua permintaan ditolak (503). Gagal tertutup.
5. Dengan cookie sesi sah, berkas aplikasi dikirim.
6. Tanpa sesi: navigasi halaman mendapat halaman login, permintaan lain (skrip, CSS, data) mendapat 401.

Jadi kode game tidak pernah terunduh sebelum login. `login-gate.js` di browser hanya menampilkan email dan tombol
Keluar, serta memuat ulang halaman bila sesi berakhir.

## API (`functions/api/[[path]].js`)

| Rute | Metode | Fungsi |
|---|---|---|
| `/api/me` | GET | Siapa yang sedang masuk (dari cookie) |
| `/api/login` | POST | Tukar ID token Google (mode popup) dengan cookie sesi |
| `/api/login-google` | POST | Form dari Google mode redirect (dipakai di HP), diperiksa dengan cookie `g_csrf_token` |
| `/api/logout` | POST | Hapus cookie sesi |
| `/api/progress`, `/api/save`, `/api/save-delete`, `/api/result`, `/api/profile`, `/api/fame` | GET/POST | Progres pemain dan Wall of Fame, lihat [progres pemain](progres-dan-wall-of-fame.md#api) |

Perlindungan:

- **Verifikasi ID token Google di server** (`functions/_lib/auth.js`): tanda tangan JWKS, penerbit, audiens, masa
  berlaku, email terverifikasi, dan token maksimal 15 menit.
- **Cookie sesi** `__Host-projectsim`: HMAC dengan `SESSION_SECRET`, HttpOnly, Secure, berlaku 7 hari.
- **CSRF**: POST harus dari origin yang sama dan membawa header `x-requested-with: projectsim`.
- **Pembatas laju**: 20 percobaan login per IP per 10 menit (di memori, upaya terbaik). Untuk batas global, pasang
  aturan Rate Limiting Cloudflare WAF pada `/api/login`.
- **Daftar izin**: `ALLOWED_EMAILS` dan `ALLOWED_DOMAINS`.
- **Validasi skor**: hasil permainan diputar ulang di server; level terkunci ditolak. API progres dibatasi 240
  permintaan per menit per pemain dan isi permintaan maksimal 96 KB.
- **Pencatatan pengunjung** dikirim dari server ke Apps Script (`LOGIN_LOG_ENDPOINT`) dengan `app: ProjectSim`.

## Header keamanan (`functions/_lib/headers.js`)

Semua respons mendapat CSP bernonce, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy,
dan COOP. Skrip inline hanya jalan bila diberi nonce oleh middleware. Bila menambah layanan luar (skrip, gambar,
koneksi), tambahkan domainnya di `buildCsp()`. Untuk masa uji, `CSP_REPORT_ONLY=1` membuat CSP hanya melapor.

## Variabel lingkungan

| Nama | Jenis | Wajib | Keterangan |
|---|---|---|---|
| `SESSION_SECRET` | Secret | **Ya** | Teks acak minimal 32 karakter |
| `ALLOWED_EMAILS` | Variable | Tidak | Daftar email dipisah koma |
| `ALLOWED_DOMAINS` | Variable | Tidak | Misalnya `octonaut.id`. Bila keduanya kosong, semua akun Google terverifikasi boleh masuk |
| `GOOGLE_CLIENT_ID` | Variable | Tidak | Bawaan: client ID Google yang sama dengan LiteBIM |
| `LOGIN_LOG_ENDPOINT` | Variable | Tidak | URL Apps Script pencatat pengunjung; `off` untuk mematikan |
| `CSP_REPORT_ONLY` | Variable | Tidak | `1` = CSP hanya melapor |

## Langkah deploy

1. Cloudflare dashboard, Workers & Pages, Create, Pages, Connect to Git, pilih repo `projectsim`.
2. Framework preset **None**, build command kosong, build output directory `/`.
3. Settings, Variables and Secrets: isi variabel di atas untuk Production dan Preview.
4. **Database progres (D1)**: Workers & Pages, D1 SQL Database, Create, beri nama `projectsim`. Di proyek Pages:
   Settings, Bindings, Add, D1 database, nama variabel **`DB`**, pilih database `projectsim` (Production dan Preview).
   Tidak perlu migrasi; tabel dibuat otomatis. Tanpa binding ini game tetap jalan dengan penyimpanan lokal saja.
5. Pasang custom domain, misalnya `projectsim.octonaut.id`.
6. Google Cloud Console, APIs & Services, Credentials, OAuth client yang dipakai LiteBIM: tambahkan domain baru (dan
   `*.pages.dev` bila perlu) ke **Authorized JavaScript origins**. Tanpa ini tombol login Google menolak domain baru.
7. Setelah mengubah variabel atau binding: Deployments, Retry deployment.

Dengan pengaturan bawaan Cloudflare Pages, push ke cabang produksi (`main`) di-deploy ke Production dan cabang lain ke Preview.

## Data pemain

Di browser, progres disimpan di `localStorage`. Bila D1 aktif, server menyimpan per email: skor terbaik dan jumlah
percobaan per level dan peran, satu simpanan per level (rekaman rencana dan tindakan, umumnya 1 sampai 5 KB), dan
pencapaian. Wall of Fame hanya menampilkan nama depan dan inisial. Hal ini dijelaskan ke pengguna di `privacy.html`;
perbarui halaman itu bila data yang disimpan berubah.
