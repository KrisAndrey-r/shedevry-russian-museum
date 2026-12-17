// Контроллер приложения: связывает данные, логику пазла, холст и интерфейс
const fmt = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const HELP = `<h2>Как играть</h2>
<p>Перетаскивайте детали мышью или пальцем. Колесо мыши или щипок — приближение; перетаскивание пустого места (или правая кнопка) — сдвиг стола.</p>
<p>Подходящие детали сцепляются друг с другом, а деталь на своём месте закрепляется в золотой рамке. «Подсказка» ставит одну деталь на место, «Показать оригинал» накладывает образец поверх рамки.</p>
<p>По мере сборки справа открываются заголовки интересных фактов. Нажмите на заголовок, чтобы прочитать подробное описание в центральном окне. После полной сборки картины в этом же окне автоматически появится наградной факт. Прогресс сохраняется автоматически.</p>
<p>Боковые панели галереи и фактов можно сворачивать и возвращать кнопками-стрелками в заголовках самих панелей.</p>`;

const App = {
  level: 54, cur: null, P: null,

  init() {
    const $ = UI.$, sel = $('level');
    sel.innerHTML = LEVELS.map((l, i) => `<option value="${l.n}">${l.n} дет. ${'★'.repeat(i + 1)}</option>`).join('');
    sel.value = this.level;
    sel.onchange = () => this.open(this.cur, +sel.value);

    this.board = new Board($('board'));
    this.board.onTick = P => this.tick(P);

    const orig = $('b-orig'), show = on => { this.board.ghost = on; orig.classList.toggle('on', on); };
    orig.onpointerdown = e => { orig.setPointerCapture(e.pointerId); show(true); };   // нажали — показываем
    orig.onpointerup = orig.onpointercancel = () => show(false);                      // отпустили — прячем
    orig.oncontextmenu = e => e.preventDefault();                                     // чтобы на телефоне не всплывало меню при долгом нажатии
    $('b-mix').onclick = () => { this.P.shuffle(); UI.toast('Детали перемешаны'); };
    $('b-hint').onclick = () => this.P.hint();
    $('b-save').onclick = () => { this.P.save(); UI.toast('Прогресс сохранён'); };
    $('b-reset').onclick = () => { if (confirm('Начать эту картину заново?')) { this.P.reset(); this.refresh(); } };
    $('b-help').onclick = () => UI.dialog(HELP);
    $('b-sound').onclick = e => { UI.sound = !UI.sound; e.currentTarget.textContent = 'Звук: ' + (UI.sound ? 'вкл' : 'выкл'); };

    // Скрытие боковых панелей с сохранением выбора пользователя.
    const main = document.querySelector('main');
    const panelControls = [
      { key: 'gallery', button: $('b-toggle-gallery'), title: 'галерею' },
      { key: 'info', button: $('b-toggle-info'), title: 'факты' }
    ];
    for (const control of panelControls) {
      const storageKey = `shedevry:panel:${control.key}`;
      const visible = Store.get(storageKey) !== false;
      const apply = state => {
        main.classList.toggle(`hide-${control.key}`, !state);
        control.button.setAttribute('aria-expanded', String(state));
        const action = state ? 'Свернуть' : 'Развернуть';
        const label = control.key === 'gallery' ? 'галерею' : 'панель фактов';
        control.button.setAttribute('aria-label', `${action} ${label}`);
        control.button.title = `${action} ${label}`;
        Store.set(storageKey, state);
      };
      apply(visible);
      control.button.addEventListener('click', () => {
        const currentlyVisible = !main.classList.contains(`hide-${control.key}`);
        apply(!currentlyVisible);
      });
    }

    setInterval(() => this.P && this.P.save(), 10000);                // автосохранение
    addEventListener('beforeunload', () => this.P && this.P.save());

    // Панели наполняются сразу, не ожидая загрузки изображения и построения пазла.
    this.cur = PAINTINGS[0] || null;
    if (this.cur) {
      UI.gallery(this.cur.id, p => this.open(p));
      UI.info(this.cur, this.level);
      this.open(this.cur);
    }
  },

  async open(p, n = this.level) {
    if (!p) return;
    const requestId = (this.openRequestId || 0) + 1;
    this.openRequestId = requestId;
    const previous = { cur: this.cur, level: this.level, P: this.P };

    UI.setBoardLoading(true);
    try {
      // Ошибка при сохранении старого прогресса не должна блокировать выбор новой картины.
      try { if (this.P) this.P.save(); }
      catch (saveError) { console.warn('Не удалось сохранить предыдущий пазл:', saveError); }

      this.level = n;
      UI.gallery(p.id, item => this.open(item), Art.peek(p.id));
      UI.info(p, n);

      const img = await Art.load(p);
      if (requestId !== this.openRequestId) return;

      // Даём браузеру отрисовать заставку до подготовки фрагментов.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (requestId !== this.openRequestId) return;

      const nextPuzzle = new Puzzle(p, img, n);
      nextPuzzle.emit = k => this.onEvent(k);
      this.P = nextPuzzle;
      this.cur = p;
      this.board.set(this.P);
      UI.$('level').value = n;
      this.lt = this.ls = null;
      this.refresh();
      this.tick(this.P);
    } catch (error) {
      console.error('Ошибка открытия картины:', error);
      if (requestId === this.openRequestId) {
        // Если новая картина не подготовилась, сохраняем предыдущую игру и её интерфейс.
        this.cur = previous.cur;
        this.level = previous.level;
        this.P = previous.P;
        if (this.P && this.cur) this.refresh();
        else if (this.cur) {
          UI.gallery(this.cur.id, item => this.open(item), Art.peek(this.cur.id));
          UI.info(this.cur, this.level);
        } else {
          UI.gallery(p.id, item => this.open(item), Art.peek(p.id));
          UI.info(p, n);
        }
        UI.toast(`Не удалось открыть картину: ${error?.message || 'неизвестная ошибка'}`);
      }
    } finally {
      if (requestId === this.openRequestId) UI.setBoardLoading(false);
    }
  },

  refresh() {
    if (this.P.done) Store.set(`shedevry:won:${this.cur.id}:${this.level}`, 1);   // награда за уровень не отнимается
    UI.gallery(this.cur.id, p => this.open(p), this.P?.img);
    UI.info(this.cur, this.level);
  },

  onEvent(k) {
    const P = this.P;
    UI.play(k);                                                       // snap — сцепка, lock — деталь на месте, win — сборка
    P.save();
    if (k === 'win') {
      this.refresh();
      const i = LEVELS.findIndex(l => l.n === this.level);
      // После сборки показываем награду в том же центральном окне,
      // которое открывается при выборе заголовка факта справа.
      UI.factDialog(this.cur, i, { completed: true, elapsed: fmt(P.elapsed) });
    }
  },

  tick(P) {                                                           // обновляет секундомер и прогресс, только если значения изменились
    const t = fmt(P.elapsed), s = `${P.locked}/${P.total}`;
    if (this.lt !== t) { this.lt = t; UI.$('timer').textContent = t; }
    if (this.ls !== s) { this.ls = s; UI.$('pct').textContent = s; UI.$('bar').style.width = P.pct() + '%'; }
  }
};
