// Halaman masuk yang dikirim server kepada pengunjung yang belum punya sesi sah.
// Seluruh aplikasi (index.html dan semua .js) TIDAK terkirim sebelum login berhasil.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Mode redirect untuk HP: popup login Google sering macet di HP (terutama setelah verifikasi 2 langkah,
// saat HP berpindah ke aplikasi Google lalu kembali). Mode ini butuh URI
// https://projectsim.octonaut.id/api/login-google terdaftar di "Authorized redirect URIs" klien OAuth.
export const MOBILE_REDIRECT = false;

const LOGIN_ERRORS = {
  akun: 'Akun ini belum diizinkan memakai Project Sim.',
  batas: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.',
  server: 'Server login sedang bermasalah. Coba lagi sebentar lagi.',
  verifikasi: 'Login Google tidak dapat diverifikasi. Coba lagi.',
  csrf: 'Sesi login kedaluwarsa. Ketuk tombol masuk sekali lagi.',
  format: 'Login tidak lengkap. Coba lagi.',
};

// Teks halaman masuk per aplikasi. ArsitekSim (/arsitek/) dan BIMSim (/bim/) memakai login yang sama dengan Project Sim.
const APPS = {
  ps: { title: 'Project Sim', lede: 'Masuk dengan akun Gmail Anda untuk memainkan simulasi manajemen proyek ini.', home: '/' },
  ars: { title: 'ArsitekSim', lede: 'Masuk dengan akun Gmail Anda untuk berlatih skenario arsitek persiapan STRA: tapak dan regulasi, aksesibilitas, keselamatan kebakaran, dan sustainability.', home: '/arsitek/' },
  bim: { title: 'BIMSim', lede: 'Masuk dengan akun Gmail Anda untuk berlatih peran BIM Modeller, BIM Coordinator, dan BIM Manager: review model, quality control, BEP, MIDP dan TIDP, serta koordinasi desain.', home: '/bim/' },
};
// Teks saat tamu datang dari dalam gim (main sebagai tamu aktif): login untuk menyimpan, bukan untuk mulai bermain.
const GUEST_LEDE = 'Masuk dengan akun Gmail untuk menyimpan skor ke Wall of Fame, membuka level berikutnya, dan melanjutkan permainan di perangkat lain. Permainan Anda sebagai tamu ikut tersimpan.';

/**
 * home  = alamat yang dibuka setelah login berhasil (aplikasi yang memanggil).
 * self  = alamat halaman masuk ini sendiri (untuk tautan "muat ulang").
 * guest = true bila tamu boleh bermain tanpa login: tampilkan tautan kembali bermain.
 */
