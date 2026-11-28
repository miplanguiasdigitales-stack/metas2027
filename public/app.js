import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG } from './config.js';

const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
const $guardado = document.getElementById('estadoGuardado');
const ANIO = CONFIG.anio;

/* ================= Utilidades ================= */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const pad = (n) => String(n).padStart(2, '0');
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fechaISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const nombreMes = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MESES[m - 1]} ${y}`; };
const fechaLarga = (s) => { if (!s) return ''; const d = parseISO(s); return `${d.getDate()} de ${MESES[d.getMonth()]}`; };

function lunesDe(fecha) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  const dia = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - dia);
  return d;
}
function claveSemana(fecha) {
  // Semana ISO: AAAA-Www
  const d = new Date(Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()));
  const n = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - n);
  const inicio = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const sem = Math.ceil(((d - inicio) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(sem)}`;
}
function mesesEntre(inicio, fin) {
  if (!inicio || !fin || fin < inicio) return [];
  const out = [];
  let [y, m] = inicio.split('-').map(Number);
  const [y2, m2] = fin.split('-').map(Number);
  while (y < y2 || (y === y2 && m <= m2)) {
    out.push(`${y}-${pad(m)}`);
    m++; if (m > 12) { m = 1; y++; }
    if (out.length > 36) break;
  }
  return out;
}
const trimestreDe = (ym) => `T${Math.ceil(Number(ym.split('-')[1]) / 3)} ${ym.split('-')[0]}`;

function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  ks.slice(0, -1).forEach((k, i) => {
    if (o[k] == null) o[k] = /^\d+$/.test(ks[i + 1]) ? [] : {};
    o = o[k];
  });
  o[ks[ks.length - 1]] = val;
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2600);
}

/* Iconografía de la marca: trazos redondeados, grosor constante (se pintan dentro de círculos de color) */
const TRAZOS = {
  inicio: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/><path d="M10 19v-5h4v5"/>',
  meta: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1"/><path d="M15 9l5-5M17 4h3v3"/>',
  semana: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4"/><path d="m9 14.5 2 2 4-4"/>',
  estrella: '<path d="M12 3.5 13.9 10 20.5 12l-6.6 2L12 20.5 10.1 14 3.5 12l6.6-2z"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  luna: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  grafico: '<path d="M5 19V11M10 19V7M15 19v-6M20 19V4"/><path d="M3.5 19.5h17"/>',
  flor: '<circle cx="12" cy="12" r="2.4"/><path d="M12 9.6C10 5 14 5 12 9.6zM14.4 12c4.6-2 4.6 2 0 0zM12 14.4c2 4.6-2 4.6 0 0zM9.6 12C5 14 5 10 9.6 12z"/>',
  libro: '<path d="M12 7c-2-1.6-4.7-2-8-2v13c3.3 0 6 .4 8 2 2-1.6 4.7-2 8-2V5c-3.3 0-6 .4-8 2z"/><path d="M12 7v13"/>',
  foco: '<path d="M9 17h6M10 20h4"/><path d="M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.6.5.8 1.1.8 1.8V17h5v-1.8c0-.7.2-1.3.8-1.8A5.5 5.5 0 0 0 12 3.5z"/>',
  calendario: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 9.5h16M8.5 3v4M15.5 3v4"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01"/>',
  imprimir: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 14h10v6H7z"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  corona: '<path d="M4 17 3 8l5 4 4-6 4 6 5-4-1 9z"/><path d="M5 20h14"/>',
  camara: '<rect x="3.5" y="7" width="17" height="12" rx="3"/><circle cx="12" cy="13" r="3.3"/><path d="M8.5 7 10 4.5h4L15.5 7"/>',
  celular: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
  descargar: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4 19.5l1.5-4.6A7.5 7.5 0 1 1 20 11.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  corazon: '<path d="M12 19.5s-7.5-4.4-7.5-10a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5.6-7.5 10-7.5 10z"/>',
  nota: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M15 3.5V7h3.5M9 11.5h6M9 15h6"/>',
};
const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[n] || ''}</svg>`;
const icono = (n, color = 'menta', chico = false) => `<span class="ico c-${color}${chico ? ' chico' : ''}">${ic(n)}</span>`;
const ESTRELLA = '<svg class="estrella" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5 14.3 9.7 22.5 12l-8.2 2.3L12 22.5l-2.3-8.2L1.5 12l8.2-2.3z"/></svg>';
document.querySelectorAll('#nav a[data-ico]').forEach((a) => a.insertAdjacentHTML('afterbegin', ic(a.dataset.ico)));

const linkWA = (texto, numero = CONFIG.whatsapp) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

/* ================= Estado ================= */
const AREAS_BASE = ['Salud y cuerpo', 'Finanzas', 'Familia', 'Pareja y amor', 'Trabajo o negocio', 'Crecimiento personal', 'Diversión y descanso', 'Espiritualidad'];

function datosIniciales() {
  return {
    v: 1,
    perfil: { nombre: '', palabra: '', areas: [], listo: false },
    cierre: {},
    rueda: [],
    metas: [],
    semanas: {},
    habitos: [],
    vision: { guia: {}, items: [], plantilla: 'cuadricula' },
    revisiones: {},
  };
}

const S = { user: null, perfil: null, d: null, urls: {}, guardando: false, pendiente: false, ruta: '' };

/* ================= Guardado ================= */
let tGuardar;
function cambio() {
  S.pendiente = true;
  $guardado.textContent = 'Guardando…';
  try { localStorage.setItem('mp_copia_' + S.user.id, JSON.stringify(S.d)); } catch (e) { /* sin espacio */ }
  clearTimeout(tGuardar);
  tGuardar = setTimeout(guardar, 1200);
}
async function guardar() {
  if (!S.user || !S.d) return;
  S.pendiente = false;
  const { error } = await sb.from('planner').upsert({ user_id: S.user.id, datos: S.d, actualizado_en: new Date().toISOString() });
  if (error) { $guardado.textContent = 'Sin conexión: se guardará luego'; S.pendiente = true; }
  else $guardado.textContent = 'Guardado';
}
window.addEventListener('online', () => { if (S.pendiente) guardar(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S.pendiente) guardar(); });

async function cargarDatos() {
  const { data, error } = await sb.from('planner').select('datos').eq('user_id', S.user.id).maybeSingle();
  let d = data?.datos;
  if (error || !d) {
    try { d = JSON.parse(localStorage.getItem('mp_copia_' + S.user.id) || 'null'); } catch (e) { d = null; }
  }
  const base = datosIniciales();
  S.d = Object.assign(base, d || {});
  S.d.perfil = Object.assign(base.perfil, S.d.perfil || {});
  S.d.vision = Object.assign(datosIniciales().vision, S.d.vision || {});
  // Solo creamos el documento si la consulta funcionó y de verdad no existe (nunca sobrescribir por un error de red)
  if (!error && !data) await guardar();
}

/* ================= Enlace de datos genérico ================= */
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-bind]');
  if (!el || !S.d) return;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.type === 'range' || el.type === 'number') v = Number(v);
  setPath(S.d, el.dataset.bind, v);
  if (el.dataset.out) { const o = document.getElementById(el.dataset.out); if (o) o.textContent = v; }
  if (el.dataset.rerender) render();
  cambio();
});
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName !== 'INPUT') e.preventDefault();
  const fn = ACCIONES[el.dataset.act];
  if (fn) fn(el.dataset.arg, el);
});

/* ================= Plantillas comunes ================= */
const campo = (bind, etiqueta, ayuda = '', tipo = 'textarea', extra = '') => {
  const val = getPath(S.d, bind) ?? '';
  const lab = `<label>${esc(etiqueta)}${ayuda ? `<small>${esc(ayuda)}</small>` : ''}</label>`;
  if (tipo === 'textarea') return `${lab}<textarea data-bind="${esc(bind)}" ${extra}>${esc(val)}</textarea>`;
  return `${lab}<input type="${tipo}" data-bind="${esc(bind)}" value="${esc(val)}" ${extra}>`;
};
const barra = (pct) => `<div class="barra" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><div style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;

function comunidad(titulo = '¿Te gusta tu app? Únete a la comunidad') {
  return `<section class="tarjeta rosa comunidad no-print">
    <p class="mano">${esc(titulo)}</p>
    <p class="suave">Tips de organización, nuevas guías y motivación cada semana.</p>
    <div class="acciones">
      <a class="btn chico oscuro" href="${esc(CONFIG.tiktok)}" target="_blank" rel="noopener">TikTok</a>
      <a class="btn chico" href="${esc(CONFIG.facebook)}" target="_blank" rel="noopener">Facebook</a>
      <a class="btn chico borde" href="${esc(linkWA('¡Hola MI PLAN! Estoy usando la app Metas 2027'))}" target="_blank" rel="noopener">WhatsApp</a>
    </div>
  </section>`;
}

const FRASES = [
  'No tienes que hacerlo todo hoy. Solo el siguiente paso.',
  'Lo que se planifica, se cumple.',
  'Pequeños pasos, todas las semanas.',
  'Tu ritmo también cuenta.',
  'Hecho es mejor que perfecto.',
  'Organizarte es cuidarte.',
  'Este año va a ser tuyo.',
];

