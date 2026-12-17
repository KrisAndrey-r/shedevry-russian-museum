// Логика пазла (без отрисовки): сетка, форма деталей, группы, сцепление, подсказки, сохранение
const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];                      // соседи
const SCR = document.createElement('canvas').getContext('2d');     // для проверки попадания курсора в деталь
const TAB = [[.38, .08, .30, .10, .32, .20], [.32, .32, .68, .32, .68, .20], [.70, .10, .62, .08, .62, 0]];

// Край детали: прямая или с «выступом» (s = +1 наружу, −1 внутрь, 0 — граница картины)
function edge(path, a, b, s) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const m = (u, v) => [a[0] + dx * u + dy * v * s, a[1] + dy * u - dx * v * s];
  if (s) {
    path.lineTo(...m(.38, 0));
    for (const c of TAB) path.bezierCurveTo(...m(c[0], c[1]), ...m(c[2], c[3]), ...m(c[4], c[5]));
  }
  path.lineTo(b[0], b[1]);
}

class Puzzle {
  static key(id, n) { return `shedevry:${id}:${n}`; }

  constructor(p, img, n) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, aspect = iw / ih;
    Object.assign(this, { p, img, n, BW: 1200, BH: 1200 / aspect, elapsed: 0, done: false, locked: 0, drag: null, emit() {} });
    // алгоритмическое разбиение: число строк/столбцов подбирается под пропорции картины
    this.rows = Math.max(2, Math.round(Math.sqrt(n / aspect)));
    this.cols = Math.max(2, Math.round(n / this.rows));
    this.total = this.rows * this.cols;
    this.pw = this.BW / this.cols; this.ph = this.BH / this.rows;
    this.t = .3 * Math.max(this.pw, this.ph);                       // поле под выступы
    this.K = Math.min(2, Math.max(1, iw / this.BW));                // качество спрайтов
    this.build();
    const s = Store.get(Puzzle.key(p.id, n));
    if (s && s.tot === this.total) this.restore(s); else this.scatter();
  }

  build() {
    const { cols, rows, pw, ph, t, K, BW, BH, img } = this, r = Art.rng(Art.hash(this.p.id) + this.total);
    const H = [], V = [], sign = () => (r() < .5 ? 1 : -1);
    for (let y = 0; y < rows; y++) {
      H[y] = []; V[y] = [];
      for (let x = 0; x < cols; x++) { H[y][x] = y < rows - 1 ? sign() : 0; V[y][x] = x < cols - 1 ? sign() : 0; }
    }
    this.all = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const s = [-(H[y - 1]?.[x] || 0), V[y][x], H[y][x], -(V[y][x - 1] || 0)];   // верх, право, низ, лево
      const pts = [[t, t], [t + pw, t], [t + pw, t + ph], [t, t + ph]], path = new Path2D();
      path.moveTo(t, t);
      for (let i = 0; i < 4; i++) edge(path, pts[i], pts[(i + 1) % 4], s[i]);
      path.closePath();
      const sprite = document.createElement('canvas'), c2 = sprite.getContext('2d');
      sprite.width = Math.ceil((pw + 2 * t) * K); sprite.height = Math.ceil((ph + 2 * t) * K);
      c2.scale(K, K); c2.clip(path);
      c2.drawImage(img, t - x * pw, t - y * ph, BW, BH);
      c2.lineWidth = .01 * Math.min(pw, ph); c2.strokeStyle = 'rgba(0,0,0,.6)'; c2.stroke(path);
      const id = y * cols + x;
      this.all.push({ id, c: x, r: y, x: 0, y: 0, g: id, lock: false, path, sprite });
    }
    this.pieces = this.all.slice();                                  // порядок = z-порядок отрисовки
  }

  at(c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows ? this.all[r * this.cols + c] : null; }
  group(p) { return this.pieces.filter(q => q.g === p.g); }
  count() { this.locked = this.all.filter(p => p.lock).length; this.done = this.locked === this.total; }
  pct() { return Math.round(100 * this.locked / this.total); }

  scatter() {                                                        // разбросать свободные детали вокруг рамки
    for (const p of this.all) {
      if (p.lock) continue;
      let x, y;
      do { x = (Math.random() * 1.7 - .4) * this.BW; y = (Math.random() * 1.7 - .4) * this.BH; }
      while (x > -this.pw && x < this.BW && y > -this.ph && y < this.BH);
      Object.assign(p, { x, y, g: p.id });
    }
  }
  shuffle() { this.scatter(); }
  reset() { this.all.forEach(p => (p.lock = false)); this.elapsed = 0; this.scatter(); this.count(); }

  pick(wx, wy) {                                                     // деталь под курсором (сверху вниз)
    const { pw, ph, t } = this;
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      if (p.lock) continue;
      const lx = wx - p.x + t, ly = wy - p.y + t;
      if (lx > 0 && ly > 0 && lx < pw + 2 * t && ly < ph + 2 * t && SCR.isPointInPath(p.path, lx, ly)) return p;
    }
    return null;
  }
  grab(p) {                                                          // взять всю группу и поднять наверх
    this.drag = this.group(p);
    this.pieces = this.pieces.filter(q => q.g !== p.g).concat(this.drag);
  }
  move(dx, dy) { for (const q of this.drag) { q.x += dx; q.y += dy; } }

  snapTarget() {                                                     // куда притянуть перетаскиваемую группу
    const tol = .2 * Math.min(this.pw, this.ph);
    for (const p of this.drag) {
      const hx = p.c * this.pw - p.x, hy = p.r * this.ph - p.y;
      if (Math.abs(hx) < tol && Math.abs(hy) < tol) return { dx: hx, dy: hy, home: true };
      for (const [dc, dr] of D) {
        const q = this.at(p.c + dc, p.r + dr);
        if (!q || q.g === p.g) continue;
        const dx = q.x - dc * this.pw - p.x, dy = q.y - dr * this.ph - p.y;
        if (Math.abs(dx) < tol && Math.abs(dy) < tol) return { dx, dy, q };
      }
    }
    return null;
  }
  lockGroup() { this.drag.forEach(p => (p.lock = true)); this.drag = null; this.count(); }

  drop() {
    if (!this.drag) return;
    let s, kind = 'drop';
    while (this.drag && (s = this.snapTarget())) {
      for (const p of this.drag) { p.x += s.dx; p.y += s.dy; }
      if (s.home || s.q.lock) { this.lockGroup(); kind = 'lock'; }  // встала на место в рамке
      else {                                                        // сцепилась с соседней группой
        const old = this.drag[0].g;
        for (const p of this.all) if (p.g === old) p.g = s.q.g;
        this.drag = this.group(s.q); kind = 'snap';
      }
    }
    this.drag = null;
    this.emit(this.done ? 'win' : kind);
  }

  hint() {                                                           // поставить одну деталь на место
    const free = this.all.filter(p => !p.lock);
    if (!free.length) return;
    const near = free.filter(p => D.some(([dc, dr]) => this.at(p.c + dc, p.r + dr)?.lock));
    const pool = near.length ? near : free, p = pool[Math.floor(Math.random() * pool.length)];
    this.drag = this.group(p);
    const dx = p.c * this.pw - p.x, dy = p.r * this.ph - p.y;
    for (const q of this.drag) { q.x += dx; q.y += dy; }
    this.lockGroup();
    this.emit(this.done ? 'win' : 'lock');
  }

  save() {
    Store.set(Puzzle.key(this.p.id, this.n), { tot: this.total, t: Math.round(this.elapsed),
      s: this.pieces.map(p => [p.id, +p.x.toFixed(1), +p.y.toFixed(1), p.g, +p.lock]) });
    Store.set('shedevry:pct:' + this.p.id, this.pct());
  }
  restore(s) {
    // Старые или повреждённые записи localStorage не должны ломать открытие картины.
    const rows = s?.s;
    const valid = Array.isArray(rows) && rows.length === this.total &&
      rows.every(row => Array.isArray(row) && row.length >= 5 &&
        Number.isInteger(row[0]) && row[0] >= 0 && row[0] < this.total &&
        Number.isFinite(row[1]) && Number.isFinite(row[2]) &&
        Number.isInteger(row[3]) && row[3] >= 0 && row[3] < this.total &&
        (row[4] === 0 || row[4] === 1 || row[4] === false || row[4] === true)) &&
      new Set(rows.map(row => row[0])).size === this.total;

    if (!valid) {
      console.warn(`Повреждённое сохранение пазла ${this.p.id} (${this.n} деталей). Начинаем уровень заново.`);
      Store.set(Puzzle.key(this.p.id, this.n), null);
      this.pieces = this.all.slice();
      this.all.forEach(piece => { piece.lock = false; });
      this.elapsed = 0;
      this.scatter();
      this.count();
      return false;
    }

    this.elapsed = Number.isFinite(s.t) && s.t >= 0 ? s.t : 0;
    this.pieces = rows.map(([id, x, y, g, locked]) =>
      Object.assign(this.all[id], { x, y, g, lock: !!locked })
    );
    this.count();
    return true;
  }
}
