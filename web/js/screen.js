// Skala pentas 1920x1080 mengikut tetingkap
const stage = $('#stage');
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `scale(${s})`;
  stage.style.marginLeft = `${-960 * s}px`; stage.style.marginTop = `${-540 * s}px`;
  stage.style.left = '50%'; stage.style.top = '50%';
}
addEventListener('resize', fit); fit();

$('#gate').addEventListener('click', () => {
  $('#gate').classList.add('hide');
  (document.documentElement.requestFullscreen || (() => {})).call(document.documentElement).catch(() => {});
  window.audioUnlocked = true;
});
addEventListener('keydown', (e) => { if (e.key === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); });

let S = null, prevScene = null, lastArrival = null, tickTimer = null;
const SCENES = ['backdrop', 'hadir', 'undi', 'voice', 'cabutan', 'tydp', 'penaung'];

// Paparan sebenar: pilihan setempat (ikon) mengatasi paparan admin sehingga admin menukar paparan atau ikon ditekan semula
let localScene = null, remoteScene = null;
function showScene(name) {
  if (name === prevScene) return;
  SCENES.forEach((n) => $('#s-' + n).classList.toggle('on', n === name));
  bgState.targetDim = name === 'backdrop' ? 0 : 0.5;
  prevScene = name;
}
function syncIcons() { document.querySelectorAll('.sc-ico').forEach((a) => a.classList.toggle('act', a.dataset.sc === localScene)); }
document.querySelectorAll('.sc-ico').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  localScene = localScene === a.dataset.sc ? null : a.dataset.sc;
  showScene(localScene || (S && S.scene) || 'backdrop'); syncIcons();
}));
document.querySelectorAll('.uc-back').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation();
  localScene = null;
  showScene((S && S.scene && S.scene !== 'tydp' && S.scene !== 'penaung' && S.scene) || 'backdrop'); syncIcons();
}));
subscribe((s) => {
  if (s.scene === 'montaj') s = { ...s, scene: 'backdrop' }; // montaj dimatikan
  const first = !S; S = s;
  if (s.scene !== remoteScene) { remoteScene = s.scene; localScene = null; syncIcons(); }
  showScene(localScene || s.scene);
  renderHadir(s, first);
  updateTicker();
  renderUndi(s);
  renderVoice(s);
  if (window.onDrawState) onDrawState(s, first);
});

// ---------- Backdrop: tetamu terkini ----------
function updateTicker() {
  if (!S || tickTimer) return;
  $('#ticker').innerHTML = `<span>Selamat Datang ke Malam Checkered &amp; Classy</span>`;
}

// ---------- Kehadiran ----------
function renderHadir(s, first) {
  const h = s.hadir;
  const urlH = s.baseUrl + 'hadir.html';
  if ($('#urlHadir').textContent !== urlH) { $('#urlHadir').textContent = urlH; $('#qrHadir').src = qrDataUrl(urlH); }
  const el = $('#hCount');
  if (+el.textContent !== h.hadir) { el.textContent = h.hadir; el.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 400 }); }
  $('#hOf').textContent = `daripada ${h.jumlah || '?'} tetamu` + (h.jumlah ? ` (${Math.round((h.hadir / h.jumlah) * 100)}%)` : '');
  $('#hBar').style.width = (h.jumlah ? Math.min(100, (h.hadir / h.jumlah) * 100) : 0) + '%';
  const key = h.terkini.map((x) => x.nama + x.masa).join('|');
  if ($('#hList').dataset.k !== key) {
    $('#hList').dataset.k = key;
    const fmt = (m) => new Date(m).toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' });
    $('#hList').innerHTML = h.terkini.slice(0, 9).map((x) => `<div class="row"><div class="dot"></div><span class="n">${esc(x.nama)}</span><small>${fmt(x.masa)}</small></div>`).join('') || '<p style="opacity:.6;font-size:24px">Menunggu tetamu pertama...</p>';
  }
  // ticker tetamu baharu
  const top = h.terkini[0];
  if (top && !first && lastArrival && lastArrival !== top.nama + top.masa) {
    $('#ticker').innerHTML = `<span class="new">Selamat datang, <b style="color:var(--yellow)">${esc(top.nama)}</b></span>`;
    clearTimeout(tickTimer); tickTimer = setTimeout(() => (tickTimer = null), 6000);
  }
  lastArrival = top ? top.nama + top.masa : null;
  drawChart(h);
}
function drawChart(h) {
  const svg = $('#hChart'), pts = h.siri;
  if (!pts.length) { svg.innerHTML = ''; return; }
  const t0 = pts[0].t, t1 = Math.max(Date.now(), pts[pts.length - 1].t), max = Math.max(h.jumlah, h.hadir, 1);
  const X = (t) => 10 + ((t - t0) / Math.max(t1 - t0, 60000)) * 460, Y = (n) => 235 - (n / max) * 215;
  let d = `M${X(t0)},${Y(0)}`; let prev = 0;
  pts.forEach((p) => { d += ` L${X(p.t)},${Y(prev)} L${X(p.t)},${Y(p.n)}`; prev = p.n; });
  d += ` L${X(t1)},${Y(prev)}`;
  svg.innerHTML = `<defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff2e93" stop-opacity=".6"/><stop offset="1" stop-color="#ff2e93" stop-opacity="0"/></linearGradient></defs>
    <line x1="10" y1="235" x2="470" y2="235" stroke="#fff" stroke-opacity=".3"/>
    <path d="${d} L${X(t1)},235 L${X(t0)},235Z" fill="url(#ga)"/><path d="${d}" fill="none" stroke="#ffc21a" stroke-width="4" stroke-linejoin="round"/>`;
}

// ---------- Undian ----------
function renderUndi(s) {
  const urlU = s.baseUrl + 'undi.html';
  if ($('#urlUndi').textContent !== urlU) { $('#urlUndi').textContent = urlU; $('#qrUndi').src = qrDataUrl(urlU); }
  const html = s.undi.map((k, i) => {
    let st, body;
    if (k.show && k.hasil) {
      st = '<span class="st off">KEPUTUSAN</span>';
      const mx = Math.max(1, k.hasil[0]?.n || 1);
      body = k.hasil.length
        ? `<div class="crown">👑</div>` + k.hasil.slice(0, 5).map((r, j) => `<div class="rbar ${j === 0 ? 'first' : ''}"><div class="rn"><span>${esc(r.nama)}</span><span>${r.n}</span></div><div class="rt"><i style="width:${(r.n / mx) * 100}%"></i></div></div>`).join('')
        : '<div class="hid">Tiada undi.</div>';
    } else {
      st = k.open ? '<span class="st pulse">UNDIAN DIBUKA</span>' : '<span class="st off">BELUM DIBUKA / DITUTUP</span>';
      body = `<div class="tot y" style="text-shadow:5px 6px 0 var(--ink)">${k.total}</div><div class="tl">UNDI DITERIMA</div><div class="hid">${k.open ? 'Keputusan akan diumumkan.' : 'Menunggu arahan emcee.'}</div>`;
    }
    return `<div class="glass cat ${i === 0 ? 'pk' : ''}" style="left:${i * 415}px">${`<h3>${esc(k.nama)}</h3>`}${st}${body}</div>`;
  }).join('');
  const box = $('#cats');
  if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
}

if (location.search.includes('nogate')) $('#gate').classList.add('hide');
if (location.search.includes('static')) {
  document.head.insertAdjacentHTML('beforeend', '<style>.scene,.tile,.slide,#mCard,#mLower{transition:none!important}*{animation-duration:0s!important}</style>');
  setInterval(() => { bgState.dim = bgState.targetDim; }, 100);
}
