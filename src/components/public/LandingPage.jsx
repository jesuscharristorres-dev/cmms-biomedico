// src/components/public/LandingPage.jsx
import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowRight, BadgeCheck, Bell, ChartColumn, Check, Clock, Database, Eye, FileText,
  Folder, Gauge, HardHat, HeartPulse, Layers, Leaf, Menu, Package, ShieldCheck, TrendingUp, Trash2,
  Truck, Users, Wrench, X,
} from 'lucide-react';

/* ---------------------------------------------------------------- */
/* LANDING PAGE — puerta de entrada pública, antes del login             */
/* ---------------------------------------------------------------- */
// Presenta la "Plataforma Integral de Gestión" completa (Biomédica, Gestión
// Humana, SST y Calidad sobre un núcleo común), no solo el módulo Biomédica.
// Tema claro: azul noche #0B1220 para texto, azul #2563EB y azul institucional
// #2F8FD1 como acento, verde #22C55E solo para "Activo". Los módulos en desarrollo nunca se
// presentan como disponibles, y toda la data de los paneles es ilustrativa y
// está marcada como "Datos de demostración".
//
// Funciones reales conservadas: "Iniciar sesión" / "Ingresar" llaman a
// onIniciarSesion (abre LoginScreen) y "Reportar una falla" llama a
// onReportarFalla (abre el formulario público ReporteFallaForm).

const FUENTE = "'Plus Jakarta Sans', 'IBM Plex Sans', system-ui, sans-serif";

const LANDING_STYLES = `
  .pig { --fh: ${FUENTE}; }
  .pig section[id] { scroll-margin-top: 80px; }
  .pig a:focus-visible, .pig button:focus-visible { outline: 3px solid #2563EB; outline-offset: 3px; }
  @keyframes pig-rise { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: none; } }
  @keyframes pig-pop { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: none; } }
  @keyframes pig-sweep { from { stroke-dashoffset: 1000; } to { stroke-dashoffset: 0; } }
  @keyframes pig-flow { to { stroke-dashoffset: -24; } }
  @keyframes pig-floaty { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-12px); } }
  @keyframes pig-ping { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(2.6); opacity: 0; } }
  @keyframes pig-spin { to { transform: rotate(360deg); } }
  @keyframes pig-drift { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(60px, -30px); } }
  @keyframes pig-fillx { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  @keyframes pig-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
  .pig-rise { animation: pig-rise .9s cubic-bezier(.2,.7,.2,1) both; }
  .pig-pop { animation: pig-pop .5s ease both; }
  /* Aparición al desplazarse: animation-timeline en Chrome/Edge; en los demás
     navegadores la animación simplemente corre una vez al cargar. */
  .pig-rv { animation: pig-rise .8s cubic-bezier(.2,.7,.2,1) both; animation-timeline: view(); animation-range: entry 0% cover 25%; }
  .pig-fill { transform-origin: left center; animation: pig-fillx 1.4s cubic-bezier(.2,.7,.2,1) both; animation-timeline: view(); animation-range: entry 20% cover 45%; }
  .pig-btn { transition: transform .2s ease, box-shadow .25s ease, background-color .2s ease; }
  .pig-btn:hover { transform: translateY(-2px); }
  .pig-bp:hover { box-shadow: 0 12px 30px -8px rgba(37,99,235,.55), 0 0 0 4px rgba(47,143,209,.18); }
  .pig-lift { transition: transform .35s cubic-bezier(.2,.7,.2,1), box-shadow .35s ease, border-color .3s ease; }
  .pig-lift:hover { transform: translateY(-6px); box-shadow: 0 30px 60px -30px rgba(37,99,235,.35); }
  .pig-navl { transition: color .2s ease, background-color .2s ease; }
  .pig-navl:hover { color: #0B1220; background-color: #EEF2F7; }
  .pig-tab { transition: background-color .2s ease, color .2s ease; }
  .pig-tab:hover { background-color: rgba(37,99,235,.08); }
  .pig-bi { transition: transform .4s cubic-bezier(.2,.7,.2,1), box-shadow .3s ease; }
  .pig-ben { transition: background-color .3s ease; }
  .pig-ben:hover { background-color: #F8FAFC; }
  .pig-ben:hover .pig-bi { transform: translateY(-4px) rotate(-6deg) scale(1.08); box-shadow: 0 14px 28px -10px rgba(37,99,235,.45); }
  .pig-burger { display: none; }
  @media (max-width: 900px) { .pig-navlinks { display: none !important; } .pig-burger { display: flex !important; } }
  @media (max-width: 700px) { .pig-nucleo { aspect-ratio: 3 / 4 !important; } }
  @media (max-width: 860px) { .pig-pasos-linea { display: none; } }
  @media (prefers-reduced-motion: reduce) {
    .pig *, .pig *::before, .pig *::after { animation: none !important; transition: none !important; }
    html { scroll-behavior: auto !important; }
  }
`;

const H = { fontFamily: 'var(--fh)' };

const MODULOS = [
  {
    id: 'bio', short: 'Biomédica', tiny: 'Biomédica', name: 'Biomédica', area: 'Ingeniería clínica', Icon: HeartPulse,
    live: true, c: '#2F8FD1', c2: '#0891B2', pos: { left: '17%', top: '20%' }, l: [30, 18],
    desc: 'Gestión integral de equipos biomédicos.',
    features: ['Inventario de equipos', 'Hojas de vida', 'Mantenimientos preventivos y correctivos', 'Calibraciones', 'Tecnovigilancia', 'Reportes y seguimiento de fallas'],
  },
  {
    id: 'gh', short: 'Gestión Humana', tiny: 'RRHH', name: 'Gestión Humana', area: 'RRHH', Icon: Users,
    live: true, c: '#FDBA9C', c2: '#E8603C', pos: { left: '83%', top: '20%' }, l: [130, 18],
    desc: 'Colaboradores, expediente digital, contratos y funciones del cargo.',
    features: ['Colaboradores por empresa', 'Expediente digital y documentos', 'Contratos con renovación automática', 'Vacunación y dotación', 'Alertas de vencimiento', 'Funciones del cargo'],
  },
  {
    id: 'sst', short: 'SST', tiny: 'SST', name: 'Seguridad y Salud en el Trabajo', area: 'SST', Icon: HardHat,
    live: false, c: '#FBBF24', c2: '#D97706', pos: { left: '12%', top: '80%' }, l: [22, 72],
    desc: 'Riesgos, inspecciones, incidentes, actividades y cumplimiento del sistema SST.',
    features: ['Inspecciones', 'Reporte de incidentes', 'Matriz de riesgos', 'Planes de acción', 'Capacitaciones', 'Indicadores'],
  },
  {
    id: 'amb', short: 'Gestión Ambiental', tiny: 'Ambiental', name: 'Gestión Ambiental', area: 'Medio ambiente', Icon: Leaf,
    live: true, c: '#86EFAC', c2: '#16A34A', pos: { left: '50%', top: '80%' }, l: [80, 72],
    desc: 'Documentación ambiental, residuos, gestores, manifiestos, auditorías y actividades periódicas.',
    features: ['15 categorías documentales con vencimientos', 'Gestión de residuos y RH1', 'Manifiestos y certificados de disposición final', 'Gestores ambientales', 'Auditorías, hallazgos y planes de mejoramiento', 'Actividades periódicas (lavado de tanques, control de plagas...)'],
  },
  {
    id: 'cal', short: 'Calidad', tiny: 'Calidad', name: 'Calidad', area: 'Gestión de calidad', Icon: BadgeCheck,
    live: false, c: '#A5B4FC', c2: '#6366F1', pos: { left: '88%', top: '80%' }, l: [138, 72],
    desc: 'Control documental, procesos, hallazgos, acciones de mejora e indicadores.',
    features: ['Documentos y procesos', 'Auditorías', 'Hallazgos', 'Acciones correctivas', 'Acciones preventivas', 'Indicadores'],
  },
];

const NUCLEO = ['Usuarios', 'Empresas', 'Sedes', 'Roles', 'Permisos', 'Seguridad'];

const ACTIVIDAD_DEMO = [
  { t: 'Nuevo usuario con rol de coordinador', s: 'Núcleo', c: '#2F8FD1' },
  { t: 'Calibración registrada: desfibrilador', s: 'Biomédica', c: '#22C55E' },
  { t: 'Sede 2 agregada a la empresa', s: 'Núcleo', c: '#2563EB' },
];

