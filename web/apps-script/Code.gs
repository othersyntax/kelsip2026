// Dinner KELSIP: API Google Sheets (Google Apps Script)
// Tampal dalam Extensions > Apps Script pada Google Sheet anda. Lihat PANDUAN.md.
// PIN admin disimpan dalam Project Settings > Script properties > ADMIN_PIN (bukan dalam kod).

const SCHEMA = {
  guests: ['id', 'nama', 'jantina', 'hadir', 'masa', 'device'],
  votes: ['key', 'kat', 'voter', 'calon', 'masa', 'calonNama'],
  prizes: ['key', 'no', 'nama', 'pemenang', 'skip'],
  state: ['key', 'json'],
};
const TEXT_COLS = { guests: [1, 2, 3, 6], votes: [1, 2, 3, 4, 6], prizes: [1, 3, 4, 5], state: [1, 2] };
const TERPALING = ['tegas', 'sporting', 'happy', 'multitasking', 'mendonia']; // Anugerah Terpaling (undian tanpa daftar)
const BESTDRESS = { bdking: ['k1', 'k2', 'k3'], bdqueen: ['q1', 'q2', 'q3'] }; // Best Dress King & Queen (undian tanpa daftar; calon tetap)
const CACHE_KEY = 'tree', CACHE_TTL = 15;

function doGet(e) {
  const a = e && e.parameter && e.parameter.action;
  if (a === 'get') return out_({ ok: true, tree: cachedTree_(), now: Date.now() });
  return out_({ ok: false, msg: 'Dinner KELSIP API' });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, msg: 'Permintaan tidak sah' }); }
  const lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (x) { return out_({ ok: false, msg: 'Pelayan sibuk, cuba lagi' }); }
  try {
    const tree = readSheets_();
    const before = toRows_(tree);
    let res;
    if (b.action === 'checkin') res = checkin_(tree, b);
    else if (b.action === 'vote') res = vote_(tree, b);
    else if (b.action === 'admin') res = admin_(tree, b);
    else res = { ok: false, msg: 'Tidak dikenali' };
    if (res.ok) writeSheets_(tree, before);
    res.tree = tree; res.now = Date.now();
    if (res.ok) cachePut_(tree);
    return out_(res);
  } catch (err) {
    return out_({ ok: false, msg: 'Ralat pelayan: ' + err.message });
  } finally { lock.releaseLock(); }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- Tindakan ----------
const norm_ = (s) => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
const newId_ = () => 'g' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);

function checkin_(t, b) {
  const device = norm_(b.device);
  if (!device) return { ok: false, msg: 'Peranti tidak sah' };
  const gs = t.guests;
  for (const id in gs) if (gs[id].device === device) return { ok: true, ulang: true, guest: { id, nama: gs[id].nama } };
  let id = b.guestId && gs[b.guestId] ? b.guestId : null;
  if (!id && b.nama) {
    const n = norm_(b.nama);
    if (n.length < 3 || n.length > 80) return { ok: false, msg: 'Nama terlalu pendek' };
    for (const k in gs) if (gs[k].nama.toLowerCase() === n.toLowerCase()) { id = k; break; }
    if (!id) {
      id = newId_();
      gs[id] = { nama: n.toUpperCase(), jantina: '', hadir: true, masa: Date.now(), device };
      return { ok: true, guest: { id, nama: gs[id].nama } };
    }
  }
  if (!id) return { ok: false, msg: 'Nama tidak ditemui' };
  const g = gs[id];
  if (g.device && g.device !== device) return { ok: false, msg: 'Nama ini sudah didaftarkan di peranti lain. Hubungi urusetia.' };
  g.hadir = true; g.masa = g.masa || Date.now(); g.device = device;
  return { ok: true, guest: { id, nama: g.nama } };
}

function vote_(t, b) {
  const device = norm_(b.device), kat = norm_(b.kat);
  if (kat === 'voice') return voteVoice_(t, b, device); // tidak perlu daftar kehadiran
  if (BESTDRESS[kat]) return voteBestDress_(t, b, device, kat);
  if (TERPALING.indexOf(kat) >= 0) return voteTerpaling_(t, b, device, kat);
  let meId = null;
  for (const id in t.guests) if (t.guests[id].device === device && t.guests[id].hadir) meId = id;
  if (!meId) return { ok: false, msg: 'Sila daftar kehadiran dahulu' };
  if (!/^[\w-]+$/.test(kat) || !(t.state.open && t.state.open[kat] === true)) return { ok: false, msg: 'Undian kategori ini belum dibuka atau sudah ditutup' };
  const c = t.guests[b.calon];
  if (!c || !c.hadir) return { ok: false, msg: 'Calon tidak sah' };
  if (b.calon === meId) return { ok: false, msg: 'Tidak boleh mengundi diri sendiri' };
  const key = kat + '_' + meId;
  if (t.votes[key]) return { ok: false, msg: 'Anda sudah mengundi kategori ini' };
  t.votes[key] = { kat, voter: meId, calon: b.calon, masa: Date.now() };
  return { ok: true };
}

