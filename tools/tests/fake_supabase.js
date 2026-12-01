/* Поддельный Supabase для проверки сайта в браузере: только то, чем пользуется cloud.js. */
(function () {
  const store = new Map(), meta = new Map(), files = new Map(), saved = [], authL = [];
  window.__store = store; window.__files = files; window.__saved = saved; window.__overlap = 0;
  let clock = Date.parse('2026-12-01T00:00:00Z');
  const stamp = () => new Date(clock += 7).toISOString();
  for (const k in (window.__seed || {})) { store.set(k, window.__seed[k]); meta.set(k, stamp()); }
  const copy = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => {
    if (!isObj(a) || !isObj(b)) return copy(b);
    const o = copy(a);
    for (const k in b) o[k] = k in a ? merge(a[k], b[k]) : copy(b[k]);
    return o;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const USER = { id: '11111111-2222-4333-8444-555555555555', email: 'me@test.ru' };
  const PASS = 'верный-пароль';
  const signedIn = () => { try { return localStorage.getItem('fake:session') === '1'; } catch (e) { return false; } };
  const session = () => ({ access_token: 'token', user: USER });
  const res = (data, error, status) => ({ data: data === undefined ? null : data, error: error || null, status: status || (error ? 400 : 200) });
  const pgErr = (code, message, status) => res(null, { code: code, message: message || code }, status || 400);
  const offline = () => res(null, { message: 'TypeError: Failed to fetch' }, 0);
  const flying = {};
  async function busy(path, fn) {
    if (flying[path]) window.__overlap++;
    flying[path] = 1;
    await wait(40);
    try { return fn(); } finally { flying[path] = 0; }
  }
  const thenable = (fn) => ({ then: (ok, bad) => fn().then(ok, bad) });

  function query() {
    const q = { op: 'select', cols: '', filters: [], range: null, maybe: false, row: null };
    const b = {
      select(cols) { if (q.op === 'select') q.cols = cols; return b; },
      order() { return b; },
      range(a, z) { q.range = [a, z]; return b; },
      in(col, list) { q.filters.push((p) => list.indexOf(p) >= 0); return b; },
      eq(col, v) { q.filters.push((p) => p === v); return b; },
      maybeSingle() { q.maybe = true; return b; },
      single() { return b; },
      upsert(row) { q.op = 'upsert'; q.row = row; return b; },
      delete() { q.op = 'delete'; return b; },
      then(ok, bad) { return run(q).then(ok, bad); }
    };
    return b;
  }
  async function run(q) {
    if (window.__down) return offline();
    if (window.__noTable) return pgErr('PGRST205', "Could not find the table 'public.docs' in the schema cache", 404);
    if (!signedIn()) return pgErr('42501', 'permission denied for table docs', 401);
    if (q.op === 'select' && window.__hang) return new Promise(() => {});
    await wait(5);
    if (q.op === 'upsert') {
      const path = q.row.path;
      if (q.row.owner !== USER.id) return pgErr('42501', 'row-level security', 403);
      if (!/^(topics|content)\/[A-Za-z0-9_-]{1,80}$/.test(path)) return pgErr('23514', 'check constraint');
      return busy(path, () => {
        store.set(path, copy(q.row.data)); meta.set(path, stamp());
        return res({ data: copy(store.get(path)), updated_at: meta.get(path) }, null, 201);
      });
    }
    let paths = Array.from(store.keys()).sort().filter((p) => q.filters.every((f) => f(p)));
    if (q.op === 'delete') { paths.forEach((p) => { store.delete(p); meta.delete(p); }); return res(null, null, 204); }
    if (q.range) paths = paths.slice(q.range[0], q.range[1] + 1);
    const cols = q.cols.split(',').map((s) => s.trim());
    const rows = paths.map((p) => { const full = { path: p, data: copy(store.get(p)), updated_at: meta.get(p) }, o = {}; cols.forEach((c) => { o[c] = full[c]; }); return o; });
    return res(q.maybe ? rows[0] || null : rows);
  }

  async function rpcRun(name, args) {
    if (window.__down) return offline();
    if (window.__noTable) return pgErr('PGRST202', 'Could not find the function public.' + name, 404);
    if (name === 'connection_test') { await wait(30); return res('a'.repeat(window.__short ? 2000 : 96000)); }
    if (!signedIn()) return pgErr('42501', 'permission denied for function ' + name, 401);
    if (name !== 'merge_doc') return pgErr('PGRST202', 'no function', 404);
    const path = args.p_path;
    return busy(path, () => {
      if (window.__fail) return pgErr('23514', 'new row violates check constraint');
      if (!store.has(path)) return pgErr('P0002', 'no_document');
      store.set(path, merge(store.get(path), args.p_patch)); meta.set(path, stamp());
      return res([{ data: copy(store.get(path)), updated_at: meta.get(path) }]);
    });
  }

  const PIX = 'data:image/gif;base64,R0lGODlhAQABAIAAAP+KCgAAACwAAAAAAQABAAACAkQBADs=';
  const idOf = (p) => p.split('/')[1];
  const bucket = () => ({
    createSignedUrls: async (paths) => {
      if (window.__down) return offline();
      if (!signedIn()) return pgErr('403', 'Unauthorized', 403);
      return res(paths.map((p) => (files.has(idOf(p)) && p.indexOf(USER.id + '/') === 0 ? { path: p, signedUrl: PIX, error: null } : { path: p, signedUrl: null, error: 'Object not found' })));
    },
    upload: async (path, blob, opts) => {
      if (window.__down) return offline();
      if (path.indexOf(USER.id + '/') !== 0) return pgErr('403', 'new row violates row-level security policy', 403);
      if (window.__full) return pgErr('53100', 'quota', 400);
      files.set(idOf(path), { size: blob.size, type: opts && opts.contentType });
      return res({ path: path });
    },
    remove: async (paths) => { paths.forEach((p) => files.delete(idOf(p))); return res([]); }
  });

  window.supabase = {
    createClient: (url, key, opts) => {
      window.__clientArgs = [url, key, opts];
      return {
        from: () => query(),
        rpc: (name, args) => thenable(() => rpcRun(name, args)),
        storage: { from: bucket },
        auth: {
          getSession: async () => res({ session: signedIn() ? session() : null }),
          signInWithPassword: async ({ email, password }) => {
            await wait(20);
            if (window.__down) return { data: { session: null, user: null }, error: { message: 'Failed to fetch', status: 0 } };
            if (email === USER.email && password === PASS) { localStorage.setItem('fake:session', '1'); return res({ session: session(), user: USER }); }
            return { data: { session: null, user: null }, error: { message: 'Invalid login credentials', status: 400 } };
          },
          signOut: async () => { localStorage.removeItem('fake:session'); authL.forEach((f) => f('SIGNED_OUT', null)); return { error: null }; },
          onAuthStateChange: (cb) => { authL.push(cb); return { data: { subscription: { unsubscribe() {} } } }; }
        }
      };
    }
  };

  /* «другое устройство» меняет запись прямо в базе; сайт узнаёт об этом при следующей сверке */
  window.__db = {
    doc: (path) => ({
      update: async (v) => { store.set(path, merge(store.get(path), v)); meta.set(path, stamp()); window.dispatchEvent(new Event('online')); },
      set: async (v) => { store.set(path, copy(v)); meta.set(path, stamp()); window.dispatchEvent(new Event('online')); }
    })
  };

  /* прямые запросы кнопки «Проверить связь» */
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts) => {
    const u = String(url);
    if (u.indexOf('.supabase.co/') < 0) return realFetch(url, opts);
    window.__probes = (window.__probes || []).concat([{ url: u, headers: Object.assign({}, opts && opts.headers) }]);
    if (window.__down) { await wait(30); throw new TypeError('Load failed'); }
    const signal = opts && opts.signal;
    if (u.indexOf('/auth/v1/health') > 0) { await wait(10); return new Response('{"version":"x","name":"GoTrue"}', { status: 200 }); }
    if (window.__noTable) return new Response('{"code":"PGRST202"}', { status: 404 });
    const size = window.__stall ? 14000 : window.__short ? 2000 : 96000;
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('"' + 'a'.repeat(size - 2) + '"'));
        if (window.__stall) { if (signal) signal.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError'))); return; }
        c.close();
      }
    });
    return new Response(stream, { status: 200 });
  };

  /* скачивания: вместо файла запоминаем, что было бы сохранено */
  const blobs = new Map(), make = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => { const u = make(b); blobs.set(u, b); return u; };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && blobs.has(this.href)) { const name = this.download; blobs.get(this.href).text().then((t) => saved.push({ filename: name, data: t })); return; }
    return click.call(this);
  };
})();
