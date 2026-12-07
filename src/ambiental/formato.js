// src/ambiental/formato.js
// Etiquetas, colores de estado y utilidades de formato del módulo Gestión Ambiental.

export const COLOR_AMBIENTAL = '#15803D'; // verde bosque: texto y botones (contraste AA sobre blanco)
export const COLOR_AMBIENTAL_CLARO = '#22C55E'; // verde: degradados y acentos
const VERDE = '#16A34A';
const AMBAR = '#D97706';
const ROJO = '#DC2626';
const AZUL = '#2563EB';
const GRIS = '#64748B';

export const ESTADO_DOCUMENTO = {
  vigente: { label: 'Vigente', color: VERDE },
  por_vencer: { label: 'Por vencer', color: AMBAR },
  vencido: { label: 'Vencido', color: ROJO },
  pendiente: { label: 'Pendiente de cargar', color: ROJO },
  en_revision: { label: 'En revisión', color: AZUL },
  rechazado: { label: 'Rechazado', color: ROJO },
  no_aplica: { label: 'No aplica', color: GRIS },
  archivado: { label: 'Archivado', color: GRIS },
};
export const ESTADO_CATEGORIA = {
  vigente: { label: 'Vigente', color: VERDE },
  por_vencer: { label: 'Por vencer', color: AMBAR },
  vencido: { label: 'Vencido', color: ROJO },
  pendiente: { label: 'Pendiente de cargar', color: ROJO },
  rechazado: { label: 'Rechazado', color: ROJO },
  no_aplica: { label: 'No aplica', color: GRIS },
  sin_documentos: { label: 'Sin documentos', color: GRIS },
};
export const CLASIFICACION_HALLAZGO = {
  no_conformidad_mayor: { label: 'No conformidad mayor', color: ROJO },
  no_conformidad_menor: { label: 'No conformidad menor', color: AMBAR },
  observacion: { label: 'Observación', color: AZUL },
  oportunidad_mejora: { label: 'Oportunidad de mejora', color: VERDE },
};
export const ESTADO_HALLAZGO = {
  abierto: { label: 'Abierto', color: ROJO },
  en_proceso: { label: 'En proceso', color: AMBAR },
  pendiente_verificacion: { label: 'Pendiente de verificación', color: AZUL },
  cerrado: { label: 'Cerrado', color: VERDE },
};
export const ESTADO_PLAN = {
  pendiente: { label: 'Pendiente', color: ROJO },
  en_proceso: { label: 'En proceso', color: AMBAR },
  completado: { label: 'Completado', color: VERDE },
};
export const ESTADO_ACTIVIDAD = {
  programada: { label: 'Programada', color: AMBAR },
  ejecutada: { label: 'Ejecutada', color: VERDE },
};
export const NIVEL_ALERTA = {
  rojo: { color: ROJO, label: 'Crítica' },
  amarillo: { color: AMBAR, label: 'Atención' },
};

export const TIPO_ACTIVIDAD_LABEL = {
  lavado_tanques: 'Lavado de tanques',
  control_plagas: 'Control de plagas',
  limpieza_desinfeccion: 'Limpieza y desinfección',
  ruta_sanitaria: 'Ruta sanitaria',
  vertimientos: 'Vertimientos',
  otra: 'Otra actividad',
};
export const UNIDADES_RESIDUO = ['kg', 'ton', 'L', 'unidades'];
export const CLASIFICACIONES_HALLAZGO = Object.keys(CLASIFICACION_HALLAZGO);
export const ESTADOS_HALLAZGO = Object.keys(ESTADO_HALLAZGO);
export const TIPOS_ACTIVIDAD = Object.keys(TIPO_ACTIVIDAD_LABEL);

export function fmtFecha(iso) {
  if (!iso) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(iso)) return iso;
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : String(iso);
}

export function colorPorTexto(texto) {
  const paleta = ['#15803D', '#0D9488', '#2563EB', '#CA8A04', '#7C3AED', '#0891B2', '#DB2777', '#EA580C'];
  let h = 0;
  for (const ch of String(texto)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return paleta[h % paleta.length];
}

// Documentos por enlace, como en el CMMS biomédico y Gestión Humana: el archivo vive en
// Drive/OneDrive/SharePoint y la plataforma solo guarda la URL.
export function esUrlValida(valor) {
  try {
    const u = new URL((valor || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
export function abrirEnlace(url) {
  const limpia = (url || '').trim();
  if (esUrlValida(limpia)) window.open(limpia, '_blank', 'noopener,noreferrer');
}
