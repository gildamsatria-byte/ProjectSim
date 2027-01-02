// Sementara: menggambar kartu level baru untuk diambil tangkapan layarnya. Dihapus sebelum PR siap.
const E = await import('/arsitek/js/engine.js'), V = await import('/arsitek/js/view3d.js');
const { CARD } = await import('/tools/ars-cards.js');
const want = (new URLSearchParams(location.search).get('k') || '').split(',').filter(Boolean);
for (const k of want.length ? want : E.ALL_SCNS) {
  V.show3d(document.getElementById('slot'), { scn: k, design: CARD[k] || {}, result: null, heat: null });
  const c = V.still3d(640, 360, 'p'); c.title = k; document.getElementById('grid').appendChild(c);
}
document.title = 'siap';
