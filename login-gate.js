/*!
 * Project Sim – penampil sesi. Penjaga login SEBENARNYA ada di server (functions/_middleware.js): berkas
 * aplikasi ini baru terkirim setelah cookie sesi diverifikasi. Skrip ini hanya:
 *   1. menanyakan siapa yang masuk ke /api/me dan menampilkannya beserta tombol "Keluar";
 *   2. menyimpan email sebagai PETUNJUK (login_hint) untuk fitur Google Drive. Bukan izin masuk;
 *   3. memuat ulang halaman bila sesi berakhir saat aplikasi terbuka, sehingga halaman login muncul lagi.
 */
(function () {
  "use strict";
  var HINT_KEY = "octo_login_projectsim";

  var style = document.createElement("style");
  style.textContent =
    "#octo-chip{position:fixed;right:12px;bottom:12px;z-index:2147483000;display:flex;align-items:center;gap:8px;padding:6px 8px 6px 12px;background:#0F141C;color:#E6EAF0;border-radius:999px;font:13px system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25)}" +
    "#octo-chip button{all:unset;cursor:pointer;padding:6px 10px;border-radius:999px;background:#27303D}" +
    "#octo-chip button:focus-visible{outline:2px solid #8AB8FF}";
  document.head.appendChild(style);

  function api(path, method) {
    return fetch(path, {
      method: method || "GET",
      credentials: "same-origin",
      headers: method === "POST" ? { "X-Requested-With": "projectsim", "Content-Type": "application/json" } : {},
      body: method === "POST" ? "{}" : undefined
    });
  }

  function showChip(s) {
    if (document.getElementById("octo-chip")) return;
    var c = document.createElement("div");
    c.id = "octo-chip";
    var t = document.createElement("span");
    t.textContent = s.email || s.name || "Masuk";
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Keluar";
    b.onclick = function () {
      b.disabled = true;
      api("/api/logout", "POST").catch(function () {}).then(function () {
        try { localStorage.removeItem(HINT_KEY); } catch (e) {}
        try { google.accounts.id.disableAutoSelect(); } catch (e) {}
        location.reload();
      });
    };
    c.appendChild(t);
    c.appendChild(b);
    document.body.appendChild(c);
  }

  function check() {
    api("/api/me").then(function (r) {
      if (r.status === 401) { location.reload(); return null; } // sesi berakhir: tampilkan halaman login
      return r.ok ? r.json() : null;
    }).then(function (s) {
      if (!s || !s.email) return;
      try { localStorage.setItem(HINT_KEY, JSON.stringify({ email: s.email, name: s.name || "", hint: true })); } catch (e) {}
      showChip(s);
    }).catch(function () {}); // gagal jaringan: biarkan aplikasi tetap bekerja (data model ada di browser)
  }

  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }
  ready(check);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });
})();
