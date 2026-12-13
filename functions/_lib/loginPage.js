// Halaman masuk yang dikirim server kepada pengunjung yang belum punya sesi sah.
// Seluruh aplikasi (index.html dan semua .js) TIDAK terkirim sebelum login berhasil.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function loginPage({ nonce, clientId, notice }) {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Octonaut Project Sim</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;background:#0F141C;font-family:'IBM Plex Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:#E6EAF0}
.box{width:100%;max-width:420px;background:#FBFBFA;color:#141922;border:1.5px solid #141922;padding:36px 32px;display:flex;flex-direction:column;gap:18px}
.brand{font-family:'Barlow Condensed','Arial Narrow',sans-serif;font-weight:700;letter-spacing:.06em;font-size:15px;color:#1F5FD1}
h1{margin:0;font-family:'Barlow Condensed','Arial Narrow',sans-serif;font-weight:700;font-size:40px;line-height:1}
p{margin:0;font-size:15px;line-height:1.55;color:#4A5261}
small{font-size:12.5px;line-height:1.5;color:#4A5261}
a{color:#1F5FD1}
.err{color:#A8352A;font-size:14px;min-height:1.3em}
</style>
</head>
<body>
<main class="box" id="gate" data-client-id="${esc(clientId)}">
<a class="brand" href="https://octonaut.id/" style="text-decoration:none">OCTONAUT ACADEMY</a>
<h1>Project Sim</h1>
<p>Masuk dengan akun Gmail Anda untuk memainkan simulasi manajemen proyek ini.</p>
<div id="btn"></div>
<div class="err" id="err" role="alert">${notice ? esc(notice) : ''}</div>
<small>Dengan masuk, nama, alamat email, dan foto profil Google Anda dicatat oleh pengelola Octopus untuk data pengguna. <a href="/privacy.html" target="_blank" rel="noopener">Kebijakan privasi</a></small>
<small><a href="https://octonaut.id/">&larr; Kembali ke octonaut.id</a></small>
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
        location.reload();
      } else setErr((x.j&&x.j.error)||'Login ditolak. Coba lagi atau hubungi pengelola.');
    })
    .catch(function(){setErr('Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi.');});
  }
  var s=document.createElement('script');
  s.src='https://accounts.google.com/gsi/client';s.async=true;
  s.onload=function(){
    google.accounts.id.initialize({client_id:gate.getAttribute('data-client-id'),callback:onCredential,auto_select:false});
    google.accounts.id.renderButton(document.getElementById('btn'),{theme:'outline',size:'large',text:'signin_with',shape:'rectangular',width:300,locale:'id'});
  };
  s.onerror=function(){setErr('Tidak bisa memuat layanan login Google. Periksa koneksi internet lalu muat ulang halaman.');};
  document.head.appendChild(s);
})();
</script>
</body>
</html>`;
}
