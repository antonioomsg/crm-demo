// Lo que hace la web pública en el navegador: menús, filtros, visor de fotos, compartir, formulario y puesta al día.
// La página ya viene montada en HTML; esto solo le añade comodidad. Sin librerías, sin cookies y sin guardar nada en el dispositivo.
// En la vista previa del CRM lo llama src/mod/web.js con el documento del marco y sus propias funciones ir() y enviar().
globalThis.InmoWebCliente = (() => {
  'use strict';
  const pon = (t, x) => String(t ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in x ? x[k] : m));
  const plano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function montar(doc, cfg, op = {}) {
    const t = cfg.t, w = doc.defaultView, $ = (s, r = doc) => r.querySelector(s), $$ = (s, r = doc) => [...r.querySelectorAll(s)];
    const nf = new Intl.NumberFormat(t._local, { useGrouping: 'always' }), pl = (par, n) => pon(par[n === 1 ? 0 : 1], { n: nf.format(n) });
    const poner = (el, tag, props = {}, ...hijos) => { const x = doc.createElement(tag); Object.entries(props).forEach(([k, v]) => (k === 'texto' ? (x.textContent = v) : x.setAttribute(k, v))); x.append(...hijos); if (el) el.append(x); return x; };
    const ir = op.ir || ((r) => { w.location.href = r; });
    const fin = new AbortController(), al = (el, ev, fn, o = {}) => el.addEventListener(ev, fn, { ...o, signal: fin.signal });
    let visorAbierto = false;

    // ---------- menús ----------
    al(doc, 'click', (ev) => $$('.idi[open],.men[open],.comp[open]').forEach((d) => { if (!d.contains(ev.target)) d.open = false; }));
    al(doc, 'keydown', (ev) => { if (ev.key !== 'Escape') return; const d = $('.idi[open],.men[open],.comp[open]'); if (d) { d.open = false; $('summary', d).focus(); } else if (doc.body.classList.contains('con-filtros')) cerrarFiltros(); });

    // Una foto que no llega (mala cobertura) deja su hueco con el color de fondo, no el icono de imagen rota.
    const sinFoto = (x) => { if (x.tagName === 'IMG' && !x.closest('.logo,dialog')) x.style.opacity = '0'; }; al(doc, 'error', (ev) => sinFoto(ev.target), { capture: true }); $$('img').forEach((x) => { if (x.complete && x.getAttribute('src') && !x.naturalWidth) sinFoto(x); });

    // ---------- lista: filtros, orden y mapa ----------
    let cerrarFiltros = () => {};
    const L = $('[data-w=lista]');
    if (L) {
      const F = $('#filtros'), rej = $('#rejilla'), cartas = $$('.tj', rej), completa = +L.dataset.total === cartas.length, abre = $('[data-w=fil-abrir]'), cuantas = $('.cuantas'), activos = $('.activos'), sin = $('.sindato'), nada = $('[data-w=nada]'), ver = $('[data-w=ver]', F), orden = $('select[name=orden]');
      const partida = { prov: F.elements.prov.value, uso: F.elements.uso.value }; let incluir = false;
      const CAMPOS = ['tipo', 'uso', 'prov', 'hamin', 'hamax', 'emin', 'emax', 'op', 'q', 'casa', 'orden'];
      const el = (k) => F.elements[k], leer = () => Object.fromEntries(CAMPOS.map((k) => { const x = el(k); return [k, !x ? '' : x.type === 'checkbox' ? (x.checked ? '1' : '') : x.value.trim()]; }));
      const enUrl = () => { const p = new URLSearchParams(); Object.entries(leer()).forEach(([k, v]) => { if (v && !(!completa && v === partida[k])) p.set(k, v); }); return p; };
      const vale = (d, v) => {
        // 'nd' cuando la finca cumple lo demás pero no publica el dato por el que se filtra.
        if ((v.tipo && d.t !== v.tipo) || (v.uso && !d.u.split(' ').includes(v.uso)) || (v.prov && d.p !== v.prov) || (v.op && !d.o.includes(v.op)) || (v.casa && d.c === '0')) return false;
        if (v.q && !plano(v.q).split(/\s+/).every((x) => d.q.includes(x))) return false;
        if ((d.h !== '' && ((v.hamin && +d.h < +v.hamin) || (v.hamax && +d.h > +v.hamax))) || (d.e !== '' && ((v.emin && +d.e < +v.emin) || (v.emax && +d.e > +v.emax)))) return false;
        return ((v.hamin || v.hamax) && d.h === '') || ((v.emin || v.emax) && d.e === '') || (v.casa && d.c === '') ? 'nd' : true;
      };
      const ORD = { '': (a, b) => a.i - b.i, e1: (a, b) => (a.e === '') - (b.e === '') || a.e - b.e, e2: (a, b) => b.e - a.e, h2: (a, b) => b.h - a.h, h1: (a, b) => (a.h === '') - (b.h === '') || a.h - b.h };
      const rotulo = (k) => { const x = el(k); return x.type === 'checkbox' ? t.con_casa : x.tagName === 'SELECT' ? (/min$|max$/.test(k) ? `${$('span', x.closest('label')).textContent}: ` : '') + x.selectedOptions[0].textContent : `«${x.value.trim()}»`; };
      function aplicar({ url = true } = {}) {
        const v = leer(), r = cartas.map((c) => vale(c.dataset, v)); let n = 0; const nd = r.filter((x) => x === 'nd').length;
        cartas.forEach((c, i) => { c.hidden = !(r[i] === true || (incluir && r[i] === 'nd')); if (!c.hidden) n++; });
        rej.append(...[...cartas].sort((a, b) => ORD[v.orden || ''](a.dataset, b.dataset)));
        cuantas.textContent = pl(t.n_fincas, n); ver.textContent = pl(t.ver_n, n); ver.disabled = !n;
        nada.hidden = n > 0; sin.hidden = incluir || !nd; sin.textContent = ''; if (nd && !incluir) { sin.append(pl(t.sin_dato, nd), ' '); poner(sin, 'button', { type: 'button', 'data-w': 'incluir', texto: t.mostrarlas }); }
        const puestos = CAMPOS.filter((k) => k !== 'orden' && v[k] && !(!completa && partida[k] === v[k]));
        activos.hidden = !puestos.length; activos.textContent = ''; puestos.forEach((k) => poner(activos, 'button', { type: 'button', 'data-quita': k, texto: `${rotulo(k)} ×` }));
        const c = $('span', abre); c.hidden = !puestos.length; c.textContent = ` (${puestos.length})`;
        $$('.pliegue-m a[data-p]').forEach((a) => { if (completa) { if (a.dataset.p === v.prov) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); } });
        const contar = $('[data-w=contar]'); contar.dataset.busco = puestos.map(rotulo).join(', ');
        if (url && !op.ir) { const p = enUrl().toString(); w.history.replaceState(w.history.state, '', w.location.pathname + (p ? `?${p}` : '')); }
      }
      cerrarFiltros = () => { doc.body.classList.remove('con-filtros'); abre.setAttribute('aria-expanded', 'false'); abre.focus({ preventScroll: true }); };
      const cambio = () => { incluir = false; const v = leer(); if (!completa && (v.prov !== partida.prov || v.uso !== partida.uso)) { ir(`${F.getAttribute('action')}?${new URLSearchParams(Object.entries(v).filter(([, x]) => x))}`); return; } aplicar(); };
      al(F, 'change', cambio); al(F, 'input', (ev) => { if (ev.target.name === 'q') cambio(); }); if (orden) al(orden, 'change', () => aplicar());
      al(F, 'submit', (ev) => { ev.preventDefault(); if (doc.body.classList.contains('con-filtros')) cerrarFiltros(); $('.barra').scrollIntoView({ block: 'start' }); });
      const quitar = () => { CAMPOS.forEach((k) => { const x = el(k); if (!x || k === 'orden') return; if (x.type === 'checkbox') x.checked = false; else x.value = ''; }); cambio(); };
      al(F, 'reset', (ev) => { ev.preventDefault(); quitar(); });
      al(L, 'click', (ev) => {
        const b = ev.target.closest('[data-w],[data-quita],.pliegue-m a[data-p]'); if (!b) return;
        if (b.dataset.quita) { const x = el(b.dataset.quita); if (x.type === 'checkbox') x.checked = false; else x.value = ''; cambio(); (activos.querySelector('button') || abre).focus(); } else if (b.dataset.w === 'fil-abrir') { doc.body.classList.add('con-filtros'); abre.setAttribute('aria-expanded', 'true'); $('.fil-cab .bt-x').focus(); } else if (b.dataset.w === 'fil-cerrar') cerrarFiltros();
        else if (b.dataset.w === 'quitar' && b.type !== 'reset') quitar(); else if (b.dataset.w === 'incluir') { incluir = true; aplicar(); } else if (b.dataset.w === 'contar') { ev.preventDefault(); ir(`${b.getAttribute('href')}#busco=${encodeURIComponent(b.dataset.busco || '')}`); } else if (b.dataset.p && completa) { ev.preventDefault(); el('prov').value = el('prov').value === b.dataset.p ? '' : b.dataset.p; cambio(); }
      });
      al(doc, 'keydown', (ev) => { if (ev.key !== 'Tab' || !doc.body.classList.contains('con-filtros')) return; const f = $$('button,select,input', F).filter((x) => !x.disabled && x.getClientRects().length), a = f[0], z = f.at(-1); if (ev.shiftKey && doc.activeElement === a) { ev.preventDefault(); z.focus(); } else if (!ev.shiftKey && doc.activeElement === z) { ev.preventDefault(); a.focus(); } });
      const ini = new URLSearchParams(op.busca ?? w.location.search); let hay = false;
      ini.forEach((v, k) => { const x = CAMPOS.includes(k) && el(k); if (!x) return; if (x.type === 'checkbox') x.checked = v === '1'; else x.value = v.slice(0, 60); if (x.tagName === 'SELECT' && x.selectedIndex < 0) x.value = ''; hay = true; });
      if (hay) aplicar({ url: false });
    }

    // ---------- gráfico ----------
    const graf = $('.graf-dato'); if (graf) ['pointerover', 'focusin'].forEach((ev) => al($('.grafico svg'), ev, (e) => { const a = e.target.closest('a'); if (a) { graf.hidden = false; graf.textContent = a.dataset.d; } }));

    // ---------- galería y visor ----------
    $$('[data-w=galeria]').forEach((G) => {
      const ul = $('ul', G); if (!ul) return; const n = ul.children.length, cta = $('.gal-n span', G);
      if (cta) al(ul, 'scroll', () => { cta.textContent = pon(t.de, { i: Math.min(n, Math.round(ul.scrollLeft / ul.clientWidth) + 1), n }); }, { passive: true });
      al(G, 'click', (ev) => { const a = ev.target.closest('a[data-i]'); if (!a || ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); visor($$('a[data-i]', ul), +a.dataset.i, a); });
    });
    function visor(fotos, inicio, vuelta) {
      const d = poner(doc.body, 'dialog', { class: 'visor', 'aria-label': t.visor }), n = fotos.length;
      const barra = poner(d, 'div', { class: 'vs-b' }), cuenta = poner(barra, 'span', { 'aria-live': 'polite' }), bot = (rot, txt, clase = '') => { const b = poner(barra, 'button', { type: 'button', 'aria-label': rot, title: rot, class: clase, texto: txt }); return b; };
      const menos = bot(t.alejar, '−'), mas = bot(t.acercar, '+'), x = bot(t.cerrar, '×', 'vs-x'), pista = poner(d, 'div', { class: 'vs-p', tabindex: '0' }), pie = poner(d, 'p', { class: 'vs-pie', hidden: '' });
      const hojas = fotos.map((a) => { const o = $('img', a), h = poner(pista, 'div', { class: 'vs-h' }); poner(h, 'img', { src: o.currentSrc || o.src, 'data-g': a.getAttribute('href'), alt: o.alt, draggable: 'false', referrerpolicy: 'no-referrer' }); return h; });
      const ant = poner(d, 'button', { type: 'button', class: 'vs-f a', 'aria-label': t.anterior, texto: '‹' }), sig = poner(d, 'button', { type: 'button', class: 'vs-f s', 'aria-label': t.siguiente, texto: '›' });
      let i = -1, z = { k: 1, x: 0, y: 0 }; const toques = new Map(); let base = null, ultimo = 0, movido = false;
      const imagen = () => $('img', hojas[i]);
      const pinta = (suave) => { const m = imagen(), r = hojas[i], lx = Math.max(0, (m.offsetWidth * z.k - r.clientWidth) / 2), ly = Math.max(0, (m.offsetHeight * z.k - r.clientHeight) / 2); z.x = Math.min(lx, Math.max(-lx, z.x)); z.y = Math.min(ly, Math.max(-ly, z.y)); m.style.transition = suave ? 'transform .2s' : 'none'; m.style.transform = z.k === 1 ? '' : `translate(${z.x}px,${z.y}px) scale(${z.k})`; d.classList.toggle('cerca', z.k > 1); menos.disabled = z.k <= 1; mas.disabled = z.k >= 5; };
      const zoom = (k, cx, cy, suave = true) => { const r = hojas[i].getBoundingClientRect(), px = (cx ?? r.left + r.width / 2) - r.left - r.width / 2, py = (cy ?? r.top + r.height / 2) - r.top - r.height / 2, k2 = Math.min(5, Math.max(1, k)), f = k2 / z.k; z = { k: k2, x: px - (px - z.x) * f, y: py - (py - z.y) * f }; if (k2 === 1) z = { k: 1, x: 0, y: 0 }; pinta(suave); };
      const mirar = (j) => { if (j === i) return; if (i >= 0) { imagen().style.transform = ''; } i = j; z = { k: 1, x: 0, y: 0 }; cuenta.textContent = pon(t.de, { i: i + 1, n }); ant.hidden = i === 0; sig.hidden = i === n - 1; const ia = !!$('.ia', fotos[i]); pie.hidden = !ia; pie.textContent = ia ? t.recreacion : ''; [i, i + 1].forEach((q) => { const m = hojas[q] && $('img', hojas[q]); if (m && m.dataset.g) { const g = new w.Image(); const s = m.dataset.g; delete m.dataset.g; g.referrerPolicy = 'no-referrer'; g.onload = () => { m.src = s; }; g.src = s; } }); pinta(); };
      const reducido = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const a = (j, suave = true) => { if (j < 0 || j >= n) return; if (z.k > 1) zoom(1, null, null, false); pista.scrollTo({ left: j * pista.clientWidth, behavior: suave && !reducido ? 'smooth' : 'instant' }); if (!suave || reducido) mirar(j); };
      pista.addEventListener('scroll', () => { const j = Math.round(pista.scrollLeft / (pista.clientWidth || 1)); if (z.k === 1 && j !== i && hojas[j]) mirar(j); }, { passive: true });
      pista.addEventListener('pointerdown', (ev) => { toques.set(ev.pointerId, ev); movido = false; if (toques.size === 2 || z.k > 1) { try { pista.setPointerCapture(ev.pointerId); } catch { /* el puntero ya no está */ } } base = { z: { ...z }, p: [...toques.values()] }; });
      pista.addEventListener('pointermove', (ev) => { if (!toques.has(ev.pointerId) || !base) return; const b0 = base.p.find((q) => q.pointerId === ev.pointerId); if (b0 && Math.hypot(ev.clientX - b0.clientX, ev.clientY - b0.clientY) > 6) movido = true; toques.set(ev.pointerId, ev); const p = [...toques.values()], b = base.p;
        if (p.length === 2 && b.length === 2) { const dis = (q) => Math.hypot(q[0].clientX - q[1].clientX, q[0].clientY - q[1].clientY) || 1; z = { ...base.z }; zoom(base.z.k * dis(p) / dis(b), (p[0].clientX + p[1].clientX) / 2, (p[0].clientY + p[1].clientY) / 2, false); } else if (p.length === 1 && base.z.k > 1 && b0) { z = { k: z.k, x: base.z.x + ev.clientX - b0.clientX, y: base.z.y + ev.clientY - b0.clientY }; pinta(); } });
      const suelta = (ev) => { if (!toques.delete(ev.pointerId)) return; base = toques.size ? { z: { ...z }, p: [...toques.values()] } : null; if (ev.type === 'pointerup' && !movido) { const ya = Date.now(); if (ya - ultimo < 320) { zoom(z.k > 1 ? 1 : 2.5, ev.clientX, ev.clientY); ultimo = 0; } else ultimo = ya; } };
      ['pointerup', 'pointercancel'].forEach((e) => pista.addEventListener(e, suelta));
      pista.addEventListener('wheel', (ev) => { if (!ev.ctrlKey && !ev.metaKey && z.k === 1) return; ev.preventDefault(); zoom(z.k * Math.exp(-ev.deltaY / 240), ev.clientX, ev.clientY, false); }, { passive: false });
      mas.addEventListener('click', () => zoom(z.k * 1.6)); menos.addEventListener('click', () => zoom(z.k / 1.6)); ant.addEventListener('click', () => a(i - 1)); sig.addEventListener('click', () => a(i + 1));
      d.addEventListener('keydown', (ev) => { const f = { ArrowRight: () => a(i + 1), ArrowLeft: () => a(i - 1), '+': () => zoom(z.k * 1.6), '-': () => zoom(z.k / 1.6), 0: () => zoom(1), Home: () => a(0), End: () => a(n - 1) }[ev.key]; if (f) { ev.preventDefault(); f(); } });
      // El botón «atrás» del móvil cierra las fotos, no la página.
      const conHistoria = !op.ir; let atras = false; const pop = () => { atras = true; d.close(); };
      if (conHistoria) { w.history.pushState({ visor: 1 }, ''); w.addEventListener('popstate', pop, { once: true }); }
      const giro = () => a(i, false); w.addEventListener('resize', giro);
      x.addEventListener('click', () => d.close());
      d.addEventListener('close', () => { w.removeEventListener('popstate', pop); w.removeEventListener('resize', giro); if (conHistoria && !atras) w.history.back(); d.remove(); doc.body.classList.remove('con-visor'); visorAbierto = false; const ul = fotos[i] && fotos[i].closest('ul'); if (ul && ul.scrollWidth > ul.clientWidth + 4) ul.scrollTo({ left: i * ul.clientWidth, behavior: 'instant' }); if (vuelta) vuelta.focus({ preventScroll: true }); });
      visorAbierto = true; doc.body.classList.add('con-visor'); d.showModal(); a(inicio, false); mirar(inicio); pista.focus({ preventScroll: true });
    }

    // ---------- compartir ----------
    $$('[data-w=compartir]').forEach((c) => {
      const datos = { title: c.dataset.titulo, url: c.dataset.url }, b = $('[data-w=copiar]', c), txt = b.textContent;
      al($('summary', c), 'click', (ev) => { if (op.ir || !w.navigator.share || !w.matchMedia('(pointer:coarse)').matches) return; ev.preventDefault(); w.navigator.share(datos).catch((e) => { if (e.name !== 'AbortError') c.open = true; }); });
      al(b, 'click', async () => { try { await w.navigator.clipboard.writeText(datos.url); } catch { const i = poner(c, 'input', { value: datos.url, class: 'copia', readonly: '' }); i.select(); let ok = false; try { ok = doc.execCommand('copy'); } catch { /* se deja a la vista para copiarlo a mano */ } if (!ok) return; i.remove(); } b.textContent = t.copiado; setTimeout(() => { b.textContent = txt; }, 2500); });
    });

    // ---------- formulario ----------
    $$('[data-w=consulta]').forEach((f) => {
      const caja = f.parentElement, mal = $('.fm-mal', f), ok = $('.fm-ok', caja), E = f.elements; let envio = null, ultimaPlantilla = '', pide; const pintado = w.performance.now();
      const plantilla = (m) => { if (!E.mensaje.value.trim() || E.mensaje.value === ultimaPlantilla) E.mensaje.value = m; ultimaPlantilla = m; };
      const busco = new URLSearchParams((op.ancla ?? w.location.hash).replace(/^#/, '')).get('busco'); if (busco) plantilla(pon(t.busco_msg, { x: busco.slice(0, 300) }));
      if (!f.dataset.ref || !busco) $$('[data-w=pide]').forEach((b) => al(b, 'click', () => { plantilla(b.dataset.m); pide = b.dataset.pide; f.scrollIntoView({ block: 'center', behavior: w.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); E.nombre.focus({ preventScroll: true }); }));
      const error = (x, m) => { const e = $('em', x.closest('label')); e.textContent = m; e.hidden = !m; if (m) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); };
      al(f, 'input', (ev) => { envio = null; if (ev.target.getAttribute('aria-invalid')) error(ev.target, ''); });
      // El aviso de protección de datos que la agencia tiene puesto en el CRM: se pide al empezar a escribir, no antes.
      if (cfg.api && !op.enviar) al(f, 'focusin', () => { fetch(`${cfg.api.url}/functions/v1/inmo-consulta?agencia=${encodeURIComponent(cfg.slug)}&idioma=${cfg.idioma}`, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && d.aviso) f.insertBefore(poner(null, 'p', { class: 'nota', texto: d.aviso }), $('button.bt', f)); }).catch(() => { /* queda la página de privacidad, enlazada en la casilla */ }); }, { once: true });
      al(f, 'submit', async (ev) => {
        ev.preventDefault(); mal.hidden = true;
        const correo = E.email.value.trim(), tel = E.tel.value.trim(), faltan = [[E.nombre, !E.nombre.value.trim() && t.f_nombre], [E.email, correo ? !/^[\w.%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i.test(correo) && t.f_correo : !tel && t.f_uno], [E.tel, tel && !/^\+?\d{6,15}$/.test(tel.replace(/[^\d+]/g, '').replace(/^00/, '+')) && t.f_tel], [E.mensaje, !E.mensaje.value.trim() && t.f_mensaje], [E.acepto, !E.acepto.checked && t.f_acepto]];
        faltan.forEach(([x, m]) => error(x, m || '')); const uno = faltan.find(([, m]) => m); if (uno) { uno[0].focus(); return; }
        const b = $('button.bt', f), antes = b.textContent; b.disabled = true; b.textContent = t.enviando;
        // El mismo número de envío mientras no cambie el texto: si se repite por falta de red, no entra dos veces.
        envio ||= '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (w.crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
        const v = { agencia: cfg.slug, idioma: cfg.idioma, nombre: E.nombre.value.trim(), correo, telefono: tel, motivo: { vender: 'vender', otra: 'otro' }[E.interes ? E.interes.value : ''] || 'comprar', mensaje: E.mensaje.value.trim(), ref: f.dataset.ref || undefined, pide, pagina: w.location.pathname.slice(0, 200), privacidad: true, empresa_web: E.web.value, tardado: Math.round(w.performance.now() - pintado), envio };
        const fallo = (m) => { b.disabled = false; b.textContent = antes; mal.textContent = m; mal.hidden = false; };
        let r;
        try { r = op.enviar ? await op.enviar(v) : await consulta(v); } catch (e) {
          // El servidor explica en castellano qué dato no le vale. En los demás idiomas se marca el campo con la frase de aquí.
          const x = { nombre: [E.nombre, t.f_nombre], correo: [E.email, t.f_correo], telefono: [E.tel, t.f_tel], mensaje: [E.mensaje, t.f_mensaje], privacidad: [E.acepto, t.f_acepto] }[e.campo];
          if (x) { fallo(''); mal.hidden = true; error(x[0], (cfg.idioma === 'es' && e.explica) || x[1]); x[0].focus(); return; }
          fallo(e.codigo === 'red' ? t.e_red : e.codigo === 'muchos' ? t.e_muchos : t.e_serv); return;
        }
        ok.textContent = ''; poner(ok, 'b', { texto: t.enviado }); poner(ok, 'p', { texto: (r && r.nota) || t.recibido_txt });
        const au = r && r.automatica; if (au && Array.isArray(au.textos)) { poner(ok, 'small', { texto: au.aviso || t.automatica }); au.textos.forEach((x) => { if (x.titulo) poner(ok, 'strong', { texto: x.titulo }); String(x.texto || '').split(/\n+/).filter(Boolean).forEach((q) => poner(ok, 'p', { texto: q })); }); }
        f.hidden = true; ok.hidden = false; ok.focus({ preventScroll: true }); ok.scrollIntoView({ block: 'center' });
      });
    });
    const pedir = async (ruta, cuerpo, perfil) => {
      let r; try { r = await fetch(cfg.api.url + ruta, { method: 'POST', headers: { apikey: cfg.api.clave, 'Content-Type': 'application/json', ...(perfil ? { 'Content-Profile': 'inmo', 'Accept-Profile': 'inmo' } : {}) }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(20000), credentials: 'omit' }); } catch { throw Object.assign(new Error('red'), { codigo: 'red' }); }
      if (!r.ok) { const x = await r.json().catch(() => null) || {}; throw Object.assign(new Error('servidor'), { codigo: r.status === 429 ? 'muchos' : 'servidor', estado: r.status, campo: x.campo, explica: String(x.message || '').slice(0, 300) }); } return r.json();
    };
    const consulta = async (v) => { if (!cfg.api) throw Object.assign(new Error('sin servidor'), { codigo: 'servidor' }); return pedir('/functions/v1/inmo-consulta', v); };

    // ---------- puesta al día y fincas reservadas ----------
    const cargar = (src) => new Promise((si, no) => { if ($(`script[src="${src}"]`)) { si(); return; } const s = poner(null, 'script', { src }); s.onload = si; s.onerror = no; doc.head.append(s); });
    const nucleo = async () => { for (const g of cfg.ayuda.guiones) await cargar(g); return globalThis.InmoWeb; };
    async function preparar(W, d) {
      const hechas = await fetch(cfg.ayuda.fotos).then((r) => r.json()).catch(() => ({})), faltan = (d.fincas || []).flatMap((f) => f.fotos || []).filter((f) => !hechas[f.k] && f.ruta && !f.src).map((f) => f.ruta), firmadas = {};
      try { for (let i = 0; i < Math.min(faltan.length, 600); i += 200) Object.assign(firmadas, (await pedir('/functions/v1/inmo-fotos', { slug: cfg.slug, rutas: faltan.slice(i, i + 200) })).fotos); } catch { /* esas fotos salen al regenerar la web */ }
      return W.preparar(d, { base: cfg.base, origen: cfg.ayuda.origen, logo: cfg.ayuda.logo, fecha: cfg.ayuda.fecha, fotos: (f) => hechas[f.k] || { src: f.src || firmadas[f.ruta] || '' } });
    }
    async function ponerAlDia() {
      if (!cfg.api || !cfg.ayuda || op.ir) return;
      if (cfg.huella && w.navigator.connection && w.navigator.connection.saveData) return;
      if (cfg.huella && (await pedir('/rest/v1/rpc/web_version', { p_slug: cfg.slug }, true)) === cfg.version) return;
      const [W, d] = await Promise.all([nucleo(), pedir('/rest/v1/rpc/web_publica', { p_slug: cfg.slug }, true)]); if (!d) return;
      const S = await preparar(W, d), P = W.pagina(S, decodeURI(w.location.pathname)); if (W.huella(P.cuerpo) === cfg.huella || (!cfg.huella && P.estado !== 200)) return;
      if (visorAbierto || doc.body.classList.contains('con-filtros') || $$('.fm input:not([type=checkbox]),.fm textarea').some((x) => x.value) || $('.fm-ok:not([hidden])')) return;
      const y = w.scrollY; fin.abort(); $$('body > :not(script)').forEach((x) => x.remove()); doc.body.insertAdjacentHTML('afterbegin', P.cuerpo); doc.body.className = P.clase; doc.title = P.titulo; w.scrollTo(0, y);
      montar(doc, { ...cfg, idioma: P.l, t: P.textos, huella: W.huella(P.cuerpo), version: d.version, api: cfg.api, ayuda: { ...cfg.ayuda } }, { ...op, hecho: true });
    }
    async function reservadas(M) {
      const estado = $('.pr-estado', M), token = new URLSearchParams(w.location.hash.slice(1)).get('t');
      const no = (h, x) => { estado.textContent = ''; poner(estado, 'b', { texto: h }); if (x) estado.append(poner(null, 'br'), x); };
      if (!token || !cfg.api || !cfg.ayuda) { no(t.pr_no, t.pr_no_txt); return; }
      try { const [W, d] = await Promise.all([nucleo(), pedir('/functions/v1/inmo-privada', { slug: cfg.slug, token })]), S = W.preparar(d, { base: cfg.base, origen: cfg.ayuda.origen, logo: cfg.ayuda.logo }), P = W.pagina(S, { l: cfg.idioma, clave: 'privado' }, { privada: { S, para: d.para, caduca: d.caduca } }); fin.abort(); M.outerHTML = P.main; montar(doc, cfg, { ...op, hecho: true }); } catch (e) { if (e.codigo === 'red') no(t.pr_red); else no(t.pr_no, t.pr_no_txt); }
    }
    if (!op.hecho) { const M = $('[data-w=privado]'); if (M) { if (!op.ir) reservadas(M); } else (w.requestIdleCallback || ((fn) => setTimeout(fn, 1200)))(() => ponerAlDia().catch(() => { /* sin red se queda lo que ya hay, que es completo */ }), { timeout: 4000 }); }
    return { quitar: () => fin.abort() };
  }

  if (typeof document !== 'undefined') { const c = document.getElementById('web-datos'); if (c) montar(document, JSON.parse(c.textContent)); }
  return { montar };
})();
