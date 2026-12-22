(function () {
'use strict';
const LIBS = ['vendor/supabase.js'];
const BUCKET = 'photos';
const cfg = window.STUDY_CONFIG || {};
const address = String(cfg.url || '').trim().replace(/\/+$/, '');
const key = String(cfg.key || '').trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const copy = (v) => JSON.parse(JSON.stringify(v));
let leaving = false;
const goodId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
function limit(p, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej({ code: 'unavailable', message: 'timeout' }), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}
function toError(res) {
  const e = (res && res.error) || {};
  const status = Number((res && res.status) || e.status || e.statusCode || 0);
  const text = String(e.message || '');
  let code = 'unknown';
  if (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || /bucket not found/i.test(text)) code = 'setup';
  else if (e.code === 'P0002') code = 'not_found';
  else if (e.code === '23514') code = 'invalid_argument';
  else if (e.code === '53100' || e.code === '25006') code = 'quota_exceeded';
  else if (status === 413 || /too large|exceeded the maximum/i.test(text)) code = 'too_large';
  else if (status === 429) code = 'rate_limited';
  else if (status === 401 || status === 403 || e.code === '42501' || e.code === 'PGRST301') code = 'revoked';
  else if (!status || status >= 500 || /failed to fetch|networkerror|load failed|timeout/i.test(text)) code = 'unavailable';
  return { code: code, message: text };
}
function isSecret(k) {
  if (/^sb_secret_/i.test(k)) return true;
  const part = k.split('.')[1];
  if (!part) return false;
  try { return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) { return false; }
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* без него сайт работает как раньше */ }); });
}

const BUILD = ((document.querySelector('meta[name=build]') || {}).content || '').trim();
let freshAt = 0, freshBar = null;
async function freshCheck() {
  if (!BUILD || freshBar || document.visibilityState !== 'visible' || Date.now() - freshAt < 20000) return;
  freshAt = Date.now();
  try {
    const r = await fetch('sw.js', { cache: 'no-store' });
    const m = r.ok && /VERSION = '([0-9a-f]{12})'/.exec(await r.text());
    if (m && m[1] !== BUILD && !freshBar) freshShow();
  } catch (e) { /* нет сети — проверим в другой раз */ }
}
function freshShow() {
  freshBar = el('div', { id: 'fresh', role: 'status', style: 'position:fixed;z-index:190;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translateX(-50%);display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:8px 8px 8px 18px;border-radius:999px;background:#2A1608;color:#FBEFDC;border:1px solid rgba(255,138,10,.55);box-shadow:0 8px 30px rgba(0,0,0,.6);font:600 15px/1.25 var(--body,system-ui,sans-serif)' });
  const b = el('button', { type: 'button', style: 'flex:none;min-height:44px;padding:0 18px;border:0;border-radius:999px;background:#FF8A0A;color:#1F0C00;font:inherit;font-weight:700;cursor:pointer' }, 'Обновить');
  b.addEventListener('click', async () => {
    b.disabled = true; b.textContent = 'Обновляю…';
    await limit(Promise.all(['./', 'config.js', 'cloud.js'].map((u) => fetch(u, { cache: 'reload' }))), 8000).catch(() => {});
    location.reload();
  });
  freshBar.append(el('span', null, 'Сайт обновился'), b);
  document.body.appendChild(freshBar);
}
document.addEventListener('visibilitychange', freshCheck);
window.addEventListener('pageshow', (e) => { if (e.persisted) freshCheck(); });
setInterval(freshCheck, 300000);
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) setTimeout(freshCheck, 12000);

const IDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = limit(new Promise((res, rej) => {
    let r;
    try { r = indexedDB.open('study-offline', 1); } catch (e) { rej(e); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }), 2500));
  const run = (mode, fn) => open().then((db) => new Promise((res, rej) => {
    const t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
    t.oncomplete = () => res(q && q.result);
    t.onerror = t.onabort = () => rej(t.error);
  }));
  return {
    get: (k) => run('readonly', (st) => st.get(k)).catch(() => undefined),
    set: (k, v) => run('readwrite', (st) => st.put(v, k)).catch(() => {}),
    del: (k) => run('readwrite', (st) => st.delete(k)).catch(() => {}),
    range: (prefix) => open().then((db) => new Promise((res, rej) => {
      const out = [], t = db.transaction('kv', 'readonly');
      const q = t.objectStore('kv').openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      q.onsuccess = () => { const c = q.result; if (c) { out.push(c.value); c.continue(); } };
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error);
    })).catch(() => null),
    ok: () => open().then(() => true, () => false)
  };
})();
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(a, b) {
  if (!isObj(a) || !isObj(b)) return b === undefined ? b : copy(b);
  const o = copy(a);
  for (const k in b) o[k] = k in a ? deepMerge(a[k], b[k]) : copy(b[k]);
  return o;
}
function keptUser() {
  try {
    const o = JSON.parse(localStorage.getItem('study:auth') || 'null') || {};
    const u = o.user || (o.currentSession && o.currentSession.user);
    return u && typeof u.id === 'string' && /^[0-9a-f-]{36}$/i.test(u.id) ? u.id : '';
  } catch (e) { return ''; }
}

