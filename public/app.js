import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG } from './config.js';

// Se lee ANTES de crear el cliente: el enlace del correo trae "type=recovery" y Supabase lo borra de la URL al procesarlo.
const HASH_INICIAL = location.hash + location.search;
let enRecuperacion = /type=recovery/.test(HASH_INICIAL);
const ERROR_ENLACE = /error_code=(otp_expired|access_denied)|error=access_denied/.test(HASH_INICIAL);

// flowType "implicit": el enlace de recuperación funciona aunque se abra en otro dispositivo o navegador
const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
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
  ojo: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  ojoNo: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.6 7.6C4 9.4 2.5 12 2.5 12S6 18 12 18c1.5 0 2.9-.4 4.1-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  campana: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  apps: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  salir: '<path d="M10 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19H10"/><path d="M14 8l4 4-4 4M18 12H9"/>',
};
const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[n] || ''}</svg>`;
const icono = (n, color = 'menta', chico = false) => `<span class="ico c-${color}${chico ? ' chico' : ''}">${ic(n)}</span>`;
const ESTRELLA = '<svg class="estrella" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5 14.3 9.7 22.5 12l-8.2 2.3L12 22.5l-2.3-8.2L1.5 12l8.2-2.3z"/></svg>';
document.querySelectorAll('#nav a[data-ico], .top a[data-ico]').forEach((a) => a.insertAdjacentHTML('afterbegin', ic(a.dataset.ico)));

const linkWA = (texto, numero = CONFIG.whatsapp) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

/* ================= Temas de color ================= */
const VARS_TEMA = ['Rosa', 'Menta', 'frambuesa', 'rosaclaro', 'crema', 'ciruela'];
function aplicarTema(id) {
  const t = CONFIG.temas[id] || CONFIG.temas.miplan;
  VARS_TEMA.forEach((k) => document.documentElement.style.setProperty('--' + k, t[k]));
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.crema);
  try { localStorage.setItem('mp_tema', CONFIG.temas[id] ? id : 'miplan'); } catch (e) { /* sin espacio */ }
}
const col = (k) => getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim() || CONFIG.temas.miplan[k];
try { aplicarTema(localStorage.getItem('mp_tema') || 'miplan'); } catch (e) { aplicarTema('miplan'); }

/* ================= Productos y accesos ================= */
const producto = (id) => CONFIG.productos.find((p) => p.id === id);
const tieneAcceso = (id) => !!(S.perfil?.es_admin || S.accesos.has(id));
const nombrePila = () => String(S.d?.perfil?.nombre || S.perfil?.nombre || '').trim().split(' ')[0];

/* ================= Contraseñas con ojito ================= */
const campoClave = (name, auto, etiqueta, ayuda = '') => `<label>${etiqueta}${ayuda ? `<small>${ayuda}</small>` : ''}</label>
  <div class="clave"><input type="password" name="${name}" required minlength="8" autocomplete="${auto}"><button type="button" class="ojo" data-ojo aria-label="Mostrar contraseña">${ic('ojo')}</button></div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ojo]');
  if (!b) return;
  const inp = b.parentElement.querySelector('input');
  const ver = inp.type === 'password';
  inp.type = ver ? 'text' : 'password';
  b.innerHTML = ic(ver ? 'ojoNo' : 'ojo');
  b.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
});

/* ================= Lumi, la mascota ================= */
const metiImg = (n) => `meti/${n}.webp`;
const corto = (s, n = 90) => { const t = String(s || '').trim().replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Mensaje del día de Lumi: divertido y armado con lo que la clienta escribió en "Para qué" y en "Prepárate para los días difíciles"
const minus = (t) => { const x = String(t || '').trim(); return x.charAt(0).toLowerCase() + x.slice(1); };
function metiDiario() {
  const nom = nombrePila();
  const tu = nom || 'amiga';
  const dia = Math.floor(Date.now() / 86400000);
  const al = (lista) => lista[dia % lista.length];
  if (!tieneAcceso('metas2027')) return { img: 'emocionada', texto: al([
    `¡${nom ? nom + ', ' : ''}qué alegría verte! Yo soy la que celebra cada check. Elige una app y empezamos a ordenar tu vida, sin presión.`,
    'Psst… aquí abajo están las apps de MI PLAN. Elige una y yo me encargo de echarte porras todos los días.',
  ]) };
  if (!S.d) return { img: 'pulgar', texto: `¡${tu}! 2 minutitos para marcar tu avance y yo te hago la ola.` };
  const activas = S.d.metas.filter((m) => !m.completada && m.titulo);
  if (!activas.length) return { img: 'pensando', texto: al([
    `${tu}, tengo hambre de metas. Escribe la primera y la cuidamos juntas, paso a paso.`,
    'Una meta escrita ya es medio camino. ¿Me cuentas la primera? Prometo no soltarla.',
  ]) };
  const hoy = new Date();
  const m = activas[dia % activas.length];
  const t = corto(m.titulo, 40);
  const wk = claveSemana(hoy);
  const total = (m.acciones || []).length;
  const hechas = (m.hechos?.[wk] || []).length;
  const diaSemana = (hoy.getDay() + 6) % 7; // 0 = lunes
  if (total && hechas === 0 && diaSemana >= 3 && m.planb) {
    return { img: 'preocupada', texto: m.obstaculo
      ? `Te extrañé esta semana… ¿Te atacó «${corto(m.obstaculo, 45)}»? Tranqui, tu plan B era ${minus(corto(m.planb))}. Empecemos poquito.`
      : `«${t}» me preguntó por ti. Tu plan B: ${corto(m.planb)}. ¡Con eso ya cuenta!` };
  }
  const op = [];
  if (m.porque) op.push({ img: 'corazon', texto: `${tu}, te cuento un secreto: empezaste «${t}» porque ${minus(corto(m.porque).replace(/^(porque|para)\s+/i, ''))}. Yo no lo olvido, ¿y tú?` });
  if (m.planb) op.push({ img: 'guino', texto: m.obstaculo ? `Si hoy aparece «${corto(m.obstaculo, 45)}», cero drama: tu plan B es ${minus(corto(m.planb))}. ¡Yo te cubro!` : `¿Día pesado? Activa el plan B: ${corto(m.planb)}. Lo pequeño también suma.` });
  if (m.recompensa) op.push({ img: 'emocionada', texto: `Cada check nos acerca a ${minus(corto(m.recompensa))}. Yo ya me estoy imaginando la celebración. ¿Marcamos uno hoy?` });
  if (total) op.push(hechas >= total
    ? { img: 'celebra', texto: `¡Semana completa en «${t}»! Estoy saltando de la emoción. Eres imparable.` }
    : { img: 'salta', texto: `Vas ${hechas} de ${total} esta semana en «${t}». ¡Una más y me pongo a bailar!` });
  op.push(al([
    { img: 'pulgar', texto: 'Hoy no tiene que ser perfecto, solo tiene que ser hoy. ¿Marcamos un check?' },
    { img: 'guino', texto: `Psst, ${tu}… tus metas me preguntaron por ti. ¿Les damos una alegría hoy?` },
    { img: 'pensando', texto: 'Dato curioso: los checks pequeños hacen años grandes. ¿Sumamos uno?' },
  ]));
  return op[dia % op.length];
}
const metiCard = (msg, extra = '') => `<section class="meti-card">
  <img src="${metiImg(msg.img)}" alt="Lumi" width="96" height="96">
  <div class="burbuja"><span class="meti-firma">Lumi</span><p class="meti-voz">${esc(msg.texto)}</p>${extra}</div>
</section>`;

function cerrarOverlay(el) { el.classList.add('saliendo'); setTimeout(() => el.remove(), 220); }
function metiPopup({ img = 'celebra', titulo, texto, extra = '', boton = '¡Gracias, Lumi!' }) {
  const o = document.createElement('div');
  o.className = 'overlay';
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.innerHTML = `<div class="popup"><img src="${metiImg(img)}" alt="Lumi" class="popup-meti">
    <h2>${esc(titulo)}</h2><p class="meti-voz">${esc(texto)}</p>${extra}
    <button class="btn bloque" data-cerrar>${esc(boton)}</button></div>`;
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-cerrar]')) cerrarOverlay(o); });
  document.body.appendChild(o);
  o.querySelector('[data-cerrar]').focus();
  return o;
}

// Celebración grande al lograr una meta: animación de Lumi, confeti de la marca y su recompensa
function celebrarMeta(m) {
  const nom = nombrePila();
  const formas = ['estrella', 'check', 'corazon', 'circulo'];
  const colores = [col('Rosa'), col('Menta'), col('frambuesa'), col('ciruela')];
  const confeti = Array.from({ length: 36 }, (_, k) => `<i class="confeti ${formas[k % 4]}" style="left:${(k * 37) % 100}%;--c:${colores[k % 4]};--d:${(k % 9) * 0.18}s;--x:${((k * 53) % 60) - 30}px;--r:${(k * 47) % 360}deg"></i>`).join('');
  const o = document.createElement('div');
  o.className = 'overlay celebracion';
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.innerHTML = `${confeti}<div class="popup">
    <div class="video-meti"><video src="meti/logro.mp4" poster="meti/logro.jpg" autoplay muted playsinline preload="auto"></video></div>
    <p class="mano">¡Lo lograste${nom ? ', ' + esc(nom) : ''}!</p>
    <h2>${esc(m.titulo || 'Tu meta')}</h2>
    ${m.recompensa ? `<p class="recompensa"><span class="etiqueta">Tu celebración</span>${esc(m.recompensa)}. ¡Hoy toca!</p>` : '<p>Date un gusto hoy: te lo ganaste.</p>'}
    ${m.porque ? `<p class="suave">Empezaste porque: ${esc(corto(m.porque, 140))}</p>` : ''}
    <div class="acciones"><button class="btn" style="flex:1" data-act="compartirLogro" data-arg="${m.id}">${ic('corazon')} Compartir mi logro</button><button class="btn borde" data-cerrar>Seguir</button></div>
  </div>`;
  o.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) cerrarOverlay(o); });
  const v = o.querySelector('video');
  v.addEventListener('error', () => { v.parentElement.innerHTML = `<img src="${metiImg('trofeo')}" alt="Lumi con un trofeo">`; });
  document.body.appendChild(o);
  v.play?.().catch(() => {});
  navigator.vibrate?.([60, 40, 140]);
}

/* ================= Notificaciones diarias ================= */
const soportaPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function b64aBytes(s) {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function suscripcionActual() {
  if (!soportaPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
async function activarNotis(hora, minuto) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('permiso');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64aBytes(CONFIG.vapidPublica) });
  const j = sub.toJSON();
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const { error } = await sb.from('suscripciones_push').upsert({ user_id: S.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, hora, minuto, zona }, { onConflict: 'endpoint' });
  if (error) throw error;
  try { localStorage.setItem('mp_notis', '1'); } catch (e) { /* nada */ }
}
async function desactivarNotis() {
  const sub = await suscripcionActual();
  if (sub) { await sb.from('suscripciones_push').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  try { localStorage.removeItem('mp_notis'); } catch (e) { /* nada */ }
}

/* Ruedita para elegir la hora: 24 horas y minutos de 15 en 15 */
const MINUTOS = [0, 15, 30, 45];
const ALTO_RUEDA = 44;
const horaTexto = (h, m) => `${pad(h)}:${pad(m)}`;
const ruedaHora = (hora, minuto) => `<div class="ruedas" id="ruedaHora" role="group" aria-label="Hora del recordatorio">
  <div class="rueda" data-tipo="h" data-inicial="${hora}" tabindex="0" aria-label="Hora">${Array.from({ length: 24 }, (_, h) => `<div class="rueda-item" data-v="${h}">${pad(h)}</div>`).join('')}</div>
  <span class="ruedas-sep">:</span>
  <div class="rueda" data-tipo="m" data-inicial="${minuto}" tabindex="0" aria-label="Minutos">${MINUTOS.map((m) => `<div class="rueda-item" data-v="${m}">${pad(m)}</div>`).join('')}</div>
</div>`;
function leerRueda() {
  const val = (tipo, def) => { const r = document.querySelector(`#ruedaHora .rueda[data-tipo="${tipo}"]`); return r ? Number(r.dataset.valor ?? r.dataset.inicial) : def; };
  return { hora: val('h', 20), minuto: val('m', 0) };
}
function activarRuedas(alCambiar) {
  document.querySelectorAll('#ruedaHora .rueda').forEach((r) => {
    const items = [...r.querySelectorAll('.rueda-item')];
    const marcar = (idx) => {
      idx = Math.max(0, Math.min(items.length - 1, idx));
      items.forEach((it, k) => it.classList.toggle('on', k === idx));
      const v = items[idx].dataset.v;
      const cambio2 = r.dataset.valor !== v;
      r.dataset.valor = v;
      return cambio2;
    };
    const ini = Math.max(0, items.findIndex((it) => it.dataset.v === r.dataset.inicial));
    r.scrollTop = ini * ALTO_RUEDA; marcar(ini);
    let t;
    r.addEventListener('scroll', () => {
      marcar(Math.round(r.scrollTop / ALTO_RUEDA));
      clearTimeout(t);
      t = setTimeout(() => { const idx = Math.round(r.scrollTop / ALTO_RUEDA); marcar(idx); if (alCambiar) alCambiar(leerRueda()); }, 350);
    }, { passive: true });
    items.forEach((it, k) => it.addEventListener('click', () => r.scrollTo({ top: k * ALTO_RUEDA, behavior: 'smooth' })));
    r.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const idx = Math.round(r.scrollTop / ALTO_RUEDA) + (e.key === 'ArrowDown' ? 1 : -1);
      r.scrollTo({ top: Math.max(0, idx) * ALTO_RUEDA, behavior: 'smooth' });
    });
  });
}

