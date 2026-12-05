// Montaj Dinner KELSIP: 7 segmen mengikut storyboard, masa diskalakan mengikut panjang lagu
(function () {
  const BASE = 195; // 3:15 mengikut storyboard
  const SEG = [
    { n: 1, t: 'The Grand Opening', s: 'Pembukaan berkesan dan pengumuman tema Dinner', w: 15, f: [] },
    { n: 2, t: 'Our Identity', s: 'Mengenali KELSIP, Bahagian Pembangunan dan warga kelab', w: 20, f: ['sesi-bergambar-raya-pembanguna', 'raya-kelsip'] },
    { n: 3, t: 'Moments That Matter', s: 'Sukan, rekreasi, pertandingan dan program', w: 40, f: ['smash-pembangunan-2026', 'aktiviti-outdoor-kelsip', 'pelbagai-aktiviti-dalaman-pemb', 'hadiah-smash'] },
    { n: 4, t: 'The People Behind It', s: 'Kebersamaan, persahabatan dan suasana kekeluargaan', w: 35, f: ['raya-kelsip', 'agihan-bubur-lambuk-2026', 'agihan-goodies-raya-2026', 'birthday-staff-pembangunan'] },
    { n: 5, t: 'A Tribute To Us', s: 'Penghargaan kepada barisan kepimpinan, AJK dan semua warga kelab', w: 30, f: ['hari-jalinan-kasih-dan-penyera', 'lawatan-unit-utara', 'lawatan-unit-teknikal', 'lawatan-unit-timur-lawatan-pro', 'lawatan-unit-belanjawan-lawata'] },
    { n: 6, t: 'The Celebration', s: 'Suasana dinner, tetamu, persembahan dan kemeriahan malam', w: 40, f: ['raya-kelsip', 'hari-jalinan-kasih-dan-penyera'] },
    { n: 7, t: 'The Final Moment', s: 'Sukan Menyatukan Kita Semua', w: 15, f: [] },
  ];
  const SLIDE = 3.4; // saat setiap gambar (anggaran)
  const aud = $('#aud');
  const QS = new URLSearchParams(location.search), SEEK = +QS.get('t') || 0;
  let photos = null, plan = null, total = BASE, playing = false, paused = false, tStart = 0, tPause = 0, lastTs = 0;
  let curSlide = -1, curSeg = -1, active = 0, curCard = '', audioSrc = null;

  async function prepare() {
    if (!photos) photos = await (await fetch('/api/photos')).json();
    // jumlah masa
    total = BASE;
    if (audioSrc && isFinite(aud.duration) && aud.duration > 60) total = aud.duration;
    const k = total / BASE, used = new Set();
    let t = 0;
    plan = SEG.map((sg) => {
      const dur = sg.w * k, start = t; t += dur;
      const n = sg.f.length ? Math.max(3, Math.round(dur / SLIDE)) : 0;
      const pool = sg.f.map((f) => (photos[f] || []).filter((p) => !used.has(p)));
      // ambil bergilir antara folder, sebaran sekata dalam setiap folder
      const picks = [];
      const idx = pool.map(() => 0);
      let guard = 0;
      while (picks.length < n && guard++ < 5000) {
        const fi = picks.length % pool.length, arr = pool[fi];
        if (!arr.length) { if (pool.every((a) => !a.length)) break; continue; }
        const stride = Math.max(1, Math.floor(arr.length / Math.ceil(n / pool.length)));
        const p = arr[(idx[fi] * stride + Math.floor(stride / 2)) % arr.length]; idx[fi]++;
        if (!used.has(p)) { used.add(p); picks.push(p); }
        else if (idx[fi] > arr.length) arr.length = 0;
      }
      const slides = picks.map((src, i) => ({ src, start: start + (i * dur) / picks.length, end: start + ((i + 1) * dur) / picks.length }));
      return { ...sg, dur, start, end: start + dur, slides };
    });
    plan.flat = plan.flatMap((p) => p.slides);
  }

  function now() {
    if (!playing) return tPause;
    if (audioSrc && !aud.paused && aud.currentTime > 0) return aud.currentTime;
    return (performance.now() - tStart) / 1000;
  }

  async function start() {
    await prepare();
    aud.currentTime = 0;
    curSlide = -1; curSeg = -1; curCard = ''; playing = true; paused = false; tPause = 0; tStart = performance.now() - SEEK * 1000;
    $('#mIdle').classList.add('hide');
    if (audioSrc && window.audioUnlocked !== false) aud.play().catch(() => {});
    requestAnimationFrame(loop);
  }
  function pause() { if (!playing) return; tPause = now(); playing = false; paused = true; aud.pause(); }
  function resume() { if (!paused) return; playing = true; paused = false; tStart = performance.now() - tPause * 1000; if (audioSrc) aud.play().catch(() => {}); requestAnimationFrame(loop); }
  function stop() { playing = false; paused = false; aud.pause(); aud.currentTime = 0; $('#mIdle').classList.remove('hide'); $('#mFrame').style.opacity = 1; $('#mCard').classList.remove('on'); $('#mLower').classList.remove('on'); $('.slide.on') && document.querySelectorAll('.slide').forEach((s) => s.classList.remove('on')); $('#mProg').style.width = '0'; bgState.off = false; bgState.targetDim = 0.9; }

  window.onMontajState = async function (s) {
    const m = s.montaj;
    if (!m || m.ts === lastTs) return;
    const fresh = lastTs === 0 && Date.now() - m.ts > 5000; // muat semula halaman: jangan main automatik
    lastTs = m.ts;
    if (fresh) return;
    if (m.cmd === 'play') {
      audioSrc = m.audio || null;
      if (audioSrc && aud.getAttribute('src') !== audioSrc) { aud.src = audioSrc; await new Promise((r) => { aud.onloadedmetadata = r; aud.onerror = r; setTimeout(r, 3000); }); }
      if (!audioSrc) aud.removeAttribute('src');
    }
    if (m.cmd === 'play') start();
    else if (m.cmd === 'pause') pause();
    else if (m.cmd === 'resume') resume();
    else if (m.cmd === 'stop') stop();
  };

  function show(src, dur) {
    const next = active ^ 1, el = $('#sl' + next), old = $('#sl' + active);
    el.style.backgroundImage = `url(${src})`;
    const dir = Math.random() > 0.5;
    el.animate([{ transform: `scale(${dir ? 1.0 : 1.14}) translateX(${dir ? 0 : 1.5}%)` }, { transform: `scale(${dir ? 1.14 : 1.0}) translateX(${dir ? -1.5 : 0}%)` }], { duration: (dur + 1.5) * 1000, fill: 'forwards', easing: 'linear' });
    el.classList.add('on'); old.classList.remove('on'); active = next;
  }
  function setCard(html, on) {
    if (html !== curCard) { curCard = html; $('#mCard').innerHTML = html; }
    $('#mCard').classList.toggle('on', on);
  }

  function loop() {
    if (!playing) return;
    const t = now();
    if (t >= total + 0.5) { playing = false; return; }
    $('#mProg').style.width = Math.min(100, (t / total) * 100) + '%';
    const si = plan.findIndex((p) => t >= p.start && t < p.end), sg = plan[si < 0 ? plan.length - 1 : si];
    // segmen berubah
    if (sg.n !== curSeg) {
      curSeg = sg.n;
      const photoSeg = sg.slides.length > 0;
      bgState.off = photoSeg; bgState.targetDim = photoSeg ? 1 : 0.2;
      $('#mNum').textContent = sg.n; $('#mTitle').textContent = sg.t; $('#mSub').textContent = sg.s;
      if (photoSeg) { $('#mLower').classList.add('on'); setTimeout(() => curSeg === sg.n && $('#mLower').classList.remove('on'), 5200); }
      else $('#mLower').classList.remove('on');
    }
    // gambar
    const sl = plan.flat.findIndex((x) => t >= x.start && t < x.end);
    if (sg.slides.length && sl >= 0 && sl !== curSlide) {
      curSlide = sl; show(plan.flat[sl].src, plan.flat[sl].end - plan.flat[sl].start);
      plan.flat.slice(sl + 1, sl + 4).forEach((x) => { new Image().src = x.src; });
    }
    if (!sg.slides.length) document.querySelectorAll('.slide').forEach((s) => s.classList.remove('on'));
    // kad segmen 1 dan 7
    const f = (t - sg.start) / sg.dur;
    if (sg.n === 1) {
      if (f < 0.34) setCard(`<img class="in" src="/media/logo.jpg" style="width:260px;border-radius:50%;border:6px solid #fff;box-shadow:0 0 80px #ff2e93"><div class="pill in" style="font-size:60px;margin-top:40px">Pembangunan x KELSIP</div>`, true);
      else if (f < 0.72) setCard(`<div class="big y in" style="font-size:230px">Checkered</div><div class="big p in" style="font-size:230px;margin-top:-30px"><span class="w" style="font-size:140px">&amp;</span> Classy</div>`, true);
      else setCard(`<div class="script in" style="font-size:84px">Where Elegance Meets Celebration</div><div class="pill in" style="font-size:50px;margin-top:40px">Dinner KELSIP 2026</div>`, true);
    } else if (sg.n === 7) {
      if (f < 0.55) setCard(`<img class="in" src="/media/logo.jpg" style="width:230px;border-radius:50%;border:6px solid #fff;box-shadow:0 0 80px #19c6f0"><div class="big y in" style="font-size:150px;margin-top:30px">KELSIP</div><div class="script in" style="font-size:70px;margin-top:20px">Sukan Menyatukan Kita Semua</div>`, true);
      else setCard(`<div class="big p in" style="font-size:170px">Terima Kasih</div><div class="pill in" style="font-size:44px;margin-top:40px">Checkered &amp; Classy &bull; 07 Disember 2026</div>`, true);
      $('#mFrame').style.opacity = Math.max(0, Math.min(1, (total - t) / 1.5));
    } else { $('#mCard').classList.remove('on'); curCard = ''; $('#mFrame').style.opacity = 1; }
    requestAnimationFrame(loop);
  }
  if (QS.has('play')) start();
})();
