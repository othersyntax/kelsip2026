// Logik halaman berjalan di pelayar. Data disimpan dalam Google Sheets melalui Google Apps Script (lihat apps-script/Code.gs).
// Memberikan api(path, body, pin), subscribe(fn) dan nowSrv() kepada halaman sedia ada.
(function () {
  const CFG = window.EVENT_CFG, URL_ = window.SHEETS_URL;
  const KAT = CFG.kategori;
  const BD = CFG.bestdress || [];
  const configured = URL_ && !/ISI_/.test(URL_);
  if (!configured) {
    document.addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#06113a;color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font:600 18px sans-serif';
      d.innerHTML = 'Google Sheets belum ditetapkan.<br>Isi <code>config.js</code> (lihat PANDUAN.md).';
      document.body.appendChild(d);
    });
  }
  let offset = 0, gen = 0, lastSig = '';
  window.nowSrv = () => Date.now() + offset;
  // ---------- Cermin data ----------
  let db = { guests: [], votes: [], prizes: [], state: { scene: 'backdrop', open: {}, show: {}, draw: null, voice: { peserta: {}, reveal: false } }, rawPrizes: false };
  let ready = false; const waiters = []; const subs = new Set();
  const whenReady = () => (ready ? Promise.resolve() : new Promise((res) => waiters.push(res)));
  const pk = (no) => 'p' + String(no).padStart(3, '0');
  function ingest(raw, now) {
    if (now) offset = now - Date.now();
    const sig = JSON.stringify(raw);
    if (ready && sig === lastSig) return;
    lastSig = sig;
    db.guests = Object.entries(raw.guests || {}).map(([id, g]) => ({ id, nama: g.nama, jantina: g.jantina || '', hadir: !!g.hadir, masa: g.masa || 0, device: g.device || null }));
    db.votes = Object.values(raw.votes || {});
    const pr = Object.values(raw.prizes || {}).filter((p) => p && p.no).sort((a, b) => a.no - b.no).map((p) => ({ no: p.no, nama: p.nama, pemenang: p.pemenang || null, skip: Object.keys(p.skip || {}) }));
    db.rawPrizes = pr.length > 0;
    db.prizes = pr.length ? pr : Array.from({ length: CFG.bilanganHadiah }, (_, i) => ({ no: i + 1, nama: `Hadiah ${i + 1}`, pemenang: null, skip: [] }));
    const st = raw.state || {};
    db.state = { scene: st.scene || 'backdrop', open: st.open || {}, show: st.show || {}, draw: st.draw ? { ...st.draw, nama: Object.values(st.draw.nama || {}) } : null, voice: { peserta: (st.voice && st.voice.peserta) || {}, reveal: !!(st.voice && st.voice.reveal) }, baseUrl: st.baseUrl || '' };
    if (!ready) { ready = true; waiters.splice(0).forEach((f) => f()); }
    const s = publicState(); subs.forEach((f) => f(s));
  }
  // ---------- Sambungan ke Apps Script ----------
  async function post(payload) {
    gen++;
    const r = await fetch(URL_, { method: 'POST', body: JSON.stringify(payload) }); // text/plain: tiada preflight CORS
    const j = await r.json();
    gen++;
    if (j.tree) ingest(j.tree, j.now);
    return j;
  }
  async function pull() {
    const g = gen;
    const r = await fetch(URL_ + '?action=get&_=' + Date.now());
    const j = await r.json();
    if (j.ok && g === gen) ingest(j.tree, j.now); // abaikan jika ada penulisan semasa permintaan
  }
  // Skrin dan admin: kerap. Telefon tetamu: perlahan (kuota Apps Script).
  const LOBI = /lobi\.html$|\/lobi\/?$/.test(location.pathname);
  const POLL = LOBI ? 1200 : /(^|\/)(screen|admin|voice|terpaling|bestdress)(\.html)?\/?$/.test(location.pathname) ? 2500 : 10000;
  if (configured) {
    const loop = async () => {
      const t0 = Date.now();
      if (!document.hidden && !window.STOP_POLL) { try { await pull(); } catch (e) { console.warn('poll', e); } }
      // jarak dikira dari permulaan permintaan, supaya permintaan lambat tidak menambah tunggu
      setTimeout(loop, Math.max(200, POLL - (Date.now() - t0)) + Math.random() * 200);
    };
    loop();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull().catch(() => {}); });
  }
  // ---------- Utiliti ----------
  const uid = () => { const a = new Uint8Array(6); crypto.getRandomValues(a); return 'g' + Array.from(a, (x) => x.toString(16).padStart(2, '0')).join(''); };
  let PIN = '';
  const adm = async (updates, conds) => {
    const j = await post({ action: 'admin', pin: PIN, updates, conds });
    if (!j.ok) { const e = new Error(j.msg || 'Gagal'); e.user = true; throw e; }
    return j;
  };
  const normS = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const byId = (id) => db.guests.find((g) => g.id === id);
  const rnd = (n) => { const a = new Uint32Array(1); const lim = 4294967296 - (4294967296 % n); let x; do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim); return x % n; };
  const autoBase = () => location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const baseUrl = () => { const b = db.state.baseUrl || autoBase(); return b.endsWith('/') ? b : b + '/'; };
  function tally(kat) {
    const c = {};
    db.votes.filter((v) => v.kat === kat).forEach((v) => (c[v.calon] = (c[v.calon] || 0) + 1));
    return Object.entries(c).map(([id, n]) => ({ nama: byId(id)?.nama || '?', n })).sort((a, b) => b.n - a.n);
  }
  // Checkered Voice: peserta disusun mengikut nombor (v1, v2, ...); undi 1-2 peserta bagi setiap tetamu
  const vList = () => Object.entries(db.state.voice.peserta).sort((a, b) => parseInt(a[0].slice(1), 10) - parseInt(b[0].slice(1), 10)).map(([id, nama]) => ({ id, nama }));
  function voiceRank() {
    const c = {};
    db.votes.filter((v) => v.kat === 'voice').forEach((v) => (c[v.calon] = (c[v.calon] || 0) + 1));
    return vList().map((p, i) => ({ ...p, n: c[p.id] || 0, i })).sort((a, b) => b.n - a.n || a.i - b.i);
  }
  function eligible(prize) {
    const won = new Set(db.prizes.map((p) => p.pemenang).filter(Boolean));
    return db.guests.filter((g) => g.hadir && !won.has(g.id) && !(prize && prize.skip.includes(g.id)));
  }
  function publicState() {
    const hadir = db.guests.filter((g) => g.hadir).sort((a, b) => a.masa - b.masa);
    const lay = eligible();
    return {
      scene: db.state.scene, baseUrl: baseUrl(), tarikhAcara: CFG.tarikhAcara,
      hadir: { jumlah: db.guests.length, hadir: hadir.length, semua: hadir.map((g) => ({ nama: g.nama, masa: g.masa })), terkini: hadir.slice(-12).reverse().map((g) => ({ nama: g.nama, masa: g.masa })), siri: hadir.map((g, i) => ({ t: g.masa, n: i + 1 })) },
      undi: KAT.map((k) => {
        const o = { id: k.id, nama: k.nama, open: !!db.state.open[k.id], total: db.votes.filter((v) => v.kat === k.id).length, show: !!db.state.show[k.id] };
        if (o.show) o.hasil = tally(k.id);
        return o;
      }),
      terpaling: (CFG.terpaling || []).map((k) => ({ id: k.id, nama: k.nama, open: db.state.open[k.id] !== false })),
      bestdress: BD.map((k) => ({ id: k.id, nama: k.nama, open: db.state.open[k.id] !== false, calon: k.calon })),
      voice: (() => {
        const vs = db.votes.filter((v) => v.kat === 'voice'), rv = db.state.voice.reveal;
        // Nama sebenar hanya dimasukkan dalam data skrin selepas admin tekan butang dedah
        const top = voiceRank().filter((r) => r.n > 0).slice(0, 3).map((r, i) => ({ label: 'Peserta ' + (i + 1), n: r.n, nama: rv ? r.nama : null }));
        return { open: db.state.open.voice !== false, reveal: rv, pengundi: new Set(vs.map((v) => v.voter)).size, undi: vs.length, peserta: vList().length, top };
      })(),
      cabutan: { prizes: db.prizes.map((p) => ({ no: p.no, nama: p.nama, pemenang: p.pemenang ? byId(p.pemenang)?.nama : null })), layak: lay.length, layakNama: lay.map((g) => g.nama), draw: db.state.draw },
    };
  }
  window.subscribe = (fn) => { subs.add(fn); whenReady().then(() => fn(publicState())); };

  // ---------- Tetamu ----------
  const H = {};
  H.guests = (q) => {
    q = normS(q).toLowerCase();
    return { senaraiAda: db.guests.length > 0, list: db.guests.filter((g) => !q || g.nama.toLowerCase().includes(q)).sort((a, b) => a.nama.localeCompare(b.nama)).slice(0, 30).map((g) => ({ id: g.id, nama: g.nama, hadir: g.hadir })) };
  };
  H.hadir = async ({ guestId, nama, device }) => {
    if (!device) return { ok: false, msg: 'Peranti tidak sah' };
    return await post({ action: 'checkin', guestId, nama, device });
  };
  H.me = (device) => {
    const g = db.guests.find((x) => x.device === device && x.hadir);
    if (!g) return { ok: false };
    return { ok: true, guest: { id: g.id, nama: g.nama }, voted: db.votes.filter((v) => v.voter === g.id).map((v) => v.kat) };
  };
  H.calon = (kat) => {
    const k = KAT.find((x) => x.id === kat);
    if (!k) return [];
    return db.guests.filter((g) => g.hadir && (!k.jantina || !g.jantina || g.jantina === k.jantina)).map((g) => ({ id: g.id, nama: g.nama })).sort((a, b) => a.nama.localeCompare(b.nama));
  };
  H.voicePeserta = () => vList().map((p) => ({ id: p.id, nama: p.nama })).sort((a, b) => a.nama.localeCompare(b.nama));
  const TP = () => (CFG.terpaling || []).map((k) => k.id);
  H.terpalingCalon = () => db.guests.map((g) => ({ id: g.id, nama: g.nama })).sort((a, b) => a.nama.localeCompare(b.nama));
  H.terpalingStatus = (device) => ({ voted: db.votes.filter((v) => TP().includes(v.kat) && v.voter === device).map((v) => v.kat) });
  H.terpalingUndi = async ({ device, kat, calon }) => post({ action: 'vote', device, kat, calon });
  H.bestdressStatus = (device) => ({ voted: db.votes.filter((v) => BD.some((k) => k.id === v.kat) && v.voter === device).map((v) => v.kat) });
  H.bestdressUndi = async ({ device, kat, calon }) => post({ action: 'vote', device, kat, calon });
  H.voiceStatus = (device) => ({ voted: db.votes.some((v) => v.kat === 'voice' && v.voter === device) });
  H.voiceUndi = async ({ device, calons }) => post({ action: 'vote', device, kat: 'voice', calons });
  H.undi = async ({ device, kat, calon }) => post({ action: 'vote', device, kat, calon });
  // ---------- Admin ----------
  const A = {};
  const prizeObj = (p) => ({ no: p.no, nama: p.nama, pemenang: p.pemenang || null, skip: p.skip.length ? Object.fromEntries(p.skip.map((i) => [i, true])) : null });
  const ensurePrizes = async () => { if (!db.rawPrizes) await adm({ prizes: Object.fromEntries(db.prizes.map((p) => [pk(p.no), prizeObj(p)])) }); };
  const clearPrizes = () => Object.fromEntries(db.prizes.flatMap((p) => [[`prizes/${pk(p.no)}/pemenang`, null], [`prizes/${pk(p.no)}/skip`, null]]));
  A.ping = async () => { await adm({}); return { ok: true }; };
  A.data = () => ({
    guests: db.guests.map(({ id, nama, jantina, hadir }) => ({ id, nama, jantina, hadir })),
    kategori: KAT.map((k) => ({ ...k, hasil: tally(k.id), open: !!db.state.open[k.id], show: !!db.state.show[k.id] })),
    prizes: db.prizes, baseUrl: baseUrl(),
    terpaling: { open: (CFG.terpaling || []).length > 0 && CFG.terpaling.every((k) => db.state.open[k.id] !== false), jumlah: db.votes.filter((v) => (CFG.terpaling || []).some((k) => k.id === v.kat)).length },
    bestdress: { open: BD.length > 0 && BD.every((k) => db.state.open[k.id] !== false), kategori: BD.map((k) => ({ nama: k.nama, calon: k.calon.map((c) => ({ nama: c.nama, n: db.votes.filter((v) => v.kat === k.id && v.calon === c.id).length })) })) },
    voice: { open: db.state.open.voice !== false, reveal: db.state.voice.reveal, peserta: vList().map((p) => p.nama), pengundi: new Set(db.votes.filter((v) => v.kat === 'voice').map((v) => v.voter)).size, ranking: voiceRank().map((r) => ({ nama: r.nama, n: r.n })) },
  });
  A.scene = async (b) => { await adm({ 'state/scene': String(b.scene) }); return { ok: true }; };
  A.baseurl = async (b) => { await adm({ 'state/baseUrl': normS(b.url) || null }); return { ok: true, baseUrl: baseUrl() }; };
  A.guests = async (b) => {
    const lines = String(b.text || '').split(/\r?\n/).map(normS).filter(Boolean);
    const up = {}; let add = 0; const seen = new Set(db.guests.map((g) => g.nama.toLowerCase()));
    for (const line of lines) {
      const [n, j] = line.split(/[,;\t]/).map(normS);
      if (!n || /^nama$/i.test(n)) continue;
      const jj = /^[lL]/.test(j || '') ? 'L' : /^[pP]/.test(j || '') ? 'P' : '';
      const ex = db.guests.find((g) => g.nama.toLowerCase() === n.toLowerCase());
      if (ex) { if (jj) up[`guests/${ex.id}/jantina`] = jj; continue; }
      if (seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      up[`guests/${uid()}`] = { nama: n.toUpperCase(), jantina: jj, hadir: false, masa: 0 }; add++;
    }
    if (Object.keys(up).length) await adm(up);
    return { ok: true, ditambah: add, jumlah: db.guests.length + add };
  };
  A.hadir = async (b) => {
    const g = byId(b.id); if (!g) return { ok: false };
    await adm(b.hadir ? { [`guests/${g.id}/hadir`]: true, [`guests/${g.id}/masa`]: g.masa || nowSrv() } : { [`guests/${g.id}/hadir`]: false, [`guests/${g.id}/masa`]: 0, [`guests/${g.id}/device`]: null });
    return { ok: true };
  };
  A.undi = async (b) => {
    const up = {};
    if (typeof b.open === 'boolean') up[`state/open/${b.kat}`] = b.open;
    if (typeof b.show === 'boolean') up[`state/show/${b.kat}`] = b.show;
    await adm(up); return { ok: true };
  };
  A.voice = async (b) => {
    const names = String(b.text || '').split(/\r?\n/).map(normS).filter(Boolean);
    if (!names.length) return { ok: false, msg: 'Senarai kosong' };
    if (db.votes.some((v) => v.kat === 'voice')) return { ok: false, msg: 'Undi sudah masuk. Kosongkan undi dahulu sebelum tukar senarai.' };
    await adm({ 'state/voice/peserta': Object.fromEntries(names.map((n, i) => ['v' + (i + 1), n])) });
    return { ok: true, jumlah: names.length };
  };
  A['terpaling/open'] = async (b) => { await adm(Object.fromEntries((CFG.terpaling || []).map((k) => [`state/open/${k.id}`, !!b.open]))); return { ok: true }; };
  A['bestdress/open'] = async (b) => { await adm(Object.fromEntries(BD.map((k) => [`state/open/${k.id}`, !!b.open]))); return { ok: true }; };
  A['voice/open'] = async (b) => { await adm({ 'state/open/voice': !!b.open }); return { ok: true }; };
  A['voice/reveal'] = async (b) => { await adm({ 'state/voice/reveal': !!b.reveal }); return { ok: true }; };
  A.prizes = async (b) => {
    const lines = String(b.text || '').split(/\r?\n/).map(normS).filter(Boolean);
    if (!lines.length) return { ok: false, msg: 'Senarai kosong' };
    const o = {};
    lines.forEach((nama, i) => { const old = db.prizes[i]; o[pk(i + 1)] = prizeObj({ no: i + 1, nama, pemenang: old?.pemenang, skip: old?.skip || [] }); });
    await adm({ prizes: o });
    return { ok: true, jumlah: lines.length };
  };
  let drawing = false;
  A.draw = async (b) => {
    if (drawing) return { ok: false, msg: 'Sedang memproses' };
    drawing = true;
    try {
      const prize = b.no ? db.prizes.find((p) => p.no === +b.no) : db.prizes.find((p) => !p.pemenang);
      if (!prize) return { ok: false, msg: 'Semua hadiah sudah dicabut' };
      if (prize.pemenang) return { ok: false, msg: 'Hadiah ini sudah ada pemenang' };
      const pool = eligible(prize);
      if (!pool.length) return { ok: false, msg: 'Tiada tetamu layak (perlu hadir dan belum menang)' };
      const w = pool[rnd(pool.length)];
      await ensurePrizes();
      await adm({
        [`prizes/${pk(prize.no)}/pemenang`]: w.id,
        'state/scene': 'cabutan',
        'state/draw': { id: uid(), no: prize.no, hadiah: prize.nama, pemenang: w.nama, nama: pool.map((g) => g.nama), ts: nowSrv() },
      }, [{ path: `prizes/${pk(prize.no)}/pemenang`, absent: true }]);
      return { ok: true, draw: { no: prize.no, pemenang: w.nama } };
    } finally { drawing = false; }
  };
  A['draw/redo'] = async (b) => {
    const prize = db.prizes.find((p) => p.no === +b.no);
    if (!prize || !prize.pemenang) return { ok: false };
    await adm({ [`prizes/${pk(prize.no)}/skip/${prize.pemenang}`]: true, [`prizes/${pk(prize.no)}/pemenang`]: null, 'state/draw': null });
    return { ok: true };
  };
  A.demo = async (b) => {
    const nama = ['Ahmad Faris','Nurul Aina','Muhammad Haziq','Siti Aisyah','Mohd Hafiz','Farah Nabilah','Amirul Hakim','Nor Azlina','Zulkifli Hassan','Aina Sofea','Khairul Anuar','Nadia Insyirah','Syafiq Rahman','Liyana Zainal','Irfan Danial','Hidayah Roslan','Faizal Ismail','Balqis Ahmad','Shahrul Nizam','Izzati Mansor','Razif Aziz','Husna Kamal','Azman Yusof','Sarah Amani','Hairul Azwan','Atiqah Zulkifli','Danial Hakimi','Fatin Najwa','Rosli Hamid','Maisarah Omar','Zaki Muaz','Adila Hanis','Naim Fikri','Syazwani Ali','Taufik Ramli','Alia Batrisyia','Ikmal Hisyam','Dayana Farhana','Hakim Zamri','Wani Sakinah'];
    const nHadir = b.hadir ?? 55, t0 = nowSrv() - 55 * 60000, g = {};
    for (let i = 0; i < 80; i++) {
      const n = `${nama[i % nama.length]}${i >= nama.length ? ' ' + String.fromCharCode(65 + Math.floor(i / nama.length)) : ''}`.toUpperCase();
      const h = i < nHadir;
      g[uid()] = { nama: n, jantina: i % 2 ? 'P' : 'L', hadir: h, masa: h ? t0 + i * 60000 : 0, ...(h ? { device: 'demo' + i } : {}) };
    }
    await adm({ guests: g, votes: null, 'state/draw': null, ...clearPrizes() });
    return { ok: true };
  };
  A.reset = async (b) => {
    const w = b.what, up = {};
    if (w === 'undi') { up.votes = null; up['state/voice/reveal'] = false; }
    if (w === 'cabutan') { Object.assign(up, clearPrizes()); up['state/draw'] = null; }
    if (w === 'semua') Object.assign(up, { guests: null, votes: null, 'state/draw': null, 'state/open': null, 'state/show': null, 'state/voice': null }, clearPrizes());
    if (Object.keys(up).length) await adm(up);
    return { ok: true };
  };

  // ---------- api() serasi dengan versi pelayan ----------
  window.api = async function (path, body, pin) {
    if (!configured) return { ok: false, msg: 'Google Sheets belum ditetapkan' };
    try {
      await whenReady();
      const [p, qs] = path.split('?'); const q = new URLSearchParams(qs || '');
      if (p.startsWith('/api/admin/')) {
        PIN = pin || '';
        const fn = A[p.slice(11)]; if (!fn) return { ok: false, msg: 'Tidak dikenali' };
        return await fn(body || {});
      }
      if (p === '/api/guests') return H.guests(q.get('q'));
      if (p === '/api/hadir') return await H.hadir(body || {});
      if (p === '/api/me') return H.me(q.get('device'));
      if (p.startsWith('/api/calon/')) return H.calon(p.slice(11));
      if (p === '/api/terpaling/calon') return H.terpalingCalon();
      if (p === '/api/terpaling/status') return H.terpalingStatus(q.get('device'));
      if (p === '/api/terpaling/undi') return await H.terpalingUndi(body || {});
      if (p === '/api/bestdress/status') return H.bestdressStatus(q.get('device'));
      if (p === '/api/bestdress/undi') return await H.bestdressUndi(body || {});
      if (p === '/api/voice/peserta') return H.voicePeserta();
      if (p === '/api/voice/status') return H.voiceStatus(q.get('device'));
      if (p === '/api/voice/undi') return await H.voiceUndi(body || {});
      if (p === '/api/undi') return await H.undi(body || {});
      return { ok: false, msg: 'Tidak dikenali' };
    } catch (e) {
      console.error(e);
      return { ok: false, msg: e.user ? e.message : 'Ralat sambungan: ' + (e.message || e) };
    }
  };
})();