const CSS = '.cloud{position:fixed;inset:0;z-index:200;overflow-y:auto;display:flex;padding:24px max(16px,env(safe-area-inset-right,0px)) 24px max(16px,env(safe-area-inset-left,0px));background:linear-gradient(172deg,#FF8A0A 0%,#F25C00 26%,#A63700 46%,#481600 66%,#080402 88%)}' +
  '.cloud[hidden]{display:none}' +
  '.cloud form,.cloud .box{margin:auto;width:100%;max-width:380px;display:flex;flex-direction:column;gap:14px;padding:22px 18px 24px;background:var(--page,#FBEFDC);color:var(--ink,#1F0C00);border:3px solid var(--ink,#1F0C00);border-radius:14px 30px 16px 34px;box-shadow:8px 9px 0 rgba(10,4,0,.55);font-family:var(--body,system-ui,sans-serif)}' +
  '.cloud h1{margin:0;font-family:var(--head,system-ui,sans-serif);font-size:30px;line-height:1.1}' +
  '.cloud p{margin:0;font-size:15px;line-height:1.45;overflow-wrap:anywhere}' +
  '.cloud .say{font-weight:600}.cloud .bad{color:var(--red,#B3141D)}';
let screen = null;
function el(tag, attrs, text) {
  const n = document.createElement(tag);
  for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
  if (text) n.textContent = text;
  return n;
}
function show(node) {
  if (!screen) {
    document.head.appendChild(el('style', null, CSS));
    screen = el('div', { class: 'cloud', id: 'cloud' });
    document.body.appendChild(screen);
  }
  screen.hidden = false;
  screen.replaceChildren(node);
}
const hide = () => { if (screen) { screen.hidden = true; screen.replaceChildren(); } };
function message(text, again) {
  const box = el('div', { class: 'box' });
  box.append(el('h1', null, 'Моя учёба'), el('p', { class: 'say', role: 'alert' }, text));
  if (again) {
    const b = el('button', { type: 'button', class: 'btn' }, 'Обновить страницу');
    b.addEventListener('click', () => location.reload());
    box.appendChild(b);
  }
  show(box);
}

const sec = (ms) => (ms / 1000).toFixed(1).replace('.', ',');
const kb = (n) => Math.round(n / 1000);
async function probe(path, opts, need) {
  const ctrl = new AbortController(), from = Date.now();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let got = 0, status = 0;
  try {
    const r = await fetch(address + path, Object.assign({ signal: ctrl.signal, cache: 'no-store' }, opts));
    status = r.status;
    if (r.body && r.body.getReader) {
      const reader = r.body.getReader();
      for (;;) { const part = await reader.read(); if (part.done) break; got += part.value.length; }
    } else got = (await r.text()).length;
    return { ok: r.ok && got >= need, status: status, got: got, ms: Date.now() - from };
  } catch (e) {
    return { ok: false, status: status, got: got, ms: Date.now() - from, why: ctrl.signal.aborted ? 'timeout' : 'error' };
  } finally { clearTimeout(timer); }
}
async function testLink() {
  const auth = { apikey: key };
  const now = new Date().toTimeString().slice(0, 5);
  const small = await probe('/auth/v1/health', { headers: auth }, 2);
  if (!small.ok) {
    if (small.status === 401 || small.status === 403) return { ok: false, text: 'Supabase не принял ключ. Проверь адрес и ключ в config.js.' };
    return { ok: false, text: now + '. Шаг 1 из 2: даже маленький запрос до Supabase не дошёл' + (small.why === 'timeout' ? ' за 15 с.' : ' (соединение сорвалось через ' + sec(small.ms) + ' с).') + ' Проверь интернет и не стоит ли проект на паузе.' };
  }
  const big = await probe('/rest/v1/rpc/connection_test', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth), body: '{}' }, 90000);
  if (big.ok) return { ok: true, text: now + '. Связь есть: ' + kb(big.got) + ' КБ получены за ' + sec(big.ms) + ' с.' };
  if (big.status === 404) return { ok: false, text: 'До Supabase достучаться получается, но setup.sql ещё не запускали.' };
  if (big.status === 400) return { ok: true, text: now + '. Связь есть: маленький запрос прошёл за ' + sec(small.ms) + ' с. Большую проверку в этот час уже запускали много раз — повтори её позже.' };
  return { ok: false, text: now + '. Шаг 1 из 2 прошёл: маленький запрос за ' + sec(small.ms) + ' с. Шаг 2 оборвался: из 96 КБ пришло ' + kb(big.got) + ' КБ' + (big.why === 'timeout' ? ', дальше 15 с тишина.' : ' за ' + sec(big.ms) + ' с.') + ' Так выглядит ограничение, когда соединение режут после первых килобайт.' };
}

