const express = require('express');
const QRCode = require('qrcode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/config.json'), 'utf8'));
const DB_FILE = path.join(__dirname, 'data/db.json');

// ---------- Pangkalan data (fail JSON) ----------
let db = {
  guests: [], // {id,nama,jantina,hadir,masa,device}
  votes: [], // {kat,voter,calon,masa}
  prizes: [], // {no,nama,pemenang,skip:[]}
  state: { scene: 'backdrop', open: {}, show: {}, draw: null, montaj: { cmd: 'stop', ts: 0 } },
};
if (fs.existsSync(DB_FILE)) {
  try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch (e) { console.error('db.json rosak, mula baru'); }
}
if (!db.prizes.length) {
  db.prizes = Array.from({ length: CONFIG.bilanganHadiah }, (_, i) => ({ no: i + 1, nama: `Hadiah ${i + 1}`, pemenang: null, skip: [] }));
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 1)), 150);
}

// ---------- Utiliti ----------
const uid = () => crypto.randomBytes(6).toString('hex');
const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ');
const guestById = (id) => db.guests.find((g) => g.id === id);
function lanIp() {
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list) if (i.family === 'IPv4' && !i.internal) return i.address;
  return 'localhost';
}
const baseUrl = () => (db.state.baseUrl || CONFIG.baseUrl || `http://${lanIp()}:${CONFIG.port}`).replace(/\/$/, '');

// ---------- Keadaan awam ----------
function publicState() {
  const hadir = db.guests.filter((g) => g.hadir).sort((a, b) => a.masa - b.masa);
  // siri kumulatif kehadiran (setiap kemasukan)
  const siri = hadir.map((g, i) => ({ t: g.masa, n: i + 1 }));
  return {
    scene: db.state.scene,
    baseUrl: baseUrl(),
    tarikhAcara: CONFIG.tarikhAcara,
    hadir: {
      jumlah: db.guests.length,
      hadir: hadir.length,
      terkini: hadir.slice(-12).reverse().map((g) => ({ nama: g.nama, masa: g.masa })),
      siri,
    },
    undi: db.state.open && CONFIG.kategori.map((k) => {
      const votes = db.votes.filter((v) => v.kat === k.id);
      const o = { id: k.id, nama: k.nama, open: !!db.state.open[k.id], total: votes.length, show: !!db.state.show[k.id] };
      if (o.show) o.hasil = tally(k.id);
      return o;
    }),
    cabutan: {
      prizes: db.prizes.map((p) => ({ no: p.no, nama: p.nama, pemenang: p.pemenang ? guestById(p.pemenang)?.nama : null })),
      layak: eligible().length,
      layakNama: eligible().map((g) => g.nama),
      draw: db.state.draw,
    },
    montaj: db.state.montaj,
  };
}
function tally(kat) {
  const c = {};
  db.votes.filter((v) => v.kat === kat).forEach((v) => (c[v.calon] = (c[v.calon] || 0) + 1));
  return Object.entries(c)
    .map(([id, n]) => ({ nama: guestById(id)?.nama || '?', n }))
    .sort((a, b) => b.n - a.n);
}
function eligible(prize) {
  const won = new Set(db.prizes.map((p) => p.pemenang).filter(Boolean));
  return db.guests.filter((g) => g.hadir && !won.has(g.id) && !(prize && prize.skip.includes(g.id)));
}

// ---------- SSE ----------
const clients = new Set();
let pending = null;
function broadcast() {
  save();
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    const data = `data: ${JSON.stringify(publicState())}\n\n`;
    clients.forEach((r) => r.write(data));
  }, 60);
}

