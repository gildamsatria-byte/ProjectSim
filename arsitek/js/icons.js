// Ikon garis untuk tiap skenario ArsitekSim dan ilustrasi blueprint di beranda. SVG inline (sesuai CSP, tanpa berkas
// gambar), stroke mengikuti currentColor.

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const SCN_ICON = {
  // Tapak & Regulasi
  'ars-tapak1': svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>'),
  'ars-tapak2': svg('<path d="M3 3h14v14H3z" stroke-dasharray="2 2"/><path d="M6 6h8v8H6z"/><path d="M20 3v18M3 20h17"/>'),
  'ars-tapak3': svg('<path d="M8 3h8v14H8z"/><path d="M2.5 17h19"/><path d="M8 17v4h8v-4" stroke-dasharray="2 1.6"/><path d="M10.5 6.5h0M13.5 6.5h0M10.5 9.5h0M13.5 9.5h0M10.5 12.5h0M13.5 12.5h0" stroke-width="2.2"/>'),
  // Aksesibilitas
  'ars-akses1': svg('<path d="M3 19h18"/><path d="M3 19 16 13h5v6"/><path d="M5 15.5 15 11"/><circle cx="18" cy="7" r="1.6"/>'),
  'ars-akses2': svg('<path d="M3 20h4v-4h4v-4h4V8h4V4"/><path d="M3 14 13 4" stroke-dasharray="2 2"/>'),
  'ars-akses3': svg('<path d="M4 4h16v16H4z"/><path d="M9 4v16M15 4v16"/><path d="M6.5 7h0M6.5 11h0M6.5 15h0M17.5 9h0M17.5 13h0M17.5 17h0" stroke-width="2.2"/>'),
  // Keselamatan Kebakaran
  'ars-api1': svg('<path d="M4 3h9v18H4z"/><path d="M10.5 12h0" stroke-width="2.2"/><path d="M14 12h7M18 9l3 3-3 3"/>'),
  'ars-api2': svg('<path d="M3 4h18v16H3z"/><path d="M7 8h0M11 8h0M15 8h0M7 12h0M11 12h0M15 12h0M7 16h0M11 16h0M15 16h0" stroke-width="2.4"/><path d="M21 9v6" stroke-width="3"/>'),
  'ars-api3': svg('<path d="M2 7h20v10H2z"/><path d="M2 12h20" stroke-dasharray="2 2"/><path d="M7 7v3M12 7v3M17 7v3M7 14v3M12 14v3M17 14v3"/>'),
  // Sustainability
  'ars-hijau1': svg('<path d="M1.5 12 12 4.5 22.5 12"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/><circle cx="4" cy="4" r="1.6"/>'),
  'ars-hijau2': svg('<path d="M7 5h13v16H7z"/><path d="M4.5 9H20M4.5 13H20M4.5 17H20"/><circle cx="3.5" cy="4" r="1.5"/>'),
  'ars-hijau3': svg('<path d="M4 21V7h8v14"/><path d="M6.5 10h3M6.5 13h3M6.5 16h3"/><path d="M2.5 21h19"/><path d="M14 21c0-6 2.5-9.5 7-10.5 0 6-2.5 9.5-7 10.5z"/><path d="M14.5 19.5 19 14"/>'),
};

/** Ilustrasi garis tipis bergaya gambar kerja untuk hero beranda: tampak depan gedung, garis ukur, matahari, pohon. */
export const HERO_ART = `<svg class="ars-hero-art" viewBox="0 0 420 230" fill="none" aria-hidden="true">
  <g class="ha-thin">
    <path d="M10 196h400"/>
    <path d="M40 206h340" stroke-dasharray="2 4"/>
    <path d="M330 40a46 46 0 0 1 72 0"/>
  </g>
  <g class="ha-main">
    <path d="M120 196V70h130v126"/>
    <path d="M110 70h150"/>
    <path d="M250 196V112h90v84"/>
    <path d="M244 112h102"/>
    <path d="M60 196v-58l36-26 36 26"/>
    <path d="M60 138v58"/>
  </g>
  <g class="ha-thin">
    <path d="M132 90h106M132 112h106M132 134h106M132 156h106M132 178h106"/>
    <path d="M150 70v126M185 70v126M220 70v126"/>
    <path d="M262 128h66v24h-66zM262 162h66v24h-66z"/>
    <path d="M295 128v24M295 162v24"/>
    <path d="M78 168h18v28H78z"/>
    <path d="M106 150h16v14h-16z"/>
  </g>
  <g class="ha-dim">
    <path d="M120 54h130M120 50v8M250 50v8"/>
    <path d="M360 70v126M356 70h8M356 196h8"/>
  </g>
  <text class="ha-t" x="185" y="48">24.000</text>
  <text class="ha-t" x="368" y="136">±32 m</text>
  <g class="ha-tree"><circle cx="380" cy="168" r="14"/><path d="M380 182v14"/></g>
  <circle class="ha-sun" cx="366" cy="24" r="8"/>
  <g class="ha-dim"><path d="M30 30v24M30 30l-6 14h12z"/></g>
  <text class="ha-t" x="25" y="68">U</text>
</svg>`;
