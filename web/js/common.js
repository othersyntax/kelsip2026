// Fungsi dikongsi
const $ = (s, r = document) => r.querySelector(s);
const device = (() => {
  let d = localStorage.getItem('kelsip_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('kelsip_device', d); }
  return d;
})();
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
// QR sebagai data URL (tanpa pelayan). Perlu js/vendor/qrcode.js
function qrDataUrl(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createDataURL(10, 4);
}
// api(), subscribe() dan nowSrv() disediakan oleh js/store.js (Google Sheets)