/* ================= Cálculos de progreso ================= */
function progresoMeta(m) {
  const meses = mesesEntre(m.inicio, m.fin);
  if (!meses.length) return 0;
  const hechos = meses.filter((ym) => m.hitos?.[ym]?.hecho).length;
  return (hechos / meses.length) * 100;
}
function metaActivaEn(m, fecha) {
  if (!m.inicio || !m.fin) return true;
  const lunes = fechaISO(lunesDe(fecha));
  const dom = new Date(lunesDe(fecha)); dom.setDate(dom.getDate() + 6);
  return m.inicio <= fechaISO(dom) && m.fin >= lunes;
}
function progresoGeneral() {
  const ms = S.d.metas;
  if (!ms.length) return 0;
  return ms.reduce((a, m) => a + (m.completada ? 100 : progresoMeta(m)), 0) / ms.length;
}

/* ================= Router ================= */
const VISTAS = {};
function render() {
  const [ruta, arg] = (location.hash.slice(1) || 'inicio').split('/');
  S.ruta = ruta;
  if (!S.d.perfil.listo && !['bienvenida', 'ajustes'].includes(ruta)) { location.replace('#bienvenida'); return; }
  const vista = VISTAS[ruta] || VISTAS.inicio;
  const scroll = render._ruta === location.hash ? window.scrollY : 0;
  $app.innerHTML = vista(arg);
  render._ruta = location.hash;
  window.scrollTo(0, scroll);
  const tab = { meta: 'metas', rueda: 'mas', cierre: 'mas', habitos: 'mas', revisiones: 'mas', revision: 'mas', imprimir: 'mas', admin: 'mas', ajustes: 'mas', guia: 'vision' }[ruta] || ruta;
  $nav.querySelectorAll('a').forEach((a) => a.classList.toggle('activo', a.dataset.tab === tab));
  $nav.hidden = ruta === 'bienvenida';
  if (VISTAS[ruta]?.despues) VISTAS[ruta].despues(arg);
}
window.addEventListener('hashchange', () => { if (S.d) render(); });

/* ================= Vista: Bienvenida ================= */
VISTAS.bienvenida = () => {
  const p = S.d.perfil;
  const paso = Number(sessionStorage.getItem('mp_paso') || 1);
  const pasos = `<div class="pasos">${[1, 2, 3].map((i) => `<span class="${i <= paso ? 'on' : ''}"></span>`).join('')}</div>`;
  if (paso === 1) return `${pasos}
    <p class="mano">¡Hola! Qué alegría tenerte aquí</p>
    <h1>Vamos a armar tu ${ANIO} juntas</h1>
    <p>Esta app te acompaña todo el año: defines tus metas, las convertimos en pasos pequeños y armas tu vision board para no perder de vista lo que quieres.</p>
    ${campo('perfil.nombre', '¿Cómo te llamamos?', '', 'text', 'maxlength="40" autocomplete="given-name"')}
    <div class="acciones"><button class="btn bloque" data-act="paso" data-arg="2">Siguiente</button></div>`;
  if (paso === 2) return `${pasos}
    <h1>Tu palabra del año</h1>
    <p>Una sola palabra que resuma cómo quieres vivir ${ANIO}. Te va a guiar cuando tengas que decidir en qué poner tu tiempo.</p>
    ${campo('perfil.palabra', 'Mi palabra es…', 'Ejemplos: calma, crecer, abundancia, salud, valentía, orden', 'text', 'maxlength="24"')}
    <div class="sugerencias">${['Calma', 'Crecer', 'Abundancia', 'Salud', 'Valentía', 'Orden', 'Disfrutar', 'Enfoque'].map((w) => `<button data-act="palabra" data-arg="${w}">${w}</button>`).join('')}</div>
    <div class="acciones"><button class="btn borde" data-act="paso" data-arg="1">Atrás</button><button class="btn" style="flex:1" data-act="paso" data-arg="3">Siguiente</button></div>`;
  return `${pasos}
    <h1>¿En qué áreas quieres enfocarte?</h1>
    <p>Elige entre 3 y 5. Menos áreas = más energía para cada una.</p>
    <div class="tarjeta">${AREAS_BASE.map((a) => `<label class="check"><input type="checkbox" data-act="area" data-arg="${esc(a)}" ${p.areas.includes(a) ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}</div>
    <div class="acciones"><button class="btn borde" data-act="paso" data-arg="2">Atrás</button><button class="btn" style="flex:1" data-act="empezar">¡Empezar mi ${ANIO}!</button></div>`;
};

/* ================= Vista: Inicio ================= */
VISTAS.inicio = () => {
  const p = S.d.perfil;
  const pg = progresoGeneral();
  const hoy = new Date();
  const wk = claveSemana(hoy);
  let total = 0, hechas = 0;
  S.d.metas.filter((m) => !m.completada && metaActivaEn(m, hoy)).forEach((m) => {
    total += (m.acciones || []).length;
    hechas += (m.hechos?.[wk] || []).length;
  });
  const frase = FRASES[(hoy.getDate() + hoy.getMonth()) % FRASES.length];
  const pasosSig = [
    !Object.values(S.d.cierre).some(Boolean) && ['#cierre', 'luna', 'Cierra tu 2026', 'Antes de empezar, suelta lo que no te llevas'],
    !S.d.rueda.length && ['#rueda', 'grafico', 'Haz tu rueda de la vida', 'Mira cómo estás hoy en cada área'],
    !S.d.metas.length && ['#metas', 'meta', 'Escribe tu primera meta', 'Te guiamos paso a paso'],
    !S.d.vision.items.length && ['#guia', 'estrella', 'Arma tu vision board', 'Con guía y plantillas'],
  ].filter(Boolean);
  return `
    <section class="heroe">
      <span class="sello">${p.palabra ? esc(p.palabra) : 'Tú puedes'}</span>
      <p class="mano" style="color:var(--ciruela)">Hola, ${esc(p.nombre || 'qué bueno verte')}</p>
      <h1>Tu ${ANIO}<br>empieza hoy</h1>
      <p style="max-width:70%">${esc(frase)}</p>
      <svg class="onda" viewBox="0 0 400 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 C 60 4, 120 34, 200 18 S 330 2, 400 20 L400 34 L0 34 Z" fill="currentColor"/></svg>
    </section>

    <section class="rejilla">
      <a class="tarjeta tarjeta-link rosa" href="#metas"><div class="num-grande">${Math.round(pg)}%</div><p class="suave" style="margin:.4rem 0">avance del año</p>${barra(pg)}</a>
      <a class="tarjeta tarjeta-link verde" href="#semana"><div class="num-grande">${hechas}/${total}</div><p class="suave" style="margin:.4rem 0">acciones esta semana</p>${barra(total ? (hechas / total) * 100 : 0)}</a>
    </section>

    ${pasosSig.length ? `<h2 class="subrayado">Tus siguientes pasos</h2>${pasosSig.map(([h, i, t, s], k) => `<a class="tarjeta tarjeta-link fila" href="${h}">${icono(i, ['rosa', 'menta', 'ciruela', 'rosaclaro'][k % 4])}<div><strong>${t}</strong><br><span class="suave">${s}</span></div></a>`).join('')}` : ''}

    ${S.d.metas.length ? `<h2 class="subrayado">Mis metas</h2>${S.d.metas.map((m) => `<a class="tarjeta tarjeta-link" href="#meta/${m.id}"><div class="fila entre"><strong>${esc(m.titulo || 'Meta sin título')}</strong>${m.completada ? '<span class="chip">¡Lograda!</span>' : `<span class="chip rosa">${Math.round(progresoMeta(m))}%</span>`}</div><div style="margin-top:8px">${barra(m.completada ? 100 : progresoMeta(m))}</div></a>`).join('')}` : ''}

    ${comunidad()}
  `;
};

/* ================= Vista: Cierre 2026 ================= */
VISTAS.cierre = () => `
  <a href="#mas" class="btn-link">← Volver</a>
  <p class="mano">Antes de empezar, cerramos el ciclo</p>
  <h1>Mi cierre ${ANIO - 1}</h1>
  <p>Busca 15 minutos tranquila, un café y escribe sin filtro. Nadie más va a leer esto.</p>
  <div class="tarjeta">
    ${campo('cierre.logros', '¿Qué logré este año?', 'Incluye lo pequeño. También cuenta.')}
    ${campo('cierre.orgullo', '¿De qué me siento orgullosa?')}
    ${campo('cierre.dificil', '¿Qué fue lo más difícil y cómo lo enfrenté?')}
    ${campo('cierre.aprendi', '¿Qué aprendí de mí?')}
    ${campo('cierre.soltar', '¿Qué suelto y NO me llevo al nuevo año?', 'Hábitos, miedos, pendientes, culpas…')}
    ${campo('cierre.agradezco', '¿A quién o qué le agradezco?')}
    ${campo('cierre.carta', 'Una frase para mí misma de diciembre de ' + ANIO, 'Lo que te gustaría poder decirte dentro de un año.')}
  </div>
  <div class="acciones"><a class="btn bloque" href="#rueda">Siguiente: mi rueda de la vida →</a></div>`;

/* ================= Vista: Rueda de la vida ================= */
function ruedaSVG(valores, areas, comparar) {
  const n = areas.length, cx = 180, cy = 180, r = 130;
  const pt = (i, v) => { const a = (Math.PI * 2 * i) / n - Math.PI / 2; return [cx + Math.cos(a) * r * (v / 10), cy + Math.sin(a) * r * (v / 10)]; };
  const anillos = [2, 4, 6, 8, 10].map((v) => `<polygon points="${areas.map((_, i) => pt(i, v).join(',')).join(' ')}" fill="none" stroke="#EBD9E0"/>`).join('');
  const ejes = areas.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, 10)[0]}" y2="${pt(i, 10)[1]}" stroke="#EBD9E0"/>`).join('');
  const poli = (vals, color, op) => `<polygon points="${areas.map((a, i) => pt(i, vals[a] || 0).join(',')).join(' ')}" fill="${color}" fill-opacity="${op}" stroke="${color}" stroke-width="2"/>`;
  const etiquetas = areas.map((a, i) => { const [x, y] = pt(i, 12.2); return `<text x="${x}" y="${y}" font-size="11" text-anchor="middle" dominant-baseline="middle" fill="#542638" font-family="Archivo, sans-serif" font-weight="600">${esc(a.split(' ')[0])}</text>`; }).join('');
  return `<svg class="rueda-svg" viewBox="0 0 360 360" role="img" aria-label="Rueda de la vida">${anillos}${ejes}${comparar ? poli(comparar, '#AAD5BC', .35) : ''}${poli(valores, '#EC7DA6', .35)}${etiquetas}</svg>`;
}
VISTAS.rueda = () => {
  if (!S.d.rueda.length) S.d.rueda.push({ fecha: hoyISO(), nota: '', valores: {} });
  const idx = S.d.rueda.length - 1;
  const actual = S.d.rueda[idx];
  const anterior = idx > 0 ? S.d.rueda[idx - 1].valores : null;
  return `
    <a href="#mas" class="btn-link">← Volver</a>
    <h1>Mi rueda de la vida</h1>
    <p>Del 1 al 10, ¿qué tan satisfecha estás hoy con cada área? Sé honesta: es tu punto de partida, no una nota.</p>
    <div class="tarjeta centro" id="ruedaGrafico">${ruedaSVG(actual.valores, AREAS_BASE, anterior)}
      ${anterior ? '<p class="suave"><span class="leyenda" style="background:var(--Rosa)"></span> Hoy · <span class="leyenda" style="background:var(--Menta)"></span> Anterior</p>' : ''}
      <p class="suave">Medición del ${fechaLarga(actual.fecha)}</p>
    </div>
    <div class="tarjeta">
      ${AREAS_BASE.map((a) => `<div class="slider-area"><div class="fila entre"><span>${esc(a)}</span><span id="rv-${esc(a.replace(/\W/g, ''))}">${actual.valores[a] || 0}</span></div>
        <input type="range" min="0" max="10" step="1" value="${actual.valores[a] || 0}" data-bind="rueda.${idx}.valores.${a}" data-out="rv-${esc(a.replace(/\W/g, ''))}" data-rueda="1" aria-label="${esc(a)}"></div>`).join('')}
      ${campo(`rueda.${idx}.nota`, '¿Qué área, si la mejoras, mejoraría todas las demás?')}
    </div>
    <div class="acciones">
      <button class="btn borde" data-act="nuevaRueda">Nueva medición</button>
      <a class="btn" style="flex:1" href="#metas">Siguiente: mis metas →</a>
    </div>
    <p class="suave centro">Tip: vuelve a medir al final de cada trimestre para ver tu avance.</p>`;
};
document.addEventListener('input', (e) => {
  if (e.target.dataset?.rueda && S.ruta === 'rueda') {
    const idx = S.d.rueda.length - 1;
    const g = document.getElementById('ruedaGrafico');
    if (g) g.querySelector('svg').outerHTML = ruedaSVG(S.d.rueda[idx].valores, AREAS_BASE, idx > 0 ? S.d.rueda[idx - 1].valores : null);
  }
});