// Tablas ilustrativas del módulo Biomédica — datos ficticios, marcados como demo.
const TABS_BIO = [
  { id: 'inv', name: 'Inventario', Icon: Package, hint: 'Equipos registrados por empresa y sede', cols: ['Código', 'Equipo', 'Sede', 'Estado'], rows: [
    ['DEMO-0142', 'Monitor de signos vitales', 'Sede 1', 'Operativo'], ['DEMO-0087', 'Desfibrilador', 'Sede 2', 'Operativo'], ['DEMO-0215', 'Bomba de infusión', 'Sede 1', 'En mantenimiento'], ['DEMO-0031', 'Electrocardiógrafo', 'Sede 3', 'Operativo'], ['DEMO-0198', 'Autoclave', 'Sede 2', 'Fuera de servicio']] },
  { id: 'hv', name: 'Hojas de vida', Icon: FileText, hint: 'Datos técnicos e historial de cada equipo', cols: ['Equipo', 'Marca / modelo', 'Serie', 'Estado'], rows: [
    ['Monitor de signos vitales', 'Marca / Modelo', 'SN-DEMO-01', 'Actualizada'], ['Desfibrilador', 'Marca / Modelo', 'SN-DEMO-02', 'Actualizada'], ['Bomba de infusión', 'Marca / Modelo', 'SN-DEMO-03', 'Pendiente'], ['Electrocardiógrafo', 'Marca / Modelo', 'SN-DEMO-04', 'Actualizada']] },
  { id: 'mt', name: 'Mantenimientos', Icon: Wrench, hint: 'Preventivos y correctivos programados', cols: ['Equipo', 'Tipo', 'Fecha', 'Estado'], rows: [
    ['Bomba de infusión', 'Correctivo', '22/10/2026', 'En curso'], ['Monitor de signos vitales', 'Preventivo', '28/10/2026', 'Programado'], ['Desfibrilador', 'Preventivo', '04/11/2026', 'Programado'], ['Electrocardiógrafo', 'Preventivo', '15/10/2026', 'Completado']] },
  { id: 'cb', name: 'Calibraciones', Icon: Gauge, hint: 'Certificados y fechas de vencimiento', cols: ['Equipo', 'Proveedor', 'Vence', 'Estado'], rows: [
    ['Desfibrilador', 'Proveedor demo', '30/10/2026', 'Por vencer'], ['Monitor de signos vitales', 'Proveedor demo', '12/03/2027', 'Vigente'], ['Electrocardiógrafo', 'Proveedor demo', '01/10/2026', 'Vencida'], ['Bomba de infusión', 'Proveedor demo', '20/06/2027', 'Vigente']] },
  { id: 'doc', name: 'Documentación', Icon: Folder, hint: 'Soportes y archivos asociados a cada equipo', cols: ['Documento', 'Equipo', 'Tipo', 'Estado'], rows: [
    ['Manual de usuario', 'Monitor de signos vitales', 'PDF', 'Cargado'], ['Certificado de calibración', 'Desfibrilador', 'PDF', 'Cargado'], ['Registro sanitario', 'Bomba de infusión', 'PDF', 'Pendiente'], ['Guía rápida', 'Electrocardiógrafo', 'PDF', 'Cargado']] },
  { id: 'al', name: 'Alertas', Icon: Bell, hint: 'Tecnovigilancia y avisos de vencimiento', cols: ['Alerta', 'Equipo', 'Origen', 'Estado'], rows: [
    ['Calibración vencida', 'Electrocardiógrafo', 'Sistema', 'Abierta'], ['Alerta sanitaria (demo)', 'Bomba de infusión', 'Tecnovigilancia', 'En revisión'], ['Mantenimiento próximo', 'Monitor de signos vitales', 'Sistema', 'Cerrada']] },
  { id: 'rp', name: 'Reportes', Icon: ChartColumn, hint: 'Información lista para auditorías y decisiones', cols: ['Reporte', 'Periodo', 'Formato', 'Estado'], rows: [
    ['Inventario general', 'Octubre 2026', 'PDF / Excel', 'Disponible'], ['Mantenimientos del mes', 'Octubre 2026', 'PDF', 'Disponible'], ['Reporte de fallas', 'Octubre 2026', 'Excel', 'En preparación'], ['Hojas de vida', 'Vigentes', 'PDF', 'Disponible']] },
];

// Tablas ilustrativas del módulo Gestión Humana — datos ficticios, marcados como demo.
const TABS_GH = [
  { id: 'col', name: 'Colaboradores', Icon: Users, hint: 'Colaboradores por empresa, con su expediente digital', cols: ['Colaborador', 'Cargo', 'Área', 'Documentación'], rows: [
    ['Colaborador demo 1', 'Coordinador', 'Administración', 'Vigente'], ['Colaborador demo 2', 'Analista', 'Calidad', 'Pendiente'], ['Colaborador demo 3', 'Auxiliar', 'Biomédica', 'Por vencer'], ['Colaborador demo 4', 'Director', 'Operaciones', 'Vigente']] },
  { id: 'ctr', name: 'Contratos', Icon: FileText, hint: 'Renovación automática cada 3 meses, con alarma previa', cols: ['Colaborador', 'Tipo', 'Fin del periodo', 'Estado'], rows: [
    ['Colaborador demo 1', 'Indefinido', '15/01/2027', 'Vigente'], ['Colaborador demo 2', 'Término fijo', '20/12/2026', 'Por vencer'], ['Colaborador demo 3', 'Obra o labor', '02/02/2027', 'Vigente']] },
  { id: 'docs', name: 'Documentos', Icon: Folder, hint: 'Cédula, afiliaciones, certificados y exámenes por enlace', cols: ['Documento', 'Colaborador', 'Formato', 'Estado'], rows: [
    ['Afiliación a EPS', 'Colaborador demo 1', 'PDF', 'Cargado'], ['Examen médico periódico', 'Colaborador demo 3', 'PDF', 'Por vencer'], ['Certificado de antecedentes', 'Colaborador demo 2', 'PDF', 'Pendiente'], ['Acta de grado', 'Colaborador demo 4', 'PDF', 'Cargado']] },
  { id: 'fun', name: 'Funciones del cargo', Icon: Layers, hint: 'Un documento de funciones por cargo', cols: ['Cargo', 'Empresa', 'Formato', 'Estado'], rows: [
    ['Director', 'Empresa demo', 'PDF', 'Disponible'], ['Coordinador', 'Empresa demo', 'PDF', 'Disponible'], ['Analista', 'Empresa demo', 'PDF', 'Disponible'], ['Auxiliar', 'Empresa demo', 'PDF', 'Pendiente']] },
];

// Tablas ilustrativas del módulo Gestión Ambiental — datos ficticios, marcados como demo.
const TABS_AMB = [
  { id: 'doc', name: 'Documentación ambiental', Icon: Folder, hint: '15 categorías: PGIRASA, RH1, manifiestos, auditorías y más', cols: ['Categoría', 'Documento', 'Vencimiento', 'Estado'], rows: [
    ['PGIRASA', 'Plan de gestión 2026', '15/01/2027', 'Vigente'], ['Formato RH1', 'Registro octubre', '—', 'Vigente'], ['Control de plagas', 'Soporte trimestral', '30/10/2026', 'Por vencer'], ['Certificados', 'Disposición final Q3', '—', 'Vigente']] },
  { id: 'res', name: 'Residuos', Icon: Trash2, hint: 'Generación de residuos por área, con soporte y responsable', cols: ['Área', 'Tipo de residuo', 'Cantidad', 'RH1'], rows: [
    ['Urgencias', 'Cortopunzante', '12 kg', 'Sí'], ['Laboratorio', 'Biosanitario', '8 kg', 'Sí'], ['Administración', 'Ordinario', '20 kg', 'No']] },
  { id: 'man', name: 'Manifiestos', Icon: Truck, hint: 'Recolección, transporte y certificado de disposición final', cols: ['N° manifiesto', 'Gestor', 'Residuo', 'Certificado'], rows: [
    ['M-0142', 'Gestor demo S.A.S.', 'Biosanitario', 'Vinculado'], ['M-0087', 'Gestor demo S.A.S.', 'Cortopunzante', 'Pendiente']] },
  { id: 'aud', name: 'Auditorías', Icon: ShieldCheck, hint: 'Hallazgos clasificados y planes de acción con seguimiento', cols: ['Auditoría', 'Hallazgos', 'Abiertos', 'Estado'], rows: [
    ['Auditoría interna Q3', '3', '1', 'En proceso'], ['Auditoría interna Q2', '2', '0', 'Cerrada']] },
];

// Secciones planeadas de los módulos en desarrollo — sin datos.
const TABS_PLANEADAS = {
  sst: [['Inspecciones', Eye], ['Incidentes', Bell], ['Matriz de riesgos', ShieldCheck], ['Planes de acción', Activity], ['Capacitaciones', Layers], ['Indicadores', ChartColumn]],
  cal: [['Documentos', FileText], ['Procesos', Layers], ['Auditorías', Eye], ['Hallazgos', Bell], ['Acciones de mejora', TrendingUp], ['Indicadores', ChartColumn]],
};

