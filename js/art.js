// Загрузка изображений и процедурная заглушка, если файла картины нет
const Art = (() => {
  // cache хранит Promise загрузки, loaded — уже загруженные изображения/canvas.
  const cache = new Map();
  const loaded = new Map();

  const rng = s => () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; // детерминированный генератор
  const hash = str => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

  function fake(p, W = 1500, H = 1000) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const r = rng(hash(p.id));
    const [a, b, d, e] = p.palette || ['#40352a', '#18130f', '#806437', '#c9a24a'];
    c.width = W;
    c.height = H;

    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, a);
    gr.addColorStop(1, b);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);

    for (let i = 0; i < 70; i++) {
      g.globalAlpha = .25 + r() * .5;
      g.fillStyle = [b, d, e][i % 3];
      g.beginPath();
      g.ellipse(r() * W, r() * H, W * (.02 + r() * .12), H * (.02 + r() * .12), r() * 3, 0, 7);
      g.fill();
    }

    g.globalAlpha = .35;
    g.lineWidth = W / 300;
    for (let i = 0; i < 400; i++) {
      const x = r() * W, y = r() * H;
      g.strokeStyle = [d, e, a][i % 3];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + r() * 90 - 45, y + r() * 90 - 45);
      g.stroke();
    }

    g.globalAlpha = 1;
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.textAlign = 'center';
    g.font = `italic ${W * .045}px Georgia`;
    g.fillText(p.title, W / 2, H / 2);
    g.font = `${W * .02}px Georgia`;
    g.fillText(p.author + ' (заглушка: положите оригинал в assets/paintings)', W / 2, H / 2 + W * .04);
    return c;
  }

  // Возвращает Promise с Image или canvas-заглушкой. Повторные вызовы используют тот же Promise.
  function load(p) {
    if (!cache.has(p.id)) {
      const promise = new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
          loaded.set(p.id, img);
          resolve(img);
        };
        img.onerror = () => {
          const placeholder = fake(p);
          loaded.set(p.id, placeholder);
          resolve(placeholder);
        };
        img.src = `assets/paintings/${p.id}.jpg`;
      });
      cache.set(p.id, promise);
    }
    return cache.get(p.id);
  }

  // Синхронно возвращает уже загруженное изображение для миниатюры или null, если оно ещё не готово.
  function peek(id) {
    return loaded.get(id) || null;
  }

  return { load, peek, rng, hash };
})();
