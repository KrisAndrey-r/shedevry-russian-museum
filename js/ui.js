// Интерфейс (DOM): галерея, справочная панель, всплывающие сообщения, диалоги, звук
const UI = {
  sound: true,
  $: id => document.getElementById(id),

  setBoardLoading(visible, message) {
    const overlay = this.$('board-loading');
    if (!overlay) return;
    if (message) {
      const label = overlay.querySelector('[data-loading-message]');
      if (label) label.textContent = message;
    }
    overlay.hidden = !visible;
  },

  toast(msg) {
    const t = this.$('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('on'), 2200);
  },
  dialog(html, className = '') {
    const d = this.$('dlg');
    if (d.open) d.close();
    d.className = className;
    d.innerHTML = `<div class="dialog-content">${html}</div><form method="dialog"><button>Закрыть</button></form>`;
    d.showModal();
  },

  factDialog(p, index, completion = null) {
    const level = LEVELS[index];
    const fact = this.fact(p.facts[index]);
    const stars = '★'.repeat(index + 1);
    const completionBlock = completion?.completed ? `
      <div class="completion-banner">
        <span class="completion-check" aria-hidden="true">✓</span>
        <div class="completion-message">
          <strong>Картина собрана!</strong>
          <small>Награда за прохождение открыта</small>
        </div>
        <span class="completion-time">${completion.elapsed || ''}</span>
      </div>
    ` : '';

    this.dialog(`
      ${completionBlock}
      <div class="fact-detail-top">
        <span class="fact-detail-category">${level.tier}</span>
        <span class="fact-detail-stars" aria-label="Уровень ${index + 1} из 5">${stars}</span>
      </div>
      <h2>${fact.title || level.tier}</h2>
      <p class="fact-detail-artwork">«${p.title}» · ${p.author}</p>
      <div class="fact-detail-description">${fact.desc}</div>
    `, completion?.completed ? 'fact-dialog completion-dialog' : 'fact-dialog');
  },
  tunes: { snap: [[440, .07]], lock: [[660, .09], [880, .16]], win: [[523, .16], [659, .16], [784, .16], [1047, .6]] },
  play(name) {                                                        // звуки синтезируются Web Audio — файлы не нужны
    if (!this.sound || !this.tunes[name]) return;
    const a = (this.ac ||= new AudioContext());
    a.resume();
    let t = a.currentTime;
    for (const [f, d] of this.tunes[name]) {
      const o = a.createOscillator(), v = a.createGain();
      o.type = 'triangle'; o.frequency.value = f; o.connect(v); v.connect(a.destination);
      v.gain.setValueAtTime(.18, t); v.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.start(t); o.stop(t + d); t += d * .85;
    }
  },

  gallery(currentId, onPick, currentImage = null) {                 // левая панель; карточки не зависят от загрузки пазла
    const ul = this.$('list');
    if (!ul) return;
    ul.replaceChildren();

    for (const p of PAINTINGS) {
      const li = document.createElement('li');
      const pct = Store.get('shedevry:pct:' + p.id) || 0;
      li.className = p.id === currentId ? 'on' : '';
      li.innerHTML = `<canvas width="64" height="44"></canvas><div><b>${p.title}</b><small>${p.author}, ${p.year}</small></div><i aria-hidden="true"><span style="width:${pct}%"></span></i>`;

      // Превью — необязательная часть карточки: ошибка canvas не должна скрыть остальные картины.
      try {
        const thumb = li.querySelector('canvas');
        const ctx = thumb?.getContext('2d');
        if (ctx) {
          const [a, b] = p.palette || ['#40352a', '#18130f'];
          const gradient = ctx.createLinearGradient(0, 0, 64, 44);
          gradient.addColorStop(0, a);
          gradient.addColorStop(1, b);
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, 64, 44);

          const preview = (p.id === currentId && currentImage) ? currentImage : Art.peek(p.id);
          if (preview) {
            try { ctx.drawImage(preview, 0, 0, 64, 44); }
            catch (error) { console.warn(`Не удалось отобразить миниатюру ${p.id}:`, error); }
          }
        }
      } catch (error) {
        console.warn(`Не удалось подготовить карточку ${p.id}:`, error);
      }

      li.addEventListener('click', () => onPick(p));
      ul.append(li);
    }
  },

  fact: f => (typeof f === 'string' ? { title: '', desc: f } : f),

  info(p, n) {                                                        // справа — только заголовки; полный факт открывается по нажатию
    const cur = LEVELS.findIndex(l => l.n === n);
    const rows = LEVELS.map((l, i) => {
      const label = `<small>${'★'.repeat(i + 1)} ${l.tier}</small>`;
      if (!Store.get(`shedevry:won:${p.id}:${l.n}`)) {
        const hint = i === cur ? 'Откроется, когда соберёте картину' : `Откроется при сборке из ${l.n} деталей`;
        return `<div class="fact lock">${label}<p>🔒 ${hint}</p></div>`;
      }
      const f = this.fact(p.facts[i]);
      return `<button type="button" class="fact fact-button" data-fact-index="${i}" aria-label="Открыть факт: ${f.title || l.tier}">
        ${label}
        <span class="fact-title">${f.title || l.tier}</span>
        <span class="fact-open">Открыть подробнее <span aria-hidden="true">↗</span></span>
      </button>`;
    });
    const heading = this.$('info-heading');
    const info = this.$('info-content');
    if (heading) heading.textContent = p.title;
    if (!info) {
      console.error('Не найден контейнер #info-content для панели фактов.');
      return;
    }
    info.innerHTML = `<p class="meta">${p.author} (${p.life})<br>${p.year}</p><p>${p.about || 'Информация о картине пока не добавлена.'}</p><h3>Интересные детали</h3>` + rows.join('');
    info.querySelectorAll('[data-fact-index]').forEach(button => {
      button.addEventListener('click', () => this.factDialog(p, Number(button.dataset.factIndex)));
    });
  }
};