/* ================= Vista: Metas ================= */
VISTAS.metas = () => {
  const ms = S.d.metas;
  return `
    <p class="mano">Pocas metas, bien hechas</p>
    <h1>Mis metas ${ANIO}</h1>
    <p>Te recomendamos entre 3 y ${CONFIG.maxMetas}. Cada una se divide sola en meses y acciones semanales.</p>
    ${ms.map((m, i) => `<a class="tarjeta tarjeta-link" href="#meta/${m.id}">
        <div class="fila entre"><span class="chip">${esc(m.area || 'Sin área')}</span>${m.completada ? '<span class="chip">¡Lograda!</span>' : `<span class="chip rosa">${Math.round(progresoMeta(m))}%</span>`}</div>
        <h3 style="margin-top:8px">${i + 1}. ${esc(m.titulo || 'Meta sin título')}</h3>
        ${m.fin ? `<p class="suave">Fecha límite: ${fechaLarga(m.fin)}</p>` : ''}
        ${barra(m.completada ? 100 : progresoMeta(m))}
      </a>`).join('')}
    ${ms.length < CONFIG.maxMetas ? `<button class="btn bloque" data-act="nuevaMeta">+ Nueva meta</button>` : `<p class="suave centro">Llegaste al máximo de ${CONFIG.maxMetas} metas. Enfócate en ellas.</p>`}
    ${!ms.length ? `<div class="tarjeta rosa" style="margin-top:14px"><h3>¿No sabes por dónde empezar?</h3><p>Mira tu rueda de la vida: elige las 2 o 3 áreas con nota más baja que más te importan. Ahí está tu primera meta.</p><a href="#rueda" class="btn chico claro">Ver mi rueda</a></div>` : ''}
  `;
};

