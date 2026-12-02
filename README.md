# MI PLAN · app madre

App web instalable en el celular. Una sola cuenta por clienta; cada app (Metas 2027 + Vision Board, y las que vengan) se activa por separado desde el Panel MI PLAN.

## Dónde está
- App: https://metas2027.miplanguiasdigitales.workers.dev (se publica sola desde GitHub con Cloudflare)
- Archivos de la app: `public/`. Configuración (WhatsApp, redes, apps, temas de color, límites): `public/config.js`
- Base de datos y funciones: Supabase (`supabase/esquema.sql` y `supabase/functions/`)

## Cómo se vende una app
1. La clienta crea su cuenta gratis y entra a "Tu espacio MI PLAN".
2. Toca la app y "La quiero": se abre WhatsApp con su correo.
3. Cuando confirma la compra, se envía el QR. Pagó → Mi cuenta → Panel MI PLAN → "Activar Metas" → botón "Avisarle por WhatsApp".

## Soporte
- Olvidó su contraseña: ella usa "Olvidé mi contraseña" (debe abrir el ÚLTIMO correo). Si no llega: Panel → "Clave temporal" → enviársela por WhatsApp; ella la cambia en Mi cuenta.
- Recordatorios de Meti: cada clienta los activa en Mi cuenta y elige la hora. En iPhone necesita instalar la app primero.

## Agregar una app nueva
1. Agregar el producto en la tabla `productos` (Supabase) y en `CONFIG.productos` de `public/config.js`.
2. Construir sus pantallas (pedírselo a Claude).