async function pintarNotis() {
  const box = document.getElementById('notisBox');
  if (!box) return;
  const calendario = `<button class="btn chico claro" data-act="icsDiario">${ic('calendario')} Recordatorio diario en mi calendario</button>`;
  if (!soportaPush() || Notification.permission === 'denied') {
    const aviso = !soportaPush()
      ? (esIOS() && !instalada()
        ? '<p>En iPhone, Lumi solo puede avisarte si la app está instalada.</p><p class="suave">Instálala con el botón “Instalar” y vuelve aquí. Mientras tanto, usa tu calendario:</p>'
        : '<p class="suave">Este navegador no permite notificaciones. Puedes usar el recordatorio de calendario:</p>')
      : '<p>Bloqueaste las notificaciones para MI PLAN.</p><p class="suave">Actívalas en la configuración de tu celular (Notificaciones → MI PLAN) y vuelve aquí. Mientras tanto, usa tu calendario:</p>';
    box.innerHTML = `${aviso}<label>¿A qué hora?</label>${ruedaHora(20, 0)}${calendario}`;
    activarRuedas();
    return;
  }
  const sub = await suscripcionActual();
  let fila = null;
  if (sub) ({ data: fila } = await sb.from('suscripciones_push').select('hora,minuto').eq('endpoint', sub.endpoint).maybeSingle());
  const hora = fila?.hora ?? 20, minuto = fila?.minuto ?? 0;
  box.innerHTML = fila
    ? `<p class="fila"><span class="chip">Activas</span> Lumi te escribe todos los días a las <b id="horaElegida">${horaTexto(hora, minuto)}</b>.</p>
       <label>Cambia la hora girando la ruedita</label>${ruedaHora(hora, minuto)}
       <div class="acciones"><button class="btn chico" data-act="probarNotis">Enviarme una de prueba</button><button class="btn chico borde" data-act="desactivarNotis">Desactivar</button></div>`
    : `<p>Lumi te escribe una vez al día para recordarte registrar tu avance, con mensajes armados con tus propias metas.</p>
       <label>¿A qué hora te viene mejor? Gira la ruedita</label>${ruedaHora(hora, minuto)}
       <div class="acciones"><button class="btn" data-act="activarNotis">${ic('campana')} Activar recordatorios</button></div>
       <p class="suave" style="margin-top:10px">¿Prefieres tu calendario?</p>${calendario}`;
  activarRuedas(fila ? async ({ hora: h, minuto: m }) => {
    const { error } = await sb.from('suscripciones_push').update({ hora: h, minuto: m }).eq('endpoint', sub.endpoint);
    const b = document.getElementById('horaElegida'); if (b && !error) b.textContent = horaTexto(h, m);
    toast(error ? 'No se pudo cambiar la hora' : `Listo: te escribo a las ${horaTexto(h, m)}`);
  } : null);
}

/* Compartir un logro como imagen */
async function cargarBitmap(url) { return createImageBitmap(await (await fetch(url)).blob()); }
function envolver(g, texto, maxW) {
  const out = []; let l = '';
  String(texto || '').split(/\s+/).forEach((p) => { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > maxW && l) { out.push(l); l = p; } else l = t; });
  if (l) out.push(l);
  return out;
}
async function compartirImagen(canvas, nombre, titulo) {
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const url = URL.createObjectURL(blob);
  const archivo = new File([blob], nombre, { type: 'image/png' });
  const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: [archivo] }));
  const descargar = () => { const a = document.createElement('a'); a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); };
  const consejo = esIOS()
    ? 'En iPhone: toca “Guardar en Fotos” o mantén presionada la imagen y elige “Guardar en Fotos”.'
    : 'Se guarda en Descargas y aparece en tu galería. Si no la ves, mantén presionada la imagen y elige “Descargar imagen”.';
  const o = document.createElement('div');
  o.className = 'overlay';
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.innerHTML = `<div class="popup vista-imagen">
    <img src="${url}" alt="${esc(titulo)}" class="img-lista">
    <div class="acciones">
      ${esIOS() && puedeCompartir
        ? `<button class="btn" style="flex:1" data-guardar>${ic('descargar')} Guardar en Fotos</button>`
        : `<button class="btn" style="flex:1" data-bajar>${ic('descargar')} Guardar en mi galería</button>${puedeCompartir ? '<button class="btn borde" data-compartir>Compartir</button>' : ''}`}
    </div>
    <p class="suave" style="margin-top:10px">${consejo}</p>
    <button class="btn-link" data-cerrar>Cerrar</button>
  </div>`;
  o.addEventListener('click', async (e) => {
    if (e.target === o || e.target.closest('[data-cerrar]')) { cerrarOverlay(o); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
    if (e.target.closest('[data-bajar]')) { descargar(); toast('Imagen guardada'); return; }
    if (e.target.closest('[data-guardar], [data-compartir]')) {
      try { await navigator.share({ files: [archivo], title: titulo }); } catch (err) { if (err.name !== 'AbortError') descargar(); }
    }
  });
  document.body.appendChild(o);
}
async function tarjetaLogro(m) {
  await Promise.all(['700 120px Caveat', '800 60px Archivo', '600 30px Archivo'].map((f) => document.fonts.load(f).catch(() => {})));
  const W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = col('crema'); g.fillRect(0, 0, W, H);
  g.fillStyle = col('Menta'); g.beginPath(); g.ellipse(W / 2, 470, 330, 330, 0, 0, Math.PI * 2); g.fill();
  [[150, 180, 36, 'Rosa'], [930, 260, 28, 'frambuesa'], [880, 640, 22, 'Menta'], [170, 620, 26, 'ciruela']].forEach(([x, y, r, k]) => destelloCanvas(g, x, y, r, col(k)));
  try { const t = await cargarBitmap(metiImg('trofeo')); const h = 520, w = t.width * (h / t.height); g.drawImage(t, (W - w) / 2, 210, w, h); } catch (e) { /* sin imagen */ }
  g.textAlign = 'center';
  g.fillStyle = col('frambuesa'); g.font = '700 130px Caveat'; g.fillText('¡Lo logré!', W / 2, 880);
  g.fillStyle = col('ciruela'); g.font = '800 64px Archivo';
  envolver(g, m.titulo || 'Mi meta', W - 200).slice(0, 3).forEach((l, i) => g.fillText(l, W / 2, 980 + i * 72));
  g.font = '600 30px Archivo'; g.fillStyle = col('ciruela');
  g.fillText(`Meta lograda el ${fechaLarga(m.lograda_en || hoyISO())} de ${(m.lograda_en || hoyISO()).slice(0, 4)}`, W / 2, 1200);
  try { const logo = await cargarBitmap('logo.png'); const lh = 80, lw = logo.width * (lh / logo.height); g.drawImage(logo, (W - lw) / 2, H - 120, lw, lh); } catch (e) { /* sin logo */ }
  await compartirImagen(c, 'mi-logro-miplan.png', '¡Lo logré!');
}
function destelloCanvas(g, x, y, r, color) {
  g.fillStyle = color; g.beginPath(); g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill();
}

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
    vision: { guia: {}, items: [], plantilla: 'collage' },
    revisiones: {},
  };
}

const S = { user: null, perfil: null, accesos: new Set(), d: null, urls: {}, guardando: false, pendiente: false, ruta: '' };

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
function semanasEntre(inicio, fin) {
  if (!inicio || !fin || fin < inicio) return [];
  const out = [];
  const f = parseISO(fin);
  let d = lunesDe(parseISO(inicio));
  while (d <= f && out.length < 160) { out.push(claveSemana(d)); d = new Date(d); d.setDate(d.getDate() + 7); }
  return out;
}
/* Detalle del avance: checks de cada semana + meses marcados como logrados */
function detalleAvance(m) {
  const ids = new Set((m.acciones || []).map((a) => a.id));
  const semanas = semanasEntre(m.inicio, m.fin);
  const totalChecks = ids.size * semanas.length;
  const checks = semanas.reduce((a, wk) => a + Math.min(ids.size, (m.hechos?.[wk] || []).filter((x) => ids.has(x)).length), 0);
  const meses = mesesEntre(m.inicio, m.fin);
  const usaMeses = meses.some((ym) => m.hitos?.[ym]?.texto || m.hitos?.[ym]?.hecho);
  const mesesHechos = meses.filter((ym) => m.hitos?.[ym]?.hecho).length;
  const partes = [];
  if (totalChecks) partes.push(checks / totalChecks);
  if (usaMeses && meses.length) partes.push(mesesHechos / meses.length);
  return { checks, totalChecks, mesesHechos, meses: meses.length, usaMeses, pct: partes.length ? (partes.reduce((a, b) => a + b, 0) / partes.length) * 100 : 0 };
}
function progresoMeta(m) { return detalleAvance(m).pct; }

/* Cierre de mes: los últimos 3 días del mes y los primeros 5 del siguiente */
function mesPorCerrar(f = new Date()) {
  const ultimo = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
  if (f.getDate() >= ultimo - 2) return `${f.getFullYear()}-${pad(f.getMonth() + 1)}`;
  if (f.getDate() <= 5) { const a = new Date(f.getFullYear(), f.getMonth() - 1, 1); return `${a.getFullYear()}-${pad(a.getMonth() + 1)}`; }
  return null;
}
function tarjetaCierreMes() {
  const ym = mesPorCerrar();
  if (!ym) return '';
  const pend = S.d.metas.map((m, i) => [m, i]).filter(([m]) => !m.completada && m.titulo && mesesEntre(m.inicio, m.fin).includes(ym) && !m.hitos?.[ym]?.hecho && !m.hitos?.[ym]?.pospuesto);
  if (!pend.length) return '';
  const mes = MESES[Number(ym.split('-')[1]) - 1];
  return `<section class="tarjeta cierre-mes">
    <div class="fila"><img src="${metiImg('pensando')}" alt="" width="64"><div><strong>¿Cómo te fue en ${mes}?</strong><p class="suave" style="margin:2px 0 0">Si cumpliste tu logro del mes, márcalo y suma a tu avance.</p></div></div>
    ${pend.map(([m, i]) => `<div class="cm-meta"><strong>${esc(m.titulo)}</strong>${m.hitos?.[ym]?.texto ? `<span class="suave">Tu logro de ${mes}: ${esc(m.hitos[ym].texto)}</span>` : ''}
      <div class="acciones"><button class="btn chico" data-act="marcarMes" data-arg="${i}:${ym}">${ic('check')} ¡Lo logré!</button><button class="btn-link" data-act="posponerMes" data-arg="${i}:${ym}">Aún no</button></div></div>`).join('')}
  </section>`;
}

/* Ideas de logro mensual según el área de la meta */
const IDEAS_MES = {
  'Finanzas': ['Separé mi primer ahorro y anoté mis gastos del mes', ['Llevo el {p}% de mi meta', 'Mantuve mi ahorro todas las semanas', 'Revisé mis gastos y recorté uno que no necesitaba']],
  'Salud y cuerpo': ['Definí mi rutina y la cumplí 3 semanas', ['Cumplí mi rutina casi todas las semanas', 'Subí un poco la meta: más tiempo o más días', 'Medí mi avance y voy en el {p}% del camino']],
  'Familia': ['Acordamos un momento fijo en familia', ['Cumplimos nuestro momento en familia cada semana', 'Organizamos una salida o actividad especial', 'Hablamos de cómo vamos y ajustamos']],
  'Pareja y amor': ['Hablamos de lo que queremos este año', ['Tuvimos una cita a solas este mes', 'Cumplimos nuestro acuerdo de cada semana', 'Hicimos algo nuevo juntos']],
  'Trabajo o negocio': ['Definí mi primer paso y lo cumplí', ['Llevo el {p}% de mi meta', 'Logré una venta, cliente o avance concreto', 'Revisé mis números y ajusté lo que no funcionó']],
  'Crecimiento personal': ['Elegí mi curso, libro o recurso y empecé', ['Avancé el {p}% de lo que me propuse', 'Practiqué lo aprendido cada semana', 'Apliqué algo nuevo que aprendí']],
  'Diversión y descanso': ['Reservé en mi agenda un tiempo solo para mí', ['Cumplí mi tiempo de descanso cada semana', 'Hice algo nuevo que disfruté', 'Desconecté un día completo']],
  'Espiritualidad': ['Elegí mi práctica y empecé', ['Mantuve mi práctica casi todos los días', 'Dediqué un momento a agradecer cada semana', 'Me regalé un tiempo de silencio o retiro']],
  '': ['Di el primer paso y lo cumplí', ['Llevo el {p}% del camino', 'Fui constante con mis acciones semanales', 'Revisé cómo voy y ajusté mi plan']],
};
function ideaMes(m, k, n) {
  const [ini, medios] = IDEAS_MES[m.area] || IDEAS_MES[''];
  if (k === n - 1) return `Lo logré: ${corta(m.como || m.titulo || 'mi meta', 70)}`;
  if (k === 0) return ini;
  return medios[(k - 1) % medios.length].replace('{p}', Math.round(((k + 1) / n) * 100));
}
const corta = (t, n) => { t = String(t).trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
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


/* ================= Instalar la app (un toque en Android, guía visual en iPhone) ================= */
let promptInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  promptInstalar = e;
  if (S.user && ['apps', 'cuenta', 'inicio'].includes(S.ruta)) render();
});
window.addEventListener('appinstalled', () => {
  promptInstalar = null;
  try { localStorage.setItem('mp_instalada', '1'); } catch (e) { /* nada */ }
  toast('¡Listo! MI PLAN ya está en tu pantalla de inicio');
  if (S.user) render();
});
const esAndroid = () => /android/i.test(navigator.userAgent);
const esCelular = () => esAndroid() || esIOS();
// Navegadores internos de WhatsApp, Instagram, Facebook o TikTok: desde ahí no se puede instalar
const navegadorInterno = () => /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|WhatsApp|; wv\)/i.test(navigator.userAgent);
const yaInstalada = () => { try { return instalada() || localStorage.getItem('mp_instalada') === '1'; } catch (e) { return instalada(); } };
const ocultoHasta = () => { try { return Number(localStorage.getItem('mp_instalar_luego') || 0); } catch (e) { return 0; } };

