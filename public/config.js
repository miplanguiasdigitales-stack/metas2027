// Configuración de la app MI PLAN (app madre)
// La clave "publishable" es pública por diseño: la seguridad está en las políticas de la base de datos.
export const CONFIG = {
  supabaseUrl: 'https://jobbxmbcoxpxszeloszt.supabase.co',
  supabaseKey: 'sb_publishable_OiP6E2N25KYl8F7S0ynCXg_q8xgpB28',
  // Llave pública de notificaciones (la privada vive solo en el servidor)
  vapidPublica: 'BBlDEc1pytW_KfxikZsDwDKOQUUzcqMGhqUsOhvAQ0GYncc9bBsvYNNihGhglSiNMWQC25vp7NpRPh1DvYirxRY',

  // Redes de MI PLAN (cámbienlas aquí y se actualizan en toda la app)
  whatsapp: '59164068747',            // número con código de país, sin + ni espacios
  tiktok: 'https://www.tiktok.com/@miplan_digital',
  facebook: 'https://www.facebook.com/profile.php?id=61595284894504',

  anio: 2027,
  maxMetas: 10,
  maxHabitos: 10,
  maxFotos: 12,

  // Apps dentro de MI PLAN. "disponible: false" se muestra como "Próximamente".
  // El id debe existir en la tabla "productos" de la base de datos.
  productos: [
    {
      id: 'metas2027', nombre: 'Metas 2027 + Vision Board', icono: 'meta', color: 'rosa', ruta: '#inicio', disponible: true,
      resumen: 'Tus metas convertidas en un plan mes a mes, tu semana y tu vision board.',
      incluye: ['Hasta 10 metas guiadas, divididas solas en meses y acciones semanales', 'Checklist semanal y hasta 10 hábitos', 'Vision board con guía, en cuadrícula, mosaico o collage', 'Cierre 2026, rueda de la vida y revisiones mensuales', 'Lumi te recuerda y te felicita cada día'],
    },
    { id: 'finanzas', nombre: 'Finanzas en orden', icono: 'grafico', color: 'menta', disponible: false, resumen: 'Tu presupuesto, gastos y ahorro con cálculos automáticos.' },
    { id: 'cocina', nombre: 'Mamá, ¿qué cocinamos hoy?', icono: 'corazon', color: 'rosaclaro', disponible: false, resumen: 'Menú del mes y lista de compras que se arman solos.' },
    { id: 'bebe', nombre: 'Rutinas del bebé', icono: 'flor', color: 'ciruela', disponible: false, resumen: 'Rutinas y registro de hitos de tu bebé.' },
  ],

  // Temas de color que cada clienta puede elegir (los colores de la marca son el tema "miplan")
  temas: {
    miplan: { nombre: 'MI PLAN', Rosa: '#EC7DA6', Menta: '#AAD5BC', frambuesa: '#BE204D', rosaclaro: '#F8DCE7', crema: '#FFF8F4', ciruela: '#542638' },
    rosa: { nombre: 'Rosa intenso', Rosa: '#EC7DA6', Menta: '#F6BDD2', frambuesa: '#BE204D', rosaclaro: '#FDE4EE', crema: '#FFF6F9', ciruela: '#542638' },
    menta: { nombre: 'Menta fresca', Rosa: '#F2B8CB', Menta: '#9FD8C0', frambuesa: '#1F7A5A', rosaclaro: '#DFF3EA', crema: '#F6FBF8', ciruela: '#1F3D33' },
    lavanda: { nombre: 'Lavanda', Rosa: '#C9A7E8', Menta: '#DCD0F3', frambuesa: '#6B3FA0', rosaclaro: '#EFE8FA', crema: '#FBF9FE', ciruela: '#3A2556' },
    durazno: { nombre: 'Durazno', Rosa: '#F4A582', Menta: '#FAD4C0', frambuesa: '#A8432A', rosaclaro: '#FDEBE1', crema: '#FFF9F5', ciruela: '#4A2A1E' },
    cielo: { nombre: 'Cielo', Rosa: '#8EC5E8', Menta: '#C8E3F4', frambuesa: '#1F5F8B', rosaclaro: '#E6F2FA', crema: '#F7FBFE', ciruela: '#1E3347' },
  },
};
