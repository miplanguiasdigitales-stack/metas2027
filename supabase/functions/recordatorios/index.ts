// Recordatorios diarios de Lumi (notificaciones push).
// - Llamada por el cron cada 15 minutos con el encabezado x-cron: envía a quien eligió esa hora y minuto en su zona horaria.
// - Llamada por una clienta con su sesión: le envía una notificación de prueba solo a ella.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const APP_URL = "https://miplan.miplanguiasdigitales.workers.dev";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Meta = { id: string; titulo?: string; porque?: string; obstaculo?: string; planb?: string; recompensa?: string; completada?: boolean; inicio?: string; fin?: string; acciones?: { id: string }[]; hechos?: Record<string, string[]>; hitos?: Record<string, { texto?: string; hecho?: boolean; pospuesto?: boolean }> };
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function claveSemana(f: Date) {
  const d = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate()));
  const n = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - n);
  const ini = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return `${d.getUTCFullYear()}-W${String(Math.ceil(((+d - +ini) / 86400000 + 1) / 7)).padStart(2, "0")}`;
}
const corto = (s: string | undefined, n = 90) => {
  const t = String(s || "").trim().replace(/\s+/g, " ");
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

// Mensaje de Lumi armado con lo que la clienta escribió en su meta (para qué, obstáculo, plan B, recompensa)
function mensaje(nombre: string, metas: Meta[], dia: number, fechaLocal: Date) {
  const hola = nombre ? `${nombre}, ` : "";
  const activas = metas.filter((m) => !m.completada && m.titulo);
  if (!activas.length) {
    return { titulo: "Lumi te espera", cuerpo: `${hola}2 minutos hoy para escribir o revisar tus metas. Un plan claro empieza con una página.`, imagen: "pulgar" };
  }
  // Cierre de mes: el penúltimo y último día del mes, y los días 1 y 2 del siguiente
  const d = fechaLocal.getUTCDate();
  const ultimo = new Date(Date.UTC(fechaLocal.getUTCFullYear(), fechaLocal.getUTCMonth() + 1, 0)).getUTCDate();
  let ym = "";
  if (d >= ultimo - 1) ym = `${fechaLocal.getUTCFullYear()}-${String(fechaLocal.getUTCMonth() + 1).padStart(2, "0")}`;
  else if (d <= 2) { const a = new Date(Date.UTC(fechaLocal.getUTCFullYear(), fechaLocal.getUTCMonth() - 1, 1)); ym = `${a.getUTCFullYear()}-${String(a.getUTCMonth() + 1).padStart(2, "0")}`; }
  if (ym) {
    const pend = activas.find((x) => x.inicio && x.fin && x.inicio.slice(0, 7) <= ym && x.fin.slice(0, 7) >= ym && !x.hitos?.[ym]?.hecho && !x.hitos?.[ym]?.pospuesto);
    if (pend) {
      const mes = MESES[Number(ym.slice(5)) - 1];
      const logro = pend.hitos?.[ym]?.texto;
      return { titulo: `¿Cómo te fue en ${mes}?`, cuerpo: logro ? `${hola}tu logro de ${mes} en «${corto(pend.titulo, 35)}» era: ${corto(logro, 60)}. Si lo cumpliste, márcalo y suma a tu avance.` : `${hola}si cumpliste lo de ${mes} en «${corto(pend.titulo, 40)}», márcalo y suma a tu avance.`, imagen: "pensando", url: "./#inicio" };
    }
  }
  const m = activas[dia % activas.length];
  const wk = claveSemana(fechaLocal);
  const total = (m.acciones || []).length;
  const hechas = (m.hechos?.[wk] || []).length;
  const opciones: { titulo: string; cuerpo: string; imagen: string; url?: string }[] = [];
  if (m.porque) opciones.push({ titulo: "¿Marcamos tu avance de hoy?", cuerpo: `${hola}recuerda por qué empezaste «${corto(m.titulo, 40)}»: ${corto(m.porque)}`, imagen: "corazon" });
  if (m.planb) opciones.push({ titulo: "Lumi tiene tu plan B", cuerpo: m.obstaculo ? `Si hoy aparece «${corto(m.obstaculo, 45)}», tu plan B es: ${corto(m.planb)}` : `Si hoy cuesta, recuerda tu plan B: ${corto(m.planb)}`, imagen: "pensando" });
  if (m.recompensa) opciones.push({ titulo: "Cada check cuenta", cuerpo: `Cada paso te acerca a celebrar con: ${corto(m.recompensa)}. ¿Marcamos el de hoy?`, imagen: "emocionada" });
  if (total) opciones.push({ titulo: "Tu semana va así", cuerpo: hechas >= total ? `¡Ya completaste tu semana en «${corto(m.titulo, 40)}»! Pasa a ver tu avance.` : `Llevas ${hechas} de ${total} acciones en «${corto(m.titulo, 40)}». ¡Vamos por una más!`, imagen: hechas >= total ? "celebra" : "salta" });
  opciones.push({ titulo: "Hola, soy Lumi", cuerpo: `${hola}2 minutos para registrar tu avance de hoy. Paso a paso también se llega.`, imagen: "pulgar" });
  return opciones[dia % opciones.length];
}

function partesLocales(zona: string) {
  let z = zona;
  try { new Intl.DateTimeFormat("en-CA", { timeZone: z }); } catch { z = "UTC"; }
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: z, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { hora: Number(p.hour), minuto: Number(p.minute), fecha, fechaDate: new Date(`${fecha}T12:00:00Z`) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const { data: cfg, error: errCfg } = await db.rpc("config_servidor");
  if (errCfg || !cfg) return json({ error: "config" }, 500);
  webpush.setVapidDetails(APP_URL, cfg.vapid_publica, cfg.vapid_privada);

  const esCron = req.headers.get("x-cron") === cfg.cron;
  let soloUsuaria: string | null = null;
  if (!esCron) {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data } = await db.auth.getUser(token);
    if (!data?.user) return json({ error: "No autorizado" }, 401);
    soloUsuaria = data.user.id;
  }

  let q = db.from("suscripciones_push").select("*");
  if (soloUsuaria) q = q.eq("user_id", soloUsuaria);
  const { data: subs, error } = await q;
  if (error) return json({ error: error.message }, 500);

  const cache = new Map<string, { nombre: string; metas: Meta[] }>();
  let enviadas = 0, borradas = 0;
  for (const s of subs || []) {
    const loc = partesLocales(s.zona);
    if (esCron && (loc.hora !== s.hora || Math.floor(loc.minuto / 15) * 15 !== (s.minuto ?? 0) || s.ultimo_envio === loc.fecha)) continue;
    if (!cache.has(s.user_id)) {
      const [{ data: perfil }, { data: plan }] = await Promise.all([
        db.from("profiles").select("nombre, estado").eq("id", s.user_id).maybeSingle(),
        db.from("planner").select("datos").eq("user_id", s.user_id).maybeSingle(),
      ]);
      if (perfil?.estado === "suspendida") { cache.set(s.user_id, { nombre: "", metas: [] }); continue; }
      const datos = (plan?.datos || {}) as { perfil?: { nombre?: string }; metas?: Meta[] };
      cache.set(s.user_id, { nombre: corto(datos.perfil?.nombre || perfil?.nombre || "", 30), metas: datos.metas || [] });
    }
    const u = cache.get(s.user_id)!;
    const dia = Math.floor(+loc.fechaDate / 86400000);
    const msg = mensaje(u.nombre, u.metas, dia, loc.fechaDate);
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: msg.titulo, body: msg.cuerpo, imagen: `meti/${msg.imagen}.webp`, url: (msg as { url?: string }).url || "./#semana" }),
        { TTL: 6 * 3600, urgency: "normal" },
      );
      enviadas++;
      if (esCron) await db.from("suscripciones_push").update({ ultimo_envio: loc.fecha }).eq("id", s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await db.from("suscripciones_push").delete().eq("id", s.id); borradas++; }
      else console.error("push error", code, String(e).slice(0, 200));
    }
  }
  return json({ ok: true, modo: esCron ? "cron" : "prueba", revisadas: subs?.length || 0, enviadas, borradas });
});