function tarjetaInstalar(compacta = false) {
  if (instalada() || (!esCelular() && !promptInstalar)) return '';
  if (compacta && Date.now() < ocultoHasta()) return '';
  return `<section class="tarjeta instalar">
    <img src="${metiImg('salta')}" alt="" width="70">
    <div><strong>Lleva MI PLAN en tu celular</strong>
      <p class="suave">Como una app: un toque y entras directo. Gratis, sin Play Store.</p>
      <div class="acciones" style="margin-top:6px"><button class="btn chico" data-act="instalar">${ic('descargar')} Instalar</button>
      ${compacta ? '<button class="btn-link" data-act="instalarLuego">Ahora no</button>' : ''}</div></div>
  </section>`;
}

/* Tarjeta para activar los recordatorios de Lumi desde el inicio */
function tarjetaRecordatorios() {
  try {
    if (localStorage.getItem('mp_notis')) return '';
    if (Date.now() < Number(localStorage.getItem('mp_notis_luego') || 0)) return '';
  } catch (e) { return ''; }
  if (esIOS() && !instalada()) return '';
  return `<section class="tarjeta instalar recordar">
    <img src="${metiImg('guino')}" alt="" width="70">
    <div><strong>¿Te aviso cada día?</strong>
      <p class="suave">Elige tu hora y Lumi te recuerda marcar tu avance, con tus propias metas.</p>
      <div class="acciones" style="margin-top:6px"><button class="btn chico" data-act="irNotis">${ic('campana')} Activar recordatorios</button>
      <button class="btn-link" data-act="notisLuego">Ahora no</button></div></div>
  </section>`;
}

function guiaInstalar() {
  const pasos = (lista) => `<ol class="pasos-inst">${lista.map(([icono, txt]) => `<li><span class="paso-ico">${icono}</span><span>${txt}</span></li>`).join('')}</ol>`;
  const icCompartir = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
  const icMas = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const icPuntos = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
  let titulo, cuerpo, flecha = '';
  if (navegadorInterno()) {
    titulo = 'Primero, ábrela en tu navegador';
    cuerpo = `<p class="meti-voz">Estás viendo MI PLAN dentro de WhatsApp, Instagram o TikTok, y desde ahí no se puede instalar. ¡Es facilito!</p>
      ${pasos(esIOS()
        ? [[icPuntos, 'Toca los tres puntitos <b>···</b> o el ícono de brújula, arriba o abajo de la pantalla.'], [icCompartir, 'Elige <b>“Abrir en Safari”</b>.'], [icMas, 'Ya en Safari, vuelve a tocar <b>Instalar</b>.']]
        : [[icPuntos, 'Toca los tres puntitos <b>⋮</b> arriba a la derecha.'], [icCompartir, 'Elige <b>“Abrir en Chrome”</b> o “Abrir en el navegador”.'], [icMas, 'Ya en Chrome, vuelve a tocar <b>Instalar</b>.']])}
      <button class="btn bloque claro" data-copiar>Copiar el enlace para pegarlo en el navegador</button>`;
  } else if (esIOS()) {
    const enSafari = /Safari/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|GSA/i.test(navigator.userAgent);
    titulo = 'Instala MI PLAN en tu iPhone';
    cuerpo = `<p class="meti-voz">Son 3 toques y quedo en tu pantalla de inicio, junto a tus otras apps.</p>
      ${pasos([[icCompartir, `Toca el botón <b>Compartir</b> ${enSafari ? '(abajo, en el centro de la pantalla)' : '(arriba, junto a la barra de direcciones)'}.`], [icMas, 'Desliza hacia abajo y toca <b>“Agregar a inicio”</b>.'], ['<b>OK</b>', 'Toca <b>“Agregar”</b> arriba a la derecha. ¡Listo!']])}`;
    if (enSafari) flecha = '<div class="flecha-inst" aria-hidden="true"><span>Aquí abajo</span>↓</div>';
  } else if (esAndroid()) {
    titulo = 'Instala MI PLAN en tu celular';
    cuerpo = `<p class="meti-voz">Son 2 toques y quedo en tu pantalla de inicio, junto a tus otras apps.</p>
      ${pasos([[icPuntos, 'Toca los tres puntitos <b>⋮</b> arriba a la derecha de Chrome.'], [icMas, 'Toca <b>“Instalar app”</b> o <b>“Agregar a la pantalla principal”</b> y confirma.']])}
      <p class="suave">¿No aparece? Abre este enlace en Google Chrome.</p>
      <button class="btn bloque claro" data-copiar>Copiar el enlace</button>`;
  } else {
    titulo = 'Instala MI PLAN en tu computadora';
    cuerpo = `<p class="meti-voz">Busca el ícono de instalar en la barra de direcciones de Chrome o Edge (una pantallita con una flecha) y haz clic en “Instalar”.</p>`;
  }
  const o = metiPopup({ img: 'pulgar', titulo, texto: '', extra: cuerpo + flecha, boton: 'Entendido' });
  o.querySelector('.popup > p.meti-voz:empty')?.remove();
  o.querySelector('[data-copiar]')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(URL_APP); toast('Enlace copiado'); } catch (e) { prompt('Copia este enlace:', URL_APP); }
  });
}

/* Panel MI PLAN: aviso de cuentas nuevas para las administradoras */
async function contarSinApp() {
  if (!S.perfil?.es_admin) return null;
  const [{ data: perfiles }, { data: acc }] = await Promise.all([
    sb.from('profiles').select('id,es_admin,estado').limit(2000),
    sb.from('accesos').select('user_id'),
  ]);
  const con = new Set((acc || []).map((a) => a.user_id));
  return (perfiles || []).filter((p) => !p.es_admin && p.estado !== 'suspendida' && !con.has(p.id)).length;
}

/* ================= Router ================= */
const VISTAS = {};
const RUTAS_METAS = new Set(['inicio', 'metas', 'meta', 'semana', 'vision', 'guia', 'mas', 'cierre', 'rueda', 'habitos', 'revisiones', 'revision', 'imprimir', 'bienvenida']);
let cargandoMetas = null;
const pantallaCargando = (t = 'Preparando tu espacio…') => `<div class="cargando"><img src="${metiImg('pulgar')}" alt="" width="90" class="latido"><p>${t}</p></div>`;
function render() {
  let [ruta, arg] = (location.hash.slice(1) || 'apps').split('/');
  if (ruta === 'ajustes') ruta = 'cuenta';
  if (!VISTAS[ruta]) ruta = 'apps';
  S.ruta = ruta;
  const enMetas = RUTAS_METAS.has(ruta);
  document.body.classList.toggle('en-metas', enMetas);
  if (enMetas) {
    if (!tieneAcceso('metas2027')) { location.replace('#producto/metas2027'); return; }
    if (!S.d) {
      $nav.hidden = true;
      $app.innerHTML = pantallaCargando('Abriendo tus metas…');
      (cargandoMetas ||= cargarDatos().finally(() => { cargandoMetas = null; })).then(render);
      return;
    }
    if (!S.d.perfil.listo && ruta !== 'bienvenida') { location.replace('#bienvenida'); return; }
  }
  const vista = VISTAS[ruta];
  if (enMetas || ruta === 'apps') render._previa = location.hash || '#apps';
  const scroll = render._ruta === location.hash ? window.scrollY : 0;
  $app.innerHTML = vista(arg);
  render._ruta = location.hash;
  window.scrollTo(0, scroll);
  const tab = { meta: 'metas', rueda: 'mas', cierre: 'mas', habitos: 'mas', revisiones: 'mas', revision: 'mas', imprimir: 'mas', guia: 'vision' }[ruta] || ruta;
  $nav.querySelectorAll('a').forEach((a) => a.classList.toggle('activo', a.dataset.tab === tab));
  $nav.hidden = !enMetas || ruta === 'bienvenida';
  if (VISTAS[ruta]?.despues) VISTAS[ruta].despues(arg);
}
window.addEventListener('hashchange', () => { if (S.user && !enRecuperacion) render(); });

/* ================= Vista: Mis apps (inicio de MI PLAN) ================= */
VISTAS.apps = () => {
  const nom = nombrePila();
  const tarjeta = (p) => {
    const tiene = tieneAcceso(p.id);
    if (tiene && p.disponible) return `<a class="tarjeta tarjeta-link app-card" href="${p.ruta}">${icono(p.icono, p.color)}<div><strong>${esc(p.nombre)}</strong><span class="suave">${esc(p.resumen)}</span></div><span class="chip">Abrir</span></a>`;
    if (p.disponible) return `<a class="tarjeta tarjeta-link app-card" href="#producto/${p.id}">${icono(p.icono, p.color)}<div><strong>${esc(p.nombre)}</strong><span class="suave">${esc(p.resumen)}</span></div><span class="chip rosa">Ver</span></a>`;
    return `<div class="tarjeta app-card proximamente">${icono(p.icono, p.color)}<div><strong>${esc(p.nombre)}</strong><span class="suave">${esc(p.resumen)}</span>
      <button class="btn-link" data-act="avisame" data-arg="${p.id}">Avísame cuando salga</button></div><span class="chip rosa">Pronto</span></div>`;
  };
  const mias = CONFIG.productos.filter((p) => p.disponible && tieneAcceso(p.id));
  const otras = CONFIG.productos.filter((p) => !(p.disponible && tieneAcceso(p.id)));
  return `
    <p class="mano">Hola${nom ? ', ' + esc(nom) : ''}</p>
    <h1>Tu espacio MI PLAN</h1>
    ${metiCard(metiDiario(), tieneAcceso('metas2027') ? '<a class="btn chico" href="#semana" style="margin-top:8px">Registrar mi avance</a>' : '')}
    ${S.perfil?.es_admin ? `<a class="tarjeta tarjeta-link fila admin-acceso" href="#admin">${icono('corona', 'ciruela')}<div style="flex:1"><strong>Panel MI PLAN</strong><br><span class="suave">Activar apps y ayudar a las clientas</span></div><span class="chip rosa" id="badgeAdmin" hidden></span></a>` : ''}
    ${tarjetaInstalar(true)}
    ${tieneAcceso('metas2027') ? tarjetaRecordatorios() : ''}
    ${mias.length ? `<h2 class="subrayado">Mis apps</h2>${mias.map(tarjeta).join('')}` : ''}
    <h2 class="subrayado">${mias.length ? 'Más apps de MI PLAN' : 'Apps de MI PLAN'}</h2>
    ${otras.map(tarjeta).join('')}
    ${comunidad('Únete a la comunidad MI PLAN')}`;
};

VISTAS.apps.despues = async () => {
  if (!S.perfil?.es_admin) return;
  const n = await contarSinApp();
  const b = document.getElementById('badgeAdmin');
  if (b && n) { b.textContent = `${n} sin app`; b.hidden = false; }
};

/* ================= Vista: detalle de una app (para comprarla) ================= */
VISTAS.producto = (id) => {
  const p = producto(id);
  if (!p) return VISTAS.apps();
  if (tieneAcceso(p.id) && p.disponible) { setTimeout(() => location.replace(p.ruta), 0); return pantallaCargando(); }
  return `
    <a href="#apps" class="btn-link">← Mis apps</a>
    <section class="heroe producto-heroe">
      <img src="${metiImg('emocionada')}" alt="Lumi" class="producto-meti">
      <span class="etiqueta">App de MI PLAN</span>
      <h1>${esc(p.nombre)}</h1>
      <p>${esc(p.resumen)}</p>
    </section>
    ${p.incluye ? `<div class="tarjeta"><h3>Lo que incluye</h3>${p.incluye.map((x) => `<p class="fila" style="align-items:flex-start">${icono('check', 'menta', true)}<span>${esc(x)}</span></p>`).join('')}</div>` : ''}
    ${p.disponible
      ? `<button class="btn bloque" data-act="quiero" data-arg="${p.id}">${ic('chat')} La quiero</button>
         <p class="suave centro" style="margin-top:10px">Te escribimos por WhatsApp para completar tu compra. Apenas la confirmes, activamos la app en esta misma cuenta.</p>`
      : `<button class="btn bloque claro" data-act="avisame" data-arg="${p.id}">Avísame cuando salga</button>`}`;
};

