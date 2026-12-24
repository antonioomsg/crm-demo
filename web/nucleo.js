// Núcleo de la web pública: convierte los datos publicados de una agencia en páginas HTML completas.
// No toca el DOM ni la red: lo usan igual el generador (Node), la vista previa del CRM y la web cuando hay cambios.
// Necesita textos.js y mapa.js cargados antes. Todo lo que viene de los datos pasa por esc() o url().
globalThis.InmoWeb = (() => {
  'use strict';
  const T = globalThis.InmoWebTextos, MAPA = globalThis.InmoWebMapa;
  const IDIOMAS = ['es', 'en', 'fr', 'de', 'it', 'pt'];
  const DISENOS = { hacienda: 'Hacienda', catastro: 'Catastro', revista: 'Revista', inversion: 'Inversión', buscador: 'Buscador' };
  const FUENTES = { hacienda: ['cormorant', 'inter-400'], catastro: ['archivo', 'mono'], revista: ['instrument-i', 'inter-400'], inversion: ['grotesk', 'mono'], buscador: ['grotesk'] };

  // ---------- utilidades ----------
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = (u) => (typeof u === 'string' && /^(https:\/\/|http:\/\/localhost:|\/(?!\/)|blob:)[^\s"'()<>\\]*$/.test(u) ? u : '');
  const num = (v) => (v == null || v === '' || typeof v === 'boolean' || !Number.isFinite(+v) ? null : +v);
  const txt = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const lista = (v) => (Array.isArray(v) ? v : []);
  const plano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const aRuta = (t) => plano(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const pon = (t, x = {}) => String(t ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in x ? x[k] : m));
  const color = (c, def) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : def);

  // ---------- color: el acento se ajusta hasta que se lee ----------
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (r) => '#' + r.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
  const luz = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const mezcla = (a, b, k) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k));
  const legible = (c, fondo, min = 4.6) => { const hacia = luz(fondo) > 0.4 ? '#000000' : '#ffffff'; let k = 0, x = c; while (contraste(x, fondo) < min && k < 1) { k += 0.04; x = mezcla(c, hacia, Math.min(1, k)); } return x; };
  const encima = (c, oscuro = '#14120e') => (contraste('#ffffff', c) >= 4.5 || contraste('#ffffff', c) >= contraste(oscuro, c) ? '#ffffff' : oscuro);
  const FONDOS = { hacienda: ['#fffdf9', '#1c1914'], catastro: ['#efe9dd', '#1c1914'], revista: ['#f6f2ea', '#1c1914'], inversion: ['#11120e', '#edebe2'], buscador: ['#f5f6f2', '#17200f'] };
  const ACENTOS = { hacienda: '#8c6b3a', catastro: '#b4541f', revista: '#5b7550', inversion: '#c9bb55', buscador: '#2e7d32' };
  function tema(diseno, col = {}) {
    const [fondo, tinta] = FONDOS[diseno], ac0 = color(col.acento, ACENTOS[diseno]), ac = legible(ac0, fondo), oscuro = color(col.oscuro, '#161412'), noche = luz(oscuro) > 0.12 ? mezcla(oscuro, '#000000', 0.7) : oscuro;
    const dos = diseno === 'buscador' ? color(col.segundo, '#ef7d00') : ac, alza = { hacienda: '#ffffff', catastro: '#f8f4ea', revista: '#fffdf8', inversion: '#1b1c16', buscador: '#ffffff' }[diseno];
    return { fondo, noche, css: `:root{--fondo:${fondo};--tinta:${tinta};--ac:${ac};--ac-sobre:${encima(ac)};--ac-claro:${legible(ac0, noche)};--dos:${dos};--dos-sobre:${encima(dos)};--noche:${noche};--alza:${alza};--suave:${legible(mezcla(tinta, fondo, 0.36), fondo)};--linea:${mezcla(tinta, fondo, 0.84)}}` };
  }

  // ---------- provincias ----------
  const ALIAS = { araba: 'alava', 'araba/alava': 'alava', alacant: 'alicante', 'alacant/alicante': 'alicante', castello: 'castellon', 'castello/castellon': 'castellon', 'valencia/valencia': 'valencia', gipuzkoa: 'guipuzcoa', bizkaia: 'vizcaya', 'a coruna': 'la coruna', coruna: 'la coruna', 'illes balears': 'baleares', 'islas baleares': 'baleares', gerona: 'girona', lerida: 'lleida', orense: 'ourense', tenerife: 'santa cruz de tenerife', 'gran canaria': 'las palmas', logrono: 'la rioja', rioja: 'la rioja', 'principado de asturias': 'asturias', 'region de murcia': 'murcia', nafarroa: 'navarra' };
  const PROV = new Map(Object.keys(MAPA.provincias).map((n) => [plano(n), n]));
  const provincia = (p) => PROV.get(plano(p)) || PROV.get(ALIAS[plano(p)]) || null;
  const PROV_IDIOMA = {
    en: { Sevilla: 'Seville', Navarra: 'Navarre', Vizcaya: 'Biscay', Baleares: 'the Balearic Islands' }, fr: { Sevilla: 'Séville', 'Córdoba': 'Cordoue', 'Cádiz': 'Cadix', Granada: 'Grenade', Zaragoza: 'Saragosse', Barcelona: 'Barcelone', Girona: 'Gérone', Navarra: 'Navarre', Vizcaya: 'Biscaye', Valencia: 'Valence', Baleares: 'Îles Baléares', Murcia: 'Murcie', Salamanca: 'Salamanque', 'León': 'León', 'Castellón': 'Castellón', Segovia: 'Ségovie', Toledo: 'Tolède', 'Almería': 'Almería' },
    de: { Zaragoza: 'Saragossa', Baleares: 'Balearen', Asturias: 'Asturien', Cantabria: 'Kantabrien' }, it: { Sevilla: 'Siviglia', 'Córdoba': 'Cordova', 'Cádiz': 'Cadice', Zaragoza: 'Saragozza', Barcelona: 'Barcellona', Baleares: 'Baleari', Navarra: 'Navarra' },
    pt: { Sevilla: 'Sevilha', Zaragoza: 'Saragoça', Salamanca: 'Salamanca', Valencia: 'Valência', Baleares: 'Baleares', Asturias: 'Astúrias', Cantabria: 'Cantábria', Granada: 'Granada' },
  };
  const nomProv = (n, l) => (PROV_IDIOMA[l] || {})[n] || n;
  // Caja de un trazo del mapa: sirve para acercarlo a la zona donde hay fincas.
  function caja(d) { let x = 0, y = 0, r = [1e9, 1e9, -1e9, -1e9]; for (const m of d.matchAll(/([Ml])([^Mlz]+)/g)) { const n = (m[2].match(/-?\d+/g) || []).map(Number); for (let i = 0; i < n.length; i += 2) { if (m[1] === 'M' && !i) { x = n[0]; y = n[1]; } else { x += n[i]; y += n[i + 1]; } r = [Math.min(r[0], x), Math.min(r[1], y), Math.max(r[2], x), Math.max(r[3], y)]; } } return r; }

  // ---------- datos de entrada ----------
  // Misma forma que devuelve inmo.web_publica(slug). Se usa en la vista previa del CRM; lo comprueba tests/web_bd.mjs.
  function desdeCrm({ meta = {}, sitio = {}, estates = [], documentos = [] }) {
    const E = meta.empresa || {}, c = E.contacto || {}, base = (u) => u.replace(/-\d{2,4}x\d{2,4}(?=\.\w+$)/, '');
    const vale = (e) => !e.archivado && e.web === 'Publicada' && e.mandate !== 'Fuera de mercado' && !e.private;
    const fotosDe = (e) => {
      const fuera = new Set(lista(e.web_ocultas));
      if (num((e.imgs || {}).sinClasificar) > 0) return [];
      const m = new Map(), v = new Set(), nueva = (u) => !v.has(base(u)) && v.add(base(u));
      // Dentro del CRM las fotos ya vienen en orden y con su enlace temporal; en un volcado de datos hay que juntarlas.
      if (Array.isArray(e.fotos)) return e.fotos.filter((f) => f && !fuera.has(f.k) && (!f.web || nueva(f.k))).map((f) => ({ k: f.k, src: f.src || '', ...(f.ia ? { ia: true } : {}) }));
      [e.img, ...lista(e.imgs_web)].filter((u) => typeof u === 'string' && /^https:\/\/[^\s"'()<>\\]+$/.test(u)).forEach((u) => { if (nueva(u)) m.set(u, { k: u, src: u }); });
      documentos.filter((d) => d.ref === e.ref && d.clase === 'foto' && d.ruta).forEach((d) => m.set(d._id || d.id, { k: d._id || d.id, ruta: d.ruta, ...(d.ia ? { ia: true } : {}) }));
      const fs = [...new Set([...lista(e.galeria).filter((k) => m.has(k)), ...m.keys()])].map((k) => m.get(k));
      return fs.filter((f) => !fuera.has(f.k));
    };
    return {
      agencia: { slug: E.slug || '', nombre: E.nombre || '', corto: E.corto || E.nombre || '', region: sitio.region ?? E.region ?? '', logo: E.logo || null, contacto: { email: c.email || '', tel: c.tel || '' } },
      sitio: { diseno: E.diseno, marca: E.marca, portada: E.portada, portada_ref: E.portada_ref, lema: E.lema, sub: E.sub, pasos: E.pasos, colores: E.colores, ...Object.fromEntries(Object.entries(sitio).filter(([, v]) => v != null)) },
      tipos: meta.tipos || {},
      fincas: estates.filter(vale).map((e) => ({ ref: e.ref, titulo: e.name, texto: e.desc || '', prov: e.prov || '', tipo: e.cat || lista(e.cats)[0] || '', usos: lista(e.cats), ha: num(e.ha), m2: num(e.m2), casa: e.house || '', precio: e.precio_oculto ? null : num(e.price), op: ['venta', 'alquiler'].filter((k) => (e.lines || { venta: true })[k]).join('_') || 'venta', fotos: fotosDe(e), trad: Object.fromEntries(Object.entries(e.trad || {}).filter(([, t]) => t && t.ok).map(([k, t]) => [k, { titulo: t.name || '', texto: t.desc || '' }])) })),
    };
  }

  // Datos publicados -> sitio listo para pintar. fotos(f) puede devolver {srcset, src, grande, w, h, color}.
  function preparar(d, o = {}) {
    const A = d.agencia || {}, s = d.sitio || {}, c = A.contacto || {};
    const S = {
      base: (o.base || '/').replace(/\/?$/, '/'), origen: (o.origen || s.dominio || '').replace(/\/+$/, ''), modo: o.modo || 'publica', recursos: o.recursos || '', foto: o.fotos || ((f) => ({ src: f.src })), logo: o.logo || url(A.logo),
      slug: txt(A.slug, 40), nombre: txt(A.nombre, 120) || 'Agencia', corto: txt(A.corto, 60) || txt(A.nombre, 120) || 'Agencia', region: txt(A.region, 120), email: /^[^\s@<>"']+@[^\s@<>"']+$/.test(c.email || '') ? c.email : '', tel: /^[+\d\s().-]{6,24}$/.test(c.tel || '') ? c.tel : '',
      diseno: Object.hasOwn(DISENOS, s.diseno || '') ? s.diseno : 'hacienda', marca: s.marca === 'texto' ? 'texto' : 'logo', portada: s.portada === 'mapa' ? 'mapa' : 'foto', lema: txt(s.lema, 160), sub: txt(s.sub, 300),
      pasos: lista(s.pasos).filter((p) => Array.isArray(p) && txt(p[0])).slice(0, 4).map((p) => [txt(p[0], 80), txt(p[1], 300)]), trad: s.trad || {}, legal: s.legal || {}, tipos: d.tipos || {}, version: txt(d.version, 64), fecha: o.fecha || new Date().toISOString().slice(0, 10),
    };
    S.idiomas = ['es', ...IDIOMAS.slice(1).filter((l) => !Array.isArray(s.idiomas) || s.idiomas.includes(l))];
    S.tema = tema(S.diseno, s.colores || {});
    const vistos = new Set();
    // Sin plan que incluya la web queda una sola página: quién es la agencia y el formulario.
    S.solo = d.modo === 'contacto'; if (S.solo) S.portada = 'foto';
    S.fincas = (S.solo ? [] : lista(d.fincas)).filter((f) => f && f.ref).map((f, i) => {
      const prov = provincia(f.prov); let r = aRuta(f.ref) || `finca-${i + 1}`; while (vistos.has(r)) r += '-2'; vistos.add(r);
      const usos = lista(f.usos).map((x) => aRuta(x)).filter(Boolean), tipo = aRuta(f.tipo) || usos[0] || '';
      return { ref: String(f.ref).slice(0, 60), ruta: r, i, titulo: txt(f.titulo, 240) || String(f.ref), texto: txt(f.texto, 8000), prov, provRuta: prov ? aRuta(prov) : 'otras-zonas', tipo, usos: [...new Set([tipo, ...usos].filter(Boolean))], ha: num(f.ha), m2: num(f.m2), casa: ['present', 'reform', 'absent'].includes(f.casa) ? f.casa : '', precio: num(f.precio) || null, op: ['venta', 'alquiler', 'venta_alquiler'].includes(f.op) ? f.op : 'venta', trad: f.trad || {}, fotos: lista(f.fotos).map((x) => ({ ...S.foto(x), k: x.k || x.src || x.ruta, ia: !!x.ia })).filter((x) => url(x.src)), mod: f.mod || '' };
    });
    // Primero la que la agencia pone de portada; después las que tienen más fotos.
    S.fincas.sort((a, b) => (b.ref === s.portada_ref) - (a.ref === s.portada_ref) || (b.fotos.length > 1) - (a.fotos.length > 1) || a.i - b.i);
    S.provincias = [...new Set(S.fincas.map((f) => f.provRuta))].map((r) => { const fs = S.fincas.filter((f) => f.provRuta === r); return { ruta: r, prov: fs[0].prov, n: fs.length, ha: fs.reduce((t, f) => t + (f.ha || 0), 0) }; }).sort((a, b) => !a.prov - !b.prov || b.n - a.n || a.ruta.localeCompare(b.ruta));
    S.tiposHay = [...new Set(S.fincas.flatMap((f) => f.usos))].map((t) => ({ t, n: S.fincas.filter((f) => f.usos.includes(t)).length })).sort((a, b) => b.n - a.n);
    return S;
  }

  // ---------- rutas ----------
  const pagRuta = (S, l, clave, a, b) => { const R = T[l]._rutas, p = l === 'es' ? '' : `${l}/`; const x = { inicio: '', fincas: `${R.fincas}/`, provincia: `${R.fincas}/${a}/`, finca: `${R.fincas}/${a}/${b}/`, tipo: `${R.tipos}/${a}/`, vender: `${R.vender}/`, contacto: `${R.contacto}/`, legal: `${R.legal}/`, privacidad: `${R.privacidad}/`, cookies: `${R.cookies}/`, privado: `${R.privado}/` }[clave]; return S.base + p + x; };
  const rutaFinca = (S, l, f) => pagRuta(S, l, 'finca', f.provRuta, f.ruta);
  function rutas(S) {
    const una = (clave, a, b) => S.idiomas.map((l) => ({ l, clave, a, b, ruta: pagRuta(S, l, clave, a, b) }));
    if (S.solo) return [una('inicio'), una('legal'), una('privacidad'), una('cookies')].flat();
    return [una('inicio'), una('fincas'), ...S.provincias.map((p) => una('provincia', p.ruta)), ...S.tiposHay.map((t) => una('tipo', t.t)), ...S.fincas.map((f) => una('finca', f.provRuta, f.ruta)), una('vender'), una('contacto'), una('legal'), una('privacidad'), una('cookies'), una('privado')].flat();
  }
  function resolver(S, ruta) {
    let r = decodeURI(String(ruta).split(/[?#]/)[0]); if (!r.startsWith(S.base)) return null; r = r.slice(S.base.length).replace(/index\.html$/, '').replace(/\/+$/, '');
    const p = r.split('/').filter(Boolean), l = S.idiomas.includes(p[0]) && p[0] !== 'es' ? p.shift() : 'es', R = T[l]._rutas;
    if (!p.length) return { l, clave: 'inicio' };
    if (p[0] === R.fincas) return p.length === 1 ? { l, clave: 'fincas' } : p.length === 2 ? { l, clave: 'provincia', a: p[1] } : p.length === 3 ? { l, clave: 'finca', a: p[1], b: p[2] } : { l, clave: null };
    if (p[0] === R.tipos && p.length === 2) return { l, clave: 'tipo', a: p[1] };
    const k = ['vender', 'contacto', 'legal', 'privacidad', 'cookies', 'privado'].find((x) => R[x] === p[0]);
    return { l, clave: p.length === 1 && k ? k : null };
  }

  // ---------- una página ----------
  function pagina(S, ruta, extra = {}) {
    const q0 = typeof ruta === 'string' ? resolver(S, ruta) || { l: 'es', clave: null } : ruta, q = S.solo && !['legal', 'privacidad', 'cookies', null].includes(q0.clave) ? { l: q0.l, clave: 'inicio' } : q0, l = q.l, t = T[l], loc = t._local;
    const nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 2, useGrouping: 'always' }), n0 = new Intl.NumberFormat(loc, { maximumFractionDigits: 0, useGrouping: 'always' });
    const pl = (par, n) => pon(par[n === 1 ? 0 : 1], { n: n0.format(n) });
    const eur = (n) => (n == null ? t.consultar : new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }).format(n));
    const eurC = (n) => (n >= 1e5 ? `${new Intl.NumberFormat(loc, { maximumFractionDigits: 2 }).format(n / 1e6)} M€` : `${n0.format(n)} €`);
    const ha = (n) => `${nf.format(n)} ha`, sup = (f) => (f.ha != null ? ha(f.ha) : f.m2 ? `${nf.format(f.m2)} m²` : '');
    const ir = (clave, a, b) => pagRuta(S, l, clave, a, b), irF = (f) => rutaFinca(S, l, f);
    const prov = (f) => (f.prov ? nomProv(f.prov, l) : ''), provT = (p) => (p.prov ? nomProv(p.prov, l) : t.otras_zonas);
    const tipo = (k) => t.tipos[k] || txt(S.tipos[k], 60) || k, tel = S.tel.replace(/[^\d+]/g, '');
    const tr = (f) => { const x = l === 'es' ? null : f.trad[l]; return { titulo: (x && txt(x.titulo, 240)) || f.titulo, texto: (x && txt(x.texto, 8000)) || f.texto, tOrig: l !== 'es' && !(x && txt(x.titulo)), dOrig: l !== 'es' && !!f.texto && !(x && txt(x.texto)) }; };
    const deSitio = (k) => { if (l === 'es') return S[k]; const x = (S.trad[l] || {})[k]; return k === 'pasos' ? lista(x).filter((p) => Array.isArray(p) && txt(p[0])).map((p) => [txt(p[0], 80), txt(p[1], 300)]) : txt(x, 300); };
    const lema = deSitio('lema') || pon(t.lema, { r: S.region || t.espana }), sub = deSitio('sub');
    const enEs = (si) => (si ? ' lang="es"' : '');
    const resumen = (f) => { const x = t.tiposFrase[f.tipo] || tipo(f.tipo) || t.tiposFrase.recreo; return t.resumen({ T: x.charAt(0).toUpperCase() + x.slice(1), p: prov(f), ha: sup(f), casa: f.casa === 'absent' ? '' : f.casa, precio: eur(f.precio), ref: f.ref, op: f.op }); };

    // Cada imagen sale con su tamaño: la página no salta mientras carga.
    const img = (f, i, { tam = '100vw', alt = '', ya = false, clase = '', vt = '' } = {}) => { const x = f.fotos[i]; if (!x) return `<span class="sinfoto">${esc(t.fotos_pet)}</span>`; return `<img src="${esc(x.src)}"${x.srcset ? ` srcset="${esc(x.srcset)}" sizes="${tam}"` : ''} width="${x.w || 1200}" height="${x.h || 900}" alt="${esc(alt)}"${clase ? ` class="${clase}"` : ''} ${ya ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer"${x.color || vt ? ` style="${x.color ? `background-color:${color(x.color, '#ddd')}` : ''}${vt ? `;view-transition-name:${vt}` : ''}"` : ''}>`; };
    const marcaIa = (x) => (x && x.ia ? `<span class="ia">${esc(t.recreacion_c)}</span>` : '');

    const medianaHa = (() => { const v = S.fincas.filter((f) => f.precio && f.ha).map((f) => f.precio / f.ha).sort((a, b) => a - b); return v.length > 3 ? v[Math.floor(v.length / 2)] : null; })();
    const porHa = (f) => (f.precio && f.ha ? `${n0.format(Math.round(f.precio / f.ha))} ${t.eur_ha}` : '');
    const maxHa = Math.max(1, ...S.fincas.map((f) => f.ha || 0));
    const cuadro = (f, lado = 64) => { const k = Math.max(3, Math.sqrt((f.ha || 0) / maxHa) * lado); return `<svg class="cuadro" viewBox="0 0 ${lado} ${lado}" width="${lado}" height="${lado}" aria-hidden="true"><rect x=".5" y=".5" width="${lado - 1}" height="${lado - 1}" class="marco"/><rect x="0" y="${(lado - k).toFixed(1)}" width="${k.toFixed(1)}" height="${k.toFixed(1)}" class="lleno"/></svg>`; };
    const tarjeta = (f, i, { ya = 0, h = 'h3', tam = '(min-width:1100px) 400px,(min-width:700px) 48vw,92vw' } = {}) => {
      const x = tr(f), D = S.diseno;
      return `<li class="tj" data-t="${esc(f.tipo)}" data-u="${esc(f.usos.join(' '))}" data-p="${esc(f.provRuta)}" data-h="${f.ha ?? ''}" data-e="${f.precio ?? ''}" data-c="${f.casa === 'present' || f.casa === 'reform' ? 1 : f.casa ? 0 : ''}" data-o="${f.op}" data-i="${i}" data-q="${esc(plano(`${f.ref} ${x.titulo} ${f.titulo} ${prov(f)} ${f.prov || ''} ${f.usos.map(tipo).join(' ')}`))}"><a href="${esc(irF(f))}">
        <span class="tj-f">${img(f, 0, { tam, ya: i < ya })}${marcaIa(f.fotos[0])}${f.op !== 'venta' ? `<span class="op">${esc(t[f.op])}</span>` : ''}</span>
        <span class="tj-c"><span class="tj-z">${esc([prov(f), tipo(f.tipo)].filter(Boolean).join(' · '))}</span><${h} class="tj-t"${enEs(x.tOrig)}>${esc(x.titulo)}</${h}>
        <span class="tj-d">${D === 'catastro' && f.ha ? cuadro(f) : ''}<span class="tj-s">${esc(sup(f))}</span>${f.casa && f.casa !== 'absent' ? `<span class="tj-k">${esc(f.casa === 'reform' ? t.t_ref : t.t_casa)}</span>` : ''}${D === 'inversion' && porHa(f) ? `<span class="tj-r">${esc(porHa(f))}</span>` : ''}<b class="tj-e">${esc(eur(f.precio))}</b></span></span></a></li>`;
    };
    const rejilla = (fs, o = {}) => `<ul class="rej${o.clase ? ` ${o.clase}` : ''}"${o.id ? ` id="${o.id}"` : ''}>${fs.map((f, i) => tarjeta(f, i, o)).join('')}</ul>`;

    // ---------- buscador ----------
    const OPS = { ha: [5, 20, 50, 100, 200, 500, 1000], e: [250000, 500000, 1000000, 2000000, 4000000, 8000000] };
    const sel = (nom, rot, ops, val = '', extra = '') => `<label class="c"><span>${esc(rot)}</span><select name="${nom}"${extra}>${ops.map(([k, x]) => `<option value="${esc(k)}"${String(k) === String(val) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`;
    const opsTipo = () => S.tiposHay.map(({ t: k }) => [k, tipo(k)]), opsProv = () => S.provincias.map((p) => [p.ruta, provT(p)]);
    const hayAlq = S.fincas.some((f) => f.op !== 'venta');
    const filtros = (val = {}) => `<form class="fil" id="filtros" action="${esc(ir('fincas'))}" method="get" role="search" aria-label="${esc(t.filtros)}">
        <div class="fil-cab"><b>${esc(t.filtros)}</b><button type="button" class="bt-x" data-w="fil-cerrar" aria-label="${esc(t.cerrar)}">×</button></div>
        <div class="fil-c">${sel('tipo', t.tipo, [['', t.cualquiera], ...[...new Set(S.fincas.map((f) => f.tipo))].filter(Boolean).map((k) => [k, tipo(k)])], val.tipo)}${sel('uso', t.uso, [['', t.cualquiera], ...opsTipo()], val.uso)}${sel('prov', t.provincia, [['', t.todas_prov], ...opsProv()], val.prov)}
        ${sel('hamin', t.sup_desde, [['', t.sin_min], ...OPS.ha.map((n) => [n, ha(n)])])}${sel('hamax', t.sup_hasta, [['', t.sin_max], ...OPS.ha.map((n) => [n, ha(n)])])}${sel('emin', t.precio_desde, [['', t.sin_min], ...OPS.e.map((n) => [n, eur(n)])])}${sel('emax', t.precio_hasta, [['', t.sin_max], ...OPS.e.map((n) => [n, eur(n)])])}
        ${hayAlq ? sel('op', t.operacion, [['', t.cualquiera], ['venta', t.venta], ['alquiler', t.alquiler]]) : ''}<label class="c"><span>${esc(t.palabra)}</span><input name="q" type="search" autocomplete="off" maxlength="60"></label><label class="ck"><input type="checkbox" name="casa" value="1"><span>${esc(t.con_casa)}</span></label></div>
        <div class="fil-p"><button type="reset" class="bt li" data-w="quitar">${esc(t.quitar)}</button><button type="submit" class="bt" data-w="ver">${esc(pl(t.ver_n, S.fincas.length))}</button></div></form>`;
    const ordenar = () => sel('orden', t.orden, [['', t.o_dest], ['e1', t.o_p1], ['e2', t.o_p2], ['h2', t.o_h2], ['h1', t.o_h1]], '', ' form="filtros"');
    const rapido = () => `<form class="rap" action="${esc(ir('fincas'))}" method="get" role="search" aria-label="${esc(t.buscar)}">${sel('uso', t.tipo, [['', t.cualquiera], ...opsTipo()])}${sel('prov', t.provincia, [['', t.todas_prov], ...opsProv()])}${sel('hamin', t.sup_desde, [['', t.sin_min], ...OPS.ha.map((n) => [n, ha(n)])])}<button class="bt">${esc(t.buscar)}</button></form>`;
    const frase = () => { const s = (nom, rot, ops) => `<label><span class="vh">${esc(rot)}</span><select name="${nom}">${ops.map(([k, x]) => `<option value="${esc(k)}">${esc(x)}</option>`).join('')}</select></label>`; return `<form class="frase" action="${esc(ir('fincas'))}" method="get" role="search" aria-label="${esc(t.buscar)}"><p>${esc(t.frase[0])} ${s('uso', t.tipo, [['', t.f_tipo], ...opsTipo().map(([k, x]) => [k, t.tiposFrase[k] ? t.un(t.tiposFrase[k]) : x])])} ${esc(t.frase[1])} ${s('prov', t.provincia, [['', t.f_prov], ...S.provincias.map((p) => [p.ruta, p.prov ? pon(t.f_en, { p: provT(p) }).replace(/ de (?=[AEIOUÁÉÍÓÚ])/, l === 'fr' ? ' d’' : ' de ') : provT(p)])])} ${esc(t.frase[2])} ${s('hamin', t.superficie, [['', t.f_sup], ...OPS.ha.map((n) => [n, pon(t.f_mas, { n: nf.format(n) })])])} ${esc(t.frase[3])} ${s('emax', t.precio, [['', t.f_precio], ...OPS.e.map((n) => [n, pon(t.f_max, { n: eur(n) })])])}.</p><button class="bt">${esc(pl(t.ver_n, S.fincas.length))}</button></form>`; };

    // ---------- mapa ----------
    function mapa({ solo = null, enlaces = true, clase = '' } = {}) {
      const hay = new Map(S.provincias.filter((p) => p.prov).map((p) => [p.prov, p])), max = Math.max(1, ...[...hay.values()].map((p) => p.n));
      const cs = (solo ? [solo] : [...hay.keys()]).map((n) => caja(MAPA.provincias[n][0])); if (!cs.length) return '';
      let [x0, y0, x1, y1] = cs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
      const m = solo ? 90 : 26; x0 -= m; y0 -= m; x1 += m; y1 += m; if (x1 - x0 > 330) { x0 = -6; x1 = MAPA.caja[0] + 6; y0 = -6; y1 = y1 > 350 + m ? MAPA.caja[1] + 6 : 336; }
      if (y1 - y0 < (x1 - x0) * 0.62) { const f = ((x1 - x0) * 0.62 - (y1 - y0)) / 2; y0 -= f; y1 += f; }
      const W = x1 - x0, k = W / 400, fs = [], on = [];
      for (const [n, [d, cx, cy]] of Object.entries(MAPA.provincias)) {
        const p = hay.get(n), dentro = cx > x0 - 40 && cx < x1 + 40 && cy > y0 - 40 && cy < y1 + 40; if (!dentro) continue;
        if (!p || (solo && solo !== n)) { fs.push(`<path d="${d}"/>`); continue; }
        const r = solo ? 0 : (9 + 9 * Math.sqrt(p.n / max)) * k, rot = `${nomProv(n, l)}: ${pl(t.n_fincas, p.n)}`;
        on.push([cx, cy, `${enlaces ? `<a href="${esc(ir('provincia', p.ruta))}" data-p="${esc(p.ruta)}" aria-label="${esc(rot)}">` : '<g>'}<path d="${d}" class="on" style="--k:${(0.35 + 0.65 * p.n / max).toFixed(2)}"/>${solo ? '' : `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}"/><text x="${cx}" y="${(cy + 4.4 * k).toFixed(1)}" font-size="${(13 * k).toFixed(1)}">${p.n}</text>`}${enlaces ? '</a>' : '</g>'}`]);
      }
      on.sort((a, b) => a[1] - b[1]);
      return `<svg class="mapa${clase ? ` ${clase}` : ''}" viewBox="${[x0, y0, W, y1 - y0].map((v) => v.toFixed(0)).join(' ')}" ${enlaces ? `role="group" aria-label="${esc(t.mapa_de)}"` : 'aria-hidden="true"'}><g class="resto">${fs.join('')}</g>${on.map((x) => x[2]).join('')}</svg>`;
    }
    const chipsProv = (cur = '') => `<ul class="chips">${S.provincias.map((p) => `<li><a href="${esc(ir('provincia', p.ruta))}" data-p="${esc(p.ruta)}"${cur === p.ruta ? ' aria-current="page"' : ''}>${esc(provT(p))} <small>${p.n}</small></a></li>`).join('')}</ul>`;
    const chipsTipo = (cur = '') => `<ul class="chips">${S.tiposHay.map((x) => `<li><a href="${esc(ir('tipo', x.t))}"${cur === x.t ? ' aria-current="page"' : ''}>${esc(tipo(x.t))} <small>${x.n}</small></a></li>`).join('')}</ul>`;

    // ---------- piezas comunes ----------
    const restoMarca = S.corto && S.corto !== S.nombre && S.nombre.includes(S.corto) ? S.nombre.replace(S.corto, '').replace(/\s+/g, ' ').trim() : '';
    const marca = `<a class="logo" href="${esc(ir('inicio'))}" aria-label="${esc(S.nombre)}">${S.marca === 'texto' || !S.logo ? `<span><b>${esc(S.corto)}</b>${restoMarca ? `<small>${esc(restoMarca)}</small>` : ''}</span>` : `<img src="${esc(S.logo)}" alt="" height="44" decoding="async" referrerpolicy="no-referrer">`}</a>`;
    const alternas = q.clave ? S.idiomas.map((x) => [x, pagRuta(S, x, q.clave, q.a, q.b)]) : S.idiomas.map((x) => [x, pagRuta(S, x, 'inicio')]);
    const enlacesNav = S.solo ? '' : [['fincas', t.n_fincas_nav], ['vender', t.n_vender], ['contacto', t.n_contacto]].map(([k, x]) => `<a href="${esc(ir(k))}"${q.clave === k ? ' aria-current="page"' : ''}>${esc(x)}</a>`).join('');
    const idiomas = S.idiomas.length > 1 ? `<details class="idi"><summary><span class="vh">${esc(t.idioma)}: </span><span aria-hidden="true">${l.toUpperCase()}</span><span class="vh">${esc(t._nombre)}</span></summary><ul>${alternas.map(([x, r]) => `<li><a href="${esc(r)}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="true"' : ''}>${esc(T[x]._nombre)}</a></li>`).join('')}</ul></details>` : '';
    const banda = S.modo === 'publica' ? '' : `<div class="banda" role="note">${S.modo === 'demo' ? `${esc(t.banda_demo)} <b>${esc(pon(t.banda_demo2, { a: S.nombre }))}</b>` : `<b>${esc(t.banda_previa)}</b> ${esc(t.banda_previa2)}`}</div>`;
    const cab = `<a class="salto" href="#contenido">${esc(t.saltar)}</a>${banda}<header class="cab"><div class="an">${marca}<nav class="nav" aria-label="${esc(t.menu)}">${enlacesNav}</nav>${S.tel ? `<a class="cab-tel" href="tel:${esc(tel)}">${esc(S.tel)}</a>` : ''}${idiomas}${S.solo ? (S.tel ? `<a class="cab-solo" href="tel:${esc(tel)}">${esc(t.llamar)}</a>` : '') : `<details class="men"><summary><span class="vh">${esc(t.menu)}</span><i aria-hidden="true"></i></summary><nav aria-label="${esc(t.menu)}">${enlacesNav}${S.tel ? `<a href="tel:${esc(tel)}">${esc(S.tel)}</a>` : ''}</nav></details>`}</div></header>`;
    const datosContacto = `<ul class="datos">${S.tel ? `<li><span>${esc(t.telefono)}</span><a href="tel:${esc(tel)}">${esc(S.tel)}</a></li>` : ''}${S.email ? `<li><span>${esc(t.correo)}</span><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></li>` : ''}${S.region ? `<li><span>${esc(t.zona)}</span>${esc(S.region)}</li>` : ''}</ul>`;
    const formulario = ({ f = null, interes = 'comprar' } = {}) => `<form class="fm" data-w="consulta" novalidate${f ? ` data-ref="${esc(f.ref)}"` : ''}>
        <noscript><p class="nota">${esc(t.sin_js)}${S.email ? ` <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}</p></noscript>
        ${f ? `<p class="fm-ref">${esc(pon(t.sobre, { r: f.ref }))}</p>` : ''}
        <div class="dos"><label class="c"><span>${esc(t.nombre)}</span><input name="nombre" autocomplete="name" maxlength="120" required><em hidden></em></label><label class="c"><span>${esc(t.correo)}</span><input name="email" type="email" inputmode="email" autocomplete="email" maxlength="160"><em hidden></em></label></div>
        <div class="dos"><label class="c"><span>${esc(t.telefono)}</span><input name="tel" type="tel" autocomplete="tel" maxlength="40"><em hidden></em></label>${f ? '' : sel('interes', t.interes, [['comprar', t.i_comprar], ['vender', t.i_vender], ['otra', t.i_otra]], interes)}</div>
        <label class="c"><span>${esc(t.mensaje)}</span><textarea name="mensaje" rows="4" maxlength="4000" required></textarea><em hidden></em></label>
        <p class="trampa" aria-hidden="true"><label>Web<input name="web" tabindex="-1" autocomplete="off"></label></p>
        <label class="ck"><input type="checkbox" name="acepto" required><span>${pon(t.acepto, { u: esc(ir('privacidad')) })}</span><em hidden></em></label>
        <p class="fm-mal" role="alert" hidden></p><button class="bt">${esc(t.enviar)}</button></form><div class="fm-ok" role="status" tabindex="-1" hidden></div>`;
    const contacto = (o = {}) => `<section class="sec contacto" id="contacto"><div class="an"><div><h2>${esc(t.c_h)}</h2><p>${esc(t.c_txt)}</p>${datosContacto}</div><div class="fm-caja">${formulario(o)}</div></div></section>`;
    const pasos = () => { const p = deSitio('pasos'); return p.length ? p : t.pasos; };
    const vender = () => `<section class="sec vender"><div class="an"><div class="sec-c"><h2>${esc(pon(t.v_h, { a: S.corto }))}</h2><p>${esc(t.v_txt)}</p></div><ol>${pasos().map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol><p><a class="bt" href="${esc(ir('vender'))}">${esc(t.v_boton)}</a></p></div></section>`;
    const zonas = () => (S.provincias.some((p) => p.prov) ? `<section class="sec zonas"><div class="an"><div class="zonas-t"><h2>${esc(t.por_prov)}</h2>${chipsProv()}<h3>${esc(t.por_tipo)}</h3>${chipsTipo()}</div>${mapa()}</div></section>` : '');
    const pie = `<footer class="pie"><div class="an"><p><b>${esc(S.nombre)}</b>${S.region ? `<br>${esc(S.region)}` : ''}</p><p>${S.tel ? `<a href="tel:${esc(tel)}">${esc(S.tel)}</a><br>` : ''}${S.email ? `<a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : ''}</p><nav aria-label="${esc(t.l_legal)}">${[['legal', t.l_legal], ['privacidad', t.l_priv], ['cookies', t.l_cook]].map(([k, x]) => `<a href="${esc(ir(k))}">${esc(x)}</a>`).join('')}</nav></div></footer>`;
    const total = S.fincas.length, totalHa = S.fincas.reduce((s, f) => s + (f.ha || 0), 0), nProv = S.provincias.filter((p) => p.prov).length;
    const vacio = () => `<section class="sec"><div class="an vacio"><h2>${esc(t.vacio)}</h2><p>${esc(t.vacio_txt)}</p><p><a class="bt" href="${esc(ir('contacto'))}">${esc(t.n_contacto)}</a></p></div></section>`;
    const heroFoto = () => { const f = S.fincas.find((x) => x.fotos.length) || null; return f ? [f, f.fotos.length > 1 && !f.fotos[1].ia ? 1 : 0] : null; };
    const verTodas = () => `<p class="vertodas"><a class="bt" href="${esc(ir('fincas'))}">${esc(pl(t.ver_fincas, total))}</a></p>`;
    const botones = (ver = true) => `<p class="hero-b">${ver && total ? `<a class="bt" href="${esc(ir('fincas'))}">${esc(pl(t.ver_fincas, total))}</a>` : ''}<a class="bt li" href="${esc(ir('vender'))}">${esc(t.vender_finca)}</a></p>`;
    const mesAno = () => new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(new Date(`${S.fecha}T12:00:00`));

    // ---------- las cinco portadas ----------
    const PORTADA = {
      // Una fotografía a pantalla completa y un paseo en horizontal por las primeras fincas.
      hacienda: () => { const h = heroFoto(); return `<section class="hero">${h && S.portada !== 'mapa' ? img(h[0], h[1], { ya: true, clase: 'hero-f' }) : ''}<div class="an">${S.region ? `<p class="kk">${esc(S.region)}</p>` : ''}<h1>${esc(lema)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${botones()}</div>${S.portada === 'mapa' ? mapa() : ''}</section>${total ? `<section class="sec abre"><div class="an"><p class="gran">${esc(n0.format(total))} ${esc(t.c_fincas[total === 1 ? 0 : 1])}${nProv ? `, ${esc(n0.format(nProv))} ${esc(t.c_prov[nProv === 1 ? 0 : 1])}` : ''}${totalHa ? `, ${esc(n0.format(Math.round(totalHa)))} ${esc(t.c_ha)}` : ''}.</p>${rapido()}</div></section>
        <section class="paseo" aria-label="${esc(t.destacadas)}"><ul tabindex="0">${S.fincas.filter((f) => f.fotos.length).slice(0, 7).map((f, i) => { const x = tr(f); return `<li><a href="${esc(irF(f))}">${img(f, 0, { tam: '(min-width:900px) 60vw,84vw', ya: false })}${marcaIa(f.fotos[0])}<span><small>${esc([prov(f), sup(f)].filter(Boolean).join(' · '))}</small><strong${enEs(x.tOrig)}>${esc(x.titulo)}</strong></span></a></li>`; }).join('')}</ul></section>
        <section class="sec"><div class="an"><h2>${esc(t.en_cartera)}</h2>${rejilla(S.fincas.slice(7, 13).length > 2 ? S.fincas.slice(7, 13) : S.fincas.slice(0, 6))}${verTodas()}</div></section>${zonas()}` : vacio()}`; },
      // El mapa manda y cada finca se dibuja a su tamaño real al lado de las demás.
      catastro: () => { const con = [...S.fincas].filter((f) => f.ha).sort((a, b) => b.ha - a.ha).slice(0, 14), L = 100; const h = heroFoto(); return `<section class="hero"><div class="an"><div class="hero-t">${S.region ? `<p class="kk">${esc(S.region)}</p>` : ''}<h1>${esc(lema)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${botones()}</div><div class="hero-m">${S.portada === 'mapa' || !h ? mapa() : img(h[0], h[1], { ya: true, clase: 'hero-f', tam: '(min-width:900px) 50vw,100vw' })}</div></div>${totalHa ? `<dl class="suma an"><div><dt>${esc(t.c_ha)}</dt><dd>${esc(n0.format(Math.round(totalHa)))}</dd></div><div><dt>${esc(t.c_fincas[total === 1 ? 0 : 1])}</dt><dd>${esc(n0.format(total))}</dd></div><div><dt>${esc(t.c_prov[nProv === 1 ? 0 : 1])}</dt><dd>${esc(n0.format(nProv))}</dd></div></dl>` : ''}</section>${total ? `${con.length > 2 ? `<section class="sec escala"><div class="an"><h2>${esc(t.escala)}</h2><p>${esc(t.escala_txt)}</p><ul style="--n:${con.length}">${con.map((f) => `<li style="--l:${(Math.sqrt(f.ha / con[0].ha) * L).toFixed(1)}"><a href="${esc(irF(f))}" aria-label="${esc(`${tr(f).titulo}, ${ha(f.ha)}`)}"><i></i><b>${esc(ha(f.ha))}</b><small>${esc(prov(f) || f.ref)}</small></a></li>`).join('')}</ul><p class="nota">${esc(t.escala_ref)}</p></div></section>` : ''}<section class="sec"><div class="an"><h2>${esc(t.en_cartera)}</h2>${rapido()}${rejilla(S.fincas.slice(0, 12), { tam: '(min-width:900px) 260px,40vw' })}${verTodas()}</div></section>${S.portada === 'mapa' ? '' : zonas()}` : vacio()}`; },
      // La cabecera de una revista: portada, sumario y reportajes a página completa.
      revista: () => { const h = heroFoto(), su = S.fincas.slice(0, 9); return `<section class="hero"><div class="tapa">${h && S.portada !== 'mapa' ? img(h[0], h[1], { ya: true, clase: 'hero-f' }) : mapa()}<p class="tapa-m" aria-hidden="true" style="--n:${Math.max(8, S.corto.length)}">${esc(S.corto)}</p><p class="tapa-n">${esc(pon(t.numero, { f: mesAno() }))}</p><div class="tapa-l"><h1>${esc(lema)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${botones()}</div></div></section>${total ? `<section class="sec sumario"><div class="an"><h2>${esc(t.sumario)}</h2><ol>${su.map((f) => { const x = tr(f); return `<li><a href="${esc(irF(f))}"><span${enEs(x.tOrig)}>${esc(x.titulo)}</span><small>${esc([prov(f), sup(f)].filter(Boolean).join(', '))}</small></a></li>`; }).join('')}</ol>${rapido()}</div></section>
        <section class="sec reportajes"><div class="an">${rejilla(S.fincas.slice(0, 6), { tam: '(min-width:900px) 58vw,100vw' })}${verTodas()}</div></section>${S.portada === 'mapa' ? '' : zonas()}` : vacio()}`; },
      // Precio y superficie en un gráfico que se puede tocar, y la cartera en forma de datos.
      inversion: () => { const h = heroFoto(); return `<section class="hero">${h && S.portada !== 'mapa' ? img(h[0], h[1], { ya: true, clase: 'hero-f' }) : ''}<div class="an">${S.region ? `<p class="kk">${esc(S.region)}</p>` : ''}<h1>${esc(lema)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${botones()}</div></section>${total ? `${grafico()}<section class="sec"><div class="an"><h2>${esc(t.en_cartera)}</h2>${rapido()}${rejilla(S.fincas.slice(0, 12), { tam: '(min-width:1100px) 300px,(min-width:700px) 46vw,34vw' })}${verTodas()}</div></section>${zonas()}` : vacio()}`; },
      // Buscar es lo primero: una frase que se completa sola.
      buscador: () => { const h = heroFoto(); return `<section class="hero">${h && S.portada !== 'mapa' ? img(h[0], h[1], { ya: true, clase: 'hero-f' }) : ''}<div class="an">${S.region ? `<p class="kk">${esc(S.region)}</p>` : ''}<h1>${esc(lema)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}${total ? frase() : ''}${botones(false)}</div></section>${total ? `<section class="sec"><div class="an">${chipsTipo()}${rejilla(S.fincas.slice(0, 8), { tam: '(min-width:1100px) 300px,(min-width:700px) 46vw,82vw' })}${verTodas()}</div></section>${zonas()}` : vacio()}`; },
    };
    function grafico() {
      const v = S.fincas.filter((f) => f.precio && f.ha && f.op !== 'alquiler'); if (v.length < 4) return '';
      const W = 360, H = 300, M = [14, 12, 34, 50], lg = Math.log10, r = (k) => { const x = v.map((f) => lg(f[k])); const a = Math.min(...x), b = Math.max(...x), m = Math.max(0.12, (b - a) * 0.08); return [a - m, b + m]; }, [a0, a1] = r('ha'), [b0, b1] = r('precio');
      const X = (n) => M[3] + (lg(n) - a0) / (a1 - a0) * (W - M[3] - M[1]), Y = (n) => H - M[2] - (lg(n) - b0) / (b1 - b0) * (H - M[0] - M[2]);
      const marcas = (a, b) => { const o = []; for (let e = Math.floor(a); e <= b; e++) for (const k of b - a > 2.2 ? [1] : [1, 3]) { const n = k * 10 ** e; if (lg(n) >= a && lg(n) <= b) o.push(n); } return o; };
      return `<section class="sec grafico"><div class="an"><div><h2>${esc(t.grafico)}</h2><p>${esc(t.grafico_txt)}</p>${medianaHa ? `<p class="mediana">${esc(pon(t.mediana, { n: `${n0.format(Math.round(medianaHa))} ${t.eur_ha}` }))}</p>` : ''}<p class="graf-dato" aria-live="polite" hidden></p></div><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(t.grafico)}">${marcas(a0, a1).map((n) => `<line x1="${X(n).toFixed(1)}" x2="${X(n).toFixed(1)}" y1="${M[0]}" y2="${H - M[2]}"/><text x="${X(n).toFixed(1)}" y="${H - 16}" text-anchor="middle">${esc(ha(n))}</text>`).join('')}${marcas(b0, b1).map((n) => `<line y1="${Y(n).toFixed(1)}" y2="${Y(n).toFixed(1)}" x1="${M[3]}" x2="${W - M[1]}"/><text x="${M[3] - 6}" y="${(Y(n) + 3).toFixed(1)}" text-anchor="end">${esc(eurC(n))}</text>`).join('')}${v.map((f) => { const d = `${tr(f).titulo}. ${ha(f.ha)}, ${eur(f.precio)}, ${porHa(f)}`; return `<a href="${esc(irF(f))}" aria-label="${esc(d)}" data-d="${esc(d)}"><circle class="zona" cx="${X(f.ha).toFixed(1)}" cy="${Y(f.precio).toFixed(1)}" r="14"/><circle cx="${X(f.ha).toFixed(1)}" cy="${Y(f.precio).toFixed(1)}" r="5"/></a>`; }).join('')}</svg></div></section>`;
    }

    // ---------- páginas ----------
    const P = { estado: 200, l, clave: q.clave, robots: 'index,follow,max-image-preview:large', ld: [] };
    const abs = (r) => (/^https?:/.test(r) ? r : S.origen + r);
    const migas = (xs) => { P.ld.push({ '@type': 'BreadcrumbList', itemListElement: xs.map(([n, r], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: abs(r) })) }); return `<nav class="migas" aria-label="${esc(t.inicio)}"><ol>${xs.slice(0, -1).map(([n, r]) => `<li><a href="${esc(r)}">${esc(n)}</a></li>`).join('')}</ol></nav>`; };
    const listaLd = (fs) => P.ld.push({ '@type': 'ItemList', numberOfItems: fs.length, itemListElement: fs.map((f, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(irF(f)), name: tr(f).titulo })) });
    const listado = (fs, h1, migasX, { val = {}, provActual = null, tipoActual = '' } = {}) => {
      listaLd(fs);
      return `<main id="contenido" class="listado"><div class="an">${migas(migasX)}<h1>${esc(h1)}</h1>${tipoActual ? chipsTipo(tipoActual) : ''}</div>
        <div class="an lis" data-w="lista" data-total="${S.fincas.length}">${filtros(val)}
          <div class="lis-b"><div class="barra"><p class="cuantas" role="status" aria-live="polite">${esc(pl(t.n_fincas, fs.length))}</p><button type="button" class="bt li abre-f" data-w="fil-abrir" aria-controls="filtros" aria-expanded="false">${esc(t.filtrar)}<span hidden></span></button>${ordenar()}</div>
          <p class="activos" hidden></p>
          ${S.provincias.some((p) => p.prov) ? `<details class="pliegue-m"><summary>${esc(t.ver_mapa)}</summary>${mapa()}${chipsProv(provActual || '')}</details>` : ''}
          ${rejilla(fs, { ya: 2, h: 'h2', id: 'rejilla' })}<p class="sindato" hidden></p>
          <div class="vacio" data-w="nada" hidden><h2>${esc(t.ninguna)}</h2><p>${esc(t.ninguna_txt)}</p><p><button type="button" class="bt" data-w="quitar">${esc(t.quitar)}</button> <a class="bt li" data-w="contar" href="${esc(ir('contacto'))}">${esc(t.contar)}</a></p></div></div></div></main>`;
    };
    const agenciaLd = { '@type': 'RealEstateAgent', '@id': `${S.origen}${S.base}#agencia`, name: S.nombre, url: `${S.origen}${S.base}`, ...(S.logo ? { logo: abs(S.logo) } : {}), ...(S.tel ? { telephone: S.tel } : {}), ...(S.email ? { email: S.email } : {}), ...(S.region ? { areaServed: S.region } : {}), ...(txt(S.legal.domicilio) ? { address: { '@type': 'PostalAddress', streetAddress: txt(S.legal.domicilio), addressCountry: 'ES' } } : {}) };
    // Lo que manda la ley en la web de una empresa (LSSI, artículo 10). Si falta, en el CRM se ve marcado.
    const falta = (x) => (S.modo === 'publica' ? '' : `<mark>${esc(pon(t.falta, { x: x === x.toUpperCase() ? x : x.toLowerCase() }))}</mark>`);
    const datosLegales = () => `<dl class="kv">${[[t.d_razon, txt(S.legal.razon), 1], [t.d_nif, txt(S.legal.nif), 1], [t.d_dom, txt(S.legal.domicilio), 1], [t.correo, S.email, 1], [t.telefono, S.tel], [t.d_reg, txt(S.legal.registro)], [t.d_col, txt(S.legal.colegiado)]].map(([k, v, ob]) => (v || (ob && falta(k)) ? `<dt>${esc(k)}</dt><dd>${v ? esc(v) : falta(k)}</dd>` : '')).join('')}</dl>`;
    const legal = (k, h1) => { const d = { a: esc(S.nombre), m: S.email ? `<a href="mailto:${esc(S.email)}">${esc(S.email)}</a>` : falta(t.correo) }; return `<main id="contenido" class="legal"><div class="an">${migas([[t.inicio, ir('inicio')], [h1, ir(k)]])}<h1>${esc(h1)}</h1>${t.prevalece ? `<p class="nota">${esc(t.prevalece)} <a href="${esc(pagRuta(S, 'es', k))}" hreflang="es" lang="es">Español</a></p>` : ''}${t[k](d).map(([h, p]) => `<h2>${esc(h)}</h2>${p === '@datos' ? datosLegales() : `<p>${p}</p>`}`).join('')}</div></main>`; };

    function ficha(f) {
      const x = tr(f), alt = (i) => pon(t.foto, { t: x.titulo, i: i + 1, n: f.fotos.length }), n = f.fotos.length, U = abs(irF(f)), otrasP = S.fincas.filter((g) => g !== f && g.prov && g.prov === f.prov), otras = [...otrasP, ...S.fincas.filter((g) => g !== f && !otrasP.includes(g) && g.usos.some((u) => f.usos.includes(u)))].slice(0, 3);
      const hechos = [[t.superficie, f.ha != null ? ha(f.ha) : ''], [t.construido, f.m2 ? `${nf.format(f.m2)} m²` : ''], [t.provincia, prov(f)], [t.usos, f.usos.map(tipo).join(', ')], [t.casa, { present: t.casa_si, reform: t.casa_ref, absent: t.casa_no }[f.casa]], S.diseno === 'inversion' ? [t.eur_ha, porHa(f)] : ['', ''], [t.referencia, f.ref]].filter(([, v]) => v);
      const desc = x.texto ? `${x.dOrig ? `<p class="orig">${esc(pon(t.original, { i: t.idiomas.es }))}</p>` : ''}<div${enEs(x.dOrig)}>${x.texto.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : `<p>${esc(t.desc_vacia)}</p>`;
      const compartir = `<details class="comp" data-w="compartir" data-titulo="${esc(x.titulo)}" data-url="${esc(U)}"><summary class="bt li">${esc(t.compartir)}</summary><ul><li><a href="https://wa.me/?text=${encodeURIComponent(`${x.titulo} ${U}`)}" target="_blank" rel="noopener noreferrer">${esc(t.whatsapp)}</a></li><li><a href="mailto:?subject=${encodeURIComponent(x.titulo)}&amp;body=${encodeURIComponent(U)}">${esc(t.correo_c)}</a></li><li><button type="button" data-w="copiar">${esc(t.copiar)}</button></li></ul></details>`;
      P.titulo = `${x.titulo} · ${S.corto}`; P.desc = resumen(f); P.imagen = n ? f.fotos[0].og || f.fotos[0].src : ''; P.tipoOg = 'article';
      P.ld.push({ '@type': 'RealEstateListing', '@id': `${U}#finca`, url: U, name: x.titulo, description: x.texto || resumen(f), inLanguage: x.dOrig || (l === 'es') ? 'es' : l, ...(n ? { image: f.fotos.filter((p) => !p.ia).slice(0, 8).map((p) => abs(p.grande || p.src)) } : {}), about: { '@type': 'Place', name: x.titulo, ...(f.prov ? { address: { '@type': 'PostalAddress', addressRegion: f.prov, addressCountry: 'ES' } } : {}), additionalProperty: [f.ha != null ? { '@type': 'PropertyValue', name: t.superficie, value: f.ha, unitCode: 'HAR', unitText: 'ha' } : 0, f.m2 ? { '@type': 'PropertyValue', name: t.construido, value: f.m2, unitCode: 'MTK' } : 0, { '@type': 'PropertyValue', name: t.usos, value: f.usos.map(tipo).join(', ') }, { '@type': 'PropertyValue', name: t.referencia, value: f.ref }].filter(Boolean) }, offers: { '@type': 'Offer', url: U, availability: 'https://schema.org/InStock', businessFunction: `http://purl.org/goodrelations/v1#${f.op === 'alquiler' ? 'LeaseOut' : 'Sell'}`, ...(f.precio ? { price: f.precio, priceCurrency: 'EUR' } : {}), seller: { '@id': agenciaLd['@id'] } } });
      return `<main id="contenido" class="ficha"><div class="an">${migas([[t.inicio, ir('inicio')], [t.n_fincas_nav, ir('fincas')], [prov(f) || t.otras_zonas, ir('provincia', f.provRuta)], [x.titulo, irF(f)]])}</div>
        <div class="gal g${Math.min(n, 5)}" data-w="galeria">${n ? `<ul tabindex="0" aria-label="${esc(t.visor)}">${f.fotos.map((p, i) => `<li><a href="${esc(p.grande || p.src)}" data-i="${i}">${img(f, i, { ya: i === 0, alt: alt(i), tam: i ? '(min-width:900px) 30vw,100vw' : '(min-width:900px) 62vw,100vw' })}${marcaIa(p)}</a></li>`).join('')}</ul><p class="gal-n"><span aria-hidden="true">${esc(pon(t.de, { i: 1, n }))}</span><a href="${esc(f.fotos[0].grande || f.fotos[0].src)}" data-i="0">${esc(pl(t.ver_fotos, n))}</a></p>` : `<div class="sinfoto">${esc(t.fotos_pet)}</div>`}</div>
        <div class="an fi"><div class="fi-t"><p class="kk">${esc([prov(f), tipo(f.tipo), t[f.op]].filter(Boolean).join(' · '))}</p><h1${enEs(x.tOrig)}>${esc(x.titulo)}</h1>${x.tOrig ? `<p class="res">${esc(resumen(f))}</p>` : ''}</div>
          <aside class="fi-a"><p class="fi-p">${esc(eur(f.precio))}</p>${S.diseno === 'inversion' && porHa(f) ? `<p class="fi-r">${esc(porHa(f))}</p>` : ''}<div class="fi-b"><a class="bt" href="#preguntar">${esc(t.preguntar)}</a>${S.tel ? `<a class="bt li" href="tel:${esc(tel)}">${esc(t.llamar)}</a>` : ''}${compartir}</div></aside>
          <div class="fi-c"><dl class="hechos">${hechos.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><section class="desc"><h2>${esc(t.desc)}</h2>${desc}${f.fotos.some((p) => p.ia) ? `<p class="nota">${esc(t.recreacion)}</p>` : ''}</section>
          ${f.prov ? `<section class="donde"><h2>${esc(t.ubicacion)}</h2><p>${esc(pon(t.ubicacion_txt, { p: prov(f) }))}</p>${mapa({ solo: f.prov, enlaces: false })}</section>` : ''}</div></div>
        <section class="sec contacto" id="preguntar" tabindex="-1"><div class="an"><div><h2>${esc(t.preguntar)}</h2><p class="atajos"><button type="button" class="bt li" data-w="pide" data-pide="dossier" data-m="${esc(pon(t.m_dossier, { r: f.ref }))}">${esc(t.dossier)}</button> <button type="button" class="bt li" data-w="pide" data-pide="visita" data-m="${esc(pon(t.m_visita, { r: f.ref }))}">${esc(t.visita)}</button></p>${datosContacto}</div><div class="fm-caja">${formulario({ f })}</div></div></section>
        ${otras.length ? `<section class="sec otras"><div class="an"><h2>${esc(otrasP.length ? pon(t.otras_en, { p: prov(f) }) : t.otras)}</h2>${rejilla(otras)}</div></section>` : ''}
        <div class="fija"><span><b>${esc(eur(f.precio))}</b><small>${esc(sup(f))}</small></span>${S.tel ? `<a class="bt li" href="tel:${esc(tel)}">${esc(t.llamar)}</a>` : ''}<a class="bt" href="#preguntar">${esc(t.preguntar_c)}</a></div></main>`;
    }
    const noEsta = (h, x) => { P.estado = 404; P.robots = 'noindex'; P.titulo = `${h} · ${S.corto}`; P.desc = x; return `<main id="contenido"><section class="sec"><div class="an vacio"><h1>${esc(h)}</h1><p>${esc(x)}</p><p><a class="bt" href="${esc(ir('fincas'))}">${esc(t.ir_fincas)}</a></p></div></section>${total ? `<section class="sec"><div class="an">${rejilla(S.fincas.slice(0, 3))}</div></section>` : ''}</main>`; };

    const soloContacto = () => `<main id="contenido" class="p-contacto">${contacto().replace('<h2>', `<p class="kk">${esc(S.nombre)}</p><h1>`).replace('</h2>', '</h1>')}</main>`;

    let m;
    switch (q.clave) {
      case 'inicio': {
        if (S.solo) { P.titulo = `${S.nombre} · ${t.n_contacto}`; P.desc = [S.region, S.tel, S.email].filter(Boolean).join(' · '); m = soloContacto(); break; }
        P.titulo = `${S.nombre} · ${lema}`; P.desc = [sub || lema, total ? `${pl(t.n_fincas, total)}${nProv ? `: ${S.provincias.filter((p) => p.prov).slice(0, 6).map(provT).join(', ')}` : ''}.` : ''].filter(Boolean).join(' ').slice(0, 300);
        const h = heroFoto(); P.imagen = h ? h[0].fotos[0].og || h[0].fotos[0].src : '';
        P.ld.push({ '@type': 'WebSite', name: S.nombre, url: abs(ir('inicio')), inLanguage: l, publisher: { '@id': agenciaLd['@id'] } }); if (total) listaLd(S.fincas.slice(0, 12));
        m = `<main id="contenido" class="portada">${PORTADA[S.diseno]()}${vender()}${contacto()}</main>`; break;
      }
      case 'fincas': P.titulo = `${t.todas} · ${S.corto}`; P.desc = `${pl(t.n_fincas, total)}. ${S.provincias.filter((p) => p.prov).map((p) => `${provT(p)} (${p.n})`).join(', ')}.`; m = total ? listado(S.fincas, t.todas, [[t.inicio, ir('inicio')], [t.n_fincas_nav, ir('fincas')]]) : `<main id="contenido">${vacio()}</main>`; break;
      case 'provincia': {
        const p = S.provincias.find((x) => x.ruta === q.a); if (!p) { m = noEsta(t.noesta, t.noesta_txt); break; }
        const fs = S.fincas.filter((f) => f.provRuta === p.ruta), h1 = p.prov ? pon(t.fincas_en, { p: provT(p) }) : t.otras_zonas; P.titulo = `${h1} · ${S.corto}`; P.desc = `${pl(t.n_fincas, p.n)}${p.prov ? `, ${provT(p)}` : ''}${p.ha ? `, ${ha(Math.round(p.ha))}` : ''}. ${[...new Set(fs.flatMap((f) => f.usos))].slice(0, 5).map(tipo).join(', ')}.`;
        m = listado(fs, h1, [[t.inicio, ir('inicio')], [t.n_fincas_nav, ir('fincas')], [provT(p), ir('provincia', p.ruta)]], { val: { prov: p.ruta }, provActual: p.ruta }); break;
      }
      case 'tipo': {
        const x = S.tiposHay.find((y) => y.t === q.a); if (!x) { m = noEsta(t.noesta, t.noesta_txt); break; }
        const fs = S.fincas.filter((f) => f.usos.includes(x.t)), h1 = pon(t.fincas_tipo, { t: tipo(x.t).toLowerCase() === tipo(x.t) ? tipo(x.t) : tipo(x.t) }); P.titulo = `${h1} · ${S.corto}`; P.desc = `${pl(t.n_fincas, x.n)}: ${tipo(x.t)}. ${[...new Set(fs.map(prov).filter(Boolean))].slice(0, 8).join(', ')}.`;
        m = listado(fs, h1, [[t.inicio, ir('inicio')], [t.n_fincas_nav, ir('fincas')], [tipo(x.t), ir('tipo', x.t)]], { val: { uso: x.t }, tipoActual: x.t }); break;
      }
      case 'finca': { const f = S.fincas.find((x) => x.ruta === q.b); m = f ? ficha(f) : noEsta(t.retirada, t.retirada_txt); if (f && f.provRuta !== q.a) P.canonica = irF(f); break; }
      case 'vender': P.titulo = `${pon(t.v_h, { a: S.corto })}`; P.desc = t.v_txt; m = `<main id="contenido" class="p-vender"><div class="an">${migas([[t.inicio, ir('inicio')], [t.n_vender, ir('vender')]])}</div><section class="sec vender"><div class="an"><div class="sec-c"><h1>${esc(pon(t.v_h, { a: S.corto }))}</h1><p>${esc(t.v_txt)}</p></div><ol>${pasos().map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol></div></section>${contacto({ interes: 'vender' })}</main>`; break;
      case 'contacto': P.titulo = `${t.n_contacto} · ${S.corto}`; P.desc = [t.c_txt, S.tel, S.email].filter(Boolean).join(' '); m = `<main id="contenido" class="p-contacto"><div class="an">${migas([[t.inicio, ir('inicio')], [t.n_contacto, ir('contacto')]])}</div>${contacto().replace('<h2>', '<h1>').replace('</h2>', '</h1>')}</main>`; break;
      case 'legal': P.titulo = `${t.l_legal} · ${S.corto}`; P.desc = `${t.l_legal}. ${S.nombre}.`; m = legal('legal', t.l_legal); break;
      case 'privacidad': P.titulo = `${t.l_priv} · ${S.corto}`; P.desc = `${t.l_priv}. ${S.nombre}.`; m = legal('privacidad', t.l_priv); break;
      case 'cookies': P.titulo = `${t.l_cook} · ${S.corto}`; P.desc = t.cookies()[0][1]; m = legal('cookies', t.l_cook); break;
      case 'privado': {
        P.titulo = `${t.pr_h} · ${S.corto}`; P.desc = ''; P.robots = 'noindex,nofollow,noarchive';
        const x = extra.privada; m = `<main id="contenido" class="privado" data-w="privado"><div class="an"><h1>${esc(t.pr_h)}</h1>${x ? `<p>${esc(pon(t.pr_txt, { n: txt(x.para, 120) }))} ${x.caduca ? esc(pon(t.pr_caduca, { f: new Intl.DateTimeFormat(loc, { dateStyle: 'long' }).format(new Date(x.caduca)) })) : ''}</p>${x.S.fincas.map((f) => reservada(x.S, f)).join('')}` : `<p class="pr-estado" role="status">${esc(t.pr_abriendo)}</p><noscript><p>${esc(t.pr_js)}</p></noscript>`}</div></main>`; break;
      }
      default: m = noEsta(t.noesta, t.noesta_txt); if (S.solo) m = soloContacto();
    }
    function reservada(X, f) { const x = tr(f), n = f.fotos.length; return `<article class="reservada"><h2${enEs(x.tOrig)}>${esc(x.titulo)}</h2><p class="kk">${esc([prov(f), sup(f), eur(f.precio)].filter(Boolean).join(' · '))}</p>${n ? `<div class="gal g${Math.min(n, 5)}" data-w="galeria"><ul tabindex="0" aria-label="${esc(t.visor)}">${f.fotos.map((p, i) => `<li><a href="${esc(p.src)}" data-i="${i}">${img(f, i, { alt: pon(t.foto, { t: x.titulo, i: i + 1, n }) })}${marcaIa(p)}</a></li>`).join('')}</ul></div>` : ''}${x.texto ? `<div class="desc"${enEs(x.dOrig)}>${x.texto.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}<p class="nota">${esc(t.referencia)} ${esc(f.ref)}</p></article>`; }

    P.cuerpo = `${cab}${m}${pie}`; P.main = m; P.clase = `d-${S.diseno} p-${S.solo && q.clave === 'inicio' ? 'contacto' : q.clave || 'no'}${S.portada === 'mapa' ? ' con-mapa' : ''}`;
    P.ruta = P.canonica || (q.clave ? pagRuta(S, l, q.clave, q.a, q.b) : ''); P.alternas = q.clave && P.estado === 200 && !P.canonica ? alternas : [];
    if (S.modo !== 'publica') P.robots = 'noindex,nofollow,noarchive';
    if (P.estado === 200 && !/noindex/.test(P.robots)) P.ld.unshift(agenciaLd);
    // Los pocos textos que necesita el navegador, sin cargar los seis idiomas.
    P.textos = Object.fromEntries(['n_fincas', 'ver_n', 'sin_dato', 'mostrarlas', 'cerrar', 'anterior', 'siguiente', 'acercar', 'alejar', 'visor', 'de', 'recreacion', 'copiado', 'enviando', 'enviado', 'automatica', 'recibido_txt', 'f_nombre', 'f_correo', 'f_acepto', 'f_mensaje', 'e_red', 'e_serv', 'e_muchos', 'previa_envio', 'busco_msg', 'con_casa', 'actualizado', 'pr_no', 'pr_no_txt', 'pr_red'].map((k) => [k, t[k]])); P.textos._local = loc;
    return P;
  }

  // Documento completo. o: { css, js, api, ayuda (núcleo, textos y mapa para refrescar), version }
  function documento(S, P, o = {}) {
    const abs = (r) => (/^https?:/.test(r) ? r : S.origen + r), pref = S.recursos || S.base, ld = (x) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
    const og = P.imagen ? abs(P.imagen) : '', cfg = { slug: S.slug, idioma: P.l, base: S.base, modo: S.modo, version: S.version, api: o.api || null, ayuda: o.ayuda || null, huella: P.estado === 200 ? huella(P.cuerpo) : '', t: P.textos };
    const con = ["default-src 'none'", `script-src ${o.api ? "'self'" : "'self'"}`, "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' https: data:", `connect-src 'self'${o.api ? ` ${o.api.url}` : ''}`, "base-uri 'none'", "form-action 'self'", "manifest-src 'self'"].join('; ');
    return `<!DOCTYPE html>
<html lang="${P.l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${con}">
<title>${esc(P.titulo)}</title>
${P.desc ? `<meta name="description" content="${esc(P.desc.slice(0, 300))}">` : ''}
<meta name="robots" content="${P.robots}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="theme-color" content="${S.tema.fondo}">
${P.ruta && S.origen && P.estado === 200 ? `<link rel="canonical" href="${esc(abs(P.ruta))}">` : ''}
${S.origen ? P.alternas.map(([l, r]) => `<link rel="alternate" hreflang="${l}" href="${esc(abs(r))}">`).join('') + (P.alternas.length ? `<link rel="alternate" hreflang="x-default" href="${esc(abs(P.alternas[0][1]))}">` : '') : ''}
<meta property="og:type" content="${P.tipoOg || 'website'}"><meta property="og:site_name" content="${esc(S.nombre)}"><meta property="og:title" content="${esc(P.titulo)}">${P.desc ? `<meta property="og:description" content="${esc(P.desc.slice(0, 300))}">` : ''}${P.ruta ? `<meta property="og:url" content="${esc(abs(P.ruta))}">` : ''}${og ? `<meta property="og:image" content="${esc(og)}">` : ''}<meta property="og:locale" content="${T[P.l]._local.replace('-', '_')}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${esc(pref)}icono.svg" type="image/svg+xml">
${FUENTES[S.diseno].slice(0, 1).map((f) => `<link rel="preload" href="${esc(pref)}fuentes/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('')}
<style>${S.tema.css}</style>
<link rel="stylesheet" href="${esc(o.css || `${pref}web.css`)}">
<noscript><style>.fil,.barra .c,.abre-f,.fm .c,.fm .ck,.fm .bt,.fm-ref,.atajos,.rap,.frase .bt,.gal-n span{display:none!important}</style></noscript>
${P.ld.length ? `<script type="application/ld+json">${ld({ '@context': 'https://schema.org', '@graph': P.ld })}</script>` : ''}
</head>
<body class="${P.clase}">
${P.cuerpo}
<script type="application/json" id="web-datos">${ld(cfg)}</script>
<script src="${esc(o.js || `${pref}web.js`)}" defer></script>
</body>
</html>
`;
  }
  const icono = (S) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${S.tema.noche}"/><text x="16" y="22.5" font-family="Georgia,serif" font-size="19" text-anchor="middle" fill="${mezcla(S.tema.noche, '#ffffff', 0.92)}">${esc(S.corto.charAt(0).toUpperCase())}</text></svg>`;

  // Huella corta de una página: el navegador la compara para saber si lo que enseña sigue al día.
  const huella = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };

  // ---------- para buscadores y asistentes ----------
  function sitemap(S, cambios = {}) {
    const grupos = new Map(); rutas(S).filter((r) => r.clave !== 'privado').forEach((r) => { const k = [r.clave, r.a, r.b].join('|'); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(r); });
    const alt = (g) => g.map((r) => `<xhtml:link rel="alternate" hreflang="${r.l}" href="${esc(S.origen + r.ruta)}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${esc(S.origen + g[0].ruta)}"/>`;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...grupos.values()].flatMap((g) => g.map((r) => `<url><loc>${esc(S.origen + r.ruta)}</loc>${cambios[r.ruta] ? `<lastmod>${esc(cambios[r.ruta])}</lastmod>` : ''}${alt(g)}</url>`)).join('\n')}\n</urlset>\n`;
  }
  const robots = (S) => (S.modo === 'publica' ? `User-agent: *\nAllow: /\nDisallow: ${pagRuta(S, 'es', 'privado')}\n\nSitemap: ${S.origen}${S.base}sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  // Resumen en texto llano para asistentes de IA: las mismas fincas y los mismos datos que se ven en la web.
  function llms(S) {
    const n = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 2 }), A = (r) => S.origen + r, limpio = (x) => String(x).replace(/[[\]\n\r]/g, ' ');
    return `# ${S.nombre}\n\n> ${S.lema || `Fincas rústicas en ${S.region || 'España'}`}. ${S.sub}\n\n${[S.region && `Zona: ${S.region}`, S.tel && `Teléfono: ${S.tel}`, S.email && `Correo: ${S.email}`, `Idiomas de la web: ${S.idiomas.map((l) => T.es.idiomas[l]).join(', ')}`].filter(Boolean).map((x) => `- ${x}`).join('\n')}${S.solo ? '\n' : `\n\n## Fincas publicadas (${S.fincas.length})\n\n${S.fincas.map((f) => `- [${limpio(f.titulo)}](${A(rutaFinca(S, 'es', f))}): ${[f.prov, f.usos.map((k) => T.es.tipos[k] || k).join(', '), f.ha != null && `${n.format(f.ha)} ha`, f.m2 && `${n.format(f.m2)} m² construidos`, f.precio ? `${n.format(f.precio)} €` : 'precio a consultar', `ref. ${f.ref}`].filter(Boolean).join('; ')}`).join('\n')}\n\n## Más\n\n- [Todas las fincas](${A(pagRuta(S, 'es', 'fincas'))})\n- [Vender una finca](${A(pagRuta(S, 'es', 'vender'))})\n- [Contacto](${A(pagRuta(S, 'es', 'contacto'))})\n`}`;
  }

  return { huella, IDIOMAS, DISENOS, FUENTES, esc, plano, aRuta, provincia, contraste, tema, desdeCrm, preparar, rutas, resolver, pagina, documento, icono, sitemap, robots, llms, rutaFinca, pagRuta };
})();
