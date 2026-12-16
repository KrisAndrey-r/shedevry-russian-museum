// Хранилище: заменяет серверную часть (NestJS + PostgreSQL) — данные лежат в localStorage браузера
const Store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } }
};