/* ================= Vista: Mi cuenta ================= */
VISTAS.cuenta = () => {
  const temaActual = (() => { try { return localStorage.getItem('mp_tema') || 'miplan'; } catch (e) { return 'miplan'; } })();
  return `
  <a href="${render._previa || '#apps'}" class="btn-link">← Volver</a>
  <h1>Mi cuenta</h1>
  <div class="tarjeta">
    <p><strong>Correo:</strong> ${esc(S.user.email)}</p>
    <label>Mi nombre</label><input type="text" id="nombreCuenta" value="${esc(S.perfil?.nombre || '')}" maxlength="40" autocomplete="given-name">
  </div>
  <div class="tarjeta">
    <h3>Colores de mi app</h3>
    <p class="suave">Elige los colores que más te gusten. El logo de MI PLAN se mantiene.</p>
    <div class="temas">${Object.entries(CONFIG.temas).map(([id, t]) => `<button class="tema ${id === temaActual ? 'on' : ''}" data-act="tema" data-arg="${id}" aria-pressed="${id === temaActual}">
      <span class="muestra"><i style="background:${t.Rosa}"></i><i style="background:${t.Menta}"></i><i style="background:${t.frambuesa}"></i></span>${esc(t.nombre)}</button>`).join('')}</div>
  </div>
  <div class="tarjeta" id="notis">
    <div class="fila"><img src="${metiImg('pulgar')}" alt="" width="56"><h3 style="margin:0">Recordatorios de Lumi</h3></div>
    <div id="notisBox"><p class="suave">Revisando…</p></div>
  </div>
  <form class="tarjeta" id="formCambioClave">
    <h3>Cambiar contraseña</h3>
    ${campoClave('pass', 'new-password', 'Nueva contraseña', 'Mínimo 8 caracteres')}
    <p class="error" id="errCambio"></p>
    <button class="btn chico oscuro">Guardar contraseña</button>
  </form>
  ${instalada() ? '<div class="tarjeta verde fila">' + icono('check', 'ciruela', true) + '<span>MI PLAN ya está instalada en este celular.</span></div>' : tarjetaInstalar(false) || `<div class="tarjeta"><h3>Instalar en mi celular</h3><p class="suave">Abre este enlace en tu celular y toca “Instalar”.</p><button class="btn chico" data-act="instalar">Ver cómo</button></div>`}
  ${S.perfil?.es_admin ? `<a class="tarjeta tarjeta-link fila" href="#admin">${icono('corona', 'ciruela')}<div><strong>Panel MI PLAN</strong><br><span class="suave">Dar acceso a las apps y ayudar a las clientas</span></div></a>` : ''}
  <button class="btn borde bloque" data-act="salir">${ic('salir')} Cerrar sesión</button>`;
};
VISTAS.cuenta.despues = () => {
  pintarNotis().then(() => {
    let ir = false;
    try { ir = sessionStorage.getItem('mp_ir_notis'); sessionStorage.removeItem('mp_ir_notis'); } catch (e) { /* nada */ }
    const card = document.getElementById('notis');
    if (!ir || !card) return;
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    card.classList.add('resalta');
    setTimeout(() => card.classList.remove('resalta'), 2600);
  });
  const nom = document.getElementById('nombreCuenta');
  let t;
  nom.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const { error } = await sb.rpc('guardar_preferencias', { nuevo_nombre: nom.value, nuevo_tema: null });
      if (!error) { S.perfil.nombre = nom.value.trim(); if (S.d) { S.d.perfil.nombre = nom.value.trim(); cambio(); } $guardado.textContent = 'Guardado'; }
    }, 800);
  });
  document.getElementById('formCambioClave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = String(new FormData(e.target).get('pass') || '');
    const err = document.getElementById('errCambio');
    if (pass.length < 8) { err.textContent = 'Mínimo 8 caracteres.'; return; }
    const { error } = await sb.auth.updateUser({ password: pass });
    if (error) { err.textContent = error.message.includes('different') ? 'Usa una contraseña distinta a la anterior.' : error.message; return; }
    err.textContent = ''; e.target.reset(); toast('Contraseña actualizada');
  });
};

