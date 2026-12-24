// Portal de administrador. Página aparte: no carga el programa ni puede leer fichas de ninguna agencia.
// Todo lo que se enseña sale de inmo.admin_panel(), y quién manda lo decide la base de datos en cada llamada.
(() => {
  const SB = 'https://dpmfvzshhdwyahbyjcoq.supabase.co', ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwbWZ2enNoaGR3eWFoYnlqY29xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNDkxNzAsImV4cCI6MjExMTgyNTE3MH0.NiIwc4p9qwRdHrNT_lY1r3JXAJJzRFc8J2ZOk2TBUoI', main = document.getElementById('admin');
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const json = { 'Content-Type': 'application/json' };
  let ses = null, P = null, SERVIDOR = {}, renovando = null;

  // enciende: lo que pasa al encenderlo, dicho antes de hacerlo. falta: por qué todavía no se puede.
  const QUE = {
    altas: { n: 'Alta de agencias', d: 'Crear una agencia real con su dueño y 30 días de prueba.', enciende: 'Podrá crear agencias que guardan datos de clientes de verdad. Antes conviene tener el dominio propio y los textos legales revisados.' },
    errores: { n: 'Aviso de fallos', d: 'Apunta aquí los fallos del programa, sin datos de fincas ni de personas.', enciende: 'Los fallos que tenga cualquier agencia, también las demostraciones, saldrán en esta página.' },
    copias: { n: 'Copia de seguridad', d: 'Cada noche guarda los datos y los archivos en el disco Seagate.', enciende: 'La hace su Mac de madrugada, o al despertarse, con el Seagate conectado. Se guardan las últimas 30.' },
    tareas: { n: 'Tareas automáticas', d: 'Cada cinco minutos: mensajes programados, reintentos e informes.', enciende: 'Desde ahora saldrán solos los mensajes programados y los informes de las agencias reales. En las demostraciones no se envía nada.' },
    correo: { n: 'Correo', d: 'Enviar y recibir correo desde el programa. Cada agencia pone su clave de Resend.', enciende: 'Las agencias podrán conectar su cuenta en «Ajustes», «Cuentas conectadas».' },
    whatsapp: { n: 'WhatsApp', d: 'Enviar y recibir WhatsApp. Cada agencia pone su número de WhatsApp Business.', enciende: 'Las agencias podrán conectar su número. Meta cobra a cada agencia por su uso.' },
    instagram: { n: 'Instagram', d: 'Publicar y contestar mensajes desde el programa.', enciende: 'Las agencias podrán conectar su cuenta profesional de Instagram.' },
    tiktok: { n: 'TikTok', d: 'Publicar vídeos desde el programa.', enciende: 'Las agencias podrán conectar su cuenta. Hasta que TikTok revise la aplicación, los vídeos salen en privado.' },
    transcripcion: { n: 'Notas de voz a texto', d: 'Pasa las notas de voz a texto con un servicio de pago.', enciende: 'Cada nota cuesta dinero, y la voz sale a otra empresa. Además cada agencia tiene que encenderlo en sus ajustes.', falta: () => !SERVIDOR.transcripcion && 'Falta contratar el servicio y poner su clave en el servidor.' },
    traduccion: { n: 'Traducción de fichas', d: 'Traduce títulos y textos con DeepL.', enciende: 'Las agencias podrán traducir sus fichas. El gasto va a la cuenta de DeepL.', falta: () => !SERVIDOR.traduccion && 'Falta abrir la cuenta de DeepL y poner su clave en el servidor.' },
    competencia: { n: 'Lectura de la competencia', d: 'Lee una vez al mes las webs que sigue cada agencia.', enciende: 'La hace su Mac de madrugada. No lee las webs que piden que no se lean con programas.' },
    webs: { n: 'Webs de las agencias', d: 'Pone al día cada noche los archivos de las webs encendidas.', enciende: '', falta: () => 'Falta decidir dónde se alojan. Hasta entonces no se pueden subir.' },
  };
  const SITUACION = { demo: 'Demostración', prueba: 'En prueba', pago: 'Plan de pago', gracia: 'Ha dejado de pagar', gratis: 'Plan gratuito' };
  const dia = (s) => new Date(/^\d{4}-\d\d-\d\d$/.test(s) ? `${s}T12:00:00` : s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const hora = (s) => new Date(s).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  const son = (n, que) => `${n} ${que}${n === 1 ? '' : 's'}`;

  // ---------- servidor ----------
  const fallo = (m, codigo = '') => Object.assign(new Error(m), { codigo });
  async function sesion(tipo, cuerpo) {
    const r = await fetch(`${SB}/auth/v1/token?grant_type=${tipo}`, { method: 'POST', headers: { apikey: ANON, ...json }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(20000) }).catch(() => { throw fallo('No hay conexión con el servidor.', 'red'); });
    if (!r.ok) throw r.status >= 500 || r.status === 429 ? fallo('El servidor no responde. Inténtelo de nuevo en un momento.', 'red') : fallo(tipo === 'password' ? 'Usuario o contraseña incorrectos.' : 'La sesión ha caducado. Vuelva a entrar.', 'sesion');
    const j = await r.json(); ses = { token: j.access_token, renovar: j.refresh_token, hasta: Date.now() + (j.expires_in || 3600) * 1000 };
  }
  async function pedir(ruta, cuerpo, cab = {}) {
    if (ses.hasta - Date.now() < 60000) await (renovando ||= sesion('refresh_token', { refresh_token: ses.renovar }).finally(() => { renovando = null; }));
    const r = await fetch(SB + ruta, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${ses.token}`, ...json, ...cab }, body: JSON.stringify(cuerpo || {}), signal: AbortSignal.timeout(40000) }).catch(() => { throw fallo('No hay conexión con el servidor. Compruebe si se ha hecho antes de repetirlo.', 'red'); });
    const j = await r.json().catch(() => null);
    if (r.status === 401) throw fallo('La sesión ha caducado. Vuelva a entrar.', 'sesion');
    if (!r.ok) throw fallo(j?.code === 'P0001' && j.message ? j.message : 'No se ha podido completar.');
    return j;
  }
  const rpc = (fn, args) => pedir(`/rest/v1/rpc/${fn}`, args, { 'Content-Profile': 'inmo', 'Accept-Profile': 'inmo' });
  const funcion = (cuerpo) => pedir('/functions/v1/inmo-admin', cuerpo);
  const direccion = async (c) => `${[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40)}@inmo.invalid`;
  const leer = async () => { P = await rpc('admin_panel'); };

  // ---------- pantalla ----------
  const interruptor = (i) => {
    const q = QUE[i.clave]; if (!q) return '';
    const falta = q.falta && q.falta(), t = i.trabajo;
    return `<li class="fila"><div><span class="nom" id="n-${i.clave}">${esc(q.n)}</span><p id="d-${i.clave}">${esc(q.d)}</p>${falta ? `<p class="falta">${esc(falta)}</p>` : ''}${t ? `<p class="${t.bien ? '' : 'mal'}">${t.bien ? 'Última vez' : 'Falló'}: ${esc(hora(t.hecho))}. ${esc(t.detalle)}</p>` : ''}</div>
      <button class="sw" type="button" role="switch" aria-checked="${i.activo}" aria-labelledby="n-${i.clave}" aria-describedby="d-${i.clave}" data-act="cambiar" data-k="${i.clave}" ${falta && !i.activo ? 'disabled' : ''}></button></li>`;
  };
  const agencia = (a) => {
    const u = a.uso, cuando = a.situacion === 'prueba' ? ` hasta el ${dia(a.prueba_hasta)}` : a.situacion === 'gracia' ? ` el ${dia(a.baja_desde)}` : '';
    return `<li class="fila agencia"><div><span class="nom">${esc(a.nombre)}</span><p>${esc(SITUACION[a.situacion] || a.situacion)}${esc(cuando)}${a.demo ? '' : `. Alta el ${esc(dia(a.creada))}`}</p>${u ? `<p>${son(u.fincas_activas, 'finca')}, ${son(u.contactos, 'contacto')}, ${son(u.usuarios, 'usuario')}${a.canales.length ? `. Cuentas: ${esc(a.canales.map((c) => QUE[c].n).join(', '))}` : ''}</p>` : ''}</div>
      ${a.demo ? '' : `<div class="acc">${a.situacion === 'pago' ? `<button class="enlace" type="button" data-act="plan" data-k="${esc(a.slug)}" data-plan="gratis">Quitar el plan de pago</button>` : `<button class="enlace" type="button" data-act="plan" data-k="${esc(a.slug)}" data-plan="pago">Poner el plan de pago</button>`}${a.duenos.map((d) => `<button class="enlace" type="button" data-act="clave" data-k="${esc(d.user)}" data-c="${esc(d.correo)}">Contraseña nueva${a.duenos.length > 1 ? ` para ${esc(d.correo)}` : ''}</button>`).join('')}</div>`}</li>`;
  };
  function pintar() {
    const on = (k) => P.interruptores.some((i) => i.clave === k && i.activo), n = P.errores.filter((e) => !e.visto).length, c = P.contacto || {};
    main.innerHTML = `<div class="cab"><h1 tabindex="-1">Administración</h1><button class="enlace" type="button" data-act="salir">Salir</button></div>
      <section class="caja"><h2>Interruptores</h2><p class="gris">Mandan en todas las agencias. Lo apagado no funciona aunque una agencia lo intente.</p><ul>${P.interruptores.map(interruptor).join('')}</ul></section>
      <section class="caja"><h2>Agencias</h2><ul>${P.agencias.map(agencia).join('') || '<li class="fila">Todavía no hay ninguna.</li>'}</ul></section>
      <section class="caja"><h2>Nueva agencia</h2>${on('altas') ? `<form id="alta" novalidate><div class="dos">
        <div><label for="a-nombre">Nombre de la agencia</label><input id="a-nombre" name="nombre" maxlength="120" required></div>
        <div><label for="a-slug">Nombre corto, para la dirección de su web</label><input id="a-slug" name="slug" maxlength="40" autocapitalize="none" spellcheck="false" required></div>
        <div><label for="a-persona">Nombre del dueño</label><input id="a-persona" name="persona" maxlength="120" autocomplete="off" required></div>
        <div><label for="a-correo">Correo del dueño</label><input id="a-correo" name="correo" type="email" autocomplete="off" required></div>
        <div><label for="a-web">Web actual, si tiene</label><input id="a-web" name="web" type="url" placeholder="https://" autocomplete="off"></div></div>
        <p class="mal" role="alert"></p><button class="boton" type="submit">Crear la agencia</button></form>` : '<p class="gris">Encienda «Alta de agencias» para crear una.</p>'}</section>
      <section class="caja"><h2>Fallos${n ? `: ${n} sin ver` : ''}</h2>${P.errores.length ? `<ul>${P.errores.map((e) => `<li class="fila"><div><span class="nom">${esc(e.mensaje)}</span><p>${esc(e.donde)}${e.agencia ? `. ${esc(e.agencia)}` : ''}. ${e.veces === 1 ? 'Una vez' : `${e.veces} veces`}, la última el ${esc(hora(e.ultimo))}${e.visto ? '' : '. Sin ver'}</p></div></li>`).join('')}</ul>${n ? '<button class="enlace" type="button" data-act="vistos">Marcar como vistos</button>' : ''}` : `<p class="gris">${on('errores') ? 'No hay ninguno apuntado.' : 'El aviso está apagado: ahora no se apunta ninguno.'}</p>`}</section>
      <section class="caja"><h2>Contacto para el plan de pago</h2><p class="gris">Es lo que ve una agencia cuando pide cambiar de plan. Vacío, no sale el botón.</p><form id="contacto" novalidate><div class="dos">
        <div><label for="c-correo">Correo</label><input id="c-correo" name="correo" type="email" value="${esc(c.correo)}"></div><div><label for="c-tel">Teléfono</label><input id="c-tel" name="telefono" type="tel" value="${esc(c.telefono)}"></div></div>
        <p class="mal" role="alert"></p><button class="boton" type="submit">Guardar</button></form></section>`;
  }
  const foco = (sel) => { const e = main.querySelector(sel); if (e) e.focus(); };
  const releer = async (sel) => { await leer(); pintar(); if (sel) foco(sel); };

  // Pregunta antes de hacerlo. hacer() devuelve, si quiere, lo que hay que enseñar después.
  function preguntar(titulo, texto, boton, hacer, volver) {
    const d = document.createElement('dialog'); d.setAttribute('aria-labelledby', 'dt');
    d.innerHTML = `<h2 id="dt">${esc(titulo)}</h2><p>${esc(texto)}</p><p class="mal" role="alert"></p><button class="boton" type="button" data-si>${esc(boton)}</button> <button class="enlace" type="button" data-no>Cancelar</button>`;
    document.body.append(d); let ocupado = false;
    d.addEventListener('cancel', (ev) => { if (ocupado) ev.preventDefault(); }); d.addEventListener('close', () => { d.remove(); foco(volver); });
    d.querySelector('[data-no]').onclick = () => { if (!ocupado) d.close(); };
    d.querySelector('[data-si]').onclick = async (ev) => {
      const b = ev.target; if (ocupado) return; ocupado = true; b.disabled = true; d.querySelector('.mal').textContent = '';
      try { const sale = await hacer(); await leer().then(pintar, () => {}); ocupado = false; d.close(); if (sale) ensenar(...sale); } catch (e) { ocupado = false; if (e.codigo === 'sesion') { location.reload(); return; } d.querySelector('.mal').textContent = e.message; b.disabled = false; }
    };
    d.showModal();
  }
  function ensenar(titulo, usuario, clave, volver) {
    const d = document.createElement('dialog'); d.setAttribute('aria-labelledby', 'dt');
    d.innerHTML = `<h2 id="dt">${esc(titulo)}</h2><p>Usuario</p><p class="clave">${esc(usuario)}</p><p>Contraseña</p><p class="clave" id="clave">${esc(clave)}</p><p class="gris">Cópiela ahora: no se vuelve a enseñar. El programa le pedirá que la cambie.</p><button class="boton" type="button">Ya la he copiado</button>`;
    d.addEventListener('cancel', (ev) => ev.preventDefault()); d.addEventListener('close', () => { d.remove(); foco(volver || 'h1'); }); d.querySelector('button').onclick = () => d.close();
    document.body.append(d); d.showModal();
  }

  const HACER = {
    salir: () => { fetch(`${SB}/auth/v1/logout?scope=local`, { method: 'POST', keepalive: true, headers: { apikey: ANON, Authorization: `Bearer ${ses.token}` } }).catch(() => {}).finally(() => location.reload()); },
    cambiar: (b) => {
      const k = b.dataset.k, q = QUE[k], activo = b.getAttribute('aria-checked') !== 'true', yo = `[data-act="cambiar"][data-k="${k}"]`;
      preguntar(`${activo ? 'Encender' : 'Apagar'} «${q.n}»`, activo ? q.enciende : 'Deja de funcionar en todas las agencias ahora mismo. No se borra nada.', activo ? 'Encender' : 'Apagar', async () => { await rpc('admin_interruptor', { p_clave: k, p_activo: activo }); }, yo);
    },
    plan: (b) => {
      const a = P.agencias.find((x) => x.slug === b.dataset.k), pago = b.dataset.plan === 'pago', yo = `[data-act="plan"][data-k="${CSS.escape(a.slug)}"]`;
      preguntar(pago ? `Plan de pago para ${a.nombre}` : `Quitar el plan de pago a ${a.nombre}`, pago ? 'Tendrá todas las funciones desde ahora. El programa no cobra: la factura va aparte.' : 'Durante 15 días sigue todo igual. Después pasa al plan gratuito. No se borra nada.', pago ? 'Poner el plan' : 'Quitar el plan', async () => { await rpc('admin_plan', { p_slug: a.slug, p_plan: b.dataset.plan }); }, yo);
    },
    clave: (b) => { const yo = `[data-act="clave"][data-k="${b.dataset.k}"]`, correo = b.dataset.c; preguntar('Contraseña nueva', `La de ahora de ${correo} dejará de valer y se cerrará lo que tenga abierto.`, 'Crear la contraseña', async () => ['Contraseña nueva', correo, (await funcion({ accion: 'clave', user: b.dataset.k })).clave, yo], yo); },
    vistos: async () => { await rpc('admin_errores_vistos'); await releer('h1'); },
  };
  main.addEventListener('click', async (ev) => { const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return; try { await HACER[b.dataset.act](b); } catch (e) { if (e.codigo === 'sesion') location.reload(); else alert(e.message); } });
  // El nombre corto se propone solo, hasta que se escribe uno a mano.
  main.addEventListener('input', (ev) => {
    if (ev.target.id === 'a-slug') ev.target.dataset.mano = '1';
    if (ev.target.id === 'a-nombre') { const s = main.querySelector('#a-slug'); if (!s.dataset.mano) s.value = ev.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, ''); }
  });
  main.addEventListener('submit', async (ev) => {
    ev.preventDefault(); const f = ev.target, b = f.querySelector('[type=submit]'), mal = f.querySelector('.mal'), v = Object.fromEntries(new FormData(f)); if (b.disabled) return;
    mal.textContent = ''; b.disabled = true;
    try {
      if (f.id === 'entrar') {
        const us = f.querySelector('#us').value.trim().toLowerCase(), cl = f.querySelector('#cl');
        await sesion('password', { email: await direccion(us), password: cl.value }); cl.value = '';
        await leer(); SERVIDOR = await funcion({ accion: 'estado' }).catch(() => ({})); pintar(); foco('h1');
      } else if (f.id === 'alta') {
        const r = await funcion({ accion: 'alta', ...v }); await releer(); ensenar(`${v.nombre} ya está creada`, r.usuario, r.clave);
      } else { await rpc('admin_contacto', { p_correo: v.correo, p_telefono: v.telefono }); await releer('#contacto [type=submit]'); const m = main.querySelector('#contacto .mal'); m.className = 'bien'; m.textContent = 'Guardado.'; }
    } catch (e) {
      if (e.codigo === 'sesion' && f.id !== 'entrar') { location.reload(); return; }
      mal.textContent = e.message; b.disabled = false; if (f.id === 'entrar') { ses = null; f.querySelector('#cl').focus(); }
    }
  });
})();
