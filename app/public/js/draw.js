// Cabutan Bertuah: "Checker Wall" - dinding petak nama, imbasan AI menyingkir petak sehingga tinggal seorang pemenang
(function () {
  const wall = $('#wall'), scan = $('#scan'), winner = $('#winner');
  let lastId = null, token = 0, tiles = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function build(names) {
    const n = Math.max(names.length, 1);
    const cols = Math.min(n, Math.max(3, Math.ceil(Math.sqrt((n * 1800) / 690))));
    const rows = Math.ceil(n / cols);
    wall.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    wall.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    const fs = Math.max(13, Math.min(28, 1800 / cols / 8.6));
    wall.innerHTML = names.map((nm, i) => `<div class="tile ${((i % cols) + Math.floor(i / cols)) % 2 ? 'b' : ''}" style="font-size:${fs}px">${esc(nm)}</div>`).join('');
    tiles = [...wall.children];
  }

  function head(s) {
    const c = s.cabutan, next = c.prizes.find((p) => !p.pemenang);
    const done = c.prizes.filter((p) => p.pemenang).length;
    $('#dInfo').innerHTML = `Layak: <b style="color:var(--yellow)">${c.layak}</b> &nbsp;|&nbsp; Dicabut: <b style="color:var(--yellow)">${done}/${c.prizes.length}</b>`;
    if (!running) {
      $('#dPrizeNo').textContent = next ? `Seterusnya: Hadiah #${next.no}` : 'Semua hadiah telah dicabut';
      $('#dPrize').textContent = next ? next.nama : 'Terima kasih!';
    }
  }

  let running = false;
  window.onDrawState = function (s, first) {
    const d = s.cabutan.draw;
    if (d && d.id !== lastId) {
      lastId = d.id;
      if (!first && Date.now() - d.ts < 15000) { run(d, s); return; }
      if (!first || Date.now() - d.ts < 60000) { /* muat semula: papar dinding baki sahaja */ }
    }
    if (!running) { build(s.cabutan.layakNama); head(s); }
    else head(s);
  };

  async function run(d, s) {
    const my = ++token; running = true;
    winner.classList.remove('on'); stopConfetti();
    build(d.nama);
    $('#dPrizeNo').textContent = `Hadiah #${d.no}`;
    $('#dPrize').textContent = d.hadiah;
    const wi = d.nama.indexOf(d.pemenang);
    const rect = wall.getBoundingClientRect(), sc = rect.width / wall.offsetWidth;
    const alive = () => token === my;

    // fasa 1: sinar imbasan menyapu dinding
    scan.style.transition = 'none'; scan.style.left = '60px'; scan.style.opacity = 1;
    for (let pass = 0; pass < 2; pass++) {
      scan.style.transition = 'left 1.3s linear'; await sleep(30); scan.style.left = '1850px';
      const t0 = performance.now();
      while (performance.now() - t0 < 1300 && alive()) {
        const x = parseFloat(getComputedStyle(scan).left);
        tiles.forEach((t) => { const c = t.offsetLeft + t.offsetWidth / 2 + 60; t.classList.toggle('scan', Math.abs(c - x) < 70); });
        await sleep(40);
      }
      scan.style.transition = 'none'; scan.style.left = '60px'; await sleep(40);
      if (!alive()) return;
    }
    scan.style.opacity = 0; tiles.forEach((t) => t.classList.remove('scan'));

    // fasa 2: singkir petak secara berperingkat
    let rem = shuffle(tiles.map((_, i) => i).filter((i) => i !== wi));
    let left = tiles.length;
    const flash = () => { const alive2 = tiles.filter((t) => !t.classList.contains('out')); tiles.forEach((t) => t.classList.remove('scan')); shuffle(alive2).slice(0, Math.min(4, alive2.length)).forEach((t) => t.classList.add('scan')); };
    while (left > 1 && alive()) {
      const k = left > 10 ? Math.ceil((left - 1) * 0.3) : 1;
      for (let i = 0; i < k && rem.length; i++) tiles[rem.pop()].classList.add('out');
      left -= k; flash();
      await sleep(left > 10 ? 460 : left > 3 ? 760 : 1200);
    }
    if (!alive()) return;
    tiles.forEach((t) => t.classList.remove('scan'));
    const w = tiles[wi]; w.classList.add('won');
    await sleep(1400); if (!alive()) return;
    showWinner(d);
  }

  function showWinner(d) {
    $('#wName').textContent = d.pemenang;
    $('#wName').style.fontSize = Math.min(150, 1750 / (d.pemenang.length * 0.52)) + 'px';
    $('#wPrize').textContent = `Hadiah #${d.no}: ${d.hadiah}`;
    winner.classList.add('on'); startConfetti(); running = false;
  }
  function dismiss() {
    winner.classList.remove('on'); stopConfetti();
    if (S && !running) { build(S.cabutan.layakNama); head(S); }
  }
  winner.addEventListener('click', dismiss);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') dismiss(); });

  // ---- Konfeti ----
  const cv = $('#confetti'), g = cv.getContext('2d'); let ps = [], raf = 0, until = 0;
  function startConfetti() {
    stopConfetti(); until = performance.now() + 9000;
    const cols = ['#ffc21a', '#ff2e93', '#19c6f0', '#fff', '#0b4aa8'];
    ps = Array.from({ length: 260 }, () => ({ x: Math.random() * 1920, y: -Math.random() * 900, w: 10 + Math.random() * 14, h: 10 + Math.random() * 14, vy: 3 + Math.random() * 7, vx: -2 + Math.random() * 4, r: Math.random() * 6, vr: -.2 + Math.random() * .4, c: cols[Math.floor(Math.random() * cols.length)] }));
    const loop = () => {
      g.clearRect(0, 0, 1920, 1080);
      const live = performance.now() < until;
      ps.forEach((p) => {
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > 1100 && live) { p.y = -20; p.x = Math.random() * 1920; }
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.6); g.restore();
      });
      if (live || ps.some((p) => p.y < 1100)) raf = requestAnimationFrame(loop); else g.clearRect(0, 0, 1920, 1080);
    };
    loop();
  }
  function stopConfetti() { cancelAnimationFrame(raf); g.clearRect(0, 0, 1920, 1080); }
})();
