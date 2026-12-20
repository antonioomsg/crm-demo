(() => {
  const SB = 'https://dpmfvzshhdwyahbyjcoq.supabase.co';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwbWZ2enNoaGR3eWFoYnlqY29xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNDkxNzAsImV4cCI6MjExMTgyNTE3MH0.NiIwc4p9qwRdHrNT_lY1r3JXAJJzRFc8J2ZOk2TBUoI';
  const form = document.getElementById('gate');
  const em = document.getElementById('em');
  const pw = document.getElementById('pw');
  const err = document.getElementById('err');
  const go = document.getElementById('go');
  const pre = (new URLSearchParams(location.search).get('u') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
  if (pre) { em.value = pre; pw.focus(); }
  document.getElementById('show').addEventListener('click', (ev) => {
    const hidden = pw.type === 'password';
    pw.type = hidden ? 'text' : 'password';
    ev.target.textContent = hidden ? 'Ocultar' : 'Mostrar';
    ev.target.setAttribute('aria-pressed', String(hidden));
  });

  async function login(email, password) {
    const r = await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    if (!r.ok) throw new Error('acceso');
    return (await r.json()).access_token;
  }
  const api = (token, path, extra = {}) => fetch(`${SB}/rest/v1/${path}`, { headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Accept-Profile': 'inmo', ...extra } });

  async function registros(token) {
    const m = await api(token, 'miembros?select=empresa_id&order=empresa_id&limit=1').then((r) => r.json());
    if (!Array.isArray(m) || !m.length) throw new Error('sin acceso');
    const out = [];
    for (let from = 0; ; from += 1000) {
      const r = await api(token, `registros?select=tipo,id,datos&empresa_id=eq.${encodeURIComponent(m[0].empresa_id)}&order=tipo,id`, { Range: `${from}-${from + 999}` });
      if (!r.ok) throw new Error('datos');
      const page = await r.json();
      out.push(...page);
      if (page.length < 1000) return out;
    }
  }

  function montar(rows) {
    const D = {};
    for (const { tipo, id, datos } of rows) {
      if (tipo === 'bloque') D[id] = datos.v;
      else (D[tipo] ||= []).push(datos);
    }
    for (const k of Object.keys(D)) if (Array.isArray(D[k]) && D[k].length && D[k][0]._i != null) D[k].sort((a, b) => a._i - b._i).forEach((x) => delete x._i);
    if (!D.meta || !D.users) throw new Error('vacío');
    return D;
  }

  function loadApp(code) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const sc = document.createElement('script');
      sc.src = url;
      sc.onload = () => { URL.revokeObjectURL(url); resolve(); };
      sc.onerror = reject;
      document.body.append(sc);
    });
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    err.textContent = '';
    go.disabled = true; go.textContent = 'Abriendo…';
    try {
      const user = em.value.trim().toLowerCase();
      const token = await login(user.includes('@') ? user : `${user}@demo.invalid`, pw.value);
      pw.value = '';
      const [cod, rows] = await Promise.all([api(token, 'app_codigo?select=codigo&order=creado.desc&limit=1').then((r) => r.json()), registros(token)]);
      if (!cod.length) throw new Error('sin acceso');
      const D = montar(rows);
      await loadApp(cod[0].codigo);
      const red = async (fn, args = {}) => {
        const r = await fetch(`${SB}/rest/v1/rpc/${encodeURIComponent(fn)}`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${token}`, 'Content-Profile': 'inmo', 'Accept-Profile': 'inmo', 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error((j && j.message) || 'No se ha podido completar');
        return j;
      };
      window.InmoApp.mount(D, D.users[0].id, red);
    } catch (e) {
      err.textContent = e.message === 'acceso' ? 'Correo o contraseña incorrectos.' : 'No se ha podido abrir la demostración. Inténtelo de nuevo.';
      go.disabled = false; go.textContent = 'Entrar';
      pw.focus();
    }
  });
})();