/* ================= Vista: Panel MI PLAN (administradoras) ================= */
const FILTROS_ADMIN = { todas: 'Todas', sinapp: 'Sin app', metas2027: 'Con Metas', suspendidas: 'Suspendidas' };
VISTAS.admin = () => `<a href="#cuenta" class="btn-link">← Mi cuenta</a><h1>Panel MI PLAN</h1>
  <div class="tabs tabs-scroll">${Object.entries(FILTROS_ADMIN).map(([k, t]) => `<button data-act="filtroAdmin" data-arg="${k}" class="${(S.filtro || 'todas') === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <input type="text" id="buscarAdmin" placeholder="Buscar por correo, nombre o WhatsApp" style="margin:8px 0">
  <div class="tarjeta tabla-admin" id="listaAdmin"><p class="suave">Cargando…</p></div>`;
VISTAS.admin.despues = async () => {
  if (!S.perfil?.es_admin) { location.hash = '#apps'; return; }
  const filtro = S.filtro || 'todas';
  const [{ data, error }, { data: acc }] = await Promise.all([
    sb.from('profiles').select('id,email,nombre,whatsapp,estado,es_admin,creado_en').order('creado_en', { ascending: false }).limit(1000),
    sb.from('accesos').select('user_id,producto_id'),
  ]);
  const cont = document.getElementById('listaAdmin');
  if (!cont) return;
  if (error) { cont.innerHTML = `<p class="error">No se pudo cargar: ${esc(error.message)}</p>`; return; }
  const accesos = {};
  (acc || []).forEach((a) => { (accesos[a.user_id] ||= new Set()).add(a.producto_id); });
  S.adminDatos = Object.fromEntries((data || []).map((c) => [c.id, c]));
  const disponibles = CONFIG.productos.filter((p) => p.disponible);
  const pasa = (c) => {
    const a = accesos[c.id] || new Set();
    if (filtro === 'suspendidas') return c.estado === 'suspendida';
    if (filtro === 'sinapp') return !a.size && !c.es_admin && c.estado !== 'suspendida';
    if (filtro === 'todas') return true;
    return a.has(filtro);
  };
  const pintar = (q = '') => {
    const lista = (data || []).filter(pasa).filter((c) => !q || `${c.email} ${c.nombre || ''} ${c.whatsapp || ''}`.toLowerCase().includes(q.toLowerCase()));
    cont.innerHTML = lista.length ? `<p class="suave">${lista.length} cuenta(s)</p>` + lista.map((c) => {
      const a = accesos[c.id] || new Set();
      return `<div class="cli">
        <div class="fila entre"><strong>${esc(c.nombre || 'Sin nombre')}</strong>${c.es_admin ? '<span class="chip estado-activa">Admin</span>' : c.estado === 'suspendida' ? '<span class="chip estado-suspendida">Suspendida</span>' : ''}</div>
        <div class="suave">${esc(c.email)}<br>Registro: ${new Date(c.creado_en).toLocaleDateString('es')}${c.whatsapp ? ` · <a href="${esc(linkWA(`¡Hola ${c.nombre || ''}! Te escribimos de MI PLAN`, String(c.whatsapp).replace(/\D/g, '')))}" target="_blank" rel="noopener">WhatsApp ${esc(c.whatsapp)}</a>` : ''}</div>
        <div class="fila" style="flex-wrap:wrap;margin-top:6px">${disponibles.map((p) => a.has(p.id) ? `<span class="chip">${esc(p.nombre)}</span>` : '').join('')}</div>
        <div class="acciones" style="margin-top:8px">
          ${disponibles.map((p) => a.has(p.id)
            ? `<button class="btn chico borde" data-act="acceso" data-arg="${c.id}:${p.id}:0">Quitar ${esc(p.nombre.split(' ')[0])}</button>`
            : `<button class="btn chico" data-act="acceso" data-arg="${c.id}:${p.id}:1">${ic('check')} Activar ${esc(p.nombre.split(' ')[0])}</button>`).join('')}
          <button class="btn chico claro" data-act="claveTemporal" data-arg="${c.id}">Clave temporal</button>
          ${c.es_admin ? '' : c.estado === 'suspendida' ? `<button class="btn chico claro" data-act="estado" data-arg="${c.id}:activa">Reactivar</button>` : `<button class="btn-link" data-act="estado" data-arg="${c.id}:suspendida">Suspender</button>`}
        </div></div>`;
    }).join('') : '<p class="suave">No hay cuentas en este filtro.</p>';
  };
  pintar();
  document.getElementById('buscarAdmin').addEventListener('input', (e) => pintar(e.target.value));
};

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
      <p class="mano" style="color:var(--ciruela)">Hola, ${esc(p.nombre || 'qué bueno verte')}</p>
      <h1>Tu ${ANIO}<br>empieza hoy</h1>
      <p>${esc(frase)}</p>
      ${p.palabra ? `<div class="palabra-anio ${p.palabra.length > 11 ? 'larga' : ''}"><span class="pa-etq">${ESTRELLA}Mi palabra ${ANIO}${ESTRELLA}</span><span class="pa-txt">${esc(p.palabra)}</span></div>` : ''}
      <svg class="onda" viewBox="0 0 400 34" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 C 60 4, 120 34, 200 18 S 330 2, 400 20 L400 34 L0 34 Z" fill="currentColor"/></svg>
    </section>

    ${metiCard(metiDiario())}
    ${tarjetaCierreMes()}
    ${tarjetaRecordatorios()}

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
  const anillos = [2, 4, 6, 8, 10].map((v) => `<polygon points="${areas.map((_, i) => pt(i, v).join(',')).join(' ')}" fill="none" stroke="var(--linea)"/>`).join('');
  const ejes = areas.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, 10)[0]}" y2="${pt(i, 10)[1]}" stroke="var(--linea)"/>`).join('');
  const poli = (vals, color, op) => `<polygon points="${areas.map((a, i) => pt(i, vals[a] || 0).join(',')).join(' ')}" fill="${color}" fill-opacity="${op}" stroke="${color}" stroke-width="2"/>`;
  const etiquetas = areas.map((a, i) => { const [x, y] = pt(i, 12.2); return `<text x="${x}" y="${y}" font-size="11" text-anchor="middle" dominant-baseline="middle" fill="${col('ciruela')}" font-family="Archivo, sans-serif" font-weight="600">${esc(a.split(' ')[0])}</text>`; }).join('');
  return `<svg class="rueda-svg" viewBox="0 0 360 360" role="img" aria-label="Rueda de la vida">${anillos}${ejes}${comparar ? poli(comparar, col('Menta'), .45) : ''}${poli(valores, col('Rosa'), .4)}${etiquetas}</svg>`;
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
    <p>Puedes tener hasta ${CONFIG.maxMetas}. Te recomendamos empezar con 3 a 5: cada una se organiza en meses y sus acciones aparecen solas cada semana en tu checklist.</p>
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
        <p class="suave">Escribe un pequeño logro para cada mes y márcalo cuando lo cumplas. Tu avance suma estos meses y los checks de cada semana.</p>
        ${meses.some((ym) => !m.hitos?.[ym]?.texto) ? `<button class="btn chico claro" data-act="sugerirHitos" data-arg="${i}">${ic('estrella')} Sugerirme logros</button>` : ''}
        ${Object.entries(porTrim).map(([t, ms]) => `<div class="trimestre"><h3>${t}</h3>${ms.map((ym) => `
          <div class="mes"><input type="checkbox" data-bind="${b}.hitos.${ym}.hecho" data-rerender="1" ${m.hitos?.[ym]?.hecho ? 'checked' : ''} aria-label="Logrado ${nombreMes(ym)}">
            <div><div class="nombre-mes">${nombreMes(ym)}</div><input type="text" data-bind="${b}.hitos.${ym}.texto" value="${esc(m.hitos?.[ym]?.texto || '')}" maxlength="90" placeholder="Ej: ${esc(ideaMes(m, meses.indexOf(ym), meses.length))}"></div></div>`).join('')}</div>`).join('')}
        ${(() => { const a = detalleAvance(m); return `<div style="margin-top:12px">${barra(a.pct)}</div><p class="suave" style="margin-top:6px">Avance ${Math.round(a.pct)}% · ${a.totalChecks ? `${a.checks} de ${a.totalChecks} checks semanales` : 'sin acciones semanales'}${a.usaMeses ? ` · ${a.mesesHechos} de ${a.meses} meses logrados` : ''}</p>`; })()}`}
    </section>

    <section class="tarjeta">
      <h2>5. Prepárate para los días difíciles</h2>
      ${campo(b + '.obstaculo', '¿Qué podría frenarme?', 'Falta de tiempo, cansancio, gastos imprevistos…')}
      ${campo(b + '.planb', 'Si eso pasa, entonces yo…', 'Tu plan B concreto. Ej: “Si no puedo caminar 30 min, camino 10”.')}
      ${campo(b + '.recompensa', '¿Cómo voy a celebrar cuando lo logre?')}
    </section>

    ${m.completada
      ? `<section class="tarjeta verde logro-hecho"><img src="${metiImg('trofeo')}" alt="" width="84"><div><strong>¡Meta lograda${m.lograda_en ? ' el ' + fechaLarga(m.lograda_en) : ''}!</strong>
          <div class="acciones" style="margin-top:6px"><button class="btn chico oscuro" data-act="verCelebracion" data-arg="${m.id}">Ver mi celebración</button><button class="btn chico" data-act="compartirLogro" data-arg="${m.id}">Compartir</button><button class="btn-link" data-act="desmarcarLograda" data-arg="${m.id}">Desmarcar</button></div></div></section>`
      : `<section class="tarjeta lograr"><p class="suave">¿Ya llegaste? Márcala y Lumi te prepara una celebración.</p><button class="btn bloque" data-act="lograrMeta" data-arg="${m.id}">${ic('estrella')} ¡Logré esta meta!</button></section>`}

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
        : `<p class="suave">Agrega hasta ${CONFIG.maxHabitos} hábitos pequeños que te acerquen a tus metas.</p><a class="btn chico oscuro" href="#habitos">Agregar hábitos</a>`}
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
    ${S.d.habitos.length < CONFIG.maxHabitos ? `<button class="btn chico claro" data-act="nuevoHabito">+ Agregar hábito (${S.d.habitos.length}/${CONFIG.maxHabitos})</button>` : `<p class="suave">Llegaste a ${CONFIG.maxHabitos} hábitos. ¡Con eso tienes de sobra!</p>`}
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
          <option value="collage" ${v.plantilla === 'collage' ? 'selected' : ''}>Collage</option>
        </select></div>
      ${v.plantilla === 'collage' ? tableroCollage(v) : `<div class="tablero ${v.plantilla === 'mosaico' ? 'mosaico' : ''}" style="margin-top:12px" id="tablero">
        ${v.items.map((it, i) => it.tipo === 'img'
          ? `<div class="item"><img data-path="${esc(it.path)}" alt="Imagen de mi vision board" loading="lazy"><button class="quitar" data-act="quitarItem" data-arg="${it.id}" aria-label="Quitar foto">×</button></div>`
          : `<div class="item frase ${['', 'v', 'c'][i % 3]}">${esc(it.texto)}<button class="quitar" data-act="quitarItem" data-arg="${it.id}" aria-label="Quitar frase">×</button></div>`).join('')}
      </div>`}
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
// Collage orgánico: fotos tipo polaroid con cinta, notas de papel y frases escritas a mano
const azarDe = (id, n = 1) => { let h = 2166136261; for (const ch of String(id) + n) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
const giro = (id) => ((azarDe(id) * 7) - 3.5).toFixed(1);
// Textos del título del collage: traen un ejemplo, pero cada clienta los puede cambiar
function textoVB(k) {
  const v = S.d.vision;
  if (v[k] !== undefined && v[k] !== null) return v[k];
  return { titulo: 'Mi vida soñada', subtitulo: 'Vision Board', anio: String(ANIO), frase: S.d.perfil.palabra ? `Mi palabra: ${S.d.perfil.palabra}` : 'Estoy construyendo la vida que quiero.' }[k];
}
function tableroCollage(v) {
  return `<div class="tablero-collage" id="tablero">
    <div class="c-titulo" style="--rot:-1.5deg">
      <input class="c-in c-small" type="text" data-bind="vision.titulo" value="${esc(textoVB('titulo'))}" maxlength="28" aria-label="Texto de arriba" placeholder="Mi vida soñada">
      <input class="c-in c-vb" type="text" data-bind="vision.subtitulo" value="${esc(textoVB('subtitulo'))}" maxlength="22" aria-label="Título" placeholder="Vision Board">
      <input class="c-in c-anio" type="text" data-bind="vision.anio" value="${esc(textoVB('anio'))}" maxlength="10" aria-label="Año" placeholder="${ANIO}">
      <input class="c-in c-frase" type="text" data-bind="vision.frase" value="${esc(textoVB('frase'))}" maxlength="60" aria-label="Frase" placeholder="Estoy construyendo la vida que quiero.">
    </div>
    ${v.items.map((it, i) => it.tipo === 'img'
      ? `<figure class="polaroid" style="--rot:${giro(it.id)}deg"><span class="cinta ${i % 2 ? 'menta' : ''}"></span><img data-path="${esc(it.path)}" alt="Imagen de mi vision board" loading="lazy">
          <figcaption><input type="text" data-bind="vision.items.${i}.texto" value="${esc(it.texto || '')}" maxlength="30" placeholder="Escribe una frase" aria-label="Frase de la foto"></figcaption>
          <button class="quitar" data-act="quitarItem" data-arg="${it.id}" aria-label="Quitar foto">×</button></figure>`
      : `<div class="nota-papel ${['', 'menta', 'rosa'][i % 3]}" style="--rot:${giro(it.id)}deg"><span class="cinta ${i % 2 ? '' : 'menta'}"></span>${esc(it.texto)}<button class="quitar" data-act="quitarItem" data-arg="${it.id}" aria-label="Quitar frase">×</button></div>`).join('')}
  </div>
  <p class="suave centro" style="margin-top:10px">Toca cualquier texto para cambiarlo: el título, el año, tu frase y la frase debajo de cada foto. Así se verá en tu imagen.</p>`;
}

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
  g.fillStyle = col('crema'); g.fillRect(0, 0, W, H);
  const items = S.d.vision.items;
  const top = formato === 'hoja' ? 230 : 330, pie = 110, m = 40, gap = 20;
  g.textAlign = 'center';
  g.fillStyle = col('Rosa'); g.font = '700 110px Caveat'; g.fillText(`Mi ${ANIO}`, W / 2, top - 150);
  if (S.d.perfil.palabra) { g.fillStyle = col('ciruela'); g.font = '800 56px Archivo'; g.fillText(S.d.perfil.palabra.toUpperCase(), W / 2, top - 60); }

  const destello = (x, y, rr, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(x, y - rr); g.quadraticCurveTo(x, y, x + rr, y); g.quadraticCurveTo(x, y, x, y + rr); g.quadraticCurveTo(x, y, x - rr, y); g.quadraticCurveTo(x, y, x, y - rr); g.fill(); };
  destello(W * 0.18, top - 190, 34, col('Menta')); destello(W * 0.84, top - 120, 26, col('Rosa')); destello(W * 0.12, top - 80, 16, col('ciruela'));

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
      } catch (e) { g.fillStyle = col('rosaclaro'); g.fillRect(r.x, r.y, r.w, r.h); }
    } else {
      const oscuro = r.idx % 3 === 2;
      g.fillStyle = [col('rosaclaro'), col('Menta'), col('ciruela')][r.idx % 3]; g.fillRect(r.x, r.y, r.w, r.h);
      g.fillStyle = oscuro ? '#FFFFFF' : col('ciruela');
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

/* Exportar vision board estilo collage orgánico (polaroids, cinta, notas de papel) */
async function exportarCollage(formato) {
  toast('Armando tu collage…');
  await Promise.all(['700 80px Caveat', '800 60px Archivo', '600 26px Archivo', 'italic 400 26px Archivo'].map((f) => document.fonts.load(f).catch(() => {})));
  const W = formato === 'hoja' ? 1240 : 1080;
  const H = formato === 'hoja' ? 1754 : 1920;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const C = { crema: col('crema'), ciruela: col('ciruela'), Rosa: col('Rosa'), Menta: col('Menta'), rosaclaro: col('rosaclaro'), frambuesa: col('frambuesa') };
  const papel = '#F6EEE6';
  const alfa = (hex, a) => { const n = parseInt(hex.replace('#', ''), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

  // Fondo con textura de papel
  g.fillStyle = C.crema; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(84,38,56,${0.012 + azarDe('p', k) * 0.02})`; g.fillRect(azarDe('x', k) * W, azarDe('y', k) * H, 2, 2); }

  // Encabezado
  g.textAlign = 'center'; g.fillStyle = C.ciruela;
  g.font = '600 24px Archivo'; espaciado(g, 'VISUALIZA · PLANEA · ACTÚA', W / 2, 62, 6);
  g.font = '700 46px Caveat'; g.fillText('hazlo realidad', W / 2, 112);

  // Tarjeta central de título (papel rasgado, ligeramente girado)
  const tw = Math.min(620, W * 0.6), th = 300, tx = (W - tw) / 2, ty = 150;
  g.save(); g.translate(W / 2, ty + th / 2); g.rotate(-0.015);
  g.shadowColor = 'rgba(84,38,56,.18)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
  g.fillStyle = papel; papelRasgado(g, -tw / 2, -th / 2, tw, th, 'titulo'); g.fill();
  g.shadowColor = 'transparent';
  const tTit = textoVB('titulo').toUpperCase(), tSub = textoVB('subtitulo'), tAnio = textoVB('anio'), tFrase = textoVB('frase');
  g.fillStyle = C.ciruela; g.font = '600 22px Archivo'; if (tTit) espaciado(g, tTit, 0, -th / 2 + 58, 5);
  let tamSub = 108; g.font = `700 ${tamSub}px Caveat`;
  while (tSub && g.measureText(tSub).width > tw - 60 && tamSub > 50) { tamSub -= 4; g.font = `700 ${tamSub}px Caveat`; }
  if (tSub) g.fillText(tSub, 0, -th / 2 + 160);
  if (tAnio) {
    g.font = '800 30px Archivo';
    const aw = Math.max(140, g.measureText(tAnio).width + 50);
    g.fillStyle = C.rosaclaro; redondeado(g, -aw / 2, -th / 2 + 186, aw, 46, 23); g.fill();
    g.fillStyle = C.ciruela; g.fillText(tAnio, 0, -th / 2 + 219);
  }
  g.font = 'italic 400 24px Archivo';
  if (tFrase) envolver(g, tFrase, tw - 60).slice(0, 2).forEach((l, n, arr) => g.fillText(l, 0, -th / 2 + (arr.length > 1 ? 262 : 272) + n * 28));
  g.restore();
  cinta(g, W / 2 - 40, ty - 8, 120, 30, -0.05, alfa(C.Rosa, 0.55));

  // Medir piezas
  const items = S.d.vision.items;
  const cols = S.d.vision.items.length <= 4 ? 2 : 3, pad = 46, gap = 30;
  const colW = (W - pad * 2 - gap * (cols - 1)) / cols;
  const paths = items.filter((x) => x.tipo === 'img').map((x) => x.path);
  const urls = paths.length ? await urlsFirmadas(paths) : [];
  const bitmaps = {};
  await Promise.all(paths.map(async (pth, i) => { try { bitmaps[pth] = await cargarBitmap(urls[i]); } catch (e) { /* sin foto */ } }));
  g.font = '700 40px Caveat';
  const piezas = items.map((it) => {
    if (it.tipo === 'img') {
      const bmp = bitmaps[it.path];
      const fw = colW - 24;
      const fh = bmp ? Math.max(fw * 0.72, Math.min(fw * 1.3, fw * (bmp.height / bmp.width))) : fw;
      return { it, bmp, fw, fh, h: fh + 24 + 18 + (it.texto ? 46 : 0) };
    }
    const lineas = envolver(g, it.texto, colW - 60);
    return { it, lineas, h: 70 + lineas.length * 44 };
  });

  // Distribución tipo masonry (cada pieza va a la columna más baja)
  const inicioY = ty + th + 60, pie = 150, disponible = H - inicioY - pie;
  const alturas = Array(cols).fill(0);
  const pos = piezas.map((pz) => {
    const k = alturas.indexOf(Math.min(...alturas));
    const p0 = { pz, x: pad + k * (colW + gap), y: alturas[k] };
    alturas[k] += pz.h + gap;
    return p0;
  });
  const alto = Math.max(...alturas, 1);
  const escala = Math.min(1, disponible / alto);

  g.save();
  g.translate((W - W * escala) / 2, inicioY + Math.max(0, (disponible - alto) / 2 - 20));
  g.scale(escala, escala);
  pos.forEach(({ pz, x, y }, i) => {
    const rotar = (azarDe(pz.it.id) * 6 - 3) * Math.PI / 180;
    const ancho = colW, cx = x + ancho / 2, cy = y + pz.h / 2;
    g.save(); g.translate(cx, cy); g.rotate(rotar);
    g.shadowColor = 'rgba(84,38,56,.2)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
    if (pz.it.tipo === 'img') {
      const alturaFoto = pz.fh + 24 + 18;
      g.fillStyle = '#FFFFFF'; g.fillRect(-ancho / 2, -pz.h / 2, ancho, alturaFoto);
      g.shadowColor = 'transparent';
      const fx = -ancho / 2 + 12, fy = -pz.h / 2 + 12;
      if (pz.bmp) {
        g.save(); g.beginPath(); g.rect(fx, fy, pz.fw, pz.fh); g.clip();
        const s = Math.max(pz.fw / pz.bmp.width, pz.fh / pz.bmp.height);
        g.drawImage(pz.bmp, fx + (pz.fw - pz.bmp.width * s) / 2, fy + (pz.fh - pz.bmp.height * s) / 2, pz.bmp.width * s, pz.bmp.height * s);
        g.restore();
      } else { g.fillStyle = C.rosaclaro; g.fillRect(fx, fy, pz.fw, pz.fh); }
      if (pz.it.texto) {
        g.font = '700 34px Caveat';
        const txt = corto(pz.it.texto, 30), tw = g.measureText(txt).width;
        const ly = -pz.h / 2 + alturaFoto - 14, lw = Math.min(ancho - 16, tw + 64);
        g.save(); g.rotate(-rotar * 0.6);
        g.shadowColor = 'rgba(84,38,56,.15)'; g.shadowBlur = 8;
        g.fillStyle = papel; papelRasgado(g, -lw / 2, ly, lw, 58, pz.it.id); g.fill();
        g.shadowColor = 'transparent';
        g.fillStyle = C.ciruela; g.font = '700 34px Caveat'; g.textAlign = 'center';
        g.fillText(txt, -10, ly + 39);
        corazon(g, Math.min(-10 + tw / 2 + 18, lw / 2 - 12), ly + 28, 8, C.frambuesa);
        g.restore();
      }
      cinta(g, -45, -pz.h / 2 - 12, 90, 26, (azarDe(pz.it.id, 2) - 0.5) * 0.3, alfa(i % 2 ? C.Menta : C.Rosa, 0.6), true);
    } else {
      const fondos = [C.rosaclaro, alfa(C.Menta, 0.55), papel];
      g.fillStyle = fondos[i % 3]; papelRasgado(g, -ancho / 2, -pz.h / 2, ancho, pz.h, pz.it.id); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = C.ciruela; g.font = '700 40px Caveat'; g.textAlign = 'center';
      pz.lineas.forEach((l, n) => g.fillText(l, 0, -pz.h / 2 + 52 + n * 44));
      corazon(g, 0, pz.h / 2 - 16, 7, C.frambuesa);
      cinta(g, -40, -pz.h / 2 - 12, 80, 24, (azarDe(pz.it.id, 3) - 0.5) * 0.4, alfa(i % 2 ? C.Rosa : C.Menta, 0.6), true);
    }
    g.restore();
  });
  g.restore();

  // Destellos y estrellas en los márgenes
  [[60, 300, 20, C.Menta], [W - 70, 250, 26, C.Rosa], [W - 24, 980, 14, C.ciruela], [24, 1200, 14, C.Rosa], [W - 26, H - 330, 16, C.Menta]].forEach(([x, y, r, cl]) => destelloCanvas(g, x, Math.min(y, H - 200), r, cl));
  estrellaContorno(g, 26, 470, 12, C.ciruela); estrellaContorno(g, W - 24, 1500, 11, C.ciruela);

  // Pie
  g.textAlign = 'center'; g.fillStyle = C.ciruela; g.font = '600 22px Archivo';
  espaciado(g, 'ENFOCA  |  CREE  |  PLANEA  |  ACTÚA  |  LOGRA', W / 2, H - 92, 3);
  try { const logo = await cargarBitmap('logo.png'); const lh = 52, lw = logo.width * (lh / logo.height); g.drawImage(logo, (W - lw) / 2, H - 70, lw, lh); } catch (e) { /* sin logo */ }

  await compartirImagen(c, `vision-board-${ANIO}${formato === 'hoja' ? '-imprimir' : ''}.png`, `Mi vision board ${ANIO}`);
}
function espaciado(g, texto, x, y, sep) {
  const anchos = [...texto].map((ch) => g.measureText(ch).width);
  const total = anchos.reduce((a, b) => a + b, 0) + sep * (texto.length - 1);
  const al = g.textAlign; g.textAlign = 'left';
  let cx = x - total / 2;
  [...texto].forEach((ch, i) => { g.fillText(ch, cx, y); cx += anchos[i] + sep; });
  g.textAlign = al;
}
function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function papelRasgado(g, x, y, w, h, semilla) {
  g.beginPath();
  const paso = 14, d = (k, n) => (azarDe(semilla, k * 10 + n) - 0.5) * 5;
  g.moveTo(x, y);
  for (let k = 0; k <= w; k += paso) g.lineTo(x + k, y + d(k, 1));
  for (let k = 0; k <= h; k += paso) g.lineTo(x + w + d(k, 2), y + k);
  for (let k = w; k >= 0; k -= paso) g.lineTo(x + k, y + h + d(k, 3));
  for (let k = h; k >= 0; k -= paso) g.lineTo(x + d(k, 4), y + k);
  g.closePath();
}
function cinta(g, x, y, w, h, rot, color, relativo = false) {
  g.save();
  if (!relativo) { g.translate(x + w / 2, y + h / 2); x = -w / 2; y = -h / 2; } else { g.translate(x + w / 2, y + h / 2); x = -w / 2; y = -h / 2; }
  g.rotate(rot); g.fillStyle = color; g.shadowColor = 'transparent';
  g.beginPath(); g.moveTo(x, y + 2);
  for (let k = 0; k <= 6; k++) g.lineTo(x + (w * k) / 6, y + (k % 2 ? 0 : 3));
  g.lineTo(x + w, y + h); g.lineTo(x, y + h - 2); g.closePath(); g.fill();
  g.restore();
}
function corazon(g, x, y, r, color) {
  g.save(); g.fillStyle = color; g.beginPath();
  g.moveTo(x, y + r * 0.9);
  g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.4);
  g.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  g.fill(); g.restore();
}
function estrellaContorno(g, x, y, r, color) {
  g.save(); g.strokeStyle = color; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath();
  for (let k = 0; k < 10; k++) { const a = (Math.PI / 5) * k - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.stroke(); g.restore();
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

/* ================= Vista: Imprimir (hojas bonitas para papel o PDF) ================= */
const OPC_IMPRIMIR = { portada: true, metas: true, tracker: true, cierre: true, mesTracker: null };
function mesTrackerDefecto() {
  const h = new Date();
  const ym = `${h.getFullYear()}-${pad(h.getMonth() + 1)}`;
  return ym < `${ANIO}-01` ? `${ANIO}-01` : ym;
}
const lineas = (n, clase = '') => `<div class="h-lineas ${clase}">${'<i></i>'.repeat(n)}</div>`;
const cajaH = (etq, texto, n = 3, extra = '') => `<div class="h-caja ${extra}"><span class="h-etq">${etq}</span>${texto ? `<p class="h-texto">${esc(texto)}</p>` : lineas(n)}</div>`;
const pieH = (titulo, num) => `<footer class="h-pie"><img src="logo.png" alt="" class="h-pie-logo"><span>${esc(titulo)}</span><span>${num}</span></footer>`;
const cabeceraH = (etq) => `<header class="h-cab"><span class="h-chip">${etq}</span><svg class="h-onda" viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7 C 50 1, 90 12, 150 6 S 250 1, 298 7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></header>`;
const destelloSVG = (cls) => `<svg class="h-destello ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5 14.3 9.7 22.5 12l-8.2 2.3L12 22.5l-2.3-8.2L1.5 12l8.2-2.3z"/></svg>`;

function hojaPortada(d) {
  const metas = d.metas.filter((m) => m.titulo);
  const ultima = d.rueda[d.rueda.length - 1];
  return `<section class="hoja h-portada">
    ${destelloSVG('d1')}${destelloSVG('d2')}${destelloSVG('d3')}
    <img src="logo.png" alt="Mi Plan" class="h-logo-grande">
    <p class="h-mano">mi año, mi plan</p>
    <h1 class="h-titulo-gigante">Mi ${ANIO}</h1>
    <p class="h-de">de <span>${esc(d.perfil.nombre || '__________________')}</span></p>
    ${d.perfil.palabra ? `<div class="palabra-anio h-palabra"><span class="pa-etq">${ESTRELLA}Mi palabra ${ANIO}${ESTRELLA}</span><span class="pa-txt">${esc(d.perfil.palabra)}</span></div>` : ''}
    <div class="h-portada-cuerpo">
      <div class="h-caja h-indice"><span class="h-etq">Mis metas</span>
        ${Array.from({ length: Math.max(metas.length, 6) }, (_, i) => metas[i] || {}).map((m, i) => `<p class="h-check"><span class="h-casilla"></span><b>${i + 1}</b> ${m.titulo ? esc(m.titulo) : '<i class="h-raya"></i>'}</p>`).join('')}
      </div>
      ${ultima && Object.keys(ultima.valores || {}).length ? `<div class="h-caja h-rueda"><span class="h-etq">Mi rueda de la vida</span>${ruedaSVG(ultima.valores, AREAS_BASE, null)}</div>` : ''}
    </div>
    <img src="${metiImg('celebra')}" alt="" class="h-lumi">
    <p class="h-lema">Todo es posible con un plan.</p>
  </section>`;
}

function hojaMeta(m, i) {
  const meses = mesesEntre(m.inicio, m.fin);
  const acciones = (m.acciones || []).filter((a) => a.texto);
  return `<section class="hoja h-meta">
    ${cabeceraH(`Meta ${i + 1}${m.area ? ' · ' + esc(m.area) : ''}`)}
    ${destelloSVG('d4')}
    <h2 class="h-titulo">${esc(m.titulo || 'Mi meta')}</h2>
    <p class="h-fechas"><span>Empiezo: <b>${m.inicio ? fechaLarga(m.inicio) + ' ' + m.inicio.slice(0, 4) : '______'}</b></span><span>Lo logro hasta: <b>${m.fin ? fechaLarga(m.fin) + ' ' + m.fin.slice(0, 4) : '______'}</b></span></p>
    <div class="h-dos">
      ${cajaH('¿Para qué la quiero?', m.porque, 3, 'rosa')}
      ${cajaH('Sabré que lo logré cuando…', m.como, 3, 'menta')}
    </div>
    <div class="h-caja"><span class="h-etq">Mis acciones de cada semana</span>
      <div class="h-acciones">${(acciones.length ? acciones : [{}, {}, {}]).map((a) => `<p class="h-check"><span class="h-casilla redonda"></span>${a.texto ? esc(a.texto) : '<i class="h-raya"></i>'}</p>`).join('')}</div>
    </div>
    <div class="h-caja h-plan"><span class="h-etq">Mi plan mes a mes</span>
      <div class="h-meses ${meses.length > 9 ? 'muchos' : ''}">${(meses.length ? meses : Array.from({ length: 12 }, (_, k) => `${ANIO}-${pad(k + 1)}`)).map((ym) => `
        <div class="h-mes"><div class="h-mes-cab"><span class="h-casilla"></span><b>${MESES[Number(ym.slice(5)) - 1]}</b></div>
          ${m.hitos?.[ym]?.texto ? `<p>${esc(m.hitos[ym].texto)}</p>` : lineas(2, 'cortas')}</div>`).join('')}</div>
    </div>
    <div class="h-dos">
      <div class="h-caja ciruela"><span class="h-etq">Si aparece…</span>${m.obstaculo ? `<p class="h-texto">${esc(m.obstaculo)}</p>` : lineas(2)}
        <span class="h-etq" style="margin-top:3mm">…mi plan B es</span>${m.planb ? `<p class="h-texto">${esc(m.planb)}</p>` : lineas(2)}</div>
      <div class="h-caja h-celebra"><span class="h-etq">Cuando lo logre, lo celebro con</span>${m.recompensa ? `<p class="h-texto h-texto-mano">${esc(m.recompensa)}</p>` : lineas(2)}
        <img src="${metiImg('trofeo')}" alt="" class="h-lumi-mini"></div>
    </div>
    ${pieH('Mis metas ' + ANIO, i + 2)}
  </section>`;
}

function hojaTracker(ym, num) {
  const [y, mo] = ym.split('-').map(Number);
  const dias = new Date(y, mo, 0).getDate();
  const habitos = (S.d.habitos || []).filter((h) => h.nombre).slice(0, 10);
  const cols = Math.max(habitos.length, Math.min(10, habitos.length + 3), 6);
  const nombres = Array.from({ length: cols }, (_, k) => habitos[k]?.nombre || '');
  const ini = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  return `<section class="hoja h-tracker">
    ${cabeceraH('Habit tracker')}
    ${destelloSVG('d5')}
    <div class="h-tracker-titulo"><p class="h-mano">mis hábitos de</p><h2 class="h-titulo">${MESES[mo - 1]} ${y}</h2></div>
    <table class="h-tabla" style="--cols:${cols}">
      <thead><tr><th class="h-dia">Día</th>${nombres.map((n, k) => `<th><span class="h-hab ${n ? '' : 'vacio'}" style="--c:${['var(--Rosa)', 'var(--Menta)', 'var(--rosaclaro)'][k % 3]}">${n ? esc(n) : ''}</span></th>`).join('')}</tr></thead>
      <tbody>${Array.from({ length: dias }, (_, k) => {
        const f = new Date(y, mo - 1, k + 1);
        const finde = f.getDay() === 0 || f.getDay() === 6;
        return `<tr class="${finde ? 'finde' : ''}"><td class="h-dia"><b>${k + 1}</b><small>${ini[f.getDay()]}</small></td>${nombres.map(() => '<td><span class="h-punto"></span></td>').join('')}</tr>`;
      }).join('')}</tbody>
    </table>
    <div class="h-tracker-pie">
      <div class="h-caja"><span class="h-etq">Este mes me sentí</span><div class="h-caritas">${['Increíble', 'Bien', 'Normal', 'Cansada', 'Difícil'].map((t) => `<span><i></i>${t}</span>`).join('')}</div></div>
      <div class="h-caja"><span class="h-etq">Mi hábito estrella fue</span>${lineas(1)}</div>
    </div>
    ${pieH('Habit tracker', num)}
  </section>`;
}

function hojaCierre(d, num) {
  const preg = [['logros', '¿Qué logré este año?'], ['orgullo', '¿De qué me siento orgullosa?'], ['aprendi', '¿Qué aprendí de mí?'], ['soltar', 'Lo que suelto y no me llevo'], ['agradezco', 'A quién o qué le agradezco']];
  return `<section class="hoja h-cierre">
    ${cabeceraH('Cierre ' + (ANIO - 1))}
    ${destelloSVG('d4')}
    <p class="h-mano">antes de empezar, cerramos el ciclo</p>
    <h2 class="h-titulo">Mi ${ANIO - 1} en una página</h2>
    <div class="h-cierre-grid">${preg.map(([k, t], i) => cajaH(t, d.cierre[k], 4, ['rosa', 'menta', '', 'ciruela', 'rosa'][i])).join('')}
      <div class="h-caja h-carta"><span class="h-etq">Una frase para mí, de diciembre de ${ANIO}</span>${d.cierre.carta ? `<p class="h-texto h-texto-mano">${esc(d.cierre.carta)}</p>` : lineas(3)}</div>
    </div>
    <img src="${metiImg('corazon')}" alt="" class="h-lumi">
    ${pieH('Cierre ' + (ANIO - 1), num)}
  </section>`;
}

VISTAS.imprimir = () => {
  const d = S.d;
  const o = OPC_IMPRIMIR;
  o.mesTracker ||= mesTrackerDefecto();
  const metas = d.metas.filter((m) => m.titulo);
  const mesesTracker = o.mesTracker === 'todos' ? Array.from({ length: 12 }, (_, k) => `${ANIO}-${pad(k + 1)}`) : [o.mesTracker];
  let n = 1;
  const hojas = [];
  if (o.portada) hojas.push(hojaPortada(d));
  if (o.metas) (metas.length ? metas : [{ id: 'x' }]).forEach((m, i) => { n += 1; hojas.push(hojaMeta(m, i)); });
  if (o.tracker) mesesTracker.forEach((ym) => { n += 1; hojas.push(hojaTracker(ym, n)); });
  if (o.cierre) { n += 1; hojas.push(hojaCierre(d, n)); }
  const opcionMes = [`<option value="todos" ${o.mesTracker === 'todos' ? 'selected' : ''}>Los 12 meses de ${ANIO}</option>`]
    .concat(Array.from({ length: 13 }, (_, k) => { const ym = k === 12 ? `${ANIO - 1}-12` : `${ANIO}-${pad(k + 1)}`; return `<option value="${ym}" ${o.mesTracker === ym ? 'selected' : ''}>${nombreMes(ym)}</option>`; }));
  return `
    <div class="no-print">
      <a href="#mas" class="btn-link">← Volver</a>
      <h1>Mis hojas para imprimir</h1>
      <p>Tu plan, listo para el papel o para guardar como PDF. Elige qué hojas quieres:</p>
      <div class="tarjeta">
        ${[['portada', 'Portada con mis metas'], ['metas', `Una hoja por meta (${metas.length})`], ['tracker', 'Habit tracker del mes'], ['cierre', `Mi cierre ${ANIO - 1}`]].map(([k, t]) => `<label class="check"><input type="checkbox" data-act="opcImprimir" data-arg="${k}" ${o[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}
        ${o.tracker ? `<label>Mes del habit tracker</label><select id="mesTracker">${opcionMes.join('')}</select>
          ${(d.habitos || []).filter((h) => h.nombre).length ? '' : '<p class="suave" style="margin-top:8px">Aún no cargaste hábitos: la hoja saldrá con columnas en blanco. <a href="#habitos">Agregar mis hábitos</a></p>'}` : ''}
      </div>
      <button class="btn bloque" data-act="imprimir">${ic('imprimir')} Imprimir o guardar PDF</button>
      <p class="suave centro" style="margin-top:8px">En el celular: elige “Guardar como PDF” en la impresora. Hojas tamaño A4.</p>
      <h2 class="subrayado" style="margin-top:18px">Vista previa</h2>
    </div>
    <div class="hojas" id="hojas">${hojas.join('')}</div>`;
};
VISTAS.imprimir.despues = () => {
  const sel = document.getElementById('mesTracker');
  if (sel) sel.addEventListener('change', () => { OPC_IMPRIMIR.mesTracker = sel.value; render(); });
  const ajustar = () => {
    const c = document.getElementById('hojas');
    if (!c) return;
    const z = Math.min(1, (c.parentElement.clientWidth - 32) / 794);
    c.style.setProperty('--z', z.toFixed(3));
  };
  ajustar();
  window.addEventListener('resize', ajustar, { once: true });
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
    <a href="#" data-act="descargarCopia">${icono('descargar', 'rosaclaro')}<div>Copia de seguridad<small>Descarga tus datos de Metas</small></div></a>
    <a href="#cuenta">${icono('ajustes', 'menta')}<div>Mi cuenta<small>Colores, recordatorios, contraseña</small></div></a>
    <a href="#apps">${icono('apps', 'ciruela')}<div>Mis apps de MI PLAN<small>Volver a tu espacio</small></div></a>
  </nav>
  ${comunidad('¿Necesitas ayuda? Escríbenos')}`;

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
    const ini = hoyISO(); // empieza hoy: quien compra en diciembre ya ve su semana desde el primer día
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
    const antes = l.length >= (m.acciones || []).length;
    m.hechos[wk] = l.includes(aid) ? l.filter((x) => x !== aid) : [...l, aid];
    cambio(); render();
    const total = (m.acciones || []).length;
    if (!antes && total && m.hechos[wk].length >= total) celebrarSemana(m, wk);
  },
  nuevoHabito() { if (S.d.habitos.length < CONFIG.maxHabitos) { S.d.habitos.push({ id: uid(), nombre: '', dias: {} }); cambio(); render(); } },
  sugerirHabito(s) { if (S.d.habitos.length < CONFIG.maxHabitos) { S.d.habitos.push({ id: uid(), nombre: s, dias: {} }); cambio(); render(); } else toast(`Máximo ${CONFIG.maxHabitos} hábitos`); },
  quitarHabito(i) { S.d.habitos.splice(Number(i), 1); cambio(); render(); },
  toggleHabito(arg) {
    const [i, f] = arg.split(':'); const h = S.d.habitos[Number(i)]; h.dias ||= {};
    const todosAntes = S.d.habitos.every((x) => x.dias?.[f]);
    h.dias[f] = !h.dias[f]; cambio(); render();
    if (!todosAntes && S.d.habitos.length > 1 && f === hoyISO() && S.d.habitos.every((x) => x.dias?.[f])) metiPopup({ img: 'corazon', titulo: '¡Hábitos de hoy, listos!', texto: `Cumpliste tus ${S.d.habitos.length} hábitos de hoy. Así, sin hacer ruido, se construye un gran año.` });
  },
  marcarMes(arg) {
    const [i, ym] = arg.split(':'); const m = S.d.metas[Number(i)]; if (!m) return;
    m.hitos ||= {}; m.hitos[ym] = { ...(m.hitos[ym] || {}), hecho: true }; cambio(); render();
    metiPopup({ img: 'celebra', titulo: `¡${MESES[Number(ym.split('-')[1]) - 1][0].toUpperCase() + MESES[Number(ym.split('-')[1]) - 1].slice(1)} logrado!`, texto: `Un mes más cerca de «${m.titulo}». Ya vas en ${Math.round(progresoMeta(m))}% de tu meta.` });
  },
  posponerMes(arg) {
    const [i, ym] = arg.split(':'); const m = S.d.metas[Number(i)]; if (!m) return;
    m.hitos ||= {}; m.hitos[ym] = { ...(m.hitos[ym] || {}), pospuesto: true }; cambio(); render();
    toast('Está bien. Un mes no define tu año: sigue con tus acciones de la semana.');
  },
  sugerirHitos(i) {
    const m = S.d.metas[Number(i)]; if (!m) return;
    const meses = mesesEntre(m.inicio, m.fin); m.hitos ||= {};
    meses.forEach((ym, k) => { if (!m.hitos[ym]?.texto) m.hitos[ym] = { ...(m.hitos[ym] || {}), texto: ideaMes(m, k, meses.length) }; });
    cambio(); render(); toast('Te dejé ideas en los meses vacíos. Cámbialas a tu medida.');
  },
  lograrMeta(id) {
    const m = S.d.metas.find((x) => x.id === id);
    if (!m) return;
    m.completada = true; m.lograda_en = hoyISO(); cambio(); render();
    celebrarMeta(m);
  },
  verCelebracion(id) { const m = S.d.metas.find((x) => x.id === id); if (m) celebrarMeta(m); },
  desmarcarLograda(id) { const m = S.d.metas.find((x) => x.id === id); if (m && confirm('¿Desmarcar esta meta como lograda?')) { m.completada = false; delete m.lograda_en; cambio(); render(); } },
  compartirLogro(id) { const m = S.d.metas.find((x) => x.id === id); if (m) tarjetaLogro(m).catch((e) => { console.error(e); toast('No se pudo crear la imagen'); }); },
  tema(id) {
    aplicarTema(id);
    S.perfil && (S.perfil.tema = id);
    sb.rpc('guardar_preferencias', { nuevo_nombre: null, nuevo_tema: id }).then(({ error }) => { if (error) toast('No se pudo guardar el color'); });
    render();
  },
  async activarNotis() {
    const { hora, minuto } = leerRueda();
    try { await activarNotis(hora, minuto); toast(`¡Listo! Lumi te escribirá a las ${horaTexto(hora, minuto)}`); }
    catch (e) { console.error(e); toast(e.message === 'permiso' ? 'Necesitas permitir las notificaciones' : 'No se pudo activar. Intenta de nuevo.'); }
    pintarNotis();
  },
  async desactivarNotis() { await desactivarNotis(); toast('Recordatorios desactivados'); pintarNotis(); },
  async probarNotis() {
    toast('Enviando…');
    const { data, error } = await sb.functions.invoke('recordatorios', { body: {} });
    toast(error ? 'No se pudo enviar la prueba' : data?.enviadas ? 'Te llegará en unos segundos' : 'No encontramos tu suscripción: desactiva y vuelve a activar');
  },
  icsDiario() { const { hora, minuto } = leerRueda(); descargarICSDiario(hora, minuto); },
  async instalar() {
    if (promptInstalar) {
      promptInstalar.prompt();
      const r = await promptInstalar.userChoice.catch(() => ({}));
      promptInstalar = null;
      if (r.outcome !== 'accepted') guiaInstalar();
      return;
    }
    guiaInstalar();
  },
  irNotis() { try { sessionStorage.setItem('mp_ir_notis', '1'); } catch (e) { /* nada */ } location.hash = '#cuenta'; },
  notisLuego() { try { localStorage.setItem('mp_notis_luego', String(Date.now() + 3 * 86400000)); } catch (e) { /* nada */ } render(); },
  instalarLuego() { try { localStorage.setItem('mp_instalar_luego', String(Date.now() + 3 * 86400000)); } catch (e) { /* nada */ } render(); },
  opcImprimir(k, el) { OPC_IMPRIMIR[k] = el.checked; render(); },
  quiero(id) {
    const p = producto(id);
    window.open(linkWA(`¡Hola MI PLAN! Quiero la app "${p?.nombre}". Mi cuenta es ${S.user.email}`), '_blank', 'noopener');
  },
  avisame(id) {
    const p = producto(id);
    window.open(linkWA(`¡Hola MI PLAN! Quiero que me avisen cuando salga la app "${p?.nombre}"`), '_blank', 'noopener');
  },
  async acceso(arg) {
    const [id, prod, dar] = arg.split(':');
    const { error } = await sb.rpc('cambiar_acceso', { clienta: id, producto: prod, dar: dar === '1' });
    if (error) { toast('Error: ' + error.message); return; }
    render();
    const c = S.adminDatos?.[id]; const p = producto(prod);
    if (dar === '1' && c) {
      const tel = String(c.whatsapp || '').replace(/\D/g, '');
      const msg = `¡Hola ${c.nombre || ''}! Ya activamos tu app "${p?.nombre}". Entra en ${URL_APP} con tu correo y contraseña. Ábrelo en Chrome (Android) o Safari (iPhone) y toca el botón rosa "Instalar" para tenerla como app. Lumi te va a acompañar cada día.`;
      metiPopup({ img: 'celebra', titulo: 'Acceso activado', texto: `${c.nombre || c.email} ya puede usar ${p?.nombre}.`, extra: tel ? `<a class="btn bloque verde" style="margin-bottom:8px" href="${esc(linkWA(msg, tel))}" target="_blank" rel="noopener">${ic('chat')} Avisarle por WhatsApp</a>` : '', boton: 'Listo' });
    } else toast('Acceso quitado');
  },
  async claveTemporal(id) {
    const c = S.adminDatos?.[id];
    if (!confirm(`¿Crear una contraseña temporal para ${c?.nombre || c?.email}? Su contraseña actual dejará de funcionar.`)) return;
    const { data, error } = await sb.functions.invoke('admin-clave', { body: { clienta: id } });
    if (error || !data?.clave) { toast('No se pudo crear la clave temporal'); return; }
    const tel = String(c?.whatsapp || '').replace(/\D/g, '');
    const msg = `¡Hola ${c?.nombre || ''}! Tu contraseña temporal de MI PLAN es: ${data.clave}\nEntra en ${URL_APP} con tu correo (${c?.email}) y cámbiala en Mi cuenta → Cambiar contraseña.`;
    metiPopup({ img: 'pulgar', titulo: 'Clave temporal lista', texto: `Envíasela por WhatsApp. Clave: ${data.clave}`, extra: tel ? `<a class="btn bloque verde" style="margin-bottom:8px" href="${esc(linkWA(msg, tel))}" target="_blank" rel="noopener">${ic('chat')} Enviar por WhatsApp</a>` : '<p class="suave">Esta cuenta no tiene WhatsApp registrado: copia la clave.</p>', boton: 'Listo' });
  },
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
  exportarVB(f) { (S.d.vision.plantilla === 'collage' ? exportarCollage(f) : exportarVB(f)).catch((e) => { console.error(e); toast('No se pudo crear la imagen. Intenta de nuevo.'); }); },
  imprimir() { window.print(); },
  descargarICS() { descargarICS(); },
  descargarCopia() {
    const blob = new Blob([JSON.stringify(S.d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mi-plan-metas-${ANIO}-copia.json`; a.click();
  },
  async salir() { if (S.d) await guardar(); await desactivarNotis().catch(() => {}); await sb.auth.signOut(); try { localStorage.removeItem('mp_tema'); } catch (e) { /* nada */ } location.hash = ''; location.reload(); },
  filtroAdmin(e) { S.filtro = e; render(); },
  async estado(arg) {
    const [id, est] = arg.split(':');
    if (est === 'suspendida' && !confirm('¿Suspender esta cuenta? No podrá entrar a ninguna app.')) return;
    const { error } = await sb.rpc('cambiar_estado', { clienta: id, nuevo_estado: est });
    if (error) toast('Error: ' + error.message);
    else { toast(est === 'activa' ? 'Cuenta reactivada' : 'Cuenta suspendida'); render(); }
  },
  rueda() { location.hash = '#rueda'; },
};

function celebrarSemana(m, wk) {
  const conAcciones = S.d.metas.filter((x) => !x.completada && (x.acciones || []).length);
  const todas = conAcciones.length > 1 && conAcciones.every((x) => (x.hechos?.[wk] || []).length >= x.acciones.length);
  if (todas) {
    metiPopup({ img: 'emocionada', titulo: '¡Semana perfecta!', texto: `Completaste todas tus acciones de la semana en tus ${conAcciones.length} metas. Eso es constancia de verdad.` });
    return;
  }
  const extra = m.recompensa ? `Cada semana así te acerca a celebrar con: ${corto(m.recompensa, 80)}.`
    : m.porque ? `Recuerda tu para qué: ${corto(m.porque, 80)}.` : 'Así, paso a paso, se cumplen las metas.';
  metiPopup({ img: 'celebra', titulo: '¡Semana completa!', texto: `En «${corto(m.titulo || 'tu meta', 50)}» hiciste todo lo que te propusiste esta semana. ${extra}` });
}

function descargarICSDiario(hora, minuto = 0) {
  const man = new Date(); man.setDate(man.getDate() + 1);
  const f = fechaISO(man).replace(/-/g, '');
  const hh = String(hora).padStart(2, '0') + String(minuto).padStart(2, '0');
  const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MI PLAN//Lumi//ES\r\nBEGIN:VEVENT\r\nUID:${uid()}@miplan\r\nDTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z\r\nDTSTART:${f}T${hh}00\r\nDURATION:PT10M\r\nRRULE:FREQ=DAILY\r\nSUMMARY:Lumi: registra tu avance de hoy\r\nDESCRIPTION:Abre MI PLAN y marca tu avance: ${URL_APP}\r\nBEGIN:VALARM\r\nTRIGGER:PT0M\r\nACTION:DISPLAY\r\nDESCRIPTION:Lumi: registra tu avance de hoy\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'recordatorio-diario-miplan.ics'; a.click();
  toast('Abre el archivo para agregarlo a tu calendario');
}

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

/* ================= Acceso (login / registro / recuperación) ================= */
const URL_APP = location.origin + location.pathname;
function pantallaAcceso(modo = 'entrar', msg = '') {
  $nav.hidden = true;
  document.body.classList.add('sin-sesion');
  document.body.classList.remove('en-metas');
  const titulos = {
    entrar: ['Qué bueno verte', 'Entra a tu espacio MI PLAN'],
    crear: ['Crea tu cuenta gratis', 'Tus apps para organizar tu vida, en un solo lugar'],
    olvide: ['Recupera tu cuenta', 'Te enviamos un enlace para crear una contraseña nueva'],
  }[modo];
  $app.innerHTML = `<div class="acceso">
    <div class="hero"><img src="logo.png" alt="Mi Plan Guías Digitales"><p class="mano">${titulos[0]}</p><p class="suave">${titulos[1]}</p></div>
    ${modo !== 'olvide' ? `<div class="tabs"><button class="${modo === 'entrar' ? 'on' : ''}" data-modo="entrar">Entrar</button><button class="${modo === 'crear' ? 'on' : ''}" data-modo="crear">Crear cuenta</button></div>` : ''}
    <form class="tarjeta" id="formAcceso" novalidate>
      ${modo === 'crear' ? `<label>Tu nombre</label><input type="text" name="nombre" required maxlength="40" autocomplete="given-name">
        <label>Tu WhatsApp<small>Con código de país. Lo usamos para activar tus apps y ayudarte.</small></label><input type="tel" name="whatsapp" required maxlength="20" placeholder="+591 7…" autocomplete="tel">` : ''}
      <label>Correo</label><input type="email" name="email" required autocomplete="email" inputmode="email">
      ${modo === 'entrar' ? campoClave('pass', 'current-password', 'Contraseña') : ''}
      ${modo === 'crear' ? campoClave('pass', 'new-password', 'Crea una contraseña', 'Mínimo 8 caracteres. Toca el ojito para verla.') : ''}
      <p class="error" id="errAcceso" role="alert">${esc(msg)}</p>
      <button class="btn bloque" type="submit">${{ entrar: 'Entrar', crear: 'Crear mi cuenta', olvide: 'Enviarme el enlace' }[modo]}</button>
      ${modo === 'entrar' ? '<p class="centro" style="margin-top:12px"><button type="button" class="btn-link" data-modo="olvide">Olvidé mi contraseña</button></p>' : ''}
      ${modo === 'olvide' ? '<p class="centro" style="margin-top:12px"><button type="button" class="btn-link" data-modo="entrar">← Volver a entrar</button></p>' : ''}
    </form>
    ${modo === 'olvide' ? `<div class="tarjeta rosa"><p><strong>Importante</strong></p><p class="suave">Abre solo el <strong>último</strong> correo que te llegue: cada vez que pides uno nuevo, los anteriores dejan de funcionar. Si no llega en 5 minutos, revisa spam o escríbenos por WhatsApp y te ayudamos.</p></div>` : ''}
    <p class="suave centro">¿Necesitas ayuda? <a href="${esc(linkWA('¡Hola MI PLAN! Necesito ayuda con mi cuenta'))}" target="_blank" rel="noopener">Escríbenos por WhatsApp</a></p>
  </div>`;
  $app.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => pantallaAcceso(b.dataset.modo)));
  document.getElementById('formAcceso').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const err = document.getElementById('errAcceso');
    const btn = e.target.querySelector('button[type=submit]');
    err.textContent = ''; err.style.color = '';
    if (!f.email || !/^\S+@\S+\.\S+$/.test(f.email.trim())) { err.textContent = 'Revisa tu correo.'; return; }
    btn.disabled = true;
    try {
      if (modo === 'entrar') {
        const { error } = await sb.auth.signInWithPassword({ email: f.email.trim(), password: f.pass });
        if (error) throw new Error(error.message.includes('Invalid') ? 'Correo o contraseña incorrectos. Si no la recuerdas, toca “Olvidé mi contraseña”.' : error.message.includes('confirm') ? 'Primero confirma tu correo (revisa tu bandeja y spam).' : error.message);
      } else if (modo === 'crear') {
        if (!f.nombre?.trim() || !f.whatsapp?.trim()) throw new Error('Completa tu nombre y WhatsApp.');
        if ((f.pass || '').length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
        const { data, error } = await sb.auth.signUp({ email: f.email.trim(), password: f.pass, options: { data: { nombre: f.nombre.trim(), whatsapp: f.whatsapp.trim() }, emailRedirectTo: URL_APP } });
        if (error) throw new Error(error.message.includes('registered') ? 'Este correo ya tiene cuenta. Entra con tu contraseña.' : error.message);
        if (!data.session) { $app.innerHTML = `<div class="acceso tarjeta centro"><img src="${metiImg('emocionada')}" alt="" width="110"><h2>Confirma tu correo</h2><p>Te enviamos un enlace a <strong>${esc(f.email)}</strong>. Ábrelo y luego vuelve a entrar. Revisa también spam.</p><button class="btn" onclick="location.reload()">Ya lo confirmé</button></div>`; return; }
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: URL_APP });
        if (error) throw new Error(/rate|seconds|security/i.test(error.message) ? 'Ya te enviamos un correo hace un momento. Espera un minuto antes de pedir otro.' : error.message);
        err.style.color = 'var(--ciruela)';
        err.innerHTML = `Listo: te enviamos el enlace a <strong>${esc(f.email.trim())}</strong>. Puedes abrirlo desde el celular o la computadora.`;
        let s = 60; btn.textContent = `Reenviar en ${s} s`;
        const t = setInterval(() => { s -= 1; btn.textContent = s > 0 ? `Reenviar en ${s} s` : 'Enviarme el enlace'; if (s <= 0) { clearInterval(t); btn.disabled = false; } }, 1000);
        return;
      }
    } catch (ex) { err.textContent = ex.message || 'Algo salió mal. Intenta de nuevo.'; }
    btn.disabled = false;
  });
}

function pantallaSuspendida() {
  $nav.hidden = true;
  $app.innerHTML = `<div class="acceso tarjeta centro">
    <img src="${metiImg('preocupada')}" alt="" width="110">
    <h2>Tu cuenta está en pausa</h2>
    <p>Si crees que es un error, escríbenos y lo solucionamos.</p>
    <a class="btn bloque" href="${esc(linkWA(`¡Hola MI PLAN! Mi cuenta ${S.user.email} aparece en pausa`))}" target="_blank" rel="noopener">${ic('chat')} Escribir por WhatsApp</a>
    <button class="btn-link" id="salir" style="margin-top:10px">Salir</button>
  </div>`;
  document.getElementById('salir').onclick = async () => { await sb.auth.signOut(); location.reload(); };
}

function pantallaNuevaClave() {
  $nav.hidden = true;
  document.body.classList.remove('en-metas');
  $app.innerHTML = `<form class="acceso tarjeta" id="formClave">
    <img src="${metiImg('pulgar')}" alt="" width="90" style="display:block;margin:0 auto 8px">
    <h2 class="centro">Crea tu nueva contraseña</h2>
    ${campoClave('pass', 'new-password', 'Nueva contraseña', 'Mínimo 8 caracteres. Toca el ojito para verla.')}
    <p class="error" id="errClave" role="alert"></p><button class="btn bloque">Guardar y entrar</button></form>`;
  document.getElementById('formClave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pass = String(new FormData(e.target).get('pass') || '');
    const err = document.getElementById('errClave');
    if (pass.length < 8) { err.textContent = 'Mínimo 8 caracteres.'; return; }
    const { error } = await sb.auth.updateUser({ password: pass });
    if (error) { err.textContent = error.message.includes('different') ? 'Usa una contraseña distinta a la anterior.' : error.message; return; }
    enRecuperacion = false;
    toast('Contraseña actualizada');
    history.replaceState(null, '', location.pathname + '#apps');
    S.user = null;
    iniciar();
  });
}

/* ================= Inicio de la app ================= */
function limpiarURL() {
  if (/^#(access_token|error|type=)/.test(location.hash) || /[?&](code|error)=/.test(location.search)) history.replaceState(null, '', location.pathname + '#apps');
}
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    S.user = null;
    pantallaAcceso(ERROR_ENLACE ? 'olvide' : 'entrar', ERROR_ENLACE ? 'Ese enlace ya se usó o venció. Pide uno nuevo y abre solo el último correo que te llegue.' : '');
    limpiarURL();
    return;
  }
  S.user = session.user;
  document.body.classList.remove('sin-sesion');
  if (enRecuperacion) { pantallaNuevaClave(); return; }
  const [{ data: perfil }, { data: acc }] = await Promise.all([
    sb.from('profiles').select('estado,es_admin,nombre,tema').eq('id', S.user.id).maybeSingle(),
    sb.from('accesos').select('producto_id'),
  ]);
  S.perfil = perfil || { estado: 'activa', es_admin: false, nombre: '' };
  S.accesos = new Set((acc || []).map((a) => a.producto_id));
  if (perfil?.tema) aplicarTema(perfil.tema);
  document.body.classList.toggle('es-admin', !!perfil?.es_admin);
  if (perfil?.estado === 'suspendida') { pantallaSuspendida(); return; }
  limpiarURL();
  if (tieneAcceso('metas2027') && !S.d && !cargandoMetas) cargandoMetas = cargarDatos().finally(() => { cargandoMetas = null; });
  if (!location.hash || location.hash === '#') { history.replaceState(null, '', location.pathname + '#apps'); }
  render();
}

sb.auth.onAuthStateChange((evento) => {
  if (evento === 'PASSWORD_RECOVERY') { enRecuperacion = true; setTimeout(pantallaNuevaClave, 0); }
  if (evento === 'SIGNED_IN' && !S.user && !enRecuperacion) setTimeout(iniciar, 0);
  if (evento === 'SIGNED_OUT') { S.user = null; S.d = null; }
});

if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

iniciar();