VISTAS.meta = (id) => {
  const i = S.d.metas.findIndex((m) => m.id === id);
  if (i < 0) return `<p>No encontramos esta meta.</p><a class="btn" href="#metas">Volver</a>`;
  const m = S.d.metas[i];
  const b = `metas.${i}`;
  const meses = mesesEntre(m.inicio, m.fin);
  const porTrim = {};
  meses.forEach((ym) => { (porTrim[trimestreDe(ym)] ||= []).push(ym); });
  const ritmos = { suave: '1 o 2 acciones por semana', normal: '2 o 3 acciones por semana', intenso: '4 o más acciones por semana' };
  return `
    <a href="#metas" class="btn-link">← Mis metas</a>
    <h1>${esc(m.titulo || 'Nueva meta')}</h1>

    <section class="tarjeta">
      <h2>1. Define tu meta</h2>
      ${campo(b + '.titulo', '¿Qué quieres lograr?', 'Escríbelo en positivo y concreto. Ej: “Ahorrar Bs 5.000 para mi viaje”, no “gastar menos”.', 'text', 'maxlength="90" data-rerender-title="1"')}
      <label>Área de mi vida</label>
      <select data-bind="${b}.area">${['', ...AREAS_BASE].map((a) => `<option value="${esc(a)}" ${m.area === a ? 'selected' : ''}>${esc(a || 'Elegir…')}</option>`).join('')}</select>
      ${campo(b + '.porque', '¿Para qué la quiero?', 'Tu “para qué” es lo que te va a sostener cuando baje la motivación.')}
      ${campo(b + '.como', '¿Cómo sabré que lo logré?', 'Algo que se pueda medir o ver: un número, una fecha, un resultado.')}
    </section>

    <section class="tarjeta">
      <h2>2. Tus tiempos</h2>
      <div class="rejilla">
        <div>${campo(b + '.inicio', 'Empiezo el', '', 'date', 'data-rerender="1"')}</div>
        <div>${campo(b + '.fin', 'Lo logro hasta', '', 'date', 'data-rerender="1"')}</div>
      </div>
      <label>Mi ritmo</label>
      <select data-bind="${b}.ritmo" data-rerender="1">${Object.keys(ritmos).map((r) => `<option value="${r}" ${m.ritmo === r ? 'selected' : ''}>${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select>
      <p class="suave">Sugerencia para tu ritmo: ${ritmos[m.ritmo || 'normal']}.</p>
    </section>

    <section class="tarjeta">
      <h2>3. Acciones de cada semana</h2>
      <p class="suave">¿Qué vas a hacer todas las semanas para acercarte? Estas acciones aparecen en tu checklist semanal.</p>
      ${(m.acciones || []).map((a, j) => `<div class="fila" style="margin-bottom:8px"><input type="text" data-bind="${b}.acciones.${j}.texto" value="${esc(a.texto)}" maxlength="80" placeholder="Ej: Separar Bs 100 cada viernes"><button class="btn-x" data-act="quitarAccion" data-arg="${i}:${j}" aria-label="Quitar acción">×</button></div>`).join('')}
      <button class="btn chico claro" data-act="nuevaAccion" data-arg="${i}">+ Agregar acción</button>
    </section>

    <section class="tarjeta">
      <h2>4. Tu plan mes a mes</h2>
      ${!meses.length ? '<p class="suave">Elige tus fechas de inicio y fin, y aquí aparecerá tu desglose por trimestre y mes.</p>' : `
        <p class="suave">Escribe un pequeño logro para cada mes y márcalo cuando lo cumplas. Tu avance se calcula con esto.</p>
        ${Object.entries(porTrim).map(([t, ms]) => `<div class="trimestre"><h3>${t}</h3>${ms.map((ym) => `
          <div class="mes"><input type="checkbox" data-bind="${b}.hitos.${ym}.hecho" ${m.hitos?.[ym]?.hecho ? 'checked' : ''} aria-label="Logrado ${nombreMes(ym)}">
            <div><div class="nombre-mes">${nombreMes(ym)}</div><input type="text" data-bind="${b}.hitos.${ym}.texto" value="${esc(m.hitos?.[ym]?.texto || '')}" maxlength="90" placeholder="¿Qué habré logrado este mes?"></div></div>`).join('')}</div>`).join('')}
        <div style="margin-top:12px">${barra(progresoMeta(m))}</div>`}
    </section>

    <section class="tarjeta">
      <h2>5. Prepárate para los días difíciles</h2>
      ${campo(b + '.obstaculo', '¿Qué podría frenarme?', 'Falta de tiempo, cansancio, gastos imprevistos…')}
      ${campo(b + '.planb', 'Si eso pasa, entonces yo…', 'Tu plan B concreto. Ej: “Si no puedo caminar 30 min, camino 10”.')}
      ${campo(b + '.recompensa', '¿Cómo voy a celebrar cuando lo logre?')}
    </section>

    <section class="tarjeta ${m.completada ? 'verde' : ''}">
      <label class="check"><input type="checkbox" data-bind="${b}.completada" data-rerender="1" ${m.completada ? 'checked' : ''}><span>¡Logré esta meta!</span></label>
    </section>

    <div class="acciones"><a class="btn" style="flex:1" href="#semana">Ir a mi semana</a><button class="btn borde" data-act="borrarMeta" data-arg="${m.id}">Eliminar</button></div>
  `;
};

/* ================= Vista: Semana ================= */
VISTAS.semana = (arg) => {
  const base = arg ? parseISO(arg) : new Date();
  const lunes = lunesDe(base);
  const wk = claveSemana(lunes);
  const dom = new Date(lunes); dom.setDate(dom.getDate() + 6);
  const prev = new Date(lunes); prev.setDate(prev.getDate() - 7);
  const next = new Date(lunes); next.setDate(next.getDate() + 7);
  const metas = S.d.metas.map((m, i) => [m, i]).filter(([m]) => !m.completada && metaActivaEn(m, lunes));
  const dias = [...Array(7)].map((_, k) => { const d = new Date(lunes); d.setDate(d.getDate() + k); return fechaISO(d); });
  const hoy = hoyISO();
  return `
    <div class="fila entre">
      <a class="btn-link" href="#semana/${fechaISO(prev)}">← Anterior</a>
      <strong>${lunes.getDate()} ${MESES[lunes.getMonth()].slice(0, 3)} – ${dom.getDate()} ${MESES[dom.getMonth()].slice(0, 3)}</strong>
      <a class="btn-link" href="#semana/${fechaISO(next)}">Siguiente →</a>
    </div>
    <h1 style="margin-top:10px">Mi semana</h1>

    <section class="tarjeta rosa">
      ${campo(`semanas.${wk}.intencion`, 'Mi intención para esta semana', 'Una frase. Ej: “Esta semana priorizo dormir bien”.', 'text', 'maxlength="100"')}
    </section>

    ${metas.length ? metas.map(([m, i]) => {
      const hechos = m.hechos?.[wk] || [];
      return `<section class="tarjeta"><div class="fila" style="margin-bottom:6px">${icono('meta', 'rosa', true)}<h3 style="margin:0">${esc(m.titulo || 'Meta')}</h3></div>
        ${(m.acciones || []).length ? m.acciones.map((a) => `<label class="check ${hechos.includes(a.id) ? 'hecho' : ''}"><input type="checkbox" data-act="toggleAccion" data-arg="${i}:${wk}:${a.id}" ${hechos.includes(a.id) ? 'checked' : ''}><span>${esc(a.texto || 'Acción')}</span></label>`).join('')
          : `<p class="suave">Esta meta aún no tiene acciones semanales. <a href="#meta/${m.id}">Agregar</a></p>`}
      </section>`;
    }).join('') : `<div class="tarjeta"><p>No tienes metas activas esta semana.</p><a class="btn chico" href="#metas">Ver mis metas</a></div>`}

    <section class="tarjeta verde">
      <div class="fila entre"><div class="fila">${icono('flor', 'ciruela', true)}<h3 style="margin:0">Mis hábitos</h3></div><a class="btn-link" href="#habitos" style="color:var(--ciruela)">Editar</a></div>
      ${S.d.habitos.length ? S.d.habitos.map((h, i) => `<div style="margin:10px 0"><strong>${esc(h.nombre)}</strong>
        <div class="habito-dias">${dias.map((f, k) => `<div class="dia">${DIAS[k]}<button class="${h.dias?.[f] ? 'on' : ''}" data-act="toggleHabito" data-arg="${i}:${f}" aria-label="${esc(h.nombre)} ${f}" ${f > hoy ? 'disabled style="opacity:.4"' : ''}>${h.dias?.[f] ? ic('check') : ''}</button></div>`).join('')}</div></div>`).join('')
        : '<p class="suave">Agrega hasta 5 hábitos pequeños que te acerquen a tus metas.</p><a class="btn chico oscuro" href="#habitos">Agregar hábitos</a>'}
    </section>

    <section class="tarjeta">
      ${campo(`semanas.${wk}.nota`, 'Cierre de la semana', '¿Qué salió bien? ¿Qué ajusto para la próxima?')}
    </section>`;
};

/* ================= Vista: Hábitos ================= */
VISTAS.habitos = () => `
  <a href="#mas" class="btn-link">← Volver</a>
  <h1>Mis hábitos</h1>
  <p>Los hábitos son las metas en piloto automático. Elige pocos y fáciles: es mejor 5 minutos diarios que 1 hora que nunca pasa.</p>
  <div class="tarjeta">
    ${S.d.habitos.map((h, i) => {
      const dias = Object.values(h.dias || {}).filter(Boolean).length;
      return `<div class="fila" style="margin-bottom:8px"><input type="text" data-bind="habitos.${i}.nombre" value="${esc(h.nombre)}" maxlength="50"><span class="chip">${dias} días</span><button class="btn-x" data-act="quitarHabito" data-arg="${i}" aria-label="Quitar hábito">×</button></div>`;
    }).join('') || '<p class="suave">Aún no tienes hábitos.</p>'}
    ${S.d.habitos.length < 5 ? `<button class="btn chico claro" data-act="nuevoHabito">+ Agregar hábito</button>` : ''}
    <div class="sugerencias">${['Tomar 2 litros de agua', 'Caminar 20 min', 'Leer 10 páginas', 'Anotar mis gastos', 'Dormir antes de las 11', 'Orar o meditar 5 min'].map((s) => `<button data-act="sugerirHabito" data-arg="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>
  </div>
  <a class="btn bloque" href="#semana">Marcar en mi semana</a>`;

/* ================= Vista: Vision board ================= */
const PREGUNTAS_GUIA = [
  ['sentir', '¿Cómo quiero SENTIRME en ' + ANIO + '?', 'Escribe 3 emociones. Ej: tranquila, segura, libre.'],
  ['dia', 'Describe un día perfecto de tu ' + ANIO, 'Dónde despiertas, con quién estás, qué haces, cómo te ves.'],
  ['tener', '¿Qué quiero TENER?', 'Cosas materiales, ahorros, espacios.'],
  ['hacer', '¿Qué quiero HACER o vivir?', 'Viajes, experiencias, proyectos.'],
  ['ser', '¿Quién quiero SER?', 'La versión de ti que logra tus metas.'],
  ['palabras', 'Mis palabras clave', 'Elige 3 a 5 palabras de todo lo que escribiste. Esas guían tu tablero.'],
];
VISTAS.guia = () => {
  const paso = Number(sessionStorage.getItem('mp_guia') || 1);
  const tot = 4;
  const nav = (ant, sig, txt = 'Siguiente') => `<div class="acciones">${ant ? `<button class="btn borde" data-act="guiaPaso" data-arg="${ant}">Atrás</button>` : ''}<button class="btn" style="flex:1" data-act="guiaPaso" data-arg="${sig}">${txt}</button></div>`;
  const pasos = `<div class="pasos">${[...Array(tot)].map((_, i) => `<span class="${i < paso ? 'on' : ''}"></span>`).join('')}</div>`;
  let cuerpo = '';
  if (paso === 1) cuerpo = `<p class="mano">Paso 1 · Para qué sirve</p><h1>Tu vision board</h1>
    <p>Un vision board no es magia: es un recordatorio visual de lo que elegiste. Cuando lo ves todos los días, tu cerebro empieza a notar oportunidades y a decidir en esa dirección.</p>
    <div class="tarjeta verde"><h3>La regla de oro</h3><p>Cada imagen tiene que conectar con una meta o con cómo quieres sentirte. Si solo es “bonita”, no va.</p></div>${nav(0, 2, 'Empezar')}`;
  if (paso === 2) cuerpo = `<p class="mano">Paso 2 · Imagina</p><h1>Escribe antes de buscar imágenes</h1>
    <div class="tarjeta">${PREGUNTAS_GUIA.map(([k, p, a]) => campo(`vision.guia.${k}`, p, a)).join('')}</div>${nav(1, 3)}`;
  if (paso === 3) cuerpo = `<p class="mano">Paso 3 · Busca imágenes</p><h1>Elige con intención</h1>
    <div class="tarjeta"><ul>
      <li><strong>Por cada meta, 1 o 2 imágenes.</strong> Revisa tus metas: ${S.d.metas.map((m) => esc(m.titulo)).filter(Boolean).join(', ') || 'aún no tienes metas, escríbelas primero'}.</li>
      <li><strong>Que se vean como TU vida</strong>, no como una revista. Mejor una foto tuya feliz que una modelo.</li>
      <li><strong>Dónde buscar:</strong> tu galería, Pinterest o capturas. Guárdalas en tu celular.</li>
      <li><strong>Suma frases cortas</strong> con tus palabras clave: ${esc(S.d.vision.guia.palabras || '…')}</li>
      <li><strong>Máximo ${CONFIG.maxFotos} fotos.</strong> Menos es más: un tablero lleno no se lee.</li>
    </ul></div>${nav(2, 4)}`;
  if (paso === 4) cuerpo = `<p class="mano">Paso 4 · Ubícalo</p><h1>Dónde ponerlo</h1>
    <div class="tarjeta"><ul>
      <li>Descárgalo como <strong>fondo de pantalla</strong> de tu celular: lo verás 80 veces al día.</li>
      <li>Imprímelo y pégalo donde te arreglas en la mañana.</li>
      <li>Míralo 1 minuto cada mañana y pregúntate: <em>¿qué hago hoy para acercarme?</em></li>
      <li>Actualízalo en cada revisión trimestral.</li>
    </ul></div>
    <div class="acciones"><button class="btn borde" data-act="guiaPaso" data-arg="3">Atrás</button><a class="btn" style="flex:1" href="#vision" data-act="irTablero">Armar mi tablero →</a></div>`;
  return `<a href="#vision" class="btn-link">← Mi tablero</a>${pasos}${cuerpo}`;
};

const FRASES_VB = ['Yo puedo con esto', 'Paz en mi casa', 'Libre de deudas', 'Salud primero', 'Mi negocio crece', 'Viajar más', 'Tiempo de calidad', 'Me elijo', 'Abundancia', 'Paso a paso'];
VISTAS.vision = () => {
  const v = S.d.vision;
  const nFotos = v.items.filter((x) => x.tipo === 'img').length;
  return `
    <p class="mano">Lo que ves, lo recuerdas</p>
    <h1>Mi vision board ${ANIO}</h1>
    ${!Object.values(v.guia || {}).some(Boolean) ? `<a class="tarjeta tarjeta-link rosa fila" href="#guia">${icono('libro', 'ciruela')}<div><strong>Empieza por la guía</strong><br><span class="suave">4 pasos para que tu tablero tenga sentido</span></div></a>` : `<a class="btn-link" href="#guia"><span class="i-linea">${ic('libro')}</span> Ver la guía</a>`}

    <div class="tarjeta">
      <div class="fila entre"><label style="margin:0">Plantilla</label>
        <select data-bind="vision.plantilla" data-rerender="1" style="width:auto">
          <option value="cuadricula" ${v.plantilla === 'cuadricula' ? 'selected' : ''}>Cuadrícula</option>
          <option value="mosaico" ${v.plantilla === 'mosaico' ? 'selected' : ''}>Mosaico</option>
        </select></div>
      <div class="tablero ${v.plantilla === 'mosaico' ? 'mosaico' : ''}" style="margin-top:12px" id="tablero">
        ${v.items.map((it, i) => it.tipo === 'img'
          ? `<div class="item"><img data-path="${esc(it.path)}" alt="Imagen de mi vision board" loading="lazy"><button class="quitar" data-act="quitarItem" data-arg="${it.id}" aria-label="Quitar foto">×</button></div>`
          : `<div class="item frase ${['', 'v', 'c'][i % 3]}">${esc(it.texto)}<button class="quitar" data-act="quitarItem" data-arg="${it.id}" aria-label="Quitar frase">×</button></div>`).join('')}
      </div>
      ${!v.items.length ? '<p class="suave centro" style="margin-top:12px">Tu tablero está vacío. Agrega fotos y frases aquí abajo.</p>' : ''}
    </div>

    <div class="tarjeta">
      <h3>Agregar</h3>
      <label class="btn bloque ${nFotos >= CONFIG.maxFotos ? 'claro' : ''}" style="margin:0">${ic('camara')} Subir fotos (${nFotos}/${CONFIG.maxFotos})
        <input type="file" accept="image/*" multiple id="subirFotos" hidden ${nFotos >= CONFIG.maxFotos ? 'disabled' : ''}></label>
      <label>Frase o palabra</label>
      <div class="fila"><input type="text" id="nuevaFrase" maxlength="40" placeholder="Ej: Libre y en paz"><button class="btn chico" data-act="agregarFrase">Agregar</button></div>
      <div class="sugerencias">${FRASES_VB.map((f) => `<button data-act="fraseSugerida" data-arg="${esc(f)}">${esc(f)}</button>`).join('')}</div>
    </div>

    ${v.items.length ? `<div class="tarjeta verde">
      <h3>Descargar mi tablero</h3>
      <p class="suave">Ponlo de fondo de pantalla o imprímelo.</p>
      <div class="acciones"><button class="btn oscuro" data-act="exportarVB" data-arg="celular">${ic('celular')} Fondo de celular</button><button class="btn borde" data-act="exportarVB" data-arg="hoja">${ic('imprimir')} Para imprimir</button></div>
    </div>` : ''}
  `;
};
VISTAS.vision.despues = async () => {
  const inp = document.getElementById('subirFotos');
  if (inp) inp.addEventListener('change', (e) => subirFotos([...e.target.files]));
  await pintarImagenes();
};

async function urlsFirmadas(paths) {
  const faltan = paths.filter((p) => !S.urls[p] || S.urls[p].exp < Date.now());
  if (faltan.length) {
    const { data } = await sb.storage.from('vision').createSignedUrls(faltan, 3600);
    (data || []).forEach((x) => { if (x.signedUrl) S.urls[x.path] = { url: x.signedUrl, exp: Date.now() + 3500e3 }; });
  }
  return paths.map((p) => S.urls[p]?.url);
}
async function pintarImagenes() {
  const imgs = [...document.querySelectorAll('img[data-path]')];
  if (!imgs.length) return;
  const urls = await urlsFirmadas(imgs.map((i) => i.dataset.path));
  imgs.forEach((img, k) => { if (urls[k]) img.src = urls[k]; });
}

async function comprimir(file, max = 1200) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.8));
}
async function subirFotos(files) {
  const libres = CONFIG.maxFotos - S.d.vision.items.filter((x) => x.tipo === 'img').length;
  const lista = files.filter((f) => f.type.startsWith('image/')).slice(0, libres);
  if (!lista.length) return;
  toast(`Subiendo ${lista.length} foto(s)…`);
  for (const f of lista) {
    try {
      const blob = await comprimir(f);
      const id = uid();
      const path = `${S.user.id}/${id}.jpg`;
      const { error } = await sb.storage.from('vision').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw error;
      S.d.vision.items.push({ id, tipo: 'img', path });
    } catch (e) {
      console.error(e);
      toast('No se pudo subir una foto. Revisa tu conexión.');
    }
  }
  cambio(); render(); toast('¡Listo!');
}

/* Exportar vision board a imagen */
async function exportarVB(formato) {
  toast('Creando tu imagen…');
  await Promise.all(['700 80px Caveat', '800 60px Archivo', '600 26px Archivo'].map((f) => document.fonts.load(f).catch(() => {})));
  const W = formato === 'hoja' ? 1240 : 1080;
  const H = formato === 'hoja' ? 1754 : 1920;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#FFF8F4'; g.fillRect(0, 0, W, H);
  const items = S.d.vision.items;
  const top = formato === 'hoja' ? 230 : 330, pie = 110, m = 40, gap = 20;
  g.textAlign = 'center';
  g.fillStyle = '#EC7DA6'; g.font = '700 110px Caveat'; g.fillText(`Mi ${ANIO}`, W / 2, top - 150);
  if (S.d.perfil.palabra) { g.fillStyle = '#542638'; g.font = '800 56px Archivo'; g.fillText(S.d.perfil.palabra.toUpperCase(), W / 2, top - 60); }

  const destello = (x, y, rr, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(x, y - rr); g.quadraticCurveTo(x, y, x + rr, y); g.quadraticCurveTo(x, y, x, y + rr); g.quadraticCurveTo(x, y, x - rr, y); g.quadraticCurveTo(x, y, x, y - rr); g.fill(); };
  destello(W * 0.18, top - 190, 34, '#AAD5BC'); destello(W * 0.84, top - 120, 26, '#EC7DA6'); destello(W * 0.12, top - 80, 16, '#542638');

  // Distribución de celdas
  const rects = [];
  const anchoUtil = W - m * 2, altoUtil = H - top - pie;
  const mosaico = S.d.vision.plantilla === 'mosaico';
  const filas = [];
  let k = 0;
  while (k < items.length) {
    if (mosaico && filas.length % 2 === 0) { filas.push([k]); k += 1; }
    else { filas.push(items[k + 1] ? [k, k + 1] : [k]); k += 2; }
  }
  const altoFila = Math.min(560, (altoUtil - gap * (filas.length - 1)) / Math.max(1, filas.length));
  let y = top + Math.min(60, Math.max(0, (altoUtil - (altoFila * filas.length + gap * (filas.length - 1))) / 2));
  filas.forEach((f) => {
    const w = (anchoUtil - gap * (f.length - 1)) / f.length;
    f.forEach((idx, j) => rects.push({ idx, x: m + j * (w + gap), y, w, h: altoFila }));
    y += altoFila + gap;
  });

  const paths = items.filter((x) => x.tipo === 'img').map((x) => x.path);
  const urls = paths.length ? await urlsFirmadas(paths) : [];
  const mapa = Object.fromEntries(paths.map((p, i) => [p, urls[i]]));

  const redondo = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  for (const r of rects) {
    const it = items[r.idx];
    g.save(); redondo(r.x, r.y, r.w, r.h, 28); g.clip();
    if (it.tipo === 'img' && mapa[it.path]) {
      try {
        const blob = await (await fetch(mapa[it.path])).blob();
        const bmp = await createImageBitmap(blob);
        const s = Math.max(r.w / bmp.width, r.h / bmp.height);
        const iw = bmp.width * s, ih = bmp.height * s;
        g.drawImage(bmp, r.x + (r.w - iw) / 2, r.y + (r.h - ih) / 2, iw, ih);
      } catch (e) { g.fillStyle = '#F8DCE7'; g.fillRect(r.x, r.y, r.w, r.h); }
    } else {
      const fondoFrase = ['#F8DCE7', '#AAD5BC', '#542638'][r.idx % 3];
      g.fillStyle = fondoFrase; g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = fondoFrase === '#542638' ? '#FFFFFF' : '#542638';
      let tam = Math.min(96, r.w / 6);
      g.font = `700 ${tam}px Caveat`;
      const palabras = String(it.texto || '').split(' ');
      const lineas = []; let l = '';
      palabras.forEach((p) => { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > r.w - 50 && l) { lineas.push(l); l = p; } else l = t; });
      if (l) lineas.push(l);
      const lh = tam * 1.05;
      lineas.forEach((ln, n) => g.fillText(ln, r.x + r.w / 2, r.y + r.h / 2 - ((lineas.length - 1) * lh) / 2 + n * lh + tam * 0.3));
    }
    g.restore();
  }
  try {
    const logo = await createImageBitmap(await (await fetch('logo.png')).blob());
    const lh = 70, lw = logo.width * (lh / logo.height);
    g.drawImage(logo, (W - lw) / 2, H - pie + (pie - lh) / 2 - 6, lw, lh);
  } catch (e) { g.fillStyle = '#542638'; g.font = '600 26px Archivo'; g.fillText('Mi Plan · Guías Digitales', W / 2, H - 55); }

  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  const nombre = `vision-board-${ANIO}${formato === 'hoja' ? '-imprimir' : ''}.png`;
  const archivo = new File([blob], nombre, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: `Mi vision board ${ANIO}` }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Imagen descargada');
}

