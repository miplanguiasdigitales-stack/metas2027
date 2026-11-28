# App Metas 2027 + Vision Board · MI PLAN

App web instalable en el celular. Los datos de cada clienta se guardan en Supabase (proyecto "miplanguiasdigitales-stack's Project").

## Archivos
- `index.html`, `styles.css`, `app.js`: la app
- `config.js`: **aquí se cambian el WhatsApp, el Facebook y el TikTok**
- `sw.js`, `manifest.webmanifest`, íconos: para que se pueda instalar como app

## Pasos antes de vender (una sola vez)

### 1. Supabase: desactivar la confirmación por correo (Carla, 3 min)
El plan gratis de Supabase envía muy pocos correos por hora. Como ustedes activan a cada clienta a mano, no hace falta confirmar el correo.
1. Entren a supabase.com → su proyecto.
2. Authentication → Sign In / Providers → Email.
3. Desactiven **Confirm email** y guarden.
4. En Authentication → URL Configuration, pongan en **Site URL** la dirección final de la app (la que les da Cloudflare, ej. `https://metas2027.pages.dev`).

### 2. Publicar en Cloudflare Pages (Carla, 15 min)
1. Creen una cuenta gratis en dash.cloudflare.com.
2. Workers & Pages → Create → Pages → **Upload assets** (subir archivos).
3. Nombre del proyecto: `metas2027` (será `metas2027.pages.dev`).
4. Arrastren **el contenido** de esta carpeta (no la carpeta entera) y den Deploy.
5. Para actualizar más adelante: mismo proyecto → Create deployment → subir los archivos nuevos.

(Si conectan GitHub más adelante, cada cambio se publica solo.)

### 3. Volverse administradoras (Carla y Chio, 2 min)
1. Cada una crea su cuenta en la app (pestaña "Crear cuenta").
2. Avisen a Claude los dos correos y los marca como administradoras.
3. Desde ese momento ven "Panel MI PLAN 👑" en el menú Más.

## Cómo se vende (flujo diario)
1. La clienta crea su cuenta → queda **pendiente** → la app la manda a su WhatsApp con un mensaje listo.
2. Ustedes responden; cuando dice que quiere comprar, envían el QR.
3. Pagó → Más → Panel MI PLAN → Pendientes → **Activar**.
4. Le avisan: "¡Listo! Ya puedes entrar con tu correo y contraseña 💕".

## Límites del plan gratis de Supabase
- El proyecto se pausa si pasa 1 semana sin uso: mientras haya clientas usándolo no pasa.
- 1 GB de fotos: la app comprime cada foto (~200 KB) y limita a 12 por clienta → alcanza para unas 400 clientas.
- Cuando tengan ~30–40 clientas activas, conviene pasar a Supabase Pro.