function askPassword(client) {
  return new Promise((done) => {
    const form = el('form', { novalidate: '' });
    const field = (label, type, name, auto) => {
      const l = el('label', { class: 'field' }, label);
      const i = el('input', { type: type, name: name, id: 'cloud-' + name, autocomplete: auto });
      l.appendChild(i);
      return { label: l, input: i };
    };
    const mail = field('Почта', 'email', 'email', 'username');
    const pass = field('Пароль', 'password', 'password', 'current-password');
    const enter = el('button', { type: 'submit', class: 'btn' }, 'Войти');
    const check = el('button', { type: 'button', class: 'btn line small' }, 'Проверить связь');
    const say = el('p', { class: 'say', role: 'status', 'aria-live': 'polite' });
    const tell = (text, bad) => { say.textContent = text; say.className = bad ? 'say bad' : 'say'; };
    check.addEventListener('click', async () => {
      check.disabled = true; tell('Проверяю связь…');
      const r = await testLink();
      tell(r.text, !r.ok); check.disabled = false;
    });
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!mail.input.value.trim() || !pass.input.value) { tell('Впиши почту и пароль.', true); return; }
      enter.disabled = true; tell('Вхожу…');
      let res;
      try { res = await limit(client.auth.signInWithPassword({ email: mail.input.value.trim(), password: pass.input.value }), 20000); }
      catch (e) { res = { error: { message: 'Failed to fetch' } }; }
      enter.disabled = false;
      if (res.error) {
        const t = String(res.error.message || '');
        tell(/invalid login/i.test(t) ? 'Неверная почта или пароль.'
          : /not confirmed/i.test(t) ? 'Почта не подтверждена. Создай пользователя заново с галочкой Auto Confirm User.'
          : /fetch|network|load failed|timeout/i.test(t) ? 'Нет связи с Supabase. Нажми «Проверить связь».'
          : 'Войти не получилось: ' + t, true);
        return;
      }
      pass.input.value = '';
      done(res.data.session);
    });
    form.append(el('h1', null, 'Моя учёба'), el('p', null, 'Вход в твои записи.'), mail.label, pass.label, enter, check, say);
    show(form);
  });
}