// ---------- App ----------
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/state', (req, res) => res.json(publicState()));
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write(`data: ${JSON.stringify(publicState())}\n\n`);
  clients.add(res);
  const ka = setInterval(() => res.write(': ka\n\n'), 20000);
  req.on('close', () => { clearInterval(ka); clients.delete(res); });
});
app.get('/api/qr', async (req, res) => {
  const p = String(req.query.p || '/hadir');
  if (!p.startsWith('/')) return res.status(400).end();
  const svg = await QRCode.toString(baseUrl() + p, { type: 'svg', margin: 1, color: { dark: '#06113a', light: '#ffffff' }, errorCorrectionLevel: 'M' });
  res.type('image/svg+xml').send(svg);
});
app.get('/api/photos', (req, res) => {
  const root = path.join(__dirname, 'public/media/photos');
  const out = {};
  if (fs.existsSync(root))
    for (const d of fs.readdirSync(root)) {
      const f = fs.readdirSync(path.join(root, d)).filter((x) => x.endsWith('.jpg')).sort();
      if (f.length) out[d] = f.map((x) => `/media/photos/${d}/${x}`);
    }
  res.json(out);
});
app.get('/api/audio', (req, res) => {
  const dir = path.join(__dirname, 'public/media/audio');
  const f = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => /\.(mp3|m4a|wav|aac)$/i.test(x)) : [];
  res.json(f.map((x) => '/media/audio/' + x));
});

// ---- Tetamu ----
app.get('/api/guests', (req, res) => {
  const q = norm(req.query.q).toLowerCase();
  const l = db.guests
    .filter((g) => !q || g.nama.toLowerCase().includes(q))
    .slice(0, 30)
    .map((g) => ({ id: g.id, nama: g.nama, hadir: g.hadir }));
  res.json({ senaraiAda: db.guests.length > 0, list: l });
});
app.post('/api/hadir', (req, res) => {
  const { guestId, nama, device } = req.body || {};
  if (!device) return res.status(400).json({ ok: false, msg: 'Peranti tidak sah' });
  const existing = db.guests.find((g) => g.device === device);
  if (existing) return res.json({ ok: true, guest: { id: existing.id, nama: existing.nama }, ulang: true });
  let g = guestId ? guestById(guestId) : null;
  if (!g && nama) {
    const n = norm(nama);
    if (n.length < 3) return res.status(400).json({ ok: false, msg: 'Nama terlalu pendek' });
    g = db.guests.find((x) => x.nama.toLowerCase() === n.toLowerCase());
    if (!g) {
      g = { id: uid(), nama: n.toUpperCase(), jantina: '', hadir: false, masa: 0, device: null };
      db.guests.push(g);
    }
  }
  if (!g) return res.status(404).json({ ok: false, msg: 'Nama tidak ditemui' });
  if (g.device && g.device !== device) return res.status(409).json({ ok: false, msg: 'Nama ini sudah didaftarkan di peranti lain. Hubungi urusetia.' });
  g.hadir = true; g.masa = g.masa || Date.now(); g.device = device;
  broadcast();
  res.json({ ok: true, guest: { id: g.id, nama: g.nama } });
});
app.get('/api/me', (req, res) => {
  const g = db.guests.find((x) => x.device === req.query.device && x.hadir);
  if (!g) return res.json({ ok: false });
  const voted = db.votes.filter((v) => v.voter === g.id).map((v) => v.kat);
  res.json({ ok: true, guest: { id: g.id, nama: g.nama }, voted });
});

// ---- Undian ----
app.get('/api/calon/:kat', (req, res) => {
  const k = CONFIG.kategori.find((x) => x.id === req.params.kat);
  if (!k) return res.status(404).end();
  const l = db.guests
    .filter((g) => g.hadir && (!k.jantina || !g.jantina || g.jantina === k.jantina))
    .map((g) => ({ id: g.id, nama: g.nama }))
    .sort((a, b) => a.nama.localeCompare(b.nama));
  res.json(l);
});
app.post('/api/undi', (req, res) => {
  const { device, kat, calon } = req.body || {};
  const me = db.guests.find((x) => x.device === device && x.hadir);
  const k = CONFIG.kategori.find((x) => x.id === kat);
  if (!me) return res.status(403).json({ ok: false, msg: 'Sila daftar kehadiran dahulu' });
  if (!k || !db.state.open[kat]) return res.status(403).json({ ok: false, msg: 'Undian kategori ini belum dibuka atau sudah ditutup' });
  if (db.votes.some((v) => v.kat === kat && v.voter === me.id)) return res.status(409).json({ ok: false, msg: 'Anda sudah mengundi kategori ini' });
  const c = guestById(calon);
  if (!c || !c.hadir) return res.status(400).json({ ok: false, msg: 'Calon tidak sah' });
  if (c.id === me.id) return res.status(400).json({ ok: false, msg: 'Tidak boleh mengundi diri sendiri' });
  db.votes.push({ kat, voter: me.id, calon: c.id, masa: Date.now() });
  broadcast();
  res.json({ ok: true });
});

