// Fungsi dikongsi
const $ = (s, r = document) => r.querySelector(s);
const device = (() => {
  let d = localStorage.getItem('kelsip_device');
  if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('kelsip_device', d); }
  return d;
})();
async function api(path, body, pin) {
  const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...(pin ? { 'x-pin': pin } : {}) }, body: JSON.stringify(body) } : { headers: pin ? { 'x-pin': pin } : {} };
  const r = await fetch(path, opt);
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok && j.ok === undefined) j.ok = false;
  return j;
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function subscribe(fn) {
  let es;
  const go = () => { es = new EventSource('/api/events'); es.onmessage = (e) => fn(JSON.parse(e.data)); es.onerror = () => { es.close(); setTimeout(go, 1500); }; };
  go();
}