/* ================= Vista: Revisiones ================= */
const PREG_MES = [
  ['bien', '¿Qué salió bien este mes?'],
  ['nosalio', '¿Qué no salió y por qué?', 'Sin culpa: solo para entender.'],
  ['ajuste', '¿Qué ajusto para el próximo mes?'],
  ['gratitud', 'Algo que agradezco de este mes'],
];
const PREG_TRIM = [
  ['logros', 'Mis 3 logros del trimestre'],
  ['metas', '¿Sigo con las mismas metas? ¿Cambio alguna?', 'Ajustar no es fracasar: es ser inteligente.'],
  ['soltar', '¿Qué dejo de hacer el próximo trimestre?'],
  ['foco', 'Mi foco para el próximo trimestre'],
];
VISTAS.revisiones = () => {
  const meses = MESES.map((_, i) => `${ANIO}-${pad(i + 1)}`);
  const hecho = (k) => Object.values(S.d.revisiones[k] || {}).some((x) => x && x !== 0);
  return `
    <a href="#mas" class="btn-link">← Volver</a>
    <h1>Mis revisiones</h1>
    <p>15 minutos al final de cada mes para ver cómo vas y ajustar. Es lo que separa los planes que se cumplen de los que se olvidan.</p>
    ${[1, 2, 3, 4].map((t) => `<div class="tarjeta"><h3>Trimestre ${t}</h3>
      ${meses.slice((t - 1) * 3, t * 3).map((ym) => `<a class="fila entre" style="padding:8px 0;text-decoration:none;color:inherit;border-bottom:1px dashed var(--linea)" href="#revision/${ym}"><span style="text-transform:capitalize">${nombreMes(ym)}</span><span class="chip ${hecho(ym) ? '' : 'rosa'}">${hecho(ym) ? 'Hecha' : 'Pendiente'}</span></a>`).join('')}
      <a class="btn chico ${hecho(`${ANIO}-T${t}`) ? 'verde' : 'claro'}" style="margin-top:10px" href="#revision/${ANIO}-T${t}">Revisión del trimestre ${t}</a>
    </div>`).join('')}
    <button class="btn borde bloque" data-act="descargarICS">${ic('calendario')} Agendar recordatorios en mi calendario</button>`;
};
VISTAS.revision = (k) => {
  const trim = /T\d$/.test(k);
  const titulo = trim ? `Trimestre ${k.slice(-1)} · ${ANIO}` : nombreMes(k);
  const preg = trim ? PREG_TRIM : PREG_MES;
  return `
    <a href="#revisiones" class="btn-link">← Mis revisiones</a>
    <h1 style="text-transform:capitalize">${esc(titulo)}</h1>
    ${!trim ? `<div class="tarjeta rosa"><h3>Así vas con tus metas</h3>${S.d.metas.map((m) => `<p style="margin:.4rem 0">${esc(m.titulo || 'Meta')} ${m.hitos?.[k]?.texto ? `<br><span class="suave">Logro del mes: ${esc(m.hitos[k].texto)} ${m.hitos[k].hecho ? '(logrado)' : '(en camino)'}</span>` : ''}</p>${barra(m.completada ? 100 : progresoMeta(m))}`).join('') || '<p class="suave">Aún no tienes metas.</p>'}</div>` : ''}
    <div class="tarjeta">
      <label>Del 1 al 10, ¿cómo me sentí? <span id="rev-nota" class="chip rosa">${S.d.revisiones[k]?.nota || 5}</span></label>
      <input type="range" min="1" max="10" value="${S.d.revisiones[k]?.nota || 5}" data-bind="revisiones.${k}.nota" data-out="rev-nota">
      ${preg.map(([c, p, a]) => campo(`revisiones.${k}.${c}`, p, a || '')).join('')}
    </div>
    ${trim ? `<a class="btn bloque claro" href="#rueda" data-act="rueda">${ic('grafico')} Medir de nuevo mi rueda de la vida</a>` : ''}
    <a class="btn bloque" style="margin-top:10px" href="#revisiones">Listo</a>`;
};

