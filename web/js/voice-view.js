// Paparan Checkered Voice di projektor (dikongsi oleh screen.html dan voice.html)
// ---------- Checkered Voice ----------
function renderVoice(s) {
  const v = s.voice; if (!v) return;
  const urlU = s.baseUrl + 'undi-voice.html';
  if ($('#urlVoice').textContent !== urlU) { $('#urlVoice').textContent = urlU; $('#qrVoice').src = qrDataUrl(urlU); }
  $('#vStatus').className = 'vst ' + (v.open ? 'on' : 'off');
  $('#vStatus').textContent = v.open ? 'UNDIAN DIBUKA' : 'UNDIAN DITUTUP';
  $('#vInfo').textContent = `${v.pengundi} pengundi · ${v.undi} undi diterima`;
  const mx = Math.max(1, v.top[0]?.n || 1);
  const rows = [0, 1, 2].map((i) => {
    const r = v.top[i];
    if (!r) return `<div class="vrow empty"><div class="vrank">${i + 1}</div><div class="vname">-</div></div>`;
    const name = r.nama ? `<span class="real">${esc(r.nama)}</span><small>${esc(r.label)}</small>` : esc(r.label);
    return `<div class="vrow r${i + 1} ${r.nama ? 'rev' : ''}"><div class="vrank">${i + 1}</div><div class="vmid"><div class="vname">${name}</div><div class="rt"><i style="width:${(r.n / mx) * 100}%"></i></div></div><div class="vn">${r.n}</div></div>`;
  }).join('');
  const box = $('#vTop');
  if (box.dataset.h !== rows) { box.dataset.h = rows; box.innerHTML = rows; }
}