function makeStore(client, userId, keptMode) {
  const cache = new Map();
  const listeners = { topics: new Set(), content: new Set() };
  const wrote = new Map();
  const signed = new Map();
  let seq = 0, loaded = false, running = null, again = false, retry = 0;
  const KEEP = 'cache:' + userId, OUTP = 'out:' + userId + ':';
  const writing = new Set();
  let outbox = [], offline = false, said = '', keepTimer = 0, synced = false, idbOk = false;
  const NEVER = ['too_large', 'invalid_argument', 'not_found'];
  const queued = (path) => outbox.some((o) => o.path === path);
  const isNet = (e) => !!e && e.code === 'unavailable';
  function net() {
    const d = { offline: offline, pending: outbox.length }, k = JSON.stringify(d);
    if (k === said) return;
    said = k;
    window.dispatchEvent(new CustomEvent('study:net', { detail: d }));
  }
  function keep(now) {
    clearTimeout(keepTimer);
    if (leaving) return;
    keepTimer = setTimeout(() => { if (!leaving) IDB.set(KEEP, Array.from(cache, ([path, v]) => ({ path: path, data: v.data, rev: v.rev }))); }, now ? 0 : 300);
  }
  const goodOp = (o) => o && typeof o.key === 'string' && typeof o.path === 'string' && /^(set|update|delete)$/.test(o.kind);
  function local(op) {
    const cur = cache.get(op.path);
    if (op.kind === 'delete') { cache.delete(op.path); return; }
    cache.set(op.path, { data: op.kind === 'set' ? copy(op.value) : deepMerge(cur ? cur.data : {}, op.value), rev: 'local' });
  }
  async function load() {
    idbOk = await IDB.ok();
    if (!idbOk) { net(); return; }
    const rows = await IDB.get(KEEP), ops = await IDB.range(OUTP);
    if (Array.isArray(rows)) rows.forEach((r) => { if (r && typeof r.path === 'string') cache.set(r.path, { data: r.data, rev: r.rev }); });
    outbox = (ops || []).filter(goodOp);
    outbox.forEach(local);
    if (cache.size) loaded = true;
    net();
  }
  const table = () => client.from('docs');
  const groupOf = (path) => path.slice(0, path.indexOf('/'));
  const folder = userId + '/';

  function snapshot(name) {
    const docs = [];
    cache.forEach((v, path) => { if (groupOf(path) === name) docs.push({ id: path.slice(name.length + 1), data: () => copy(v.data) }); });
    return { docs: docs, empty: !docs.length, metadata: { fromCache: !synced } };
  }
  function emit(name) {
    listeners[name].forEach((l) => { try { l.next(snapshot(name)); } catch (e) { setTimeout(() => { throw e; }, 0); } });
  }

  async function sign(ids) {
    if (!ids.length) return;
    try {
      const res = await limit(client.storage.from(BUCKET).createSignedUrls(ids.map((id) => folder + id), 86400), 10000);
      if (res.error) return;
      res.data.forEach((r, i) => { if (r.signedUrl && !r.error) signed.set(ids[i], { url: r.signedUrl, at: Date.now() }); });
    } catch (e) { /* ссылки подпишутся при следующей сверке */ }
  }
  function photosIn(rows) {
    const out = new Set();
    rows.forEach((r) => {
      const items = (r.data && r.data.items) || {};
      for (const k in items) if (items[k] && Array.isArray(items[k].photos)) items[k].photos.forEach((id) => { if (goodId(id)) out.add(id); });
    });
    return Array.from(out);
  }
  const needsLink = (id) => !signed.has(id) || Date.now() - signed.get(id).at > 12 * 3600 * 1000;

  async function readIndex() {
    const rows = [];
    for (let from = 0; ; from += 500) {
      const res = await limit(table().select('path, updated_at').order('path').range(from, from + 499), 15000);
      if (res.error) throw toError(res);
      rows.push.apply(rows, res.data);
      if (res.data.length < 500) return rows;
    }
  }
  async function send(op) {
    const p = op.kind === 'set' ? table().upsert({ owner: userId, path: op.path, data: op.value }, { onConflict: 'owner,path' }).select('data, updated_at').single()
      : op.kind === 'update' ? client.rpc('merge_doc', { p_path: op.path, p_patch: op.value })
      : table().delete().eq('path', op.path);
    const res = await limit(p, 12000);
    if (res.error) throw toError(res);
    return op.kind === 'update' ? res.data[0] : res.data;
  }
  async function flushNow() {
    if (idbOk) {
      const ops = await IDB.range(OUTP);
      if (ops) {
        const have = new Set(ops.map((o) => o && o.key));
        outbox = ops.filter(goodOp).concat(outbox.filter((o) => writing.has(o.key) && !have.has(o.key))).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      }
    }
    while (outbox.length) {
      const op = outbox[0];
      try { await send(op); } catch (e) {
        if (!NEVER.includes(e && e.code)) throw e;
        window.dispatchEvent(new CustomEvent('study:dropped', { detail: { path: op.path, code: e.code } }));
      }
      outbox.shift();
      await IDB.del(op.key);
      net();
    }
  }
  const flush = () => (outbox.length || idbOk ? (navigator.locks && navigator.locks.request ? navigator.locks.request('study-flush:' + userId, flushNow) : flushNow()) : Promise.resolve());
  async function syncOnce() {
    await flush();
    const mark = seq;
    const index = await readIndex();
    const want = index.filter((r) => !cache.has(r.path) || cache.get(r.path).rev !== r.updated_at).map((r) => r.path);
    const got = [];
    for (let i = 0; i < want.length; i += 60) {
      const res = await limit(table().select('path, data, updated_at').in('path', want.slice(i, i + 60)), 30000);
      if (res.error) throw toError(res);
      got.push.apply(got, res.data);
    }
    const all = got.concat(Array.from(cache, ([path, v]) => ({ path: path, data: v.data })));
    const links = photosIn(all).filter(needsLink);
    await sign(links);
    const changed = new Set(links.length ? ['content'] : []);
    const mine = (path) => (wrote.get(path) || 0) > mark;
    got.forEach((r) => {
      if (mine(r.path) || queued(r.path) || !listeners[groupOf(r.path)]) return;
      cache.set(r.path, { data: r.data, rev: r.updated_at });
      changed.add(groupOf(r.path));
    });
    const alive = new Set(index.map((r) => r.path));
    cache.forEach((v, path) => { if (!alive.has(path) && !mine(path) && !queued(path)) { cache.delete(path); changed.add(groupOf(path)); } });
    offline = false;
    net();
    keep();
    if (!loaded || !synced) { loaded = true; synced = true; emit('content'); emit('topics'); }
    else ['content', 'topics'].forEach((n) => { if (changed.has(n)) emit(n); });
  }
  function sync() {
    if (running) { again = true; return running; }
    clearTimeout(retry);
    running = syncOnce().then(
      () => { hide(); },
      async (e) => {
        if (isNet(e)) { offline = true; net(); }
        if (e && e.code === 'revoked' && keptMode) { offline = true; net(); return; }
        if (e && e.code === 'setup') { message('В базе нет таблицы для записей. Запусти setup.sql в Supabase (шаг 2 инструкции) и обнови страницу.', true); return; }
        if (e && e.code === 'revoked') {
          const s = await client.auth.getSession();
          if (!s.data.session) location.reload();
        }
        if (!loaded) retry = setTimeout(sync, 5000);
      }
    ).then(() => {
      running = null;
      if (again) { again = false; sync(); }
    });
    return running;
  }

  async function apply(path, row, local) {
    wrote.set(path, ++seq);
    if (row) cache.set(path, { data: row.data, rev: row.updated_at });
    else cache.delete(path);
    if (row && !local) await sign(photosIn([{ data: row.data }]).filter(needsLink));
    keep(local);
    if (loaded) emit(groupOf(path));
  }
  async function write(op) {
    if (!outbox.length) {
      try {
        const row = await send(op);
        await apply(op.path, op.kind === 'delete' ? null : row);
        if (offline) { offline = false; net(); }
        return;
      } catch (e) {
        if (!isNet(e)) throw e;
        offline = true;
      }
    }
    op.key = OUTP + String(Date.now()).padStart(15, '0') + '-' + Math.random().toString(36).slice(2, 8);
    writing.add(op.key);
    outbox.push(op);
    await IDB.set(op.key, op);
    writing.delete(op.key);
    local(op);
    await apply(op.path, cache.has(op.path) ? { data: cache.get(op.path).data, updated_at: 'local' } : null, true);
    net();
    if (!offline) sync();
  }
  const checked = async (request) => {
    const res = await request;
    if (res.error) throw toError(res);
    return res;
  };
  const db = {
    doc: (path) => ({
      get: async () => {
        const kept = () => ({ exists: cache.has(path), data: () => (cache.has(path) ? copy(cache.get(path).data) : undefined) });
        if (offline || queued(path)) return kept();
        try {
          const res = await checked(limit(table().select('data').eq('path', path).maybeSingle(), 12000));
          return { exists: !!res.data, data: () => (res.data ? copy(res.data.data) : undefined) };
        } catch (e) {
          if (isNet(e)) return kept();
          throw e;
        }
      },
      set: (value) => write({ kind: 'set', path: path, value: copy(value) }),
      update: (patch) => write({ kind: 'update', path: path, value: copy(patch) }),
      delete: () => write({ kind: 'delete', path: path })
    }),
    collection: (name) => {
      const api = {
        limit: () => api,
        onSnapshot: (next, error) => {
          const l = { next: next, error: error };
          listeners[name].add(l);
          if (loaded) setTimeout(() => next(snapshot(name)), 0);
          else setTimeout(sync, 0);
          return () => listeners[name].delete(l);
        }
      };
      return api;
    }
  };

  const assets = {
    urlFor: (id) => (signed.has(id) ? signed.get(id).url : ''),
    upload: async (blob, opts) => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      const type = (opts && opts.type) || blob.type || 'image/jpeg';
      const res = await client.storage.from(BUCKET).upload(folder + id, blob, { contentType: type, upsert: false });
      if (res.error) {
        const e = toError(res);
        throw e.code === 'quota_exceeded' ? { code: 'quota_or_state' } : e;
      }
      await sign([id]);
      return { id: id, url: assets.urlFor(id) || URL.createObjectURL(blob), sizeBytes: blob.size, contentType: type };
    },
    delete: async (id) => {
      const res = await client.storage.from(BUCKET).remove([folder + id]);
      if (res.error) throw toError(res);
      signed.delete(id);
    }
  };

  let last = 0;
  const refresh = () => {
    if (document.visibilityState !== 'visible' || !loaded || Date.now() - last < 4000) return;
    last = Date.now();
    sync();
  };
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('online', () => { last = 0; if (loaded) refresh(); else sync(); });
  setInterval(refresh, 60000);

  return { db: db, assets: assets, ready: load().then(() => { if (loaded) setTimeout(sync, 0); }) };
}