/* ================= Vista: Imprimir ================= */
VISTAS.imprimir = () => {
  const d = S.d;
  return `
    <div class="no-print"><a href="#mas" class="btn-link">← Volver</a>
      <h1>Versión para imprimir</h1>
      <p>Así se verá tu plan en papel. Toca el botón y elige “Guardar como PDF” o tu impresora.</p>
      <button class="btn bloque" data-act="imprimir">${ic('imprimir')} Imprimir o guardar PDF</button><br><br></div>
    <section class="pagina">
      <p class="mano centro">MI PLAN · Metas ${ANIO}</p>
      <h1 class="centro">${esc(d.perfil.nombre)}${d.perfil.palabra ? ' · ' + esc(d.perfil.palabra) : ''}</h1>
      ${d.metas.map((m, i) => `<div class="tarjeta"><h2>${i + 1}. ${esc(m.titulo || 'Meta')}</h2>
        <p><strong>Área:</strong> ${esc(m.area || '-')} · <strong>Plazo:</strong> ${fechaLarga(m.inicio)} al ${fechaLarga(m.fin)}</p>
        ${m.porque ? `<p><strong>Para qué:</strong> ${esc(m.porque)}</p>` : ''}
        ${m.como ? `<p><strong>Sabré que lo logré cuando:</strong> ${esc(m.como)}</p>` : ''}
        ${(m.acciones || []).length ? `<p><strong>Cada semana:</strong> ${m.acciones.map((a) => esc(a.texto)).join(' · ')}</p>` : ''}
        ${mesesEntre(m.inicio, m.fin).map((ym) => `<p style="margin:.2rem 0">[  ] <span style="text-transform:capitalize">${nombreMes(ym)}</span>: ${esc(m.hitos?.[ym]?.texto || '________________________')}</p>`).join('')}
        ${m.planb ? `<p><strong>Plan B:</strong> ${esc(m.planb)}</p>` : ''}
      </div>`).join('')}
    </section>
    ${Object.values(d.cierre).some(Boolean) ? `<section class="pagina tarjeta"><h2>Mi cierre ${ANIO - 1}</h2>${Object.entries({ logros: 'Logros', orgullo: 'Orgullo', aprendi: 'Aprendí', soltar: 'Suelto', agradezco: 'Agradezco', carta: 'Para mí' }).map(([k, t]) => d.cierre[k] ? `<p><strong>${t}:</strong> ${esc(d.cierre[k])}</p>` : '').join('')}</section>` : ''}
    <p class="solo-print centro suave">MI PLAN · guías digitales · TikTok @miplan_digital</p>`;
};

/* ================= Vista: Más ================= */
VISTAS.mas = () => `
  <h1>Más herramientas</h1>
  <nav class="tarjeta menu">
    <a href="#cierre">${icono('luna', 'ciruela')}<div>Cierre ${ANIO - 1}<small>Suelta el año anterior</small></div></a>
    <a href="#rueda">${icono('grafico', 'menta')}<div>Rueda de la vida<small>Cómo estás en cada área</small></div></a>
    <a href="#habitos">${icono('flor', 'menta')}<div>Mis hábitos<small>Pequeñas acciones diarias</small></div></a>
    <a href="#revisiones">${icono('nota', 'rosa')}<div>Revisiones<small>Mensuales y trimestrales</small></div></a>
    <a href="#guia">${icono('libro', 'rosa')}<div>Guía del vision board<small>4 pasos</small></div></a>
    <a href="#imprimir">${icono('imprimir', 'rosaclaro')}<div>Imprimir mi plan<small>Versión en papel o PDF</small></div></a>
    <a href="#" data-act="descargarICS">${icono('calendario', 'menta')}<div>Recordatorios en mi calendario<small>Fechas de metas y revisiones</small></div></a>
    <a href="#ajustes">${icono('ajustes', 'rosaclaro')}<div>Mi cuenta<small>Datos, copia de seguridad, salir</small></div></a>
    ${S.perfil?.es_admin ? `<a href="#admin">${icono('corona', 'ciruela')}<div>Panel MI PLAN<small>Activar clientas</small></div></a>` : ''}
  </nav>
  ${comunidad('¿Necesitas ayuda? Escríbenos')}`;

