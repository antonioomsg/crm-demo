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

  // Errores con código (acceso, sesion, red, servidor) para que la aplicación sepa qué explicar.
  const fallo = (codigo, mensaje, estado = 0) => Object.assign(new Error(mensaje), { codigo, estado });
  const SIN_RED = 'No hay conexión con el servidor.';

  // Sesión: solo en memoria. La clave de acceso dura una hora y se renueva sola mientras se trabaja.
  let ses = null, renovando = null, correo = '';
  // En Auth, las cuentas de las agencias no llevan el correo de la persona sino un resumen suyo: ese registro se comparte con
  // otra aplicación. La misma cuenta está en inmo._direccion. Las demostraciones (…@demo.invalid) entran con lo que se escribe.
  const direccion = async (c) => (c.endsWith('@demo.invalid') ? c : `${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40)}@inmo.invalid`);
  async function pedirSesion(tipo, cuerpo) {
    let r;
    try { r = await fetch(`${SB}/auth/v1/token?grant_type=${tipo}`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(20000) }); } catch { throw fallo('red', SIN_RED); }
    if (!r.ok) throw r.status >= 500 || r.status === 429 ? fallo('red', SIN_RED, r.status) : fallo(tipo === 'password' ? 'acceso' : 'sesion', 'La sesión ha caducado.', r.status);
    const j = await r.json();
    ses = { token: j.access_token, renovar: j.refresh_token, hasta: Date.now() + (j.expires_in || 3600) * 1000, usuario: j.user || (ses && ses.usuario) || {} };
  }
  const renovar = () => (renovando ||= pedirSesion('refresh_token', { refresh_token: ses.renovar }).finally(() => { renovando = null; }));

  async function pedir(ruta, opc = {}, { espera = 25000, repetir = true } = {}) {
    if (ses.renovar && ses.hasta - Date.now() < 60000) await renovar();
    let r;
    try { r = await fetch(SB + ruta, { ...opc, headers: { apikey: ANON, Authorization: `Bearer ${ses.token}`, ...opc.headers }, signal: AbortSignal.timeout(espera) }); } catch { throw fallo('red', SIN_RED); }
    if (r.status === 401 && repetir && ses.renovar) { await renovar(); return pedir(ruta, opc, { espera, repetir: false }); }
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      if (r.status === 401) throw fallo('sesion', 'La sesión ha caducado.', 401);
      // P0001: mensajes escritos por nosotros en la base de datos. Los demás son técnicos y no se enseñan.
      throw fallo('servidor', j && j.code === 'P0001' && j.message ? j.message : 'No se ha podido completar.', r.status);
    }
    return r;
  }
  // Lo que se queda en este dispositivo sin subir (borradores, fotos y notas de voz) dura 7 días. Se limpia aquí, al abrir la página
  // y para todos los usuarios, porque la aplicación solo llega después de entrar. Los almacenes los crean mod/borradores.js y mod/voz.js.
  const LOCAL = ['inmo-borradores', 'inmo-voz'], DURA = 7 * 864e5;
  const olvidar = (sobra) => Promise.all(LOCAL.map((base) => new Promise((ok) => {
    let r; setTimeout(ok, 3000);
    try { r = indexedDB.open(base); } catch { ok(); return; }
    r.onupgradeneeded = () => r.transaction.abort(); // no existe todavía, y no se crea desde aquí
    r.onerror = (ev) => { ev.preventDefault(); ok(); };
    r.onsuccess = () => {
      const b = r.result, hay = [...b.objectStoreNames], fin = () => { b.close(); ok(); };
      if (!hay.length) { fin(); return; }
      const t = b.transaction(hay, 'readwrite'), quedan = new Set();
      t.oncomplete = t.onabort = fin;
      const recorre = (almacen, fn, luego) => { t.objectStore(almacen).openCursor().onsuccess = (ev) => { const c = ev.target.result; if (!c) { if (luego) luego(); return; } if (fn(c.value)) c.delete(); c.continue(); }; };
      hay.filter((a) => a !== 'trozos').forEach((a) => recorre(a, (x) => { const va = sobra(x); if (!va) quedan.add(x.id); return va; }, a === 'notas' ? () => recorre('trozos', (x) => !quedan.has(x.nota)) : null));
    };
  })));
  olvidar((x) => Date.now() - (x.tocado || x.vivo || 0) > DURA);

  // Avisa de si el servidor contesta: con eso se pone y se quita la franja «Sin conexión». Un archivo que no sube no cuenta: puede ser solo que pesa.
  const vigilar = (p, leer = false) => { const avisar = (bien) => window.dispatchEvent(new CustomEvent('inmo-red', { detail: { bien, leer } })); return p.then((x) => { avisar(true); return x; }, (e) => { if (e.codigo === 'red') avisar(false); throw e; }); };
  const api = (ruta, extra = {}) => pedir(`/rest/v1/${ruta}`, { headers: { 'Accept-Profile': 'inmo', ...extra } });
  const json = { 'Content-Type': 'application/json' };
  const enRuta = (ruta) => ruta.split('/').map(encodeURIComponent).join('/');

  const rpc = async (fn, args = {}) => {
    const r = await pedir(`/rest/v1/rpc/${encodeURIComponent(fn)}`, { method: 'POST', headers: { 'Content-Profile': 'inmo', 'Accept-Profile': 'inmo', ...json }, body: JSON.stringify(args) });
    return r.json().catch(() => null);
  };

  async function registros(empresa) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      let page;
      try { page = await (await api(`registros?select=tipo,id,datos,actualizado&empresa_id=eq.${encodeURIComponent(empresa)}&order=tipo,id`, { Range: `${from}-${from + 999}` })).json(); } catch (e) { if (e.estado === 416) return out; throw e; }
      out.push(...page.map(({ tipo, id, datos, actualizado }) => ({ tipo, id, datos, version: actualizado })));
      if (page.length < 1000) return out;
    }
  }

  // A quien lleva las redes el servidor le manda solo lo suyo, ya recortado. Los demás leen la agencia entera.
  const leerTodo = async (empresa, rol) => (rol === 'redes' ? (await rpc('crm_leer')) || [] : registros(empresa));

  // Lo que la aplicación puede pedir al servidor. Los archivos van al bucket privado, en la carpeta de la empresa.
  const servicio = (empresa, rol) => ({
    empresa, rol, rpc: (fn, args) => vigilar(rpc(fn, args)),
    funcion: (nombre, cuerpo = {}) => pedir(`/functions/v1/inmo-${encodeURIComponent(nombre)}`, { method: 'POST', headers: json, body: JSON.stringify(cuerpo) }, { espera: 60000 }).then((r) => r.json()),
    usuario: { id: ses.usuario.id || '', email: correo },
    leer: () => vigilar(leerTodo(empresa.id, rol), true),
    subir: (ruta, archivo, tipo) => pedir(`/storage/v1/object/inmo/${enRuta(`${empresa.id}/${ruta}`)}`, { method: 'POST', headers: { 'Content-Type': tipo, 'cache-control': 'max-age=3600' }, body: archivo }, { espera: 180000 }).then(() => `${empresa.id}/${ruta}`),
    // A quien lleva las redes, enlaces cortos: si copia uno, a los diez minutos ya no abre nada.
    firmar: async (rutas, segundos) => {
      if (rol === 'redes') segundos = Math.min(segundos, 600);
      const r = await pedir('/storage/v1/object/sign/inmo', { method: 'POST', headers: json, body: JSON.stringify({ expiresIn: segundos, paths: rutas }) });
      return Object.fromEntries((await r.json()).filter((x) => x.signedURL).map((x) => [x.path, `${SB}/storage/v1${x.signedURL}`]));
    },
    borrar: (rutas) => pedir('/storage/v1/object/inmo', { method: 'DELETE', headers: json, body: JSON.stringify({ prefixes: rutas }) }),
    // Primero se borra lo de este dispositivo y luego se avisa al servidor.
    salir: async () => { await olvidar((x) => x.dueno === `${empresa.id}:${ses.usuario.id}`); fetch(`${SB}/auth/v1/logout?scope=local`, { method: 'POST', keepalive: true, headers: { apikey: ANON, Authorization: `Bearer ${ses.token}` } }).catch(() => {}); },
  });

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
      correo = user.includes('@') ? user : `${user}@demo.invalid`;
      await pedirSesion('password', { email: await direccion(correo), password: pw.value });
      pw.value = '';
      const [miembro] = await (await api('miembros?select=empresa_id,rol&order=empresa_id&limit=1')).json();
      if (!miembro && ses.usuario.id) await olvidar((x) => String(x.dueno).endsWith(`:${ses.usuario.id}`)); // lo dice el servidor: ya no está en el equipo
      if (!miembro) throw fallo('permiso', 'Su usuario todavía no tiene ninguna agencia asignada.');
      const [[cod], [empresa], filas] = await Promise.all([
        api('app_codigo?select=codigo&order=creado.desc&limit=1').then((r) => r.json()),
        api(`empresas?select=*&id=eq.${encodeURIComponent(miembro.empresa_id)}`).then((r) => r.json()),
        leerTodo(miembro.empresa_id, miembro.rol),
      ]);
      if (!cod || !empresa) throw fallo('servidor', '');
      await loadApp(cod.codigo);
      const srv = servicio(empresa, miembro.rol);
      await window.InmoApp.mount(filas, srv.usuario.id, rpc, srv);
    } catch (e) {
      err.textContent = e.codigo === 'acceso' ? 'Correo o contraseña incorrectos.' : e.codigo === 'permiso' ? e.message : e.codigo === 'red' ? 'No hay conexión con el servidor. Inténtelo de nuevo.' : 'No se ha podido abrir el programa. Inténtelo de nuevo.';
      go.disabled = false; go.textContent = 'Entrar';
      pw.focus();
    }
  });
})();