// Anugerah Terpaling: tanpa pendaftaran. Satu undi bagi setiap kategori bagi setiap peranti; calon dipilih daripada senarai tetamu.
function voteTerpaling_(t, b, device, kat) {
  if (!/^[\w-]{8,80}$/.test(device)) return { ok: false, msg: 'Peranti tidak sah' };
  if (t.state.open && t.state.open[kat] === false) return { ok: false, msg: 'Undian sudah ditutup' }; // lalai: terbuka
  if (!t.guests[b.calon]) return { ok: false, msg: 'Nama tidak sah' };
  const key = kat + '_' + device;
  if (t.votes[key]) return { ok: false, msg: 'Anda sudah mengundi kategori ini' };
  t.votes[key] = { kat, voter: device, calon: String(b.calon), masa: Date.now() };
  return { ok: true };
}
// Best Dress: tanpa pendaftaran. Satu undi bagi setiap kategori bagi setiap peranti; calon daripada senarai tetap.
function voteBestDress_(t, b, device, kat) {
  if (!/^[\w-]{8,80}$/.test(device)) return { ok: false, msg: 'Peranti tidak sah' };
  if (t.state.open && t.state.open[kat] === false) return { ok: false, msg: 'Undian sudah ditutup' }; // lalai: terbuka
  if (BESTDRESS[kat].indexOf(String(b.calon)) < 0) return { ok: false, msg: 'Calon tidak sah' };
  const key = kat + '_' + device;
  if (t.votes[key]) return { ok: false, msg: 'Anda sudah mengundi kategori ini' };
  t.votes[key] = { kat, voter: device, calon: String(b.calon), masa: Date.now() };
  return { ok: true };
}
// Checkered Voice: tanpa pendaftaran. Pengundi dikenali melalui ID peranti; 1-2 peserta berbeza, sekali hantar sahaja.
function voteVoice_(t, b, meId) {
  if (!/^[\w-]{8,80}$/.test(meId)) return { ok: false, msg: 'Peranti tidak sah' };
  if (t.state.open && t.state.open.voice === false) return { ok: false, msg: 'Undian sudah ditutup' }; // lalai: terbuka
  const list = Array.isArray(b.calons) ? b.calons.map(String) : [];
  const uniq = list.filter((c, i) => list.indexOf(c) === i);
  if (uniq.length < 1 || uniq.length > 2 || uniq.length !== list.length) return { ok: false, msg: 'Pilih 1 atau 2 peserta sahaja' };
  const peserta = (t.state.voice && t.state.voice.peserta) || {};
  for (const c of uniq) if (!/^[\w-]+$/.test(c) || !peserta[c]) return { ok: false, msg: 'Peserta tidak sah' };
  for (const k in t.votes) if (t.votes[k].kat === 'voice' && t.votes[k].voter === meId) return { ok: false, msg: 'Anda sudah mengundi Checkered Voice' };
  uniq.forEach((c) => { t.votes['voice_' + meId + '_' + c] = { kat: 'voice', voter: meId, calon: c, masa: Date.now() }; });
  return { ok: true };
}
function admin_(t, b) {
  const pin = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  // Jika ADMIN_PIN kosong atau tiada, admin tidak memerlukan PIN.
  if (pin && String(b.pin) !== pin) return { ok: false, msg: 'PIN salah' };
  const conds = b.conds || [];
  for (const c of conds) {
    const v = getPath_(t, c.path);
    if (c.absent && v != null) return { ok: false, msg: 'Data sudah berubah, cuba lagi' };
  }
  const up = b.updates || {};
  for (const p in up) setPath_(t, p, up[p]);
  return { ok: true };
}

