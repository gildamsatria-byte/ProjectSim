// Ikon garis untuk tiap skenario ArsitekSim dan ilustrasi blueprint di beranda. SVG inline (sesuai CSP, tanpa berkas
// gambar), stroke mengikuti currentColor.

const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const SCN_ICON = {
  // Tapak & Regulasi
  'ars-tapak1': svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>'),
  'ars-tapak2': svg('<path d="M3 3h14v14H3z" stroke-dasharray="2 2"/><path d="M6 6h8v8H6z"/><path d="M20 3v18M3 20h17"/>'),
  'ars-tapak3': svg('<path d="M8 3h8v14H8z"/><path d="M2.5 17h19"/><path d="M8 17v4h8v-4" stroke-dasharray="2 1.6"/><path d="M10.5 6.5h0M13.5 6.5h0M10.5 9.5h0M13.5 9.5h0M10.5 12.5h0M13.5 12.5h0" stroke-width="2.2"/>'),
  'ars-tapak4': svg('<path d="M3 3h13v13H3z" stroke-dasharray="2 2"/><path d="M6 5h7v9H6z"/><path d="M20 3v18M3 20h17"/><path d="M8 8h3M8 11h3"/>'),
  'ars-tapak5': svg('<path d="M7 21V4h10v17"/><path d="M9.5 7h0M14.5 7h0M9.5 10.5h0M14.5 10.5h0M9.5 14h0M14.5 14h0" stroke-width="2.2"/><path d="M2.5 21h19"/><path d="M4 21c0-2 1-3 2-3M20 21c0-2-1-3-2-3"/>'),
  'ars-tapak6': svg('<path d="M5 21V12h14v9"/><path d="M2.5 21h19"/><path d="M3 8.5h18" stroke-dasharray="2 2"/><path d="M14 3.5l4 2-4 2-2-1 1.5-1-3.5-1.5z"/>'),
  'ars-tapak7': svg('<path d="M9 21V3h6v18"/><path d="M4 21v-8h5M15 21v-6h5v6"/><path d="M2.5 21h19"/><path d="M11 6h2M11 9h2M11 12h2M11 15h2"/>'),
  // Aksesibilitas
  'ars-akses1': svg('<path d="M3 19h18"/><path d="M3 19 16 13h5v6"/><path d="M5 15.5 15 11"/><circle cx="18" cy="7" r="1.6"/>'),
  'ars-akses2': svg('<path d="M3 20h4v-4h4v-4h4V8h4V4"/><path d="M3 14 13 4" stroke-dasharray="2 2"/>'),
  'ars-akses3': svg('<path d="M4 4h16v16H4z"/><path d="M9 4v16M15 4v16"/><path d="M6.5 7h0M6.5 11h0M6.5 15h0M17.5 9h0M17.5 13h0M17.5 17h0" stroke-width="2.2"/>'),
  'ars-akses4': svg('<path d="M3 20h18"/><path d="M3 20l9-4 9-4"/><path d="M3 8h18M6 8v4M18 8v4"/><circle cx="12" cy="4.5" r="1.5"/>'),
  'ars-akses5': svg('<path d="M4 21V5h16v16"/><path d="M12 8v6M9 11h6" stroke-width="2.2"/><path d="M2.5 21h19"/>'),
  'ars-akses6': svg('<ellipse cx="12" cy="12" rx="9.5" ry="6"/><ellipse cx="12" cy="12" rx="5" ry="2.8"/><path d="M12 6v3M12 15v3"/>'),
  'ars-akses7': svg('<path d="M2.5 14.5l19-5"/><path d="M8 13l-2 6h2.5l4-7.2M13 11.3l1.5-6.3h2.3l-1 5.4"/><path d="M3 21h18"/>'),
  // Keselamatan Kebakaran
  'ars-api1': svg('<path d="M4 3h9v18H4z"/><path d="M10.5 12h0" stroke-width="2.2"/><path d="M14 12h7M18 9l3 3-3 3"/>'),
  'ars-api2': svg('<path d="M3 4h18v16H3z"/><path d="M7 8h0M11 8h0M15 8h0M7 12h0M11 12h0M15 12h0M7 16h0M11 16h0M15 16h0" stroke-width="2.4"/><path d="M21 9v6" stroke-width="3"/>'),
  'ars-api3': svg('<path d="M2 7h20v10H2z"/><path d="M2 12h20" stroke-dasharray="2 2"/><path d="M7 7v3M12 7v3M17 7v3M7 14v3M12 14v3M17 14v3"/>'),
  'ars-api4': svg('<path d="M3 3h18v18H3z"/><path d="M3 8h18"/><path d="M7 11v6M11 11v6M15 11v6M19 11v6"/><path d="M11 21v-2h2v2"/>'),
  'ars-api5': svg('<path d="M2 7h20v10H2z"/><path d="M2 12h20" stroke-dasharray="2 2"/><path d="M12 8.5v2M11 9.5h2"/><path d="M6 7v3M18 7v3M6 14v3M18 14v3"/>'),
  'ars-api6': svg('<path d="M2 21V9l5 3V9l5 3V9l5 3V5h5v16z"/><path d="M6 17h3M11 17h3M16 17h3"/>'),
  'ars-api7': svg('<path d="M2 5h20v14H2z"/><path d="M2 9h12M2 15h9"/><path d="M14 5v4M8 5v4M9 15v4"/><path d="M16 12h4v3h-4z"/>'),
  // Sustainability
  'ars-hijau1': svg('<path d="M1.5 12 12 4.5 22.5 12"/><path d="M5.5 10.5V20h13v-9.5"/><path d="M10 20v-5h4v5"/><circle cx="4" cy="4" r="1.6"/>'),
  'ars-hijau2': svg('<path d="M7 5h13v16H7z"/><path d="M4.5 9H20M4.5 13H20M4.5 17H20"/><circle cx="3.5" cy="4" r="1.5"/>'),
  'ars-hijau3': svg('<path d="M4 21V7h8v14"/><path d="M6.5 10h3M6.5 13h3M6.5 16h3"/><path d="M2.5 21h19"/><path d="M14 21c0-6 2.5-9.5 7-10.5 0 6-2.5 9.5-7 10.5z"/><path d="M14.5 19.5 19 14"/>'),
  'ars-hijau4': svg('<path d="M8 3h8v18H8z"/><path d="M8 7H5M8 11H5M8 15H5M16 7h3M16 11h3M16 15h3"/><circle cx="3" cy="4" r="1.5"/><path d="M2.5 21h19"/>'),
  'ars-hijau5': svg('<path d="M5 21V5h11v16"/><path d="M7.5 8h6M7.5 11.5h6M7.5 15h6"/><path d="M19 6v6M16.5 9l2.5-3 2.5 3"/><path d="M2.5 21h19"/>'),
  'ars-hijau6': svg('<path d="M3 21V8h12v13"/><path d="M9 11v5M6.5 13.5h5" stroke-width="2"/><path d="M2 21h20"/><path d="M16 21c0-5 2-8 6-9 0 5-2 8-6 9z"/>'),
  'ars-hijau7': svg('<path d="M7 21V2h8v19"/><path d="M9 5h4M9 8h4M9 11h4M9 14h4M9 17h4"/><path d="M2 21h20"/><path d="M16 21c0-4 1.6-6.5 5-7.5 0 4-1.6 6.5-5 7.5z"/><path d="M3 18l1.5 3"/>'),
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