/* ================= Vista: Ajustes ================= */
VISTAS.ajustes = () => `
  <a href="#mas" class="btn-link">← Volver</a>
  <h1>Mi cuenta</h1>
  <div class="tarjeta">
    <p><strong>Correo:</strong> ${esc(S.user.email)}</p>
    ${campo('perfil.nombre', 'Mi nombre', '', 'text', 'maxlength="40"')}
    ${campo('perfil.palabra', 'Mi palabra del año', '', 'text', 'maxlength="24"')}
  </div>
  <div class="tarjeta">
    <h3>Copia de seguridad</h3>
    <p class="suave">Tu información se guarda sola en la nube. Si quieres, también puedes descargar una copia.</p>
    <button class="btn chico claro" data-act="descargarCopia">${ic('descargar')} Descargar mi copia</button>
  </div>
  <div class="tarjeta">
    <h3>Instalar en mi celular</h3>
    <p class="suave"><strong>Android (Chrome):</strong> menú ⋮ → “Agregar a la pantalla principal”.<br><strong>iPhone (Safari):</strong> botón Compartir → “Agregar a inicio”.</p>
  </div>
  <button class="btn borde bloque" data-act="salir">Cerrar sesión</button>`;

/* ================= Vista: Admin ================= */
VISTAS.admin = () => `<a href="#mas" class="btn-link">← Volver</a><h1>Panel MI PLAN</h1>
  <div class="tabs" id="filtroAdmin">${['pendiente', 'activa', 'suspendida'].map((e) => `<button data-act="filtroAdmin" data-arg="${e}" class="${(S.filtro || 'pendiente') === e ? 'on' : ''}">${e[0].toUpperCase() + e.slice(1)}s</button>`).join('')}</div>
  <input type="text" id="buscarAdmin" placeholder="Buscar por correo o nombre" style="margin:8px 0">
  <div class="tarjeta tabla-admin" id="listaAdmin"><p class="suave">Cargando…</p></div>`;
VISTAS.admin.despues = async () => {
  if (!S.perfil?.es_admin) { location.hash = '#inicio'; return; }
  const filtro = S.filtro || 'pendiente';
  const { data, error } = await sb.from('profiles').select('id,email,nombre,whatsapp,estado,creado_en,activada_en').eq('estado', filtro).order('creado_en', { ascending: false }).limit(300);
  const cont = document.getElementById('listaAdmin');
  if (!cont) return;
  if (error) { cont.innerHTML = `<p class="error">No se pudo cargar: ${esc(error.message)}</p>`; return; }
  const pintar = (q = '') => {
    const lista = (data || []).filter((c) => !q || (c.email + ' ' + (c.nombre || '')).toLowerCase().includes(q.toLowerCase()));
    cont.innerHTML = lista.length ? lista.map((c) => `<div class="cli">
      <div class="fila entre"><strong>${esc(c.nombre || 'Sin nombre')}</strong><span class="chip estado-${c.estado}">${c.estado}</span></div>
      <div class="suave">${esc(c.email)}<br>Registro: ${new Date(c.creado_en).toLocaleDateString('es')}${c.whatsapp ? ` · <a href="${esc(linkWA(`¡Hola ${c.nombre || ''}! Te escribimos de MI PLAN`, String(c.whatsapp).replace(/\D/g, '')))}" target="_blank" rel="noopener">WhatsApp ${esc(c.whatsapp)}</a>` : ''}</div>
      <div class="acciones" style="margin-top:8px">
        ${c.estado !== 'activa' ? `<button class="btn chico" data-act="estado" data-arg="${c.id}:activa">${ic('check')} Activar</button>` : ''}
        ${c.estado !== 'suspendida' ? `<button class="btn chico borde" data-act="estado" data-arg="${c.id}:suspendida">Suspender</button>` : ''}
        ${c.estado === 'suspendida' ? `<button class="btn chico claro" data-act="estado" data-arg="${c.id}:pendiente">Volver a pendiente</button>` : ''}
      </div></div>`).join('') : `<p class="suave">No hay clientas ${filtro}s.</p>`;
  };
  pintar();
  document.getElementById('buscarAdmin').addEventListener('input', (e) => pintar(e.target.value));
};