const TONOS = { ok: ['#DCFCE7', '#15803D'], warn: ['#FEF3C7', '#B45309'], bad: ['#FEE2E2', '#B91C1C'], info: ['#DBEAFE', '#1D4ED8'] };
const TONO_DE = {
  Operativo: 'ok', Actualizada: 'ok', Completado: 'ok', Vigente: 'ok', Cargado: 'ok', Cerrada: 'ok', Disponible: 'ok',
  'En mantenimiento': 'warn', Pendiente: 'warn', 'En curso': 'warn', 'Por vencer': 'warn', 'En revisión': 'warn',
  Programado: 'info', 'En preparación': 'info',
  'Fuera de servicio': 'bad', Vencida: 'bad', Abierta: 'bad',
};
const tono = (v) => TONOS[TONO_DE[v] || 'info'];

const PASOS = [
  { n: 1, t: 'Centraliza', d: 'Reúne la información de cada área, empresa y sede en un solo lugar.', Icon: Layers },
  { n: 2, t: 'Gestiona', d: 'Organiza actividades, responsables, documentos y vencimientos de cada proceso.', Icon: Wrench },
  { n: 3, t: 'Controla', d: 'Consulta estados, alertas, indicadores y reportes de toda la organización.', Icon: Eye },
];

const BENEFICIOS = [
  { t: 'Centralización de la información', d: 'Todo en un mismo lugar, sin archivos dispersos entre áreas.', Icon: Layers },
  { t: 'Trazabilidad de las actividades', d: 'Quién hizo qué, cuándo y sobre qué equipo o proceso.', Icon: Activity },
  { t: 'Control de usuarios, roles y permisos', d: 'Cada persona ve y edita solo lo que le corresponde.', Icon: ShieldCheck },
  { t: 'Información organizada', d: 'Registros estructurados y fáciles de consultar.', Icon: Database },
  { t: 'Escalabilidad por áreas y sedes', d: 'Nuevas sedes y áreas sin construir sistemas aparte.', Icon: TrendingUp },
  { t: 'Apoyo a la toma de decisiones', d: 'Reportes e indicadores listos cuando los necesitas.', Icon: ChartColumn },
];

const ONDA_CTA = 'M0 110 ' + 'q87.5 -60 175 0 q87.5 60 175 0 '.repeat(4);

// Datos del responsable legal — tomados del RUT de MACROMED S.A.S. (NIT 830.107.855-2),
// cabeza del Grupo Empresarial MACROMED. Si el grupo define otra entidad como responsable
// general más adelante, actualizar solo estas constantes.
const RESPONSABLE = 'MACROMED S.A.S.';
const RESPONSABLE_NIT = '830.107.855-2';
const RESPONSABLE_DIRECCION = 'Carrera 56 # 5C-38, Bogotá D.C., Colombia';
const RESPONSABLE_CORREO = 'contabilidad@grupomacromedips.com.co';
const RESPONSABLE_TELEFONO = '(601) 742 7846';
const EMPRESAS_GRUPO = ['MACROMED S.A.S.', 'MACROMED COOP', 'MEIDE S.A.S.', 'NP MEDICAL IPS S.A.S.', 'DIAGNOSTIK LAB CLINIC', 'AUNAR SALUD S.A.S.', 'DISPOMED SAS'];

// Términos y condiciones de uso, y política de tratamiento de datos personales — contenido
// legal mostrado en el pie de la landing (ver ModalLegal). Avisado al usuario: esto es un
// borrador razonable, no una revisión jurídica; antes de tratarlo como la política oficial y
// vinculante del grupo, debe revisarlo un abogado, en especial por tratarse de datos de salud
// (módulo Gestión Humana), que la ley clasifica como datos sensibles.
const DOCS_LEGALES = {
  terminos: {
    titulo: 'Términos y condiciones de uso',
    secciones: [
      { h: '1. Responsable de la plataforma', p: [
        `La Plataforma Integral de Gestión es operada por ${RESPONSABLE} (NIT ${RESPONSABLE_NIT}), en representación del Grupo Empresarial MACROMED, conformado por ${EMPRESAS_GRUPO.join(', ')}.`,
        `Dirección: ${RESPONSABLE_DIRECCION}. Correo de contacto: ${RESPONSABLE_CORREO}. Teléfono: ${RESPONSABLE_TELEFONO}.`,
      ] },
      { h: '2. Objeto', p: [
        'La plataforma centraliza la gestión de equipos biomédicos, talento humano y, en el futuro, seguridad y salud en el trabajo y calidad, para las empresas del Grupo Empresarial MACROMED y sus usuarios autorizados.',
      ] },
      { h: '3. Acceso y uso', p: [
        'El acceso es exclusivo para personas autorizadas por el Grupo Empresarial MACROMED o por cada empresa cliente, mediante credenciales personales e intransferibles. El usuario es responsable de la confidencialidad de su contraseña y de toda actividad realizada con su cuenta.',
        'Está prohibido usar la plataforma para fines distintos a los autorizados, intentar vulnerar su seguridad, o acceder a información de empresas o usuarios distintos a los propios, salvo que el rol asignado lo permita expresamente.',
      ] },
      { h: '4. Propiedad intelectual', p: [
        'El software, el diseño, las marcas y los contenidos de la plataforma son propiedad del Grupo Empresarial MACROMED o de sus licenciantes. Los datos que cada empresa cliente carga (inventarios, expedientes, documentos) siguen siendo de su propiedad.',
      ] },
      { h: '5. Disponibilidad y responsabilidad', p: [
        'La plataforma se desarrolla por etapas y puede presentar mantenimientos o interrupciones programadas. El Grupo Empresarial MACROMED no garantiza disponibilidad ininterrumpida y no responde por daños derivados de un uso indebido o no autorizado.',
      ] },
      { h: '6. Modificaciones', p: [
        'Estos términos pueden actualizarse para reflejar cambios en la plataforma o en la normativa aplicable. La versión vigente es siempre la publicada en esta página.',
      ] },
      { h: '7. Ley aplicable', p: [
        'Estos términos se rigen por las leyes de la República de Colombia.',
      ] },
    ],
  },
  datos: {
    titulo: 'Política de tratamiento de datos personales',
    secciones: [
      { h: '1. Responsable del tratamiento', p: [
        `${RESPONSABLE} (NIT ${RESPONSABLE_NIT}), en representación del Grupo Empresarial MACROMED (${EMPRESAS_GRUPO.join(', ')}), es responsable del tratamiento de los datos personales que se registran en esta plataforma.`,
        `Dirección: ${RESPONSABLE_DIRECCION}. Correo de contacto: ${RESPONSABLE_CORREO}. Teléfono: ${RESPONSABLE_TELEFONO}.`,
      ] },
      { h: '2. Marco normativo', p: [
        'Esta política se rige por la Ley 1581 de 2012, el Decreto 1377 de 2013 y el Decreto 1074 de 2015 de la República de Colombia, que regulan la protección de datos personales y el derecho de habeas data.',
      ] },
      { h: '3. Datos que se tratan', p: [
        'Datos de identificación y contacto de los usuarios de la plataforma (nombre, correo, rol, empresa).',
        'En el módulo de Gestión Humana: datos de los colaboradores de cada empresa cliente, incluyendo documentos de identidad, contratos, y datos de vacunación — estos últimos son datos de salud, clasificados por la ley como datos sensibles, y se tratan únicamente con la autorización del titular y para los fines propios de la relación laboral.',
      ] },
      { h: '4. Finalidad del tratamiento', p: [
        'Gestionar el acceso y uso de la plataforma, administrar el inventario de equipos biomédicos y su mantenimiento, y administrar el expediente digital de los colaboradores de cada empresa cliente (contratos, documentación, dotación y vacunación), dentro del marco de la relación laboral o contractual correspondiente.',
      ] },
      { h: '5. Derechos del titular (habeas data)', p: [
        'Como titular de datos personales, usted tiene derecho a: conocer, actualizar y rectificar sus datos; solicitar prueba de la autorización otorgada; ser informado sobre el uso dado a sus datos; presentar quejas ante la Superintendencia de Industria y Comercio; revocar la autorización y/o solicitar la supresión del dato, cuando no exista un deber legal o contractual que impida eliminarlo; y acceder de forma gratuita a sus datos personales.',
      ] },
      { h: '6. Cómo ejercer estos derechos', p: [
        `Puede ejercer estos derechos escribiendo a ${RESPONSABLE_CORREO}, indicando su nombre completo, la empresa a la que pertenece, y una descripción clara de su solicitud.`,
      ] },
      { h: '7. Seguridad de la información', p: [
        'El Grupo Empresarial MACROMED aplica medidas técnicas y organizativas razonables para proteger los datos personales contra acceso no autorizado, pérdida o alteración, incluyendo control de acceso por roles y aislamiento de la información entre empresas.',
      ] },
      { h: '8. Vigencia', p: [
        'Esta política rige desde su publicación y permanecerá vigente mientras el Grupo Empresarial MACROMED trate datos personales a través de esta plataforma.',
      ] },
    ],
  },
};

