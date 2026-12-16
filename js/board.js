// Отрисовка на Canvas и ввод: камера, перетаскивание деталей, масштаб колесом и щипком
class Board {
  constructor(cv) {
    Object.assign(this, { cv, g: cv.getContext('2d'), cam: { x: 0, y: 0, z: 1 }, ptrs: new Map(), P: null, ghost: false, t0: 0, onTick() {} });
    this.resize();
    new ResizeObserver(() => this.resize()).observe(cv);
    this.bind();
    const t = document.createElement('canvas'); t.width = t.height = 100;
    const p = t.getContext('2d'); p.fillStyle = 'rgba(201,162,74,.025)';   // .07 — заметность паттерна
    p.fillRect(0, 0, 50, 50); p.fillRect(50, 50, 50, 50);
    this.pat = this.g.createPattern(t, 'repeat');
    requestAnimationFrame(t => this.loop(t));
  }

  set(P) { this.P = P; this.fit(); }

  resize() {
    const r = this.cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    Object.assign(this, { d, w: r.width, h: r.height });
    this.cv.width = r.width * d; this.cv.height = r.height * d;
  }

  fit() {                                                            // показать весь стол целиком
    const { BW, BH } = this.P, z = Math.min(this.w / (BW * 1.75), this.h / (BH * 1.75));
    Object.assign(this.cam, { z, x: BW * .45 - this.w / z / 2, y: BH * .45 - this.h / z / 2 });
    this.zmin = z * .6; this.zmax = z * 8;
  }
  world(sx, sy) { return [sx / this.cam.z + this.cam.x, sy / this.cam.z + this.cam.y]; }
  zoom(sx, sy, k) {                                                  // масштаб вокруг точки экрана
    const c = this.cam, z = Math.min(this.zmax, Math.max(this.zmin, c.z * k));
    c.x += sx / c.z - sx / z; c.y += sy / c.z - sy / z; c.z = z;
  }

  loop(t) {
    const dt = Math.min(100, t - (this.t0 || t)), P = this.P;
    this.t0 = t;
    if (P) {
      if (!P.done && !document.hidden) P.elapsed += dt;              // секундомер
      this.draw();
      this.onTick(P);
    }
    requestAnimationFrame(t2 => this.loop(t2));
  }

  draw() {
    const { g, cam: c, d, P } = this;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(c.z * d, 0, 0, c.z * d, -c.x * c.z * d, -c.y * c.z * d);
    g.imageSmoothingQuality = 'high';
    g.save(); g.scale(.5, .5); g.fillStyle = this.pat;                    // рисуем под деталями
    g.fillRect(c.x * 2, c.y * 2, this.w / c.z * 2, this.h / c.z * 2); g.restore();
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(0, 0, P.BW, P.BH);        // рамка сборки
    g.strokeStyle = '#c9a24a'; g.lineWidth = 3 / c.z; g.strokeRect(0, 0, P.BW, P.BH);
    if (this.ghost) { g.globalAlpha = .35; g.drawImage(P.img, 0, 0, P.BW, P.BH); g.globalAlpha = 1; }
    const w = P.pw + 2 * P.t, h = P.ph + 2 * P.t;
    for (const locked of [true, false]) for (const p of P.pieces) {
      if (p.lock !== locked) continue;
      const lift = P.drag && P.drag.includes(p);
      if (lift) { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 18; g.shadowOffsetY = 6; }
      g.drawImage(p.sprite, p.x - P.t, p.y - P.t, w, h);
      if (lift) g.shadowColor = 'transparent';
    }
  }

  bind() {
    const c = this.cv, ptrs = this.ptrs;
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
      const P = this.P;
      if (!P) return;
      if (ptrs.size === 2) { if (P.drag) P.drop(); return; }         // второй палец — жест масштаба
      if (e.button !== 0) return;                                    // правая кнопка — сдвиг стола
      const p = P.pick(...this.world(e.offsetX, e.offsetY));
      if (p) P.grab(p);
    });
    c.addEventListener('pointermove', e => {
      const o = ptrs.get(e.pointerId), P = this.P;
      if (!o || !P) return;
      const n = [e.offsetX, e.offsetY], z = this.cam.z, dx = n[0] - o[0], dy = n[1] - o[1];
      if (ptrs.size === 2) {
        const q = [...ptrs].find(([k]) => k !== e.pointerId)[1];
        this.zoom((n[0] + q[0]) / 2, (n[1] + q[1]) / 2, Math.hypot(n[0] - q[0], n[1] - q[1]) / (Math.hypot(o[0] - q[0], o[1] - q[1]) || 1));
        this.cam.x -= dx / 2 / this.cam.z; this.cam.y -= dy / 2 / this.cam.z;
      } else if (P.drag) P.move(dx / z, dy / z);
      else { this.cam.x -= dx / z; this.cam.y -= dy / z; }
      ptrs.set(e.pointerId, n);
    });
    const up = e => { if (ptrs.delete(e.pointerId) && this.P && this.P.drag) this.P.drop(); };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.offsetX, e.offsetY, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    c.addEventListener('contextmenu', e => e.preventDefault());
  }
}