/* ================= Acciones ================= */
const ACCIONES = {
  paso(n) { sessionStorage.setItem('mp_paso', n); render(); window.scrollTo(0, 0); },
  palabra(w) { S.d.perfil.palabra = w; cambio(); render(); },
  area(a, el) {
    const ar = S.d.perfil.areas;
    if (ar.includes(a)) S.d.perfil.areas = ar.filter((x) => x !== a);
    else if (ar.length >= 5) { toast('Máximo 5 áreas: menos es más'); el.checked = false; return; }
    else ar.push(a);
    el.checked = S.d.perfil.areas.includes(a);
    cambio();
  },
  empezar() {
    if (!S.d.perfil.nombre.trim()) { sessionStorage.setItem('mp_paso', 1); render(); toast('Cuéntanos tu nombre'); return; }
    S.d.perfil.listo = true; sessionStorage.removeItem('mp_paso'); cambio(); location.hash = '#cierre';
  },
  nuevaRueda() { S.d.rueda.push({ fecha: hoyISO(), nota: '', valores: { ...(S.d.rueda.at(-1)?.valores || {}) } }); cambio(); render(); toast('Nueva medición creada'); },
  nuevaMeta() {
    if (S.d.metas.length >= CONFIG.maxMetas) return;
    const ini = hoyISO() < `${ANIO}-01-01` ? `${ANIO}-01-01` : hoyISO();
    const m = { id: uid(), titulo: '', area: '', inicio: ini, fin: `${ANIO}-12-31`, ritmo: 'normal', acciones: [{ id: uid(), texto: '' }], hitos: {}, hechos: {} };
    S.d.metas.push(m); cambio(); location.hash = '#meta/' + m.id;
  },
  borrarMeta(id) {
    if (!confirm('¿Eliminar esta meta? No se puede deshacer.')) return;
    S.d.metas = S.d.metas.filter((m) => m.id !== id); cambio(); location.hash = '#metas';
  },
  nuevaAccion(i) { (S.d.metas[i].acciones ||= []).push({ id: uid(), texto: '' }); cambio(); render(); },
  quitarAccion(arg) { const [i, j] = arg.split(':').map(Number); S.d.metas[i].acciones.splice(j, 1); cambio(); render(); },
  toggleAccion(arg, el) {
    const [i, wk, aid] = arg.split(':');
    const m = S.d.metas[Number(i)];
    m.hechos ||= {};
    const l = m.hechos[wk] || [];
    m.hechos[wk] = l.includes(aid) ? l.filter((x) => x !== aid) : [...l, aid];
    cambio(); render();
    if (m.hechos[wk].length === (m.acciones || []).length && m.hechos[wk].length) toast('¡Semana completa en esta meta!');
  },
  nuevoHabito() { if (S.d.habitos.length < 5) { S.d.habitos.push({ id: uid(), nombre: '', dias: {} }); cambio(); render(); } },
  sugerirHabito(s) { if (S.d.habitos.length < 5) { S.d.habitos.push({ id: uid(), nombre: s, dias: {} }); cambio(); render(); } else toast('Máximo 5 hábitos'); },
  quitarHabito(i) { S.d.habitos.splice(Number(i), 1); cambio(); render(); },
  toggleHabito(arg) { const [i, f] = arg.split(':'); const h = S.d.habitos[Number(i)]; h.dias ||= {}; h.dias[f] = !h.dias[f]; cambio(); render(); },
  guiaPaso(n) { sessionStorage.setItem('mp_guia', n); render(); window.scrollTo(0, 0); },
  irTablero() { sessionStorage.removeItem('mp_guia'); location.hash = '#vision'; },
  agregarFrase() {
    const inp = document.getElementById('nuevaFrase');
    const t = inp.value.trim();
    if (!t) return;
    S.d.vision.items.push({ id: uid(), tipo: 'frase', texto: t.slice(0, 40) }); cambio(); render();
  },
  fraseSugerida(f) { S.d.vision.items.push({ id: uid(), tipo: 'frase', texto: f }); cambio(); render(); },
  async quitarItem(id) {
    const it = S.d.vision.items.find((x) => x.id === id);
    S.d.vision.items = S.d.vision.items.filter((x) => x.id !== id);
    cambio(); render();
    if (it?.tipo === 'img') await sb.storage.from('vision').remove([it.path]);
  },
  exportarVB(f) { exportarVB(f).catch((e) => { console.error(e); toast('No se pudo crear la imagen. Intenta de nuevo.'); }); },
  imprimir() { window.print(); },
  descargarICS() { descargarICS(); },
  descargarCopia() {
    const blob = new Blob([JSON.stringify(S.d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mi-plan-metas-${ANIO}-copia.json`; a.click();
  },
  async salir() { await guardar(); await sb.auth.signOut(); location.hash = ''; location.reload(); },
  filtroAdmin(e) { S.filtro = e; render(); },
  async estado(arg) {
    const [id, est] = arg.split(':');
    const { error } = await sb.rpc('cambiar_estado', { clienta: id, nuevo_estado: est });
    if (error) toast('Error: ' + error.message);
    else { toast(est === 'activa' ? 'Clienta activada. Avísale por WhatsApp' : 'Estado actualizado'); render(); }
  },
  rueda() { location.hash = '#rueda'; },
};

/* Calendario .ics */
function descargarICS() {
  const evs = [];
  const fecha = (s) => s.replace(/-/g, '');
  const sig = (s) => { const d = parseISO(s); d.setDate(d.getDate() + 1); return fecha(fechaISO(d)); };
  const limpiar = (t) => String(t).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, ' ');
  const ev = (dia, titulo, desc = '') => evs.push(`BEGIN:VEVENT\r\nUID:${uid()}@miplan\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z\r\nDTSTART;VALUE=DATE:${fecha(dia)}\r\nDTEND;VALUE=DATE:${sig(dia)}\r\nSUMMARY:${limpiar(titulo)}\r\nDESCRIPTION:${limpiar(desc)}\r\nBEGIN:VALARM\r\nTRIGGER:PT9H\r\nACTION:DISPLAY\r\nDESCRIPTION:${limpiar(titulo)}\r\nEND:VALARM\r\nEND:VEVENT`);
  for (let mth = 1; mth <= 12; mth++) {
    const ult = new Date(ANIO, mth, 0);
    ev(fechaISO(ult), 'Revisión mensual · MI PLAN', 'Abre tu app Metas ' + ANIO + ' y haz tu revisión del mes (15 min).');
    if (mth % 3 === 0) ev(fechaISO(ult), `Revisión del trimestre ${mth / 3} · MI PLAN`, 'Revisa tus metas y vuelve a medir tu rueda de la vida.');
  }
  S.d.metas.forEach((m) => { if (m.fin) ev(m.fin, `Fecha límite: ${m.titulo || 'mi meta'}`, m.como || ''); });
  const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MI PLAN//Metas ${ANIO}//ES\r\nCALSCALE:GREGORIAN\r\n${evs.join('\r\n')}\r\nEND:VCALENDAR`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `recordatorios-metas-${ANIO}.ics`; a.click();
  toast('Abre el archivo para agregarlo a tu calendario');
}

/* ================= Acceso (login / registro) ================= */
function pantallaAcceso(modo = 'entrar', msg = '') {
  $nav.hidden = true;
  $app.innerHTML = `<div class="acceso">
    <div class="hero"><img src="logo.png" alt="Mi Plan Guías Digitales"><p class="mano">Mi ${ANIO} empieza aquí</p><h1>Metas ${ANIO} + Vision Board</h1><p class="suave">Tu año organizado, paso a paso, desde tu celular.</p></div>
    <div class="tabs"><button class="${modo === 'entrar' ? 'on' : ''}" data-modo="entrar">Entrar</button><button class="${modo === 'crear' ? 'on' : ''}" data-modo="crear">Crear cuenta</button></div>
    <form class="tarjeta" id="formAcceso" novalidate>
      ${modo === 'crear' ? `<label>Tu nombre</label><input type="text" name="nombre" required maxlength="40" autocomplete="given-name">
        <label>Tu WhatsApp<small>Con código de país. Lo usamos para activar tu acceso.</small></label><input type="tel" name="whatsapp" required maxlength="20" placeholder="+591 7…" autocomplete="tel">` : ''}
      <label>Correo</label><input type="email" name="email" required autocomplete="email">
      ${modo !== 'olvide' ? `<label>Contraseña${modo === 'crear' ? '<small>Mínimo 8 caracteres</small>' : ''}</label><input type="password" name="pass" required minlength="8" autocomplete="${modo === 'crear' ? 'new-password' : 'current-password'}">` : ''}
      <p class="error" id="errAcceso">${esc(msg)}</p>
      <button class="btn bloque" type="submit">${{ entrar: 'Entrar', crear: 'Crear mi cuenta', olvide: 'Enviarme enlace' }[modo]}</button>
      ${modo === 'entrar' ? '<p class="centro" style="margin-top:12px"><button type="button" class="btn-link" data-modo="olvide">Olvidé mi contraseña</button></p>' : ''}
    </form>
    <p class="suave centro">¿Aún no compraste? <a href="${esc(linkWA(`¡Hola MI PLAN! Quiero información de la app Metas ${ANIO}`))}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a></p>
  </div>`;
  $app.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => pantallaAcceso(b.dataset.modo)));
  document.getElementById('formAcceso').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const err = document.getElementById('errAcceso');
    const btn = e.target.querySelector('button[type=submit]');
    err.textContent = '';
    if (!f.email || !/^\S+@\S+\.\S+$/.test(f.email)) { err.textContent = 'Revisa tu correo.'; return; }
    btn.disabled = true;
    try {
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email: f.email.trim(), password: f.pass });
        if (error) throw new Error(error.message.includes('Invalid') ? 'Correo o contraseña incorrectos.' : error.message.includes('confirm') ? 'Primero confirma tu correo (revisa tu bandeja y spam).' : error.message);
      } else if (modo === 'crear') {
        if (!f.nombre?.trim() || !f.whatsapp?.trim()) throw new Error('Completa tu nombre y WhatsApp.');
        if ((f.pass || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
        const { data, error } = await sb.auth.signUp({ email: f.email.trim(), password: f.pass, options: { data: { nombre: f.nombre.trim(), whatsapp: f.whatsapp.trim() }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw new Error(error.message.includes('registered') ? 'Este correo ya tiene cuenta. Entra con tu contraseña.' : error.message);
        if (!data.session) { $app.innerHTML = `<div class="acceso tarjeta centro"><p class="mano">¡Casi listo!</p><h2>Confirma tu correo</h2><p>Te enviamos un enlace a <strong>${esc(f.email)}</strong>. Ábrelo y luego vuelve a entrar. Revisa también la carpeta de spam.</p><button class="btn" onclick="location.reload()">Ya lo confirmé</button></div>`; return; }
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: location.origin + location.pathname });
        if (error) throw error;
        err.style.color = 'var(--ciruela)'; err.textContent = 'Te enviamos un enlace para crear una nueva contraseña. Revisa tu correo y spam.';
      }
    } catch (ex) { err.style.color = ''; err.textContent = ex.message || 'Algo salió mal. Intenta de nuevo.'; }
    finally { btn.disabled = false; }
  });
}

function pantallaPendiente() {
  $nav.hidden = true;
  const susp = S.perfil?.estado === 'suspendida';
  const msg = `¡Hola MI PLAN! Me registré en la app Metas ${ANIO} con el correo ${S.user.email} y quiero activar mi acceso`;
  $app.innerHTML = `<div class="acceso tarjeta centro">
    <p class="mano">${susp ? 'Tu acceso está en pausa' : '¡Tu cuenta está creada!'}</p>
    <h2>${susp ? 'Escríbenos para revisarlo' : 'Falta un pasito: activar tu acceso'}</h2>
    <p>${susp ? 'Si crees que es un error, escríbenos y lo solucionamos.' : 'Escríbenos por WhatsApp para completar tu compra. En cuanto activemos tu cuenta, podrás entrar con tu correo y contraseña.'}</p>
    <a class="btn bloque" href="${esc(linkWA(msg))}" target="_blank" rel="noopener">${ic('chat')} Escribir por WhatsApp</a>
    <div class="acciones" style="justify-content:center"><button class="btn borde chico" id="revisar">Ya me activaron</button><button class="btn-link" id="salir">Salir</button></div>
  </div>`;
  document.getElementById('revisar').onclick = () => iniciar();
  document.getElementById('salir').onclick = async () => { await sb.auth.signOut(); location.reload(); };
}

function pantallaNuevaClave() {
  $nav.hidden = true;
  $app.innerHTML = `<form class="acceso tarjeta" id="formClave"><h2>Crea tu nueva contraseña</h2>
    <label>Nueva contraseña<small>Mínimo 8 caracteres</small></label><input type="password" name="pass" minlength="8" required autocomplete="new-password">
    <p class="error" id="errClave"></p><button class="btn bloque">Guardar</button></form>`;
  document.getElementById('formClave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = new FormData(e.target).get('pass');
    if (String(pass).length < 8) { document.getElementById('errClave').textContent = 'Mínimo 8 caracteres.'; return; }
    const { error } = await sb.auth.updateUser({ password: pass });
    if (error) { document.getElementById('errClave').textContent = error.message; return; }
    toast('Contraseña actualizada'); history.replaceState(null, '', location.pathname); iniciar();
  });
}

/* ================= Inicio de la app ================= */
let enRecuperacion = false;
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { S.user = null; pantallaAcceso(); return; }
  if (enRecuperacion) { pantallaNuevaClave(); return; }
  S.user = session.user;
  const { data: perfil } = await sb.from('profiles').select('estado,es_admin,nombre').eq('id', S.user.id).maybeSingle();
  S.perfil = perfil;
  if (!perfil || (perfil.estado !== 'activa' && !perfil.es_admin)) { pantallaPendiente(); return; }
  await cargarDatos();
  if (!S.d.perfil.nombre && perfil.nombre) { S.d.perfil.nombre = perfil.nombre; cambio(); }
  if (/^#(access_token|error)/.test(location.hash)) history.replaceState(null, '', location.pathname);
  render();
}

sb.auth.onAuthStateChange((evento) => {
  if (evento === 'PASSWORD_RECOVERY') { enRecuperacion = true; pantallaNuevaClave(); }
  if (evento === 'USER_UPDATED') enRecuperacion = false;
  if (evento === 'SIGNED_IN' && !S.user && !enRecuperacion) setTimeout(iniciar, 0);
});

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

iniciar();