const NAV = [
  { href: '#inicio', label: 'Inicio' },
  { href: '#modulos', label: 'Módulos' },
  { href: '#como-funciona', label: 'Cómo funciona' },
];

/* ------------------------------ piezas ------------------------------ */

// Marca "Cuadrantes": cuatro módulos unidos por un punto central (el núcleo
// común); la intensidad decreciente sugiere el crecimiento por etapas.
function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ flex: 'none' }}>
      <rect x="4" y="4" width="18" height="18" rx="6" fill="#2563EB" />
      <rect x="26" y="4" width="18" height="18" rx="6" fill="#2F8FD1" />
      <rect x="4" y="26" width="18" height="18" rx="6" fill="#2F8FD1" opacity=".55" />
      <rect x="26" y="26" width="18" height="18" rx="6" fill="#2563EB" opacity=".35" />
      <circle cx="24" cy="24" r="6.5" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="3.5" fill="#0B1220" />
    </svg>
  );
}

function EstadoBadge({ live, size = 11 }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: size, fontWeight: 700, padding: '5px 9px', borderRadius: 999, whiteSpace: 'nowrap', ...(live ? { color: '#15803D', background: '#DCFCE7' } : { color: '#B45309', background: '#FEF3C7' }) }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: live ? '#22C55E' : '#F59E0B' }} />
      {live ? 'Activo' : 'En desarrollo'}
    </span>
  );
}

function SectionTitle({ children, center }) {
  return (
    <h2 style={{ ...H, margin: 0, fontWeight: 800, fontSize: 'clamp(34px, 4.4vw, 56px)', lineHeight: 1.05, letterSpacing: '-0.03em', color: '#0B1220', textAlign: center ? 'center' : 'left' }}>
      {children}
    </h2>
  );
}

function Lead({ children, center, style }) {
  return <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: '#475569', textAlign: center ? 'center' : 'left', ...style }}>{children}</p>;
}

/* ------------------------------ página ------------------------------ */