// ---- Admin ----
const admin = express.Router();
admin.use((req, res, next) => {
  if (req.get('x-pin') !== CONFIG.adminPin) return res.status(401).json({ ok: false, msg: 'PIN salah' });
  next();
});
admin.get('/ping', (req, res) => res.json({ ok: true }));
admin.get('/data', (req, res) =>
  res.json({
    guests: db.guests.map(({ id, nama, jantina, hadir }) => ({ id, nama, jantina, hadir })),
    kategori: CONFIG.kategori.map((k) => ({ ...k, hasil: tally(k.id), open: !!db.state.open[k.id], show: !!db.state.show[k.id] })),
    prizes: db.prizes,
    baseUrl: baseUrl(),
  })
);
admin.post('/scene', (req, res) => {
  db.state.scene = String(req.body.scene);
  broadcast();
  res.json({ ok: true });
});
admin.post('/baseurl', (req, res) => {
  db.state.baseUrl = norm(req.body.url);
  broadcast();
  res.json({ ok: true, baseUrl: baseUrl() });
});
admin.post('/guests', (req, res) => {
  // satu baris: nama[,L|P]. Gabung dengan senarai sedia ada (tidak padam yang sudah hadir)
  const lines = String(req.body.text || '').split(/\r?\n/).map(norm).filter(Boolean);
  let add = 0;
  for (const line of lines) {
    const [n, j] = line.split(/[,;\t]/).map(norm);
    if (!n || /^nama$/i.test(n)) continue;
    const ex = db.guests.find((g) => g.nama.toLowerCase() === n.toLowerCase());
    const jj = /^[lL]/.test(j || '') ? 'L' : /^[pP]/.test(j || '') ? 'P' : '';
    if (ex) { if (jj) ex.jantina = jj; continue; }
    db.guests.push({ id: uid(), nama: n.toUpperCase(), jantina: jj, hadir: false, masa: 0, device: null });
    add++;
  }
  broadcast();
  res.json({ ok: true, ditambah: add, jumlah: db.guests.length });
});
admin.post('/hadir', (req, res) => {
  const g = guestById(req.body.id);
  if (!g) return res.status(404).json({ ok: false });
  g.hadir = !!req.body.hadir;
  if (g.hadir) g.masa = g.masa || Date.now(); else { g.masa = 0; g.device = null; }
  broadcast();
  res.json({ ok: true });
});
admin.post('/undi', (req, res) => {
  const { kat, open, show } = req.body;
  if (typeof open === 'boolean') db.state.open[kat] = open;
  if (typeof show === 'boolean') db.state.show[kat] = show;
  broadcast();
  res.json({ ok: true });
});
admin.post('/prizes', (req, res) => {
  const lines = String(req.body.text || '').split(/\r?\n/).map(norm).filter(Boolean);
  if (!lines.length) return res.status(400).json({ ok: false, msg: 'Senarai kosong' });
  db.prizes = lines.map((nama, i) => {
    const old = db.prizes[i];
    return { no: i + 1, nama, pemenang: old?.pemenang || null, skip: old?.skip || [] };
  });
  broadcast();
  res.json({ ok: true, jumlah: db.prizes.length });
});
admin.post('/draw', (req, res) => {
  const prize = req.body.no ? db.prizes.find((p) => p.no === +req.body.no) : db.prizes.find((p) => !p.pemenang);
  if (!prize) return res.status(400).json({ ok: false, msg: 'Semua hadiah sudah dicabut' });
  if (prize.pemenang) return res.status(400).json({ ok: false, msg: 'Hadiah ini sudah ada pemenang' });
  const pool = eligible(prize);
  if (!pool.length) return res.status(400).json({ ok: false, msg: 'Tiada tetamu layak (perlu hadir dan belum menang)' });
  const w = pool[crypto.randomInt(pool.length)];
  prize.pemenang = w.id;
  db.state.scene = 'cabutan';
  db.state.draw = { id: uid(), no: prize.no, hadiah: prize.nama, pemenang: w.nama, nama: pool.map((g) => g.nama), ts: Date.now() };
  broadcast();
  res.json({ ok: true, draw: { no: prize.no, pemenang: w.nama } });
});
admin.post('/draw/redo', (req, res) => {
  // pemenang tiada di tempat: batalkan dan keluarkan dari pusingan hadiah ini
  const prize = db.prizes.find((p) => p.no === +req.body.no);
  if (!prize || !prize.pemenang) return res.status(400).json({ ok: false });
  prize.skip.push(prize.pemenang);
  prize.pemenang = null;
  db.state.draw = null;
  broadcast();
  res.json({ ok: true });
});
admin.post('/montaj', (req, res) => {
  db.state.scene = 'montaj';
  const cmd = String(req.body.cmd);
  db.state.montaj = { cmd, ts: Date.now(), audio: cmd === 'play' ? req.body.audio || null : db.state.montaj.audio || null };
  broadcast();
  res.json({ ok: true });
});
admin.post('/demo', (req, res) => {
  const nama = ['Ahmad Faris','Nurul Aina','Muhammad Haziq','Siti Aisyah','Mohd Hafiz','Farah Nabilah','Amirul Hakim','Nor Azlina','Zulkifli Hassan','Aina Sofea','Khairul Anuar','Nadia Insyirah','Syafiq Rahman','Liyana Zainal','Irfan Danial','Hidayah Roslan','Faizal Ismail','Balqis Ahmad','Shahrul Nizam','Izzati Mansor','Razif Aziz','Husna Kamal','Azman Yusof','Sarah Amani','Hairul Azwan','Atiqah Zulkifli','Danial Hakimi','Fatin Najwa','Rosli Hamid','Maisarah Omar','Zaki Muaz','Adila Hanis','Naim Fikri','Syazwani Ali','Taufik Ramli','Alia Batrisyia','Ikmal Hisyam','Dayana Farhana','Hakim Zamri','Wani Sakinah'];
  const g = Array.from({ length: 80 }, (_, i) => `${nama[i % nama.length]}${i >= nama.length ? ' ' + String.fromCharCode(65 + Math.floor(i / nama.length)) : ''}, ${i % 2 ? 'P' : 'L'}`);
  db.guests = []; db.votes = []; db.state.draw = null;
  db.prizes.forEach((p) => { p.pemenang = null; p.skip = []; });
  g.forEach((line) => { const [n, j] = line.split(', '); db.guests.push({ id: uid(), nama: n.toUpperCase(), jantina: j, hadir: false, masa: 0, device: null }); });
  // 55 hadir dengan masa berselang
  const t0 = Date.now() - 55 * 60000;
  db.guests.slice(0, req.body.hadir ?? 55).forEach((x, i) => { x.hadir = true; x.masa = t0 + i * 60000; x.device = 'demo' + i; });
  broadcast();
  res.json({ ok: true });
});
admin.post('/reset', (req, res) => {
  const w = req.body.what;
  if (w === 'undi') { db.votes = []; }
  if (w === 'cabutan') { db.prizes.forEach((p) => { p.pemenang = null; p.skip = []; }); db.state.draw = null; }
  if (w === 'semua') { db.guests = []; db.votes = []; db.state.draw = null; db.state.open = {}; db.state.show = {}; db.prizes.forEach((p) => { p.pemenang = null; p.skip = []; }); }
  broadcast();
  res.json({ ok: true });
});
app.use('/api/admin', admin);

// Laluan cantik
const page = (f) => (req, res) => res.sendFile(path.join(__dirname, 'public', f));
app.get('/hadir', page('m/hadir.html'));
app.get('/undi', page('m/undi.html'));
app.get('/admin', page('admin.html'));
app.get('/screen', page('screen.html'));
app.get('/', (req, res) => res.redirect('/screen'));

app.listen(CONFIG.port, '0.0.0.0', () => {
  const b = baseUrl();
  console.log(`\n  DINNER KELSIP - Checkered & Classy\n  Skrin projektor : ${b}/screen\n  Panel admin     : ${b}/admin   (PIN: ${CONFIG.adminPin})\n  QR kehadiran    : ${b}/hadir\n`);
});