const downloads = {
  save: async ({ filename, data }) => {
    const type = /\.json$/.test(filename) ? 'application/json' : 'text/markdown;charset=utf-8';
    const url = URL.createObjectURL(new Blob([data], { type: type }));
    const a = el('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
};

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = el('script', { src: src });
    s.onload = () => (window.supabase ? res() : rej(new Error('empty')));
    s.onerror = () => { s.remove(); rej(new Error('network')); };
    document.head.appendChild(s);
  });
}
let client = null, userNow = '';
async function start() {
  if (!/^https:\/\/[^\s/]+$/i.test(address) || !key || /ВСТАВЬ/i.test(address + key)) {
    message('Сайт ещё не подключён к базе: впиши адрес проекта и ключ в файл config.js (шаг 4 инструкции).');
    return new Promise(() => {});
  }
  if (isSecret(key)) {
    message('Стоп: в config.js секретный ключ. Он открывает всю базу любому, кто его увидит. Замени его на publishable key, а секретный в Supabase удали и выпусти новый.');
    return new Promise(() => {});
  }
  for (let i = 0; !window.supabase && i < LIBS.length; i++) {
    try { await limit(loadScript(LIBS[i]), 20000); } catch (e) { /* пробуем запасной адрес */ }
  }
  if (!window.supabase) {
    message('Не загрузилась библиотека Supabase. Проверь интернет и обнови страницу.', true);
    return new Promise(() => {});
  }
  client = window.supabase.createClient(address, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'study:auth' } });
  const found = await client.auth.getSession();
  let session = found.data && found.data.session;
  const noNet = !navigator.onLine || (found.error && (found.error.name === 'AuthRetryableFetchError' || !found.error.status));
  const keptMode = !session && !!keptUser() && noNet;
  if (keptMode) session = { user: { id: keptUser() } };
  if (!session) session = await askPassword(client);
  hide();
  userNow = session.user.id;
  client.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') location.reload(); });
  const store = makeStore(client, session.user.id, keptMode);
  await store.ready;
  return { db: store.db, assets: store.assets, downloads: downloads };
}
const started = new Promise((res) => {
  const go = () => start().then(res, (e) => { message('Сайт не запустился: ' + ((e && e.message) || 'неизвестная ошибка'), true); });
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
});

window.studyCloud = {
  use: async (name) => {
    await wait(0);
    const api = await started;
    return api[name] || null;
  },
  storageNote: 'Записи хранятся в твоей базе Supabase. Иногда скачивай копию, чтобы она была и у тебя.',
  signOut: async () => {
    try {
      Object.keys(localStorage).filter((k) => k.indexOf('study:draft:') === 0).forEach((k) => localStorage.removeItem(k));
    } catch (e) { /* черновиков нет */ }
    leaving = true;
    const wipe = async () => {
      if (!userNow) return;
      await IDB.del('cache:' + userNow);
      const ops = await IDB.range('out:' + userNow + ':');
      for (const o of ops || []) await IDB.del(o.key);
    };
    await wipe();
    if (client) await client.auth.signOut({ scope: 'local' });
    await wipe();
    location.reload();
  }
};
})();
