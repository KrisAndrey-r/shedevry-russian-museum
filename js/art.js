// Загрузка изображений и процедурная заглушка, если файла картины нет
const Art = (() => {
  const cache = {};
  const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; // детерминированный генератор
  const hash = str => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

  function fake(p, W = 1500, H = 1000) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), r = rng(hash(p.id)), [a, b, d, e] = p.palette;
    c.width = W; c.height = H;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { // пятна
      g.globalAlpha = .25 + r() * .5; g.fillStyle = [b, d, e][i % 3];
      g.beginPath(); g.ellipse(r() * W, r() * H, W * (.02 + r() * .12), H * (.02 + r() * .12), r() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = .35; g.lineWidth = W / 300; // мазки
    for (let i = 0; i < 400; i++) {
      const x = r() * W, y = r() * H;
      g.strokeStyle = [d, e, a][i % 3]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 90 - 45, y + r() * 90 - 45); g.stroke();
    }
    g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center';
    g.font = `italic ${W * .045}px Georgia`; g.fillText(p.title, W / 2, H / 2);
    g.font = `${W * .02}px Georgia`; g.fillText(p.author + ' (заглушка: положите оригинал в assets/paintings)', W / 2, H / 2 + W * .04);
    return c;
  }

  // Возвращает Promise с Image (оригинал) или canvas (заглушка)
  const load = p => cache[p.id] ||= new Promise(res => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(fake(p));
    i.src = `assets/paintings/${p.id}.jpg`;
  });

  return { load, rng, hash };
})();
