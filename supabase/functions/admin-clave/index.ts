// Respaldo de soporte: una administradora genera una contraseña temporal para una clienta
// (útil si el correo de recuperación no llega). Solo funciona si quien llama es administradora.
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: quien } = await db.auth.getUser(token);
  if (!quien?.user) return json({ error: "No autorizado" }, 401);
  const { data: perfil } = await db.from("profiles").select("es_admin").eq("id", quien.user.id).maybeSingle();
  if (!perfil?.es_admin) return json({ error: "Solo administradoras" }, 403);

  const { clienta } = await req.json().catch(() => ({}));
  if (typeof clienta !== "string" || !/^[0-9a-f-]{36}$/i.test(clienta)) return json({ error: "Clienta inválida" }, 400);

  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const azar = crypto.getRandomValues(new Uint8Array(8));
  const clave = "MiPlan-" + Array.from(azar, (b) => letras[b % letras.length]).join("");
  const { error } = await db.auth.admin.updateUserById(clienta, { password: clave });
  if (error) return json({ error: error.message }, 400);
  console.log("clave temporal generada", { por: quien.user.id, para: clienta });
  return json({ ok: true, clave });
});