export function loginPage({ nonce, clientId, notice, loginError, app = 'ps', home, self, guest = false }) {
  const A = APPS[app] || APPS.ps;
  const back = home || A.home;
  const me = self || back;
  if (!notice && loginError && LOGIN_ERRORS[loginError]) notice = LOGIN_ERRORS[loginError];
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Octonaut ${esc(A.title)}</title>
<style>
@font-face{font-family:'Plus Jakarta Sans';font-weight:200 800;font-display:swap;src:url(/assets/fonts/plus-jakarta-sans-latin-wght-normal.woff2) format('woff2')}
*{box-sizing:border-box}
html{background:#151A31}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:#E6EAF5;
  background:radial-gradient(700px 520px at 8% 0%,rgba(130,150,255,.22),transparent 65%),radial-gradient(640px 520px at 92% 10%,rgba(120,210,220,.14),transparent 65%),radial-gradient(760px 600px at 50% 105%,rgba(190,150,240,.14),transparent 65%),linear-gradient(180deg,#1A2040,#141932)}
.box{width:100%;max-width:440px;background:linear-gradient(160deg,rgba(255,255,255,.10),rgba(255,255,255,.04));backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);
  border:1px solid rgba(255,255,255,.14);border-radius:22px;overflow:hidden;box-shadow:0 10px 30px rgba(8,10,30,.28),inset 0 1px 0 rgba(255,255,255,.10);padding:0 28px 28px;display:flex;flex-direction:column;gap:16px}
.art{display:block;width:calc(100% + 56px);margin:0 -28px;aspect-ratio:1200/440;object-fit:cover;filter:saturate(.85)}
.brand{font-weight:700;letter-spacing:.14em;font-size:12px;color:#F3D59B}
h1{margin:-6px 0 0;font-weight:800;font-size:40px;line-height:1.05;letter-spacing:-.03em;color:#fff}
p{margin:0;font-size:15px;line-height:1.6;color:#C9D2EA}
small{font-size:12.5px;line-height:1.5;color:#A3AECB}
a{color:#A9C4F5}
.err{color:#F09A9A;font-size:14px;min-height:1.3em}
.warn{display:none;background:rgba(242,201,138,.12);border:1px solid rgba(242,201,138,.4);color:#F2C98A;border-radius:14px;padding:12px 14px;font-size:14px;line-height:1.5}
.warn button{margin-top:8px;font:inherit;font-weight:700;background:#F2C98A;color:#1A2040;border:0;border-radius:999px;padding:6px 14px}
.help{font-size:12.5px;color:#A3AECB}
</style>
</head>
<body>
<main class="box" id="gate" data-home="${esc(back)}" data-self="${esc(me)}" data-client-id="${esc(clientId)}" data-redirect="${MOBILE_REDIRECT ? '1' : '0'}">
<img class="art" src="/assets/hero.svg" alt="Ilustrasi kartun lokasi proyek konstruksi">
<a class="brand" href="https://octonaut.id/" style="text-decoration:none">OCTONAUT ACADEMY</a>
<h1>${esc(A.title)}</h1>
<p>${esc(guest ? GUEST_LEDE : A.lede)}</p>
<div class="warn" id="inapp">Anda membuka halaman ini dari dalam aplikasi (WhatsApp, Instagram, dll.). Google tidak mengizinkan login di sini. Buka tautan ini di Chrome atau Safari.<br><button type="button" id="copy">Salin tautan</button></div>
<div id="btn"></div>
<div class="err" id="err" role="alert">${notice ? esc(notice) : ''}</div>
<div class="help">Macet setelah verifikasi 2 langkah? Kembali ke tab ini lalu ketuk <a href="${esc(me)}" id="retry">muat ulang</a>.</div>
<small>Dengan masuk, nama, alamat email, dan foto profil Google Anda dicatat oleh pengelola Octopus untuk data pengguna. <a href="/privacy.html" target="_blank" rel="noopener">Kebijakan privasi</a></small>
${guest ? `<small><a href="${esc(back)}">&larr; Kembali bermain tanpa login</a></small>` : `<small><a href="https://octonaut.id/">&larr; Kembali ke octonaut.id</a></small>`}
</main>
<script nonce="${esc(nonce)}">
(function(){
  var gate=document.getElementById('gate'),err=document.getElementById('err');
  function setErr(t){err.textContent=t||'';}
  function onCredential(resp){
    setErr('');
    fetch('/api/login',{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':'application/json','X-Requested-With':'projectsim'},
      body:JSON.stringify({credential:resp.credential})})
    .then(function(r){return r.json().catch(function(){return {};}).then(function(j){return {s:r.status,j:j};});})
    .then(function(x){
      if(x.s===200&&x.j&&x.j.ok){
        // petunjuk tampilan untuk fitur Drive (login_hint); BUKAN izin masuk, server memeriksa cookie sesi
        try{localStorage.setItem('octo_login_projectsim',JSON.stringify({email:x.j.email||'',name:x.j.name||'',hint:true}));}catch(e){}
        location.replace(gate.getAttribute('data-home'));
      } else setErr((x.j&&x.j.error)||'Login ditolak. Coba lagi atau hubungi pengelola.');
    })
    .catch(function(){setErr('Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi.');});
  }
  var ua=navigator.userAgent||'';
  var mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(navigator.maxTouchPoints>1&&/Macintosh/.test(ua));
  var inApp=/FBAN|FBAV|Instagram|Line[/]|WhatsApp|TikTok|musical_ly|BytedanceWebview|; wv[)]/i.test(ua);
  if(inApp){var w=document.getElementById('inapp');w.style.display='block';
    document.getElementById('copy').onclick=function(){var u=location.origin+gate.getAttribute('data-home');
      (navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){this.textContent='Tersalin. Tempel di Chrome/Safari';}.bind(this),function(){prompt('Salin tautan ini:',u);});};}
  var useRedirect=mobile&&gate.getAttribute('data-redirect')==='1';
  // Kembali dari aplikasi Google (verifikasi 2 langkah): kalau sesi ternyata sudah terbentuk, langsung masuk.
  function checkMe(){fetch('/api/me',{credentials:'same-origin'}).then(function(r){if(r.ok)location.replace(gate.getAttribute('data-home'));}).catch(function(){});}
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')checkMe();});
  if(location.search.indexOf('login_error=')>=0){try{history.replaceState(null,'',gate.getAttribute('data-self'));}catch(e){}}
  var s=document.createElement('script');
  s.src='https://accounts.google.com/gsi/client';s.async=true;
  s.onload=function(){
    var cfg={client_id:gate.getAttribute('data-client-id'),auto_select:false,use_fedcm_for_button:true,button_auto_select:false};
    if(useRedirect){cfg.ux_mode='redirect';cfg.login_uri=location.origin+'/api/login-google';}else cfg.callback=onCredential;
    google.accounts.id.initialize(cfg);
    google.accounts.id.renderButton(document.getElementById('btn'),{theme:'outline',size:'large',text:'signin_with',shape:'rectangular',width:300,locale:'id'});
  };
  s.onerror=function(){setErr('Tidak bisa memuat layanan login Google. Periksa koneksi internet lalu muat ulang halaman.');};
  document.head.appendChild(s);
})();
</script>
</body>
</html>`;
}
