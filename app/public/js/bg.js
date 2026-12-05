// Latar: lantai catur 3D berperspektif + bulatan pink + zarah neon
(function () {
  const cv = document.getElementById('bg');
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height, HY = 215, CX = W / 2;
  const K = (H - HY) * 0.5, S = 120;
  const parts = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 3, v: 6 + Math.random() * 20, c: ['#ffc21a', '#ff2e93', '#19c6f0', '#fff'][Math.floor(Math.random() * 4)] }));
  window.bgState = { dim: 0, targetDim: 0, off: false };
  let t0 = performance.now(), last = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (bgState.off) return;
    if (now - last < 33) return; // ~30 fps
    last = now;
    const t = (now - t0) / 1000;
    bgState.dim += (bgState.targetDim - bgState.dim) * 0.08;

    // langit
    const sky = g.createLinearGradient(0, 0, 0, HY + 10);
    sky.addColorStop(0, '#04103a'); sky.addColorStop(1, '#0b4aa8');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);

    // bulatan pink + cincin cyan
    const pulse = 1 + Math.sin(t * 1.2) * 0.015;
    g.save(); g.translate(CX, HY - 20); g.scale(pulse, pulse);
    g.shadowColor = '#ff2e93'; g.shadowBlur = 60;
    const pg = g.createLinearGradient(0, -230, 0, 230);
    pg.addColorStop(0, '#ff2e93'); pg.addColorStop(.7, '#ff5fb0'); pg.addColorStop(1, '#19c6f0');
    g.fillStyle = pg; g.beginPath(); g.arc(0, 0, 215, 0, 7); g.fill();
    g.shadowBlur = 0; g.strokeStyle = '#19c6f0'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 232, 0, 7); g.stroke();
    g.restore();

    // lantai catur
    g.save(); g.beginPath(); g.rect(0, HY, W, H - HY); g.clip();
    const scroll = (t * 0.45) % 2; // 2 supaya pariti stabil
    const base = Math.floor(t * 0.45 / 2) * 2;
    const rows = 26;
    for (let i = 0; i < rows; i++) {
      const z1 = i - scroll + 0.5, z2 = z1 + 1;
      if (z2 <= 0.3) continue;
      const za = Math.max(z1, 0.3);
      const y1 = HY + K / za, y2 = HY + K / z2;
      const w1 = S / za, w2 = S / z2;
      const sway1 = Math.sin(za * 0.28 + t * 0.7) * 40 / (za + 1), sway2 = Math.sin(z2 * 0.28 + t * 0.7) * 40 / (z2 + 1);
      const jm = Math.ceil(CX / w2) + 2;
      for (let j = -jm; j <= jm; j++) {
        g.fillStyle = (j + i + base) & 1 ? '#0b4aa8' : '#ffc21a';
        g.beginPath();
        g.moveTo(CX + sway1 + j * w1, y1); g.lineTo(CX + sway1 + (j + 1) * w1 + 0.6, y1);
        g.lineTo(CX + sway2 + (j + 1) * w2 + 0.6, y2 - 0.6); g.lineTo(CX + sway2 + j * w2, y2 - 0.6);
        g.fill();
      }
    }
    // kabus di ufuk
    const hz = g.createLinearGradient(0, HY, 0, HY + 110);
    hz.addColorStop(0, 'rgba(10,28,92,.96)'); hz.addColorStop(1, 'rgba(10,28,92,0)');
    g.fillStyle = hz; g.fillRect(0, HY, W, 110);
    g.restore();
    // garis neon ufuk
    g.fillStyle = '#19c6f0'; g.shadowColor = '#19c6f0'; g.shadowBlur = 16; g.fillRect(0, HY - 1, W, 2); g.shadowBlur = 0;

    // zarah
    for (const p of parts) {
      p.y -= p.v * 0.033; if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
      g.globalAlpha = 0.5 + Math.sin(t * 2 + p.x) * 0.3; g.fillStyle = p.c;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    // vignette + dim
    const vg = g.createRadialGradient(CX, H / 2, H * .35, CX, H / 2, H * .95);
    vg.addColorStop(0, 'rgba(2,6,25,0)'); vg.addColorStop(1, 'rgba(2,6,25,.65)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (bgState.dim > 0.01) { g.fillStyle = `rgba(4,10,40,${bgState.dim})`; g.fillRect(0, 0, W, H); }
  }
  requestAnimationFrame(frame);
})();