// ---------- Utiliti pokok data ----------
function segs_(p) {
  const s = String(p).split('/');
  s.forEach((x) => { if (!/^[\w-]+$/.test(x)) throw new Error('Laluan tidak sah'); });
  if (!SCHEMA[s[0]]) throw new Error('Laluan tidak sah');
  return s;
}
function getPath_(t, p) { let o = t; for (const k of segs_(p)) { if (o == null) return null; o = o[k]; } return o == null ? null : o; }
function setPath_(t, p, v) {
  const s = segs_(p), chain = [t];
  if (s.length === 1) { t[s[0]] = v == null ? {} : v; return; }
  let o = t;
  for (let i = 0; i < s.length - 1; i++) {
    if (o[s[i]] == null || typeof o[s[i]] !== 'object') { if (v == null) return; o[s[i]] = {}; }
    o = o[s[i]]; chain.push(o);
  }
  const last = s[s.length - 1];
  if (v == null) delete o[last]; else o[last] = v;
  for (let i = s.length - 1; i >= 2; i--) { // buang objek kosong (kecuali peringkat teratas)
    if (Object.keys(chain[i]).length === 0) delete chain[i - 1][s[i - 1]]; else break;
  }
}

// ---------- Helaian Google Sheets ----------
function sheet_(name) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, SCHEMA[name].length).setValues([SCHEMA[name]]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function rows_(name) {
  const sh = sheet_(name), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, SCHEMA[name].length).getValues();
}
function readSheets_() {
  const t = { guests: {}, votes: {}, prizes: {}, state: {} };
  rows_('guests').forEach((r) => {
    if (!r[0]) return;
    const g = { nama: String(r[1]), jantina: String(r[2] || ''), hadir: r[3] === true || String(r[3]).toUpperCase() === 'TRUE', masa: Number(r[4]) || 0 };
    if (r[5]) g.device = String(r[5]);
    t.guests[String(r[0])] = g;
  });
  rows_('votes').forEach((r) => { if (r[0]) t.votes[String(r[0])] = { kat: String(r[1]), voter: String(r[2]), calon: String(r[3]), masa: Number(r[4]) || 0 }; });
  rows_('prizes').forEach((r) => {
    if (!r[0]) return;
    const p = { no: Number(r[1]), nama: String(r[2]) };
    if (r[3]) p.pemenang = String(r[3]);
    if (r[4]) { p.skip = {}; String(r[4]).split(',').forEach((i) => { if (i) p.skip[i] = true; }); }
    t.prizes[String(r[0])] = p;
  });
  rows_('state').forEach((r) => { if (r[0]) { try { t.state[String(r[0])] = JSON.parse(r[1]); } catch (e) {} } });
  return t;
}
function toRows_(t) {
  return {
    guests: Object.keys(t.guests).map((id) => { const g = t.guests[id]; return [id, g.nama, g.jantina || '', !!g.hadir, g.masa || 0, g.device || '']; }),
    votes: Object.keys(t.votes).map((k) => { const v = t.votes[k]; return [k, v.kat, v.voter, v.calon, v.masa || 0, calonNama_(t, v)]; }),
    prizes: Object.keys(t.prizes).map((k) => { const p = t.prizes[k]; return [k, p.no, p.nama, p.pemenang || '', Object.keys(p.skip || {}).join(',')]; }),
    state: Object.keys(t.state).map((k) => [k, JSON.stringify(t.state[k])]),
  };
}
// Nama calon dalam helaian votes supaya undi mudah dikira secara manual
function calonNama_(t, v) {
  if (v.kat === 'voice') return (t.state.voice && t.state.voice.peserta && t.state.voice.peserta[v.calon]) || '';
  if (BESTDRESS[v.kat]) return v.calon;
  return t.guests[v.calon] ? t.guests[v.calon].nama : '';
}
function writeSheets_(t, before) {
  const after = toRows_(t);
  Object.keys(SCHEMA).forEach((name) => {
    if (JSON.stringify(after[name]) === JSON.stringify(before[name])) return;
    const sh = sheet_(name), w = SCHEMA[name].length, old = sh.getLastRow();
    sh.getRange(1, 1, 1, w).setValues([SCHEMA[name]]).setFontWeight('bold');
    if (old > 1) sh.getRange(2, 1, old - 1, w).clearContent();
    const r = after[name];
    if (!r.length) return;
    TEXT_COLS[name].forEach((c) => sh.getRange(2, c, r.length, 1).setNumberFormat('@')); // elak formula/nombor automatik
    sh.getRange(2, 1, r.length, w).setValues(r);
  });
}

// ---------- Cache bacaan (kurangkan beban helaian) ----------
function cachedTree_() {
  const c = CacheService.getScriptCache(), s = c.get(CACHE_KEY);
  if (s) return JSON.parse(s);
  const t = readSheets_(); cachePut_(t); return t;
}
function cachePut_(t) {
  const s = JSON.stringify(t), c = CacheService.getScriptCache();
  if (s.length < 95000) c.put(CACHE_KEY, s, CACHE_TTL); else c.remove(CACHE_KEY);
}
