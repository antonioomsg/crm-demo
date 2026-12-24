// Página pública de firma. La abre quien recibe el enlace, sin usuario ni contraseña. El enlace va detrás de la almohadilla
// (firmar/#…): el navegador no lo manda al servidor que aloja la página ni lo pasa a otras webs.
// Toda la seguridad está en la base de datos; aquí solo se enseña y se recoge.
(() => {
  'use strict';
  const FN = 'https://dpmfvzshhdwyahbyjcoq.supabase.co/functions/v1/inmo-firma';

  // <comun> Igual en src/mod/firma.js y en src/firmar/firmar.js: el documento se pinta de la misma forma en los dos sitios. Lo comprueba tests/firma.mjs.
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fechaHora = (iso) => { const x = new Date(iso); return iso && !Number.isNaN(+x) ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Madrid' }).format(x) : 'sin fecha'; };
  const huellaDe = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  // Texto del documento: «# » abre un apartado, «- » es un punto de una lista y cada línea es un párrafo.
  function pintarTexto(t) {
    let out = '', lista = false;
    for (const l of String(t ?? '').replace(/\r/g, '').split('\n')) {
      const x = l.trim(), punto = x.startsWith('- ');
      if (lista && !punto) { out += '</ul>'; lista = false; }
      if (!x) continue;
      if (punto) { if (!lista) { out += '<ul>'; lista = true; } out += `<li>${esc(x.slice(2))}</li>`; } else out += x.startsWith('# ') ? `<h3>${esc(x.slice(2))}</h3>` : `<p>${esc(x)}</p>`;
    }
    return out + (lista ? '</ul>' : '');
  }
  // La firma dibujada son números: se vuelven a comprobar aquí para que nunca llegue otra cosa a la página.
  function pintarFirma(f) {
    if (f.firma_tipo === 'escrita') return `<span class="fd-escrita">${esc(f.firma_datos)}</span>`;
    if (f.firma_tipo !== 'dibujada') return '';
    let t; try { t = JSON.parse(f.firma_datos); } catch { return ''; }
    if (!Array.isArray(t)) return '';
    return `<svg class="fd-trazo" viewBox="0 0 1000 400" role="img" aria-label="Firma dibujada de ${esc(f.nombre)}">${t.filter(Array.isArray).map((p) => `<polyline points="${p.map((n) => Math.round(+n) || 0).join(' ')}"/>`).join('')}</svg>`;
  }
  const APARTE = { aparte: 'Firmado por otro medio. La agencia guarda el archivo.', yousign: 'Firmado con otro servicio de firma. La agencia guarda el archivo.' };
  // El documento como papel. d: { agencia, numero, titulo, texto, huella, estado, demo, cerrado, huella_final, firmantes }
  const papel = (d) => `<article class="fd-papel" aria-label="${esc(d.titulo)}">
    <header class="fd-cab"><span>${esc(d.agencia)}</span><span>${esc(d.numero)}</span></header>
    ${d.demo ? '<p class="fd-sello">Documento de prueba de una demostración. No tiene ningún valor.</p>' : ''}
    ${d.estado === 'anulado' || d.estado === 'rechazado' ? `<p class="fd-sello">Documento ${esc(d.estado)}. No tiene efecto.</p>` : ''}
    <h2 class="fd-titulo">${esc(d.titulo)}</h2>
    <div class="fd-texto">${pintarTexto(d.texto)}</div>
    <section class="fd-firmas" aria-label="Firmas">${(d.firmantes || []).map((f) => `<div class="fd-firma"><div class="fd-hueco">${f.estado === 'firmado' ? pintarFirma(f) || `<span class="fd-nota">${esc(APARTE[f.firma_tipo] || 'Ya ha firmado. Su firma se verá cuando firmen todos.')}</span>` : `<span class="fd-nota">${f.estado === 'rechazado' ? 'No ha querido firmar' : 'Pendiente de firmar'}</span>`}</div>
      <b>${esc(f.nombre)}</b><span>${esc([f.papel, f.nif].filter(Boolean).join(' · '))}</span>${f.estado === 'firmado' && f.cuando ? `<span>${esc(f.firma_tipo === 'aparte' ? fechaHora(f.cuando).replace(/, [\d:]+$/, '') : fechaHora(f.cuando))}</span>` : ''}</div>`).join('')}</section>
    ${d.huella ? `<footer class="fd-pie"><p>Huella del texto: <span class="fd-huella">${esc(d.huella)}</span></p>${d.huella_final ? `<p>Cerrado el ${esc(fechaHora(d.cerrado))}. Huella de la hoja de evidencias, la que guarda quién firmó y cuándo: <span class="fd-huella">${esc(d.huella_final)}</span></p>` : ''}</footer>` : ''}
  </article>`;
  // </comun>

  const $ = (s) => document.querySelector(s), caja = $('#firmar');
  // Metida en un marco de otra web, alguien podría tapar la página para que se firme sin saberlo.
  if (window.top !== window.self) { caja.innerHTML = '<p class="espera">Abra este enlace directamente en su navegador.</p>'; return; }

  let token = '', codigo = '', D = null, modo = 'dibujada', trazos = [];
  const TELEFONO = 'Pídale a la agencia que le mande uno nuevo.';
  const FALLOS = {
    no_existe: ['Este enlace no vale', `Puede que esté incompleto o que la agencia haya preparado otro después. ${TELEFONO}`],
    caducado: ['Este enlace ha caducado', TELEFONO],
    bloqueado: ['Este enlace está bloqueado', `Se ha escrito mal el código demasiadas veces. ${TELEFONO}`],
    anulado: ['La agencia ha anulado este documento', 'No tiene que hacer nada. Si no lo esperaba, pregunte a la agencia.'],
    rechazado: ['Este documento se ha rechazado', 'Uno de los firmantes no ha querido firmarlo y ya no se puede firmar. Si no lo esperaba, pregunte a la agencia.'],
    cerrado: ['Este documento ya está cerrado', 'Ya no se puede firmar. Si no lo esperaba, pregunte a la agencia.'],
  };
  async function pedir(accion, x = {}) {
    let r;
    try { r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, token, codigo, ...x }), signal: AbortSignal.timeout(25000) }); } catch { return { ok: false, motivo: 'red' }; }
    return r.json().catch(() => ({ ok: false, motivo: 'servidor' }));
  }
  const SIN_RED = 'No hay conexión y no sabemos si ha llegado. No cierre esta página: lo que ha escrito sigue aquí. Inténtelo otra vez cuando tenga cobertura.';
  const pintar = (html, titulo) => { caja.innerHTML = html; document.title = titulo; window.scrollTo(0, 0); const h = caja.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
  const mensaje = (t, p, extra = '') => pintar(`<div class="caja"><h1>${esc(t)}</h1><p>${esc(p)}</p>${extra}</div>`, t);
  const decir = (id, t) => { const x = $(id); if (!x) return; x.textContent = t; x.hidden = !t; if (t) x.scrollIntoView({ block: 'nearest' }); };
  const ocupar = (b, t) => { const antes = b.textContent; b.disabled = true; b.textContent = t; return () => { b.disabled = false; b.textContent = antes; }; };
  function fallo(r) {
    if (FALLOS[r.motivo]) return mensaje(...FALLOS[r.motivo]);
    mensaje(r.motivo === 'red' ? 'No hay conexión' : 'No se ha podido abrir', r.motivo === 'red' ? 'Compruebe la cobertura y vuelva a probar.' : 'Ahora mismo no funciona. Vuelva a probar dentro de unos minutos.', '<button class="boton" type="button" data-a="reintentar">Volver a probar</button>');
  }

  async function empezar() {
    token = decodeURIComponent(location.hash.slice(1)); codigo = ''; D = null; trazos = []; modo = 'dibujada';
    if (!/^[\w-]{43}$/.test(token)) return fallo({ motivo: 'no_existe' });
    caja.innerHTML = '<p class="espera" role="status">Abriendo…</p>';
    const r = await pedir('abrir'); if (!r.ok) return fallo(r);
    pintar(`<div class="caja"><p class="de">${esc(r.agencia)}</p><h1>${r.firmado ? 'Su copia del documento' : 'Tiene un documento para firmar'}</h1>
      <p>Para abrirlo, escriba el código de seis cifras que le ha dado la agencia. No viene en el mensaje del enlace: si no lo tiene, llame a la agencia y pídalo.</p>
      <form id="f-codigo" novalidate><label for="codigo">Código</label><input id="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="7" aria-describedby="mal-codigo" required>
      <p class="mal" id="mal-codigo" role="alert" hidden></p><button class="boton" type="submit">Abrir el documento</button></form></div>`, `Documento de ${r.agencia}`);
    $('#codigo').focus();
  }
  async function abrir(ev) {
    ev.preventDefault();
    const v = $('#codigo').value.replace(/\D/g, '');
    if (v.length !== 6) { decir('#mal-codigo', 'El código tiene seis cifras.'); $('#codigo').focus(); return; }
    codigo = v; const fin = ocupar($('#f-codigo .boton'), 'Abriendo…'), r = await pedir('leer');
    if (r.ok) { D = r; return D.yo.estado === 'firmado' ? hecho() : documento(); }
    fin();
    if (r.motivo === 'codigo') { decir('#mal-codigo', `Ese código no es. ${r.restan === 1 ? 'Le queda un intento' : `Le quedan ${r.restan} intentos`} antes de que el enlace se bloquee.`); $('#codigo').select(); } else if (r.motivo === 'red' || !FALLOS[r.motivo]) decir('#mal-codigo', r.motivo === 'red' ? 'No hay conexión. Compruebe la cobertura y vuelva a probar.' : 'Ahora mismo no se puede abrir. Vuelva a probar dentro de unos minutos.'); else fallo(r);
  }

  const vista = (d) => ({ ...d, agencia: d.agencia.nombre });
  async function documento() {
    // Se firma lo que se ha enseñado: la huella se calcula aquí, con el texto recibido, y el servidor comprueba que es la suya.
    D.mia = await huellaDe(D.texto);
    if (D.mia !== D.huella) return mensaje('El documento no ha llegado entero', 'Vuelva a abrir el enlace. Si sigue igual, avise a la agencia y no firme.');
    pintar(`<div class="caja ancha"><p class="de">${esc(D.agencia.nombre)}</p><h1>${esc(D.titulo)}</h1><p>Léalo entero. Al final puede firmarlo o rechazarlo.</p></div>
      ${papel(vista(D))}
      <section class="caja ancha" id="firma" aria-labelledby="t-firma"><h2 id="t-firma">Su firma</h2>
        <p>Firma como <b>${esc(D.yo.nombre)}</b> (${esc(D.yo.papel)}). Si no es usted, no firme y avise a la agencia.</p>
        <form id="f-firma" novalidate>
          <fieldset class="modos"><legend>Cómo quiere firmar</legend><label><input type="radio" name="modo" value="dibujada" checked> Con el dedo o el ratón</label><label><input type="radio" name="modo" value="escrita"> Escribiendo mi nombre</label></fieldset>
          <div id="m-dibujada"><svg id="lienzo" viewBox="0 0 1000 400" role="img" aria-label="Espacio para dibujar la firma"></svg><div class="bajo"><span>Firme dentro del recuadro</span><button type="button" class="enlace" data-a="borrar">Borrar y repetir</button></div></div>
          <div id="m-escrita" hidden><label for="nombre">Nombre y apellidos</label><input id="nombre" autocomplete="name" maxlength="120"></div>
          <label class="casilla"><input type="checkbox" id="acepto"><span>${esc(D.consentimiento)}</span></label>
          <p class="mal" id="mal-firma" role="alert" hidden></p>
          <button class="boton" type="submit">Firmar el documento</button>
        </form>
        <details><summary>Qué valor tiene esta firma</summary><p>Es una firma electrónica simple. Vale para firmar un contrato y se puede presentar como prueba en un juicio: no se puede rechazar solo por ser electrónica (Reglamento europeo 910/2014, artículo 25.1). No es una firma con certificado digital, que es la que equivale a la hecha a mano.</p></details>
        <details><summary>Qué datos suyos se guardan</summary><p>Los guarda ${esc(D.agencia.nombre)} para poder demostrar que usted firmó: su nombre, su firma, la fecha y la hora, el número de su conexión a internet (dirección IP) y el programa con el que abre esta página (navegador). Para consultarlos, corregirlos o ejercer sus demás derechos, escriba a la agencia. También puede reclamar ante la Agencia Española de Protección de Datos.</p></details>
        <details id="no"><summary>No quiero firmar</summary><form id="f-no" novalidate><p>Si lo rechaza, nadie más podrá firmarlo y la agencia lo sabrá.</p><label for="motivo">Motivo, si quiere decirlo</label><textarea id="motivo" rows="3" maxlength="400"></textarea><p class="mal" id="mal-no" role="alert" hidden></p><button class="boton otro" type="submit">Rechazar el documento</button></form></details>
      </section>`, D.titulo);
    lienzo();
  }
  // Dibujo con números enteros sobre un papel de 1000 por 400: ocupa poco y no puede llevar otra cosa dentro.
  function lienzo() {
    const el = $('#lienzo'); let t = null, linea = null;
    const punto = (e) => { const r = el.getBoundingClientRect(), lim = (v, m) => Math.max(0, Math.min(m, Math.round(v))); return [lim(((e.clientX - r.left) / r.width) * 1000, 1000), lim(((e.clientY - r.top) / r.height) * 400, 400)]; };
    el.addEventListener('pointerdown', (e) => { if (trazos.length >= 80 || t) return; e.preventDefault(); el.setPointerCapture(e.pointerId); t = punto(e); trazos.push(t); linea = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); linea.setAttribute('points', t.join(' ')); el.append(linea); decir('#mal-firma', ''); });
    el.addEventListener('pointermove', (e) => { if (!t) return; for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = punto(x), n = t.length; if (Math.hypot(p[0] - t[n - 2], p[1] - t[n - 1]) < 5 || trazos.reduce((s, y) => s + y.length, 0) > 7000) continue; t.push(...p); } linea.setAttribute('points', t.join(' ')); });
    const fin = () => { t = null; }; el.addEventListener('pointerup', fin); el.addEventListener('pointercancel', fin);
  }
  async function firmar(ev) {
    ev.preventDefault();
    const nombre = $('#nombre').value.trim();
    if (modo === 'dibujada' && trazos.reduce((s, t) => s + t.length / 2, 0) < 8) { decir('#mal-firma', 'Falta su firma. Dibújela en el recuadro o elija escribir su nombre.'); return; }
    if (modo === 'escrita' && nombre.length < 3) { decir('#mal-firma', 'Escriba su nombre y apellidos.'); $('#nombre').focus(); return; }
    if (!$('#acepto').checked) { decir('#mal-firma', 'Para firmar, marque la casilla.'); $('#acepto').focus(); return; }
    const fin = ocupar($('#f-firma .boton'), 'Firmando…'); decir('#mal-firma', '');
    const r = await pedir('firmar', { huella: D.mia, acepta: true, tipo: modo, datos: modo === 'dibujada' ? JSON.stringify(trazos) : nombre });
    if (r.ok || r.motivo === 'ya_firmado') { const l = await pedir('leer'); if (l.ok) { D = l; return hecho(); } return mensaje('Firmado', 'Su firma está guardada. Para bajar su copia, abra otra vez el enlace.'); }
    fin();
    if (FALLOS[r.motivo]) return fallo(r);
    decir('#mal-firma', r.motivo === 'red' ? SIN_RED : r.motivo === 'firma' ? 'Esa firma no se puede guardar. Bórrela y dibújela otra vez, o escriba su nombre.' : 'No se ha podido firmar. Inténtelo otra vez.');
  }
  async function rechazar(ev) {
    ev.preventDefault();
    if (!confirm('¿Rechazar el documento? No se puede deshacer.')) return;
    const fin = ocupar($('#f-no .boton'), 'Rechazando…'), r = await pedir('rechazar', { motivo: $('#motivo').value });
    if (r.ok || r.motivo === 'rechazado') return mensaje('Ha rechazado el documento', 'La agencia ya lo sabe. No tiene que hacer nada más.');
    fin(); if (FALLOS[r.motivo]) return fallo(r);
    decir('#mal-no', r.motivo === 'red' ? SIN_RED : 'No se ha podido rechazar. Inténtelo otra vez.');
  }
  function hecho() {
    const todo = D.estado === 'completo', faltan = D.firmantes.filter((f) => f.estado !== 'firmado').map((f) => f.nombre);
    pintar(`<div class="caja ancha"><p class="de">${esc(D.agencia.nombre)}</p><h1>${todo ? 'Documento firmado' : 'Su firma está guardada'}</h1>
      <p>${todo ? 'Lo han firmado todos y ya no se puede cambiar. Guarde su copia: este enlace dejará de funcionar dentro de unas semanas.' : `Falta que firme ${esc(faltan.join(' y '))}. Cuando firmen todos, abra este mismo enlace, con el mismo código, para guardar la copia completa.`}</p>
      <button class="boton" type="button" data-a="imprimir">Guardar en PDF o imprimir</button></div>
      ${papel(vista(D))}
      <section class="fd-papel fd-constancia"><h3>Constancia de su firma</h3><dl><dt>Firmante</dt><dd>${esc(D.yo.nombre)}, ${esc(D.yo.papel)}</dd><dt>Fecha y hora</dt><dd>${esc(fechaHora(D.yo.cuando))} (hora de Madrid)</dd>${D.yo.ip ? `<dt>Conexión a internet (dirección IP)</dt><dd>${esc(D.yo.ip)}</dd>` : ''}${D.yo.navegador ? `<dt>Datos del navegador</dt><dd>${esc(D.yo.navegador)}</dd>` : ''}</dl><p>La huella que va al pie del documento es una serie de letras y números que sale de su texto: si alguien cambia una sola letra, sale otra distinta. Con ella puede comprobar que el documento de la agencia es el mismo que firmó usted. Si hiciera falta un perito, el método de cálculo es SHA-256.</p></section>`, `${D.numero} ${D.titulo}`);
  }
  document.addEventListener('submit', (ev) => ({ 'f-codigo': abrir, 'f-firma': firmar, 'f-no': rechazar }[ev.target.id] || ((e) => e.preventDefault()))(ev));
  document.addEventListener('click', (ev) => { const a = ev.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'reintentar') empezar(); if (a.dataset.a === 'imprimir') window.print(); if (a.dataset.a === 'borrar') { trazos = []; $('#lienzo').replaceChildren(); } });
  document.addEventListener('change', (ev) => { if (ev.target.name !== 'modo') return; modo = ev.target.value; $('#m-dibujada').hidden = modo !== 'dibujada'; $('#m-escrita').hidden = modo !== 'escrita'; decir('#mal-firma', ''); });
  window.addEventListener('beforeunload', (ev) => { if ($('#f-firma') && (trazos.length || $('#nombre').value)) ev.preventDefault(); });
  window.addEventListener('hashchange', empezar);
  empezar();
})();