export default function LandingPage({ onIniciarSesion, onReportarFalla }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(null); // null | 'terminos' | 'datos'
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [moduloSel, setModuloSel] = useState('bio');
  const [demoMod, setDemoMod] = useState('bio');
  const [tab, setTab] = useState('inv');
  const rafRef = useRef(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const reducido = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const onHeroMove = (e) => {
    if (reducido || rafRef.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = 0; setTilt({ x, y }); });
  };

  const mockTransform = `rotateY(${(-8 + tilt.x * 10).toFixed(2)}deg) rotateX(${(4 - tilt.y * 8).toFixed(2)}deg)`;
  const parallax = (k) => ({ transition: 'transform .6s cubic-bezier(.2,.7,.2,1)', transform: `translate3d(${(tilt.x * k).toFixed(1)}px, ${(tilt.y * k * 0.7).toFixed(1)}px, 0)` });

  // `id`: el módulo elegido ('bio' | 'gh'); AppInner lo usa para mostrar el login y entrar a ese módulo.
  const irAIniciarSesion = (id) => { setMenuOpen(false); setSelectorOpen(false); onIniciarSesion?.(id); };
  // Antes de iniciar sesión se elige el módulo: solo los activos continúan al login.
  const abrirSelector = () => { setMenuOpen(false); setSelectorOpen(true); };

  const sel = MODULOS.find((m) => m.id === moduloSel) || MODULOS[0];
  const demoMeta = MODULOS.find((m) => m.id === demoMod) || MODULOS[0];
  const tabs = demoMod === 'bio'
    ? TABS_BIO
    : demoMod === 'gh'
    ? TABS_GH
    : demoMod === 'amb'
    ? TABS_AMB
    : TABS_PLANEADAS[demoMod].map(([name, Icon], k) => ({ id: `${demoMod}${k}`, name, Icon, hint: 'Sección planeada para este módulo', planned: true }));
  const tabActiva = tabs.find((t) => t.id === tab) || tabs[0];

  const navBg = scrolled || menuOpen
    ? { padding: '10px 0', background: 'rgba(255,255,255,.9)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid #E2E8F0', boxShadow: '0 10px 30px -18px rgba(37,99,235,.35)' }
    : { padding: '20px 0', background: 'rgba(255,255,255,0)', borderBottom: '1px solid transparent' };

  const btnPrimario = { display: 'inline-flex', alignItems: 'center', gap: 10, background: '#2563EB', color: '#FFFFFF', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700, fontSize: 16, padding: '16px 26px', borderRadius: 14, boxShadow: '0 10px 26px -10px rgba(37,99,235,.6)' };
  const btnSecundario = { display: 'inline-flex', alignItems: 'center', gap: 10, background: '#FFFFFF', color: '#0B1220', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, fontSize: 16, padding: '15px 24px', borderRadius: 14, border: '1px solid #CBD5E1', boxShadow: '0 2px 6px rgba(11,18,32,.05)' };
  const contenedor = { maxWidth: 1240, margin: '0 auto', padding: '120px 24px' };

  return (
    <div className="pig min-h-dvh" style={{ fontFamily: FUENTE, color: '#0B1220', background: '#F8FAFC', overflowX: 'hidden' }}>
      <style>{LANDING_STYLES}</style>

      {/* ===== NAV — fija; se vuelve blanca translúcida al desplazarse ===== */}
      <header style={{ position: 'fixed', left: 0, right: 0, top: 0, zIndex: 50, transition: 'background-color .35s ease, padding .35s ease, box-shadow .35s ease, border-color .35s ease', ...navBg }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}>
          <a href="#inicio" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none', color: '#0B1220' }}>
            <Logo />
            <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
              <span style={{ ...H, fontWeight: 700, fontSize: 16 }}>Plataforma Integral</span>
              <span style={{ fontSize: 12, color: '#64748B' }}>de Gestión</span>
            </span>
          </a>
          <nav className="pig-navlinks" aria-label="Principal" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 15, fontWeight: 500 }}>
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="pig-navl" style={{ color: '#334155', textDecoration: 'none', padding: '10px 14px', borderRadius: 10 }}>{n.label}</a>
            ))}
            <button type="button" onClick={abrirSelector} className="pig-btn pig-bp" style={{ marginLeft: 10, background: '#2563EB', color: '#FFFFFF', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: '11px 20px', borderRadius: 12, fontWeight: 700, fontSize: 15 }}>
              Ingresar
            </button>
          </nav>
          <button type="button" className="pig-burger" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0B1220', cursor: 'pointer' }}>
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
        {menuOpen && (
          <nav aria-label="Menú móvil" className="pig-pop" style={{ maxWidth: 1240, margin: '12px auto 0', padding: '8px 24px 16px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {NAV.map((n, i) => (
              <a key={n.href} href={n.href} onClick={() => setMenuOpen(false)} style={{ color: '#0B1220', textDecoration: 'none', padding: '14px 12px', fontSize: 17, borderBottom: i < NAV.length - 1 ? '1px solid #EEF2F7' : 'none' }}>{n.label}</a>
            ))}
            <button type="button" onClick={abrirSelector} style={{ marginTop: 8, background: '#2563EB', color: '#FFFFFF', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: 15, borderRadius: 12, fontWeight: 700, fontSize: 16 }}>Ingresar</button>
          </nav>
        )}
      </header>

      {/* ===== HERO ===== */}
      <section id="inicio" onMouseMove={onHeroMove} style={{ position: 'relative', isolation: 'isolate', overflow: 'hidden', background: 'radial-gradient(900px 520px at 80% 15%, rgba(37,99,235,.12), transparent 65%), radial-gradient(700px 420px at 5% 90%, rgba(47,143,209,.1), transparent 60%), linear-gradient(180deg, #F5F9FF, #FFFFFF)' }}>
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, backgroundImage: 'linear-gradient(rgba(37,99,235,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(37,99,235,.07) 1px, transparent 1px)', backgroundSize: '56px 56px', WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 60% 40%, #000 20%, transparent 80%)', maskImage: 'radial-gradient(ellipse 70% 60% at 60% 40%, #000 20%, transparent 80%)' }} />
        <div aria-hidden="true" style={{ position: 'absolute', width: 420, height: 420, right: '8%', top: '10%', borderRadius: '50%', background: '#2F8FD1', opacity: 0.13, filter: 'blur(100px)', animation: 'pig-drift 16s ease-in-out infinite', zIndex: -1 }} />

        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '150px 24px 110px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: 64, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
            <span className="pig-rise" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: '#15803D', padding: '7px 14px 7px 10px', borderRadius: 999, background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
              <span style={{ position: 'relative', width: 9, height: 9 }}>
                <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#22C55E' }} />
                <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: '#22C55E', animation: 'pig-ping 1.8s ease-out infinite' }} />
              </span>
              Una plataforma para todas las áreas
            </span>
            <h1 style={{ ...H, margin: 0, fontWeight: 800, fontSize: 'clamp(40px, 4.6vw, 64px)', lineHeight: 1.04, letterSpacing: '-0.035em', color: '#0B1220' }}>
              <span className="pig-rise" style={{ display: 'block', animationDelay: '.1s' }}>Toda tu gestión empresarial.</span>
              <span className="pig-rise" style={{ display: 'block', animationDelay: '.25s', background: 'linear-gradient(90deg, #1D4ED8, #2563EB 45%, #0891B2)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>En un solo lugar.</span>
            </h1>
            <p className="pig-rise" style={{ margin: 0, fontSize: 19, lineHeight: 1.65, color: '#475569', maxWidth: '34em', animationDelay: '.4s' }}>
              Centraliza los procesos de biomédica, talento humano, seguridad y salud en el trabajo y calidad desde una plataforma diseñada para mejorar el control, la trazabilidad y la eficiencia.
            </p>
            <div className="pig-rise" style={{ display: 'flex', flexWrap: 'wrap', gap: 14, animationDelay: '.55s' }}>
              <button type="button" onClick={abrirSelector} className="pig-btn pig-bp" style={btnPrimario}>
                Ingresar a la plataforma <ArrowRight size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={onReportarFalla} className="pig-btn" style={btnSecundario}>
                <Wrench size={18} aria-hidden="true" /> Reportar una falla
              </button>
            </div>
          </div>

          {/* Panel ilustrativo del inicio de la plataforma (datos de demostración). */}
          <div className="pig-rise" role="img" aria-label="Vista ilustrativa del inicio de la plataforma con datos de demostración" style={{ position: 'relative', perspective: 1600, animationDelay: '.35s' }}>
            <div style={{ transformStyle: 'preserve-3d', transition: 'transform .6s cubic-bezier(.2,.7,.2,1)', transform: mockTransform }}>
              <div style={{ borderRadius: 20, background: '#FFFFFF', border: '1px solid #E2E8F0', boxShadow: '0 50px 100px -40px rgba(37,99,235,.4), 0 0 0 1px rgba(37,99,235,.05)', overflow: 'hidden' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '13px 18px', borderBottom: '1px solid #EEF2F7' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ display: 'flex', gap: 6 }}>{[0, 1, 2].map((k) => <span key={k} style={{ width: 10, height: 10, borderRadius: '50%', background: '#E2E8F0' }} />)}</span>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>Inicio de la plataforma</span>
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#0E7490', background: '#ECFEFF', border: '1px solid #A5F3FC', padding: '3px 9px', borderRadius: 999 }}>Datos de demostración</span>
                </div>
                <div style={{ display: 'flex' }}>
                  <div style={{ width: 56, flex: 'none', borderRight: '1px solid #EEF2F7', background: '#F8FAFC', padding: '14px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    {MODULOS.map(({ id, Icon, live, short }) => (
                      <span key={id} title={short} style={{ width: 36, height: 36, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', ...(live ? { color: '#0891B2', background: '#ECFEFF', boxShadow: 'inset 2px 0 0 #2F8FD1' } : { color: '#94A3B8' }) }}>
                        <Icon size={18} aria-hidden="true" />
                      </span>
                    ))}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="pig-pop" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, animationDelay: '.5s' }}>
                      <span style={{ ...H, fontWeight: 700, fontSize: 15 }}>Tus áreas</span>
                      <span style={{ fontSize: 11, color: '#64748B' }}>Empresa demo / Sede 1</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                      {MODULOS.map(({ id, Icon, live, short, c2 }, i) => (
                        <div key={id} className="pig-pop" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 12, minWidth: 0, background: live ? '#ECFEFF' : '#F8FAFC', border: live ? '1px solid #A5F3FC' : '1px dashed #CBD5E1', animationDelay: `${(0.6 + i * 0.12).toFixed(2)}s` }}>
                          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <span style={{ width: 28, height: 28, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c2, background: '#FFFFFF', border: `1px solid ${c2}33` }}><Icon size={16} aria-hidden="true" /></span>
                            <span style={{ fontSize: 10, fontWeight: 700, whiteSpace: 'nowrap', color: live ? '#15803D' : '#B45309' }}>{live ? 'Activo' : 'En desarrollo'}</span>
                          </span>
                          <span style={{ fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{short}</span>
                          <span style={{ fontSize: 11, fontWeight: 600, color: live ? '#0E7490' : '#64748B' }}>{live ? 'Entrar al módulo' : 'Próximamente'}</span>
                        </div>
                      ))}
                    </div>
                    <div className="pig-pop" style={{ borderRadius: 12, background: '#EFF6FF', border: '1px solid #DBEAFE', padding: '11px 12px', display: 'flex', flexDirection: 'column', gap: 8, animationDelay: '1.1s' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#1D4ED8' }}>Núcleo común compartido</span>
                      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {NUCLEO.map((c) => (
                          <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: '#334155', background: '#FFFFFF', border: '1px solid #DBEAFE', padding: '3px 8px', borderRadius: 999 }}>
                            <Check size={10} color="#0891B2" strokeWidth={3} aria-hidden="true" />{c}
                          </span>
                        ))}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span className="pig-pop" style={{ fontSize: 11, color: '#64748B', animationDelay: '1.4s' }}>Actividad reciente</span>
                      {ACTIVIDAD_DEMO.map((a, i) => (
                        <div key={a.t} className="pig-pop" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', borderRadius: 10, background: '#F8FAFC', border: '1px solid #EEF2F7', animationDelay: `${(1.5 + i * 0.15).toFixed(2)}s` }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: a.c }} />
                          <span style={{ flex: 1, minWidth: 0, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.t}</span>
                          <span style={{ fontSize: 11, color: '#64748B', flex: 'none' }}>{a.s}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 6px 2px' }}>
                      <svg viewBox="0 0 300 10" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', left: 18, right: 18, top: 18, width: 'calc(100% - 36px)', height: 10 }}>
                        <line x1="0" y1="5" x2="100" y2="5" stroke="#2F8FD1" strokeWidth="2" strokeDasharray="6 6" vectorEffect="non-scaling-stroke" style={{ animation: 'pig-flow 1s linear infinite' }} />
                        <line x1="100" y1="5" x2="300" y2="5" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" style={{ animation: 'pig-flow 2.6s linear infinite' }} />
                      </svg>
                      {MODULOS.map(({ id, live, tiny }) => (
                        <span key={id} style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, fontSize: 10, color: '#64748B' }}>
                          <span style={{ width: 14, height: 14, borderRadius: '50%', ...(live ? { background: '#2F8FD1', boxShadow: '0 0 0 3px rgba(47,143,209,.18)' } : { background: '#FFFFFF', border: '2px solid #CBD5E1' }) }} />
                          {tiny}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="hidden sm:block" style={{ position: 'absolute', right: -14, top: -22, ...parallax(-30) }}>
              <TarjetaFlotante delay="2s" dur="5s" icono={<Check size={17} strokeWidth={2.5} />} fondo="#DCFCE7" color="#15803D" titulo="Permisos actualizados" sub="Núcleo común" />
            </div>
            <div className="hidden sm:block" style={{ position: 'absolute', left: -26, bottom: -18, ...parallax(26) }}>
              <TarjetaFlotante delay="2.3s" dur="6s" icono={<Clock size={17} />} fondo="#FEF3C7" color="#B45309" titulo="Nuevas áreas en camino" sub="SST y Calidad" />
            </div>
          </div>
        </div>
      </section>

      {/* ===== MÓDULOS — tarjetas seleccionables + panel de información ===== */}
      <section id="modulos" style={{ background: '#FFFFFF', borderTop: '1px solid #EEF2F7' }}>
        <div style={{ ...contenedor, display: 'flex', flexDirection: 'column', gap: 52 }}>
          <div className="pig-rv" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 760 }}>
            <SectionTitle>Cuatro áreas. Una plataforma conectada.</SectionTitle>
            <Lead>Cada área tiene su propio módulo sobre el mismo núcleo. Selecciona una para ver qué incluye y en qué estado está.</Lead>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 480px), 1fr))', gap: 24, alignItems: 'start' }}>
            <div className="pig-rv" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
              {MODULOS.map((m) => {
                const on = m.id === moduloSel;
                return (
                  <button key={m.id} type="button" onClick={() => setModuloSel(m.id)} aria-pressed={on} className="pig-lift"
                    style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 16, padding: 22, borderRadius: 20, minHeight: 150, background: '#FFFFFF', border: `1.5px solid ${on ? m.c2 : '#E2E8F0'}`, boxShadow: on ? `0 0 0 4px ${m.c2}22, 0 24px 48px -28px rgba(37,99,235,.4)` : '0 1px 2px rgba(11,18,32,.05)' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, width: '100%' }}>
                      <span style={{ width: 44, height: 44, borderRadius: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', color: m.c2, background: `${m.c2}14`, border: `1px solid ${m.c2}33` }}><m.Icon size={22} aria-hidden="true" /></span>
                      <EstadoBadge live={m.live} />
                    </span>
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'left' }}>
                      <span style={{ ...H, fontWeight: 700, fontSize: 18, lineHeight: 1.25, color: '#0B1220' }}>{m.name}</span>
                      <span style={{ fontSize: 13, color: '#64748B' }}>{m.area}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div key={sel.id} className="pig-pop" style={{ borderRadius: 24, background: '#FFFFFF', border: '1px solid #E2E8F0', boxShadow: '0 30px 60px -36px rgba(37,99,235,.35)', padding: 32, display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <span style={{ width: 56, height: 56, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', color: '#FFFFFF', background: sel.c2, boxShadow: `0 14px 28px -12px ${sel.c2}` }}><sel.Icon size={26} aria-hidden="true" /></span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ ...H, fontWeight: 800, fontSize: 26, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{sel.name}</span>
                  <span style={{ alignSelf: 'flex-start', fontSize: 13, fontWeight: 700, padding: '4px 10px', borderRadius: 999, ...(sel.live ? { color: '#15803D', background: '#DCFCE7' } : { color: '#B45309', background: '#FEF3C7' }) }}>
                    {sel.live ? 'Activo · disponible hoy' : 'En desarrollo · aún no disponible'}
                  </span>
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 17, lineHeight: 1.6, color: '#475569' }}>{sel.desc}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{sel.live ? 'Funciones disponibles' : 'Funciones planeadas'}</span>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))', gap: 10 }}>
                  {sel.features.map((f) => (
                    <li key={f} style={sel.live
                      ? { display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 600, color: '#0B1220', padding: '11px 14px', borderRadius: 12, background: '#F0FDF4', border: '1px solid #BBF7D0' }
                      : { display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: '#475569', padding: '10px 14px', borderRadius: 12, border: '1px dashed #CBD5E1' }}>
                      {sel.live ? <Check size={16} strokeWidth={2.4} color="#15803D" aria-hidden="true" /> : <Clock size={16} aria-hidden="true" />}{f}
                    </li>
                  ))}
                </ul>
              </div>
              {sel.live ? (
                <button type="button" onClick={() => irAIniciarSesion(sel.id)} className="pig-btn pig-bp" style={{ ...btnPrimario, justifyContent: 'center', padding: '15px 20px' }}>Ingresar al módulo</button>
              ) : (
                <span style={{ textAlign: 'center', fontWeight: 700, fontSize: 15, color: '#B45309', background: '#FEF3C7', borderRadius: 14, padding: '15px 20px' }}>En desarrollo · próximamente</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ===== DEMO POR MÓDULO ===== */}
      <section id="demo" style={{ background: 'radial-gradient(800px 420px at 85% 0%, rgba(37,99,235,.08), transparent 60%), #F1F5F9' }}>
        <div style={{ ...contenedor, display: 'flex', flexDirection: 'column', gap: 40 }}>
          <div className="pig-rv" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))', gap: '20px 64px', alignItems: 'end' }}>
            <SectionTitle>Así se trabaja dentro de cada módulo.</SectionTitle>
            <Lead>Cada área organiza su información en secciones, tablas y estados. Biomédica y Gestión Humana ya funcionan así; las demás áreas seguirán la misma estructura.</Lead>
          </div>
          <div className="pig-rv" role="group" aria-label="Elegir módulo" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {MODULOS.map((m) => {
              const on = m.id === demoMod;
              return (
                <button key={m.id} type="button" aria-pressed={on} className="pig-btn"
                  onClick={() => { setDemoMod(m.id); setTab(m.id === 'bio' ? 'inv' : m.id === 'gh' ? 'col' : m.id === 'amb' ? 'doc' : `${m.id}0`); }}
                  style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 10, padding: '11px 16px', borderRadius: 14, fontSize: 15, fontWeight: 700, ...(on ? { background: '#FFFFFF', color: '#0B1220', border: '1.5px solid #2563EB', boxShadow: '0 0 0 4px rgba(37,99,235,.12)' } : { background: 'rgba(255,255,255,.7)', color: '#334155', border: '1.5px solid #E2E8F0' }) }}>
                  <m.Icon size={18} aria-hidden="true" />{m.short}
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, ...(m.live ? { background: '#DCFCE7', color: '#15803D' } : { background: '#FEF3C7', color: '#B45309' }) }}>{m.live ? 'Activo' : 'En desarrollo'}</span>
                </button>
              );
            })}
          </div>

          <div className="pig-rv" style={{ borderRadius: 24, background: '#FFFFFF', border: '1px solid #E2E8F0', boxShadow: '0 40px 80px -40px rgba(37,99,235,.3)', overflow: 'hidden', display: 'flex', flexWrap: 'wrap' }}>
            <div role="tablist" aria-label={`Secciones del módulo ${demoMeta.name}`} style={{ flex: '1 1 220px', maxWidth: '100%', background: '#F8FAFC', borderRight: '1px solid #E2E8F0', padding: '18px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B', padding: '6px 12px 10px' }}>{demoMeta.name}</span>
              {tabs.map((t) => {
                const on = t.id === tabActiva.id;
                return (
                  <button key={t.id} type="button" role="tab" aria-selected={on} className="pig-tab" onClick={() => setTab(t.id)}
                    style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, fontSize: 15, fontWeight: on ? 700 : 500, ...(on ? { background: '#FFFFFF', color: '#1D4ED8', boxShadow: '0 6px 16px -10px rgba(37,99,235,.5), inset 3px 0 0 #2563EB' } : { color: '#475569' }) }}>
                    <t.Icon size={18} aria-hidden="true" />{t.name}
                  </button>
                );
              })}
            </div>
            <div role="tabpanel" style={{ flex: '999 1 560px', minWidth: 0, padding: 26, display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ ...H, fontWeight: 800, fontSize: 24, letterSpacing: '-0.02em' }}>{tabActiva.name}</span>
                  <span style={{ fontSize: 14, color: '#64748B' }}>{tabActiva.hint}</span>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, padding: '5px 11px', borderRadius: 999, ...(tabActiva.planned ? { color: '#B45309', background: '#FEF3C7' } : { color: '#1D4ED8', background: '#DBEAFE' }) }}>
                  {tabActiva.planned ? 'En desarrollo' : 'Datos de demostración'}
                </span>
              </div>
              {tabActiva.planned ? <SeccionPlaneada /> : <TablaDemo key={tabActiva.id} tab={tabActiva} />}
            </div>
          </div>
          <p className="pig-rv" style={{ margin: 0, fontSize: 14, color: '#64748B' }}>Los registros, fechas y estados de esta vista son ilustrativos y no corresponden a datos reales.</p>
        </div>
      </section>

      {/* ===== CÓMO FUNCIONA ===== */}
      <section id="como-funciona" style={{ background: '#FFFFFF' }}>
        <div style={{ ...contenedor, display: 'flex', flexDirection: 'column', gap: 64 }}>
          <div className="pig-rv" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720 }}>
            <SectionTitle>Cómo funciona</SectionTitle>
            <Lead>Tres pasos que se repiten en cada área: de la información dispersa al control de cada proceso.</Lead>
          </div>
          <div style={{ position: 'relative' }}>
            <div aria-hidden="true" className="pig-pasos-linea" style={{ position: 'absolute', left: 32, right: 'calc(33% - 32px)', top: 31, height: 3, borderRadius: 3, background: '#E2E8F0' }}>
              <div className="pig-fill" style={{ height: '100%', borderRadius: 3, background: 'linear-gradient(90deg, #2563EB, #2F8FD1)' }} />
            </div>
            <ol style={{ position: 'relative', margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 32 }}>
              {PASOS.map(({ n, t, d, Icon }) => (
                <li key={n} className="pig-rv" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <span style={{ width: 64, height: 64, borderRadius: 20, background: 'linear-gradient(135deg, #2563EB, #2F8FD1)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 16px 32px -12px rgba(37,99,235,.55), 0 0 0 8px #FFFFFF' }}><Icon size={28} aria-hidden="true" /></span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#2563EB' }}>Paso {n}</span>
                  <span style={{ ...H, fontWeight: 800, fontSize: 28, letterSpacing: '-0.02em' }}>{t}</span>
                  <span style={{ fontSize: 17, lineHeight: 1.6, color: '#475569', maxWidth: '22em' }}>{d}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ===== TRABAJO REAL ===== */}
      <section id="trabajo-real" style={{ background: '#F8FAFC', borderTop: '1px solid #EEF2F7' }}>
        <div style={{ ...contenedor, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 56, alignItems: 'center' }}>
          <div className="pig-rv" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <SectionTitle>Detrás de cada registro, trabajo técnico real.</SectionTitle>
            <Lead>Cada mantenimiento, calibración y hoja de vida que ves en la plataforma viene de un técnico biomédico revisando el equipo en sitio — la plataforma organiza ese trabajo, no lo reemplaza.</Lead>
          </div>
          <div className="pig-rv" style={{ position: 'relative', minHeight: 360 }}>
            <img src="/landing/tecnico-desfibrilador.jpg" alt="Técnico biomédico revisando un desfibrilador y un analizador de equipos en el taller"
              style={{ position: 'absolute', left: 0, top: 0, width: '78%', borderRadius: 22, boxShadow: '0 40px 80px -40px rgba(11,18,32,.45)', border: '1px solid #E2E8F0' }} />
            <img src="/landing/tecnico-bomba-infusion.jpg" alt="Técnico biomédico calibrando una bomba de infusión con un multímetro y una llave de torque"
              style={{ position: 'absolute', right: 0, bottom: 0, width: '58%', borderRadius: 18, boxShadow: '0 30px 60px -28px rgba(11,18,32,.5)', border: '4px solid #F8FAFC' }} />
          </div>
        </div>
      </section>

      {/* ===== NÚCLEO COMÚN ===== */}
      <section id="nucleo" style={{ position: 'relative', overflow: 'hidden', background: 'radial-gradient(700px 500px at 50% 55%, rgba(47,143,209,.1), transparent 65%), linear-gradient(180deg, #F5F9FF, #EEF5FF)' }}>
        <div style={{ ...contenedor, display: 'flex', flexDirection: 'column', gap: 48 }}>
          <div className="pig-rv" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 760, margin: '0 auto', alignItems: 'center' }}>
            <SectionTitle center>Un núcleo común para todas las áreas</SectionTitle>
            <Lead center>Usuarios, empresas, sedes, roles, permisos y seguridad se configuran una vez y los comparten todos los módulos.</Lead>
          </div>
          <div className="pig-nucleo pig-rv" style={{ position: 'relative', width: '100%', maxWidth: 1040, margin: '0 auto', aspectRatio: '16 / 9' }}>
            <svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
              {MODULOS.map((m) => (
                <line key={m.id} x1="80" y1="45" x2={m.l[0]} y2={m.l[1]} stroke={m.live ? '#2F8FD1' : m.c2} strokeWidth={m.live ? 2.5 : 1.8} strokeDasharray={m.live ? '8 6' : '4 6'} vectorEffect="non-scaling-stroke"
                  style={m.live ? { animation: 'pig-flow .9s linear infinite' } : { animation: 'pig-flow 2.6s linear infinite', opacity: 0.55 }} />
              ))}
            </svg>
            <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: 'clamp(170px, 30%, 300px)', aspectRatio: '1', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div aria-hidden="true" style={{ position: 'absolute', inset: '-8%', borderRadius: '50%', border: '1.5px dashed rgba(37,99,235,.35)', animation: 'pig-spin 40s linear infinite' }} />
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle at 30% 25%, #3B82F6, #1D4ED8 60%, #0E7490)', boxShadow: '0 30px 60px -20px rgba(37,99,235,.55), 0 0 0 10px rgba(255,255,255,.7), 0 0 0 11px rgba(37,99,235,.15)' }} />
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center', padding: '14%' }}>
                <span style={{ ...H, fontWeight: 800, fontSize: 'clamp(15px, 2vw, 22px)', color: '#FFFFFF', lineHeight: 1.1 }}>Núcleo común</span>
                <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
                  {NUCLEO.map((c) => <span key={c} style={{ fontSize: 'clamp(9px, 1.1vw, 12px)', color: '#FFFFFF', background: 'rgba(255,255,255,.16)', border: '1px solid rgba(255,255,255,.3)', padding: '3px 8px', borderRadius: 999 }}>{c}</span>)}
                </span>
              </div>
            </div>
            {MODULOS.map((m) => (
              <div key={m.id} style={{ position: 'absolute', ...m.pos, transform: 'translate(-50%, -50%)', width: 'clamp(132px, 24%, 230px)' }}>
                <div className="pig-lift" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, background: '#FFFFFF', ...(m.live ? { border: '1.5px solid #2F8FD1', boxShadow: '0 14px 32px -18px rgba(47,143,209,.4)' } : { border: '1.5px dashed #CBD5E1', boxShadow: '0 10px 24px -18px rgba(11,18,32,.3)' }) }}>
                  <span style={{ width: 36, height: 36, flex: 'none', borderRadius: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', ...(m.live ? { color: '#FFFFFF', background: '#0891B2' } : { color: m.c2, background: `${m.c2}14` }) }}><m.Icon size={18} aria-hidden="true" /></span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span style={{ fontWeight: 700, fontSize: 'clamp(12px, 1.4vw, 15px)' }}>{m.short}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: m.live ? '#15803D' : '#B45309' }}>{m.live ? 'Activo' : 'En desarrollo'}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== BENEFICIOS ===== */}
      <section id="beneficios" style={{ background: '#F8FAFC', borderTop: '1px solid #EEF2F7' }}>
        <div style={{ ...contenedor, display: 'flex', flexDirection: 'column', gap: 52 }}>
          <div className="pig-rv" style={{ maxWidth: 760 }}><SectionTitle>Beneficios para la organización</SectionTitle></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', borderTop: '1px solid #E2E8F0', borderLeft: '1px solid #E2E8F0', background: '#FFFFFF' }}>
            {BENEFICIOS.map(({ t, d, Icon }) => (
              <div key={t} className="pig-ben pig-rv" style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 32, borderRight: '1px solid #E2E8F0', borderBottom: '1px solid #E2E8F0' }}>
                <span className="pig-bi" style={{ width: 52, height: 52, borderRadius: 16, background: 'linear-gradient(135deg, #EFF6FF, #ECFEFF)', border: '1px solid #DBEAFE', color: '#2563EB', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon size={24} aria-hidden="true" /></span>
                <span style={{ ...H, fontWeight: 700, fontSize: 21, letterSpacing: '-0.01em' }}>{t}</span>
                <span style={{ fontSize: 16, lineHeight: 1.6, color: '#475569' }}>{d}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== CTA FINAL ===== */}
      <section id="acceso" style={{ background: '#F8FAFC', padding: '0 24px 110px' }}>
        <div className="pig-rv" style={{ position: 'relative', isolation: 'isolate', overflow: 'hidden', maxWidth: 1240, margin: '0 auto', borderRadius: 32, background: 'linear-gradient(120deg, #1D4ED8, #2563EB 45%, #0E7490)', color: '#FFFFFF', boxShadow: '0 40px 80px -40px rgba(37,99,235,.6)' }}>
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, background: 'radial-gradient(500px 260px at 85% 10%, rgba(47,143,209,.16), transparent 70%)' }} />
          <svg viewBox="0 0 1400 200" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 20, width: '100%', height: 150, zIndex: -1, opacity: 0.35 }}>
            <path d={ONDA_CTA} pathLength="1000" fill="none" stroke="#FFFFFF" strokeWidth="2" vectorEffect="non-scaling-stroke" style={{ strokeDasharray: '650 350', animation: 'pig-sweep 6s linear infinite' }} />
          </svg>
          <div style={{ maxWidth: 820, margin: '0 auto', padding: 'clamp(56px, 8vw, 104px) 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 22 }}>
            <h2 style={{ ...H, margin: 0, fontWeight: 800, fontSize: 'clamp(34px, 4.8vw, 60px)', lineHeight: 1.05, letterSpacing: '-0.035em' }}>Tu organización, más conectada y bajo control.</h2>
            <p style={{ margin: 0, fontSize: 19, fontWeight: 500, lineHeight: 1.6 }}>Accede a tus herramientas de gestión desde un solo lugar.</p>
            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <button type="button" onClick={abrirSelector} className="pig-btn" style={{ ...btnPrimario, background: '#FFFFFF', color: '#1D4ED8', fontSize: 17, padding: '18px 34px', boxShadow: '0 20px 40px -16px rgba(11,18,32,.45)' }}>
                Iniciar sesión <ArrowRight size={18} aria-hidden="true" />
              </button>
              <button type="button" onClick={onReportarFalla} className="pig-btn" style={{ ...btnSecundario, background: 'rgba(255,255,255,.1)', color: '#FFFFFF', border: '1.5px solid rgba(255,255,255,.55)', boxShadow: 'none', padding: '17px 28px', fontSize: 17 }}>
                <Wrench size={18} aria-hidden="true" /> Reportar una falla
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>¿Eres coordinador de sede? Reporta una falla sin necesidad de iniciar sesión.</p>
          </div>
        </div>
      </section>

      {selectorOpen && <SelectorModulos onClose={() => setSelectorOpen(false)} onElegir={irAIniciarSesion} />}
      {legalOpen && <ModalLegal doc={legalOpen} onClose={() => setLegalOpen(null)} />}

      <footer style={{ background: '#FFFFFF', borderTop: '1px solid #E2E8F0', color: '#64748B' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '28px 24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: 14 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Logo size={28} />
            <span style={{ ...H, fontWeight: 700, color: '#0B1220' }}>Plataforma Integral de Gestión</span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <button type="button" onClick={onReportarFalla} style={{ all: 'unset', cursor: 'pointer', fontWeight: 600, color: '#475569' }}>Reportar una falla</button>
            <button type="button" onClick={abrirSelector} style={{ all: 'unset', cursor: 'pointer', fontWeight: 600, color: '#475569' }}>Iniciar sesión</button>
            <span style={{ color: '#94A3B8' }}>Versión 2.0</span>
          </span>
        </div>
        <div style={{ borderTop: '1px solid #EEF2F7' }}>
          <div style={{ maxWidth: 1240, margin: '0 auto', padding: '16px 24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ color: '#94A3B8' }}>© {new Date().getFullYear()} Grupo Empresarial MACROMED. Todos los derechos reservados.</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setLegalOpen('terminos')} style={{ all: 'unset', cursor: 'pointer', fontWeight: 600, color: '#475569' }}>Términos y condiciones</button>
              <button type="button" onClick={() => setLegalOpen('datos')} style={{ all: 'unset', cursor: 'pointer', fontWeight: 600, color: '#475569' }}>Tratamiento de datos personales</button>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/* ------------------------------ subcomponentes ------------------------------ */

// Selector de módulo previo al inicio de sesión. Solo los módulos activos
// continúan a LoginScreen; los que están en desarrollo se muestran deshabilitados.
function SelectorModulos({ onClose, onElegir }) {
  const primerBoton = useRef(null);
  useEffect(() => {
    const previo = document.activeElement;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    primerBoton.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflowPrevio;
      previo?.focus?.();
    };
  }, [onClose]);

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(11,18,32,.45)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, animation: 'pig-pop .25s ease both' }}>
      <div role="dialog" aria-modal="true" aria-labelledby="pig-selector-titulo" onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 640, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', background: '#FFFFFF', borderRadius: 24, boxShadow: '0 40px 100px -30px rgba(11,18,32,.6)', padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h2 id="pig-selector-titulo" style={{ ...H, margin: 0, fontWeight: 800, fontSize: 26, letterSpacing: '-0.02em' }}>¿A qué módulo quieres ingresar?</h2>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: '#475569' }}>Elige el área y después inicia sesión con tu usuario.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" style={{ width: 40, height: 40, flex: 'none', borderRadius: 12, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0B1220', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
          {MODULOS.map((m, i) => (
            <button key={m.id} type="button" ref={m.live ? primerBoton : undefined} disabled={!m.live}
              onClick={m.live ? () => onElegir(m.id) : undefined} className={m.live ? 'pig-lift' : undefined}
              aria-label={m.live ? `${m.name}: iniciar sesión` : `${m.name}: en desarrollo, aún no disponible`}
              style={{ all: 'unset', boxSizing: 'border-box', cursor: m.live ? 'pointer' : 'not-allowed', display: 'flex', flexDirection: 'column', gap: 14, padding: 18, borderRadius: 18, animation: `pig-pop .35s ease ${(0.05 + i * 0.06).toFixed(2)}s both`,
                ...(m.live ? { background: '#FFFFFF', border: '1.5px solid #2F8FD1', boxShadow: '0 16px 36px -22px rgba(8,145,178,.45)' } : { background: '#F8FAFC', border: '1.5px dashed #CBD5E1' }) }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 42, height: 42, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', ...(m.live ? { color: '#FFFFFF', background: m.c2 } : { color: '#94A3B8', background: '#EEF2F7' }) }}><m.Icon size={21} aria-hidden="true" /></span>
                <EstadoBadge live={m.live} />
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ ...H, fontWeight: 700, fontSize: 17, color: m.live ? '#0B1220' : '#64748B' }}>{m.name}</span>
                <span style={{ fontSize: 13, color: '#64748B' }}>{m.area}</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: m.live ? '#2563EB' : '#94A3B8' }}>
                {m.live ? <>Iniciar sesión <ArrowRight size={16} aria-hidden="true" /></> : 'Próximamente'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Modal con el texto legal (términos y condiciones, o tratamiento de datos personales) —
// mismo patrón de diálogo que SelectorModulos (overlay, Escape para cerrar, foco inicial).
function ModalLegal({ doc, onClose }) {
  const cerrarBoton = useRef(null);
  const data = DOCS_LEGALES[doc];
  useEffect(() => {
    const previo = document.activeElement;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cerrarBoton.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflowPrevio;
      previo?.focus?.();
    };
  }, [onClose]);

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(11,18,32,.45)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, animation: 'pig-pop .25s ease both' }}>
      <div role="dialog" aria-modal="true" aria-labelledby="pig-legal-titulo" onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 720, maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', background: '#FFFFFF', borderRadius: 24, boxShadow: '0 40px 100px -30px rgba(11,18,32,.6)', padding: 32, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
          <h2 id="pig-legal-titulo" style={{ ...H, margin: 0, fontWeight: 800, fontSize: 24, letterSpacing: '-0.02em' }}>{data.titulo}</h2>
          <button ref={cerrarBoton} type="button" onClick={onClose} aria-label="Cerrar" style={{ width: 40, height: 40, flex: 'none', borderRadius: 12, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#0B1220', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {data.secciones.map((s) => (
            <div key={s.h} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <h3 style={{ ...H, margin: 0, fontWeight: 700, fontSize: 15, color: '#0B1220' }}>{s.h}</h3>
              {s.p.map((parrafo, i) => (
                <p key={i} style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#475569' }}>{parrafo}</p>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TarjetaFlotante({ delay, dur, icono, fondo, color, titulo, sub }) {
  return (
    <div style={{ animation: `pig-floaty ${dur} ease-in-out infinite, pig-pop .6s ease ${delay} both`, display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderRadius: 14, background: '#FFFFFF', border: '1px solid #E2E8F0', boxShadow: '0 24px 50px -20px rgba(37,99,235,.4)' }}>
      <span style={{ width: 32, height: 32, borderRadius: 10, background: fondo, color, display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">{icono}</span>
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontWeight: 700, fontSize: 13 }}>{titulo}</span>
        <span style={{ fontSize: 11, color: '#64748B' }}>{sub}</span>
      </span>
    </div>
  );
}

function TablaDemo({ tab }) {
  const conteo = {};
  tab.rows.forEach((r) => { const v = r[r.length - 1]; conteo[v] = (conteo[v] || 0) + 1; });
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {Object.entries(conteo).map(([estado, n]) => (
          <div key={estado} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', background: tono(estado)[1] }} />
            <span style={{ fontSize: 13, color: '#475569' }}>{estado}</span>
            <span style={{ ...H, fontWeight: 800, fontSize: 18 }}>{n}</span>
          </div>
        ))}
      </div>
      <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: 14 }}>
        <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ background: '#F8FAFC' }}>
              {tab.cols.map((c) => <th key={c} scope="col" style={{ textAlign: 'left', fontWeight: 700, fontSize: 12, color: '#64748B', padding: '12px 16px', borderBottom: '1px solid #E2E8F0' }}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {tab.rows.map((r, ri) => (
              <tr key={r.join('|')} className="pig-pop" style={{ animationDelay: `${(ri * 0.07).toFixed(2)}s` }}>
                {r.map((v, ci) => {
                  const ultimo = ci === r.length - 1;
                  const [bg, fg] = tono(v);
                  return (
                    <td key={ci} style={{ padding: '13px 16px', borderBottom: '1px solid #F1F5F9' }}>
                      {ultimo
                        ? <span style={{ display: 'inline-flex', fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, whiteSpace: 'nowrap', background: bg, color: fg }}>{v}</span>
                        : <span style={ci === 0 ? { fontWeight: 600 } : { color: '#475569' }}>{v}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function SeccionPlaneada() {
  const anchos = [['60%', '80%', '50%', '70%'], ['70%', '65%', '45%', '60%'], ['55%', '85%', '55%', '70%'], ['65%', '70%', '40%', '60%']];
  return (
    <div style={{ border: '1.5px dashed #CBD5E1', borderRadius: 14, padding: 24, display: 'flex', flexDirection: 'column', gap: 16, background: '#F8FAFC' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, fontSize: 15, color: '#B45309' }}><Clock size={18} aria-hidden="true" />Sección en desarrollo, aún no disponible</span>
      <span style={{ fontSize: 15, lineHeight: 1.6, color: '#475569', maxWidth: '42em' }}>Cuando el módulo entre en operación, esta sección tendrá la misma estructura de tablas, estados y reportes que ya usa Biomédica.</span>
      <div aria-hidden="true" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {anchos.map((fila, k) => (
          <div key={k} style={{ display: 'grid', gridTemplateColumns: '1.2fr 2fr 1fr 0.8fr', gap: 14 }}>
            {fila.map((w, j) => (
              <span key={j} style={{ display: 'block', height: 12, borderRadius: 6, width: w, background: 'linear-gradient(90deg,#E2E8F0 25%,#F1F5F9 50%,#E2E8F0 75%)', backgroundSize: '200% 100%', animation: `pig-shimmer 1.8s linear ${(k * 0.15).toFixed(2)}s infinite` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

