// lib/ambiental.js
// Módulo GESTIÓN AMBIENTAL: reglas de negocio y almacenamiento. Lo usa api/ambiental.js; vive
// fuera de api/ para no exponerse como endpoint (mismo motivo que lib/rrhh.js).
//
// ALMACENAMIENTO (patrón "un registro por clave" de lib/coleccion-por-clave.js — obligatorio
// aquí porque varias de estas colecciones pueden crecer mucho con el tiempo, como ya pasó con
// equipos/personal/reportesFalla: un arreglo único bajo una sola clave terminó topando el
// límite de 10 MB de Upstash, tanto al escribir como al leer):
//   cmms:ambiental:documentos:ids / :item:<id>    → documentos de las 15 categorías
//   cmms:ambiental:residuos:ids / :item:<id>       → generación de residuos (incluye RH1)
//   cmms:ambiental:gestores:ids / :item:<id>       → catálogo de gestores/proveedores
//   cmms:ambiental:manifiestos:ids / :item:<id>    → manifiestos + su certificado de disposición
//   cmms:ambiental:auditorias:ids / :item:<id>     → auditorías (hallazgos y planes anidados,
//                                                     igual que RRHH anida documentos/vacunas
//                                                     dentro del expediente: una auditoría
//                                                     entera es su propio registro)
//   cmms:ambiental:actividades:ids / :item:<id>    → actividades periódicas (lavado de
//                                                     tanques, control de plagas, limpieza y
//                                                     desinfección, ruta sanitaria, vertimientos)
//   cmms:ambiental:historial:ids / :item:<id>      → trazabilidad transversal (qué se hizo,
//                                                     sobre qué entidad, quién y cuándo)
//
// MULTIEMPRESA: cada registro lleva `empresa` (empresa_id) y solo se lee/escribe si el usuario
// tiene acceso a esa empresa (lib/tenancy.js) — un id ajeno responde 404, nunca 403 (anti-IDOR,
// igual que el resto de la plataforma).
//
// ARCHIVOS: igual que Biomédica/RRHH — nunca se sube el archivo, solo se guarda su ENLACE
// externo (Drive/OneDrive/SharePoint/Dropbox), validado con enlace() más abajo.
//
// ALERTAS: se CALCULAN al leer (igual que calcularAlertas de lib/rrhh.js), nunca se guardan
// como registros aparte — así no hay que preocuparse por "no duplicar una alerta ya emitida":
// no existe tal cosa, se vuelve a derivar de las fechas cada vez. Los umbrales (30/15/7/0 días)
// son los que pide la especificación; quedan como constantes fáciles de ajustar.

import crypto from 'node:crypto';
import { HttpError } from './http.js';
import { canAccessEmpresa } from './tenancy.js';
import { crearColeccionPorClave } from './coleccion-por-clave.js';
import { getEmpresa, sedesDeModulo } from './empresas.js';

/* ---------------------------------------------------------------- */
/* CATÁLOGOS FIJOS                                                   */
/* ---------------------------------------------------------------- */

// Las 15 categorías documentales de la especificación, usadas SOLO como datos de siembra de
// la colección administrable `ambiental:categorias` (ver más abajo, sección "CATEGORÍAS
// DOCUMENTALES") — antes vivían como una constante fija; ahora son el punto de partida de un
// catálogo que un SUPER_ADMIN puede editar/ampliar sin tocar código. El `id` es estable (se usa
// como clave foránea desde cada documento) — el orden es el de presentación en la cuadrícula.
// `alcance: 'sede'` refleja la estructura real confirmada en OneDrive (Empresa → Sede →
// Gestión Ambiental → estas 15 carpetas): cada una vive dentro de una sede concreta, salvo que
// el administrador la reconfigure como `'empresa'` para un documento que aplica a toda la empresa.
const CATEGORIAS_DOCUMENTALES_DEFECTO = [
  { id: 'contrato_gestor', codigo: 'CAT-01', nombre: 'Contrato gestor de residuos', descripcion: 'Contrato vigente con el gestor autorizado para la recolección y disposición de residuos.', alcance: 'sede' },
  { id: 'pgirasa', codigo: 'CAT-02', nombre: 'PGIRASA', descripcion: 'Plan de Gestión Integral de Residuos Generados en la Atención en Salud y Otras Actividades.', alcance: 'sede' },
  { id: 'concepto_higienico', codigo: 'CAT-03', nombre: 'Concepto higiénico sanitario', descripcion: 'Concepto emitido por la autoridad sanitaria sobre las condiciones del establecimiento.', alcance: 'sede' },
  { id: 'plan_saneamiento', codigo: 'CAT-04', nombre: 'Plan de saneamiento básico', descripcion: 'Plan de saneamiento básico de la sede.', alcance: 'sede' },
  { id: 'procedimiento_limpieza', codigo: 'CAT-05', nombre: 'Procedimiento técnico de limpieza y desinfección', descripcion: 'Procedimiento documentado de limpieza y desinfección.', alcance: 'sede' },
  { id: 'lavado_tanques', codigo: 'CAT-06', nombre: 'Lavado de tanques', descripcion: 'Soportes del lavado periódico de tanques de almacenamiento de agua.', alcance: 'sede' },
  { id: 'control_plagas', codigo: 'CAT-07', nombre: 'Control de plagas', descripcion: 'Soportes del control de plagas realizado por proveedor autorizado.', alcance: 'sede' },
  { id: 'rh1', codigo: 'CAT-08', nombre: 'Formato RH1', descripcion: 'Registro de generación de residuos hospitalarios y similares (RH1).', alcance: 'sede' },
  { id: 'manifiestos', codigo: 'CAT-09', nombre: 'Manifiestos', descripcion: 'Manifiestos de recolección y transporte de residuos.', alcance: 'sede' },
  { id: 'ruta_sanitaria', codigo: 'CAT-10', nombre: 'Plano ruta sanitaria', descripcion: 'Plano de la ruta sanitaria interna de residuos.', alcance: 'sede' },
  { id: 'vertimientos', codigo: 'CAT-11', nombre: 'Vertimientos', descripcion: 'Seguimiento y permisos de vertimientos.', alcance: 'sede' },
  { id: 'sirho', codigo: 'CAT-12', nombre: 'SIRHO', descripcion: 'Reporte al Sistema de Información de Residuos Hospitalarios.', alcance: 'sede' },
  { id: 'certificados_disposicion', codigo: 'CAT-13', nombre: 'Certificados de disposición final', descripcion: 'Certificados de disposición final emitidos por el gestor.', alcance: 'sede' },
  { id: 'auditorias', codigo: 'CAT-14', nombre: 'Auditorías', descripcion: 'Informes de auditoría ambiental.', alcance: 'sede' },
  { id: 'rua', codigo: 'CAT-15', nombre: 'Reporte de RUA', descripcion: 'Reporte Único Ambiental.', alcance: 'empresa' },
];
export const ALCANCES_CATEGORIA = ['empresa', 'sede'];

export const ESTADOS_DOCUMENTO = ['vigente', 'por_vencer', 'vencido', 'pendiente', 'en_revision', 'rechazado', 'no_aplica', 'archivado'];
export const TIPOS_ACTIVIDAD = ['lavado_tanques', 'control_plagas', 'limpieza_desinfeccion', 'ruta_sanitaria', 'vertimientos', 'otra'];
export const CLASIFICACIONES_HALLAZGO = ['no_conformidad_mayor', 'no_conformidad_menor', 'observacion', 'oportunidad_mejora'];
export const ESTADOS_HALLAZGO = ['abierto', 'en_proceso', 'pendiente_verificacion', 'cerrado'];
export const UNIDADES_RESIDUO = ['kg', 'ton', 'L', 'unidades'];
export const ALERTA_UMBRALES_DIAS = [30, 15, 7, 0];

/* ---------------------------------------------------------------- */
/* FECHAS (mismo criterio que lib/rrhh.js: "hoy" en zona horaria de Colombia) */
/* ---------------------------------------------------------------- */
export const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

export function diasHasta(fechaISO, hoy = hoyISO()) {
  if (!fechaISO) return null;
  return Math.round((Date.parse(`${fechaISO}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86400000);
}

/* ---------------------------------------------------------------- */
/* VALIDACIÓN (whitelist estricta — nada del cliente se guarda tal cual) */
/* ---------------------------------------------------------------- */
const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

function texto(v, max, campo, { requerido = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (requerido) throw new HttpError(422, 'Faltan datos obligatorios.', { [campo]: 'Campo obligatorio.' });
    return '';
  }
  if (typeof v !== 'string' && typeof v !== 'number') throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: 'Valor no válido.' });
  const limpio = String(v).trim();
  if (requerido && !limpio) throw new HttpError(422, 'Faltan datos obligatorios.', { [campo]: 'Campo obligatorio.' });
  if (limpio.length > max) throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: `Máximo ${max} caracteres.` });
  return limpio;
}

function fecha(v, campo, { requerido = false } = {}) {
  if (!v) {
    if (requerido) throw new HttpError(422, 'Faltan datos obligatorios.', { [campo]: 'Campo obligatorio.' });
    return null;
  }
  if (typeof v !== 'string' || !FECHA_RE.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) {
    throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: 'Fecha no válida.' });
  }
  return v;
}

function opcion(v, opciones, campo, { requerido = true } = {}) {
  if (!v && !requerido) return '';
  if (!opciones.includes(v)) throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: 'Opción no válida.' });
  return v;
}

function numero(v, campo, { min = 0, max = 10_000_000 } = {}) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: 'Número no válido.' });
  return n;
}

const nuevoId = (prefijo) => `${prefijo}_${crypto.randomBytes(8).toString('hex')}`;

/* ---------------------------------------------------------------- */
/* ENLACES A DOCUMENTOS (Drive/OneDrive/SharePoint/Dropbox — nunca se sube el archivo) */
/* ---------------------------------------------------------------- */
function nombreDesdeUrl(url) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host.includes('drive.google') || host.includes('docs.google')) return 'Google Drive';
  if (host.includes('sharepoint')) return 'SharePoint';
  if (host.includes('onedrive') || host.includes('1drv.ms')) return 'OneDrive';
  if (host.includes('dropbox')) return 'Dropbox';
  return host;
}

/** Enlace a un documento: solo http(s) (nunca javascript:, data:, etc.) — mismo validador que lib/rrhh.js. */
function enlace(v, campo = 'url', { requerido = false } = {}) {
  const limpio = typeof v === 'string' ? v.trim() : '';
  if (!limpio) {
    if (requerido) throw new HttpError(422, 'Faltan datos obligatorios.', { [campo]: 'Campo obligatorio.' });
    return null;
  }
  let u;
  try { u = new URL(limpio); } catch { u = null; }
  if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:') || limpio.length > 2000) {
    throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: 'Ingresa un enlace válido que empiece por https://' });
  }
  return { nombre: nombreDesdeUrl(limpio), url: limpio, fechaCarga: hoyISO() };
}

/* ---------------------------------------------------------------- */
/* HISTORIAL / TRAZABILIDAD (transversal a todas las entidades)      */
/* ---------------------------------------------------------------- */
const historial = crearColeccionPorClave('ambiental:historial');

export async function registrarHistorial({ empresa, entidad, entidadId, accion, detalle, usuario }) {
  await historial.set({
    id: nuevoId('his'), empresa, entidad, entidadId, accion, detalle: detalle || '', usuario: usuario || 'sistema',
    fecha: new Date().toISOString(),
  });
}

export async function listarHistorial(ctx, { empresa, entidad, entidadId } = {}) {
  const todo = await historial.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todo
    .filter(h => h && canAccessEmpresa(ctx, h.empresa) && (!empresaFiltro || h.empresa === empresaFiltro)
      && (!entidad || h.entidad === entidad) && (!entidadId || h.entidadId === entidadId))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/* ---------------------------------------------------------------- */
/* CATEGORÍAS DOCUMENTALES (administrable — antes una constante fija) */
/* ---------------------------------------------------------------- */
// GLOBAL (no por empresa): la evidencia real en OneDrive muestra las mismas categorías para
// todas las sedes/empresas, así que no hay razón para duplicar el catálogo por empresa; lo que
// sí varía por documento concreto es su `empresa`/`sede` (ver sección DOCUMENTOS). Administrarlo
// (crear/editar/activar/desactivar) es SUPER_ADMIN-only — se exige en api/ambiental.js, igual
// que el resto de catálogos de plataforma (lib/empresas.js).
const categoriasColeccion = crearColeccionPorClave('ambiental:categorias');
export const CATEGORIAS_AMBIENTAL_IDS_KEY = categoriasColeccion.idsKey;
export const categoriaAmbientalItemKey = categoriasColeccion.itemKey;

function datosCategoria(datos, { parcial = false } = {}) {
  const out = {};
  const incluye = (campo) => !parcial || datos[campo] !== undefined;
  if (incluye('nombre')) out.nombre = texto(datos.nombre, 160, 'nombre', { requerido: true });
  if (incluye('codigo')) out.codigo = texto(datos.codigo, 30, 'codigo');
  if (incluye('descripcion')) out.descripcion = texto(datos.descripcion, 1000, 'descripcion');
  if (incluye('alcance')) out.alcance = opcion(datos.alcance || 'sede', ALCANCES_CATEGORIA, 'alcance');
  if (incluye('periodicidad')) out.periodicidad = texto(datos.periodicidad, 60, 'periodicidad');
  if (incluye('exigeVencimiento')) out.exigeVencimiento = !!datos.exigeVencimiento;
  if (incluye('camposObligatorios')) {
    out.camposObligatorios = Array.isArray(datos.camposObligatorios)
      ? datos.camposObligatorios.map(c => texto(c, 60, 'camposObligatorios')).filter(Boolean)
      : [];
  }
  if (incluye('documentosEsperados')) out.documentosEsperados = texto(datos.documentosEsperados, 1000, 'documentosEsperados');
  if (incluye('responsable')) out.responsable = texto(datos.responsable, 120, 'responsable');
  if (incluye('reglasCumplimiento')) out.reglasCumplimiento = texto(datos.reglasCumplimiento, 1000, 'reglasCumplimiento');
  return out;
}

/** Catálogo vigente, ordenado para presentación. `incluirInactivas`: para la pantalla de administración (ver todo, no solo lo usable hoy). */
export async function listarCategorias({ incluirInactivas = false } = {}) {
  const todas = await categoriasColeccion.list();
  const visibles = incluirInactivas ? todas : todas.filter(c => c.activa !== false);
  return visibles.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre));
}

export async function obtenerCategoria(id) {
  if (typeof id !== 'string' || !id) return null;
  return (await categoriasColeccion.get(id)) || null;
}

/** Crea una categoría nueva (ampliar el catálogo sin tocar código, p. ej. una categoría adicional que no estaba en las 15 iniciales). */
export async function crearCategoria(datos, usuario) {
  const base = datosCategoria(datos);
  const idPedido = typeof datos.id === 'string' ? datos.id.trim().toLowerCase() : '';
  if (idPedido && !/^[a-z0-9_]{2,40}$/.test(idPedido)) {
    throw new HttpError(422, 'Identificador no válido.', { id: 'Usa solo minúsculas, números y guion bajo.' });
  }
  const id = idPedido || nuevoId('cat');
  if (await categoriasColeccion.get(id)) throw new HttpError(409, 'Ya existe una categoría con ese identificador.', { id: 'Identificador ya usado.' });
  const todas = await categoriasColeccion.list();
  const ahora = new Date().toISOString();
  const categoria = {
    id, ...base,
    activa: true,
    orden: todas.length ? Math.max(...todas.map(c => c.orden ?? 0)) + 1 : 0,
    created_at: ahora, created_by: usuario, updated_at: ahora,
  };
  await categoriasColeccion.set(categoria);
  await registrarHistorial({ empresa: null, entidad: 'categoria', entidadId: id, accion: 'creada', detalle: categoria.nombre, usuario });
  return categoria;
}

/** Edita una categoría existente (nunca su `id`, que es la clave foránea desde cada documento). */
export async function actualizarCategoria(id, datos, usuario) {
  const cat = await categoriasColeccion.get(id);
  if (!cat) throw new HttpError(404);
  const cambios = datosCategoria(datos, { parcial: true });
  const actualizada = { ...cat, ...cambios, id: cat.id, updated_at: new Date().toISOString() };
  await categoriasColeccion.set(actualizada);
  await registrarHistorial({ empresa: null, entidad: 'categoria', entidadId: id, accion: 'actualizada', detalle: actualizada.nombre, usuario });
  return actualizada;
}

/** Activa/desactiva (NUNCA borra: los documentos existentes siguen referenciando el id aunque la categoría se oculte para documentos nuevos). */
export async function cambiarEstadoCategoria(id, activa, usuario) {
  const cat = await categoriasColeccion.get(id);
  if (!cat) throw new HttpError(404);
  cat.activa = !!activa;
  cat.updated_at = new Date().toISOString();
  await categoriasColeccion.set(cat);
  await registrarHistorial({ empresa: null, entidad: 'categoria', entidadId: id, accion: cat.activa ? 'activada' : 'desactivada', usuario });
  return cat;
}

/**
 * Siembra las 15 categorías de la especificación la PRIMERA vez (colección vacía). Idempotente:
 * si ya hay categorías (de una corrida anterior, o porque el administrador ya las editó), no
 * hace nada — así nunca sobrescribe cambios ya hechos. Usada por la migración 007 en
 * lib/migrations.js.
 */
export async function sembrarCategoriasPorDefecto() {
  const existentes = await categoriasColeccion.list();
  if (existentes.length) return false;
  const ahora = new Date().toISOString();
  for (const [i, base] of CATEGORIAS_DOCUMENTALES_DEFECTO.entries()) {
    await categoriasColeccion.set({
      ...base,
      periodicidad: '', exigeVencimiento: false, camposObligatorios: [], documentosEsperados: '', responsable: '', reglasCumplimiento: '',
      activa: true, orden: i,
      created_at: ahora, created_by: 'migracion_007', updated_at: ahora,
    });
  }
  return true;
}

/* ---------------------------------------------------------------- */
/* DOCUMENTOS (categorías administrables de arriba)                   */
/* ---------------------------------------------------------------- */
const documentos = crearColeccionPorClave('ambiental:documentos');

/**
 * Estado calculado, en orden de prioridad: archivado (borrado lógico) > no_aplica (la categoría
 * no aplica a esta empresa/sede, declarado explícitamente — ver crearDocumento) > rechazado
 * (revisado y devuelto, con motivo) > en_revision (manual) > pendiente (sin archivo todavía) >
 * vigente/por_vencer/vencido, por fecha de vencimiento.
 */
export function calcularEstadoDocumento(doc, hoy = hoyISO()) {
  if (doc.archivado) return 'archivado';
  if (doc.noAplica) return 'no_aplica';
  if (doc.rechazado) return 'rechazado';
  if (doc.enRevision) return 'en_revision';
  if (!doc.archivo) return 'pendiente';
  const dias = diasHasta(doc.fechaVencimiento, hoy);
  if (dias == null) return 'vigente';
  if (dias < 0) return 'vencido';
  if (dias <= 30) return 'por_vencer';
  return 'vigente';
}

/** Alertas de vencimiento del documento, derivadas de la fecha — nunca se guardan, se calculan. */
export function alertasDocumento(doc, hoy = hoyISO()) {
  const dias = diasHasta(doc.fechaVencimiento, hoy);
  if (dias == null || doc.archivado || doc.noAplica || doc.rechazado) return [];
  const umbral = ALERTA_UMBRALES_DIAS.find(u => dias <= u);
  if (umbral === undefined && dias >= 0) return [];
  const nivel = dias < 0 ? 'rojo' : (dias <= 7 ? 'rojo' : 'amarillo');
  const texto = dias < 0 ? `Vencido hace ${Math.abs(dias)} día(s)` : dias === 0 ? 'Vence hoy' : `Vence en ${dias} día(s)`;
  return [{ nivel, texto: `${doc.nombre}: ${texto}`, dias }];
}

function vistaDocumento(doc, hoy = hoyISO()) {
  return { ...doc, estado: calcularEstadoDocumento(doc, hoy), alertas: alertasDocumento(doc, hoy) };
}

// `sede`: filtro opcional. Un documento SIN sede (campo libre, no de control de acceso — ver
// encabezado del archivo) es de toda la empresa, así que sigue apareciendo al filtrar por una
// sede concreta; no todo documento está obligado a tener una.
export async function listarDocumentos(ctx, { empresa, categoria, sede, estado } = {}) {
  const todos = await documentos.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos
    .filter(d => d && canAccessEmpresa(ctx, d.empresa) && (!empresaFiltro || d.empresa === empresaFiltro)
      && (!categoria || d.categoria === categoria) && (!sede || !d.sede || d.sede === sede))
    .map(d => vistaDocumento(d))
    .filter(d => !estado || d.estado === estado)
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
}

export async function obtenerDocumento(ctx, id) {
  if (typeof id !== 'string' || !id) throw new HttpError(404);
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  return vistaDocumento(doc);
}

/** Resumen por categoría para la vista de carpetas/tarjetas (requisito: nombre, código, descripción, nº documentos, responsable, estado general, última actualización). */
export async function resumenCategorias(ctx, empresa, { sede } = {}) {
  const [docs, categorias] = await Promise.all([listarDocumentos(ctx, { empresa, sede }), listarCategorias()]);
  return categorias.map(cat => {
    const delCategoria = docs.filter(d => d.categoria === cat.id);
    const responsables = [...new Set(delCategoria.map(d => d.responsable).filter(Boolean))];
    const hayVencido = delCategoria.some(d => d.estado === 'vencido');
    const hayRechazado = delCategoria.some(d => d.estado === 'rechazado');
    const hayPorVencer = delCategoria.some(d => d.estado === 'por_vencer');
    const hayPendiente = delCategoria.some(d => d.estado === 'pendiente');
    const todosNoAplica = delCategoria.length > 0 && delCategoria.every(d => d.estado === 'no_aplica');
    const estadoGeneral = delCategoria.length === 0 ? 'sin_documentos'
      : todosNoAplica ? 'no_aplica'
      : hayVencido ? 'vencido' : hayRechazado ? 'rechazado' : hayPendiente ? 'pendiente' : hayPorVencer ? 'por_vencer' : 'vigente';
    const ultimaActualizacion = delCategoria.reduce((max, d) => (d.updated_at > max ? d.updated_at : max), '');
    return { ...cat, totalDocumentos: delCategoria.length, responsables, estadoGeneral, ultimaActualizacion: ultimaActualizacion || null };
  });
}

/**
 * Crea un documento con su enlace externo (Drive/OneDrive/SharePoint) — en un solo paso,
 * igual que "Agregar documento" en Biomédica/RRHH: el enlace es obligatorio desde la
 * creación, no un paso aparte. reemplazarArchivoDocumento() sigue existiendo para cargar
 * una versión nueva más adelante.
 */
export async function crearDocumento(empresa, datos, usuario) {
  const categoriasActivas = await listarCategorias();
  const categoria = opcion(datos.categoria, categoriasActivas.map(c => c.id), 'categoria');
  const id = nuevoId('doc');
  // `noAplica`: declara explícitamente que esta categoría NO aplica a esta empresa/sede (p. ej.
  // "Lavado de tanques" en una sede sin tanques propios) — en ese caso no se exige enlace, para
  // no obligar a inventar un archivo que no existe. Sin `noAplica`, el enlace sigue siendo
  // obligatorio desde la creación (ver comentario de la función).
  const noAplica = !!datos.noAplica;
  const doc = {
    id, empresa, categoria,
    sede: texto(datos.sede, 120, 'sede'),
    nombre: texto(datos.nombre, 160, 'nombre', { requerido: true }),
    descripcion: texto(datos.descripcion, 1000, 'descripcion'),
    codigo: texto(datos.codigo, 60, 'codigo'),
    version: 1,
    fechaElaboracion: fecha(datos.fechaElaboracion, 'fechaElaboracion'),
    fechaAprobacion: fecha(datos.fechaAprobacion, 'fechaAprobacion'),
    fechaVencimiento: fecha(datos.fechaVencimiento, 'fechaVencimiento'),
    responsable: texto(datos.responsable, 120, 'responsable'),
    observaciones: texto(datos.observaciones, 2000, 'observaciones'),
    enRevision: false, archivado: false, noAplica, rechazado: false, motivoRechazo: '',
    archivo: enlace(datos.url, 'url', { requerido: !noAplica }), // { nombre, url, fechaCarga }
    versiones: [], // versiones ANTERIORES, la vigente es `archivo`/`version` de arriba
    created_at: new Date().toISOString(), created_by: usuario, updated_at: new Date().toISOString(),
  };
  await documentos.set(doc);
  await registrarHistorial({ empresa, entidad: 'documento', entidadId: id, accion: 'creado', detalle: doc.nombre, usuario });
  return vistaDocumento(doc);
}

/** Edita los campos del documento (sin tocar el archivo — eso es reemplazarArchivoDocumento). */
export async function actualizarDocumento(ctx, id, datos, usuario) {
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  if (datos.sede !== undefined) doc.sede = texto(datos.sede, 120, 'sede');
  if (datos.nombre !== undefined) doc.nombre = texto(datos.nombre, 160, 'nombre', { requerido: true });
  if (datos.descripcion !== undefined) doc.descripcion = texto(datos.descripcion, 1000, 'descripcion');
  if (datos.codigo !== undefined) doc.codigo = texto(datos.codigo, 60, 'codigo');
  if (datos.fechaElaboracion !== undefined) doc.fechaElaboracion = fecha(datos.fechaElaboracion, 'fechaElaboracion');
  if (datos.fechaAprobacion !== undefined) doc.fechaAprobacion = fecha(datos.fechaAprobacion, 'fechaAprobacion');
  if (datos.fechaVencimiento !== undefined) doc.fechaVencimiento = fecha(datos.fechaVencimiento, 'fechaVencimiento');
  if (datos.responsable !== undefined) doc.responsable = texto(datos.responsable, 120, 'responsable');
  if (datos.observaciones !== undefined) doc.observaciones = texto(datos.observaciones, 2000, 'observaciones');
  if (datos.noAplica !== undefined) doc.noAplica = !!datos.noAplica;
  // `rechazado`: devuelto en revisión, con motivo obligatorio — al rechazar ya no queda "en
  // revisión pendiente" (es un estado resuelto); al reabrir (rechazado:false) vuelve a quedar en
  // revisión, nunca directamente "vigente" sin que alguien lo revise de nuevo.
  if (datos.rechazado !== undefined) {
    doc.rechazado = !!datos.rechazado;
    doc.motivoRechazo = doc.rechazado ? texto(datos.motivoRechazo, 500, 'motivoRechazo', { requerido: true }) : '';
    doc.enRevision = doc.rechazado ? false : true;
  } else if (datos.enRevision !== undefined) {
    doc.enRevision = !!datos.enRevision;
  }
  doc.updated_at = new Date().toISOString();
  await documentos.set(doc);
  await registrarHistorial({ empresa: doc.empresa, entidad: 'documento', entidadId: id, accion: 'actualizado', detalle: doc.nombre, usuario });
  return vistaDocumento(doc);
}

/**
 * Reemplaza el enlace del documento: mueve el enlace vigente actual (si había uno) al
 * historial de versiones, y guarda el nuevo.
 */
export async function reemplazarArchivoDocumento(ctx, id, { url }, usuario) {
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  const nuevo = enlace(url, 'url', { requerido: true });
  if (doc.archivo) doc.versiones.push({ numero: doc.version, archivo: doc.archivo, fecha: new Date().toISOString(), usuario });
  doc.archivo = nuevo;
  doc.version += 1;
  doc.enRevision = false;
  doc.updated_at = new Date().toISOString();
  await documentos.set(doc);
  await registrarHistorial({ empresa: doc.empresa, entidad: 'documento', entidadId: id, accion: 'nueva_version', detalle: `Versión ${doc.version} de ${doc.nombre}`, usuario });
  return vistaDocumento(doc);
}

/** Archivo LÓGICO (nunca se borra el registro: se marca `archivado`, preservando la trazabilidad e historial). */
export async function archivarDocumento(ctx, id, usuario) {
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  doc.archivado = true;
  doc.updated_at = new Date().toISOString();
  await documentos.set(doc);
  await registrarHistorial({ empresa: doc.empresa, entidad: 'documento', entidadId: id, accion: 'archivado', detalle: doc.nombre, usuario });
  return vistaDocumento(doc);
}

/** Elimina el registro por completo (a diferencia de archivarDocumento, que lo conserva). */
export async function eliminarDocumento(ctx, id, usuario) {
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  await documentos.del(id);
  await registrarHistorial({ empresa: doc.empresa, entidad: 'documento', entidadId: id, accion: 'eliminado', detalle: doc.nombre, usuario });
}

/* ---------------------------------------------------------------- */
/* RESIDUOS (incluye RH1: es un registro de residuos con `categoria: 'rh1'`) */
/* ---------------------------------------------------------------- */
const residuos = crearColeccionPorClave('ambiental:residuos');

export async function listarResiduos(ctx, { empresa, sede } = {}) {
  const todos = await residuos.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos.filter(r => r && canAccessEmpresa(ctx, r.empresa) && (!empresaFiltro || r.empresa === empresaFiltro) && (!sede || !r.sede || r.sede === sede))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export async function crearResiduo(empresa, datos, usuario) {
  const id = nuevoId('res');
  const soporte = enlace(datos.soporte, 'soporte');
  const registro = {
    id, empresa,
    sede: texto(datos.sede, 120, 'sede'),
    fecha: fecha(datos.fecha, 'fecha', { requerido: true }),
    area: texto(datos.area, 120, 'area', { requerido: true }),
    tipoResiduo: texto(datos.tipoResiduo, 120, 'tipoResiduo', { requerido: true }),
    cantidad: numero(datos.cantidad, 'cantidad', { min: 0 }),
    unidad: opcion(datos.unidad, UNIDADES_RESIDUO, 'unidad'),
    responsable: texto(datos.responsable, 120, 'responsable'),
    esRH1: !!datos.esRH1,
    soporte, observaciones: texto(datos.observaciones, 1000, 'observaciones'),
    created_at: new Date().toISOString(), created_by: usuario,
  };
  await residuos.set(registro);
  await registrarHistorial({ empresa, entidad: 'residuo', entidadId: id, accion: 'creado', detalle: `${registro.tipoResiduo} (${registro.cantidad} ${registro.unidad})`, usuario });
  return registro;
}

export async function actualizarResiduo(ctx, id, datos, usuario) {
  const r = await residuos.get(id);
  if (!r || !canAccessEmpresa(ctx, r.empresa)) throw new HttpError(404);
  if (datos.sede !== undefined) r.sede = texto(datos.sede, 120, 'sede');
  if (datos.area !== undefined) r.area = texto(datos.area, 120, 'area', { requerido: true });
  if (datos.cantidad !== undefined) r.cantidad = numero(datos.cantidad, 'cantidad', { min: 0 });
  if (datos.observaciones !== undefined) r.observaciones = texto(datos.observaciones, 1000, 'observaciones');
  await residuos.set(r);
  await registrarHistorial({ empresa: r.empresa, entidad: 'residuo', entidadId: id, accion: 'actualizado', usuario });
  return r;
}

export async function eliminarResiduo(ctx, id, usuario) {
  const r = await residuos.get(id);
  if (!r || !canAccessEmpresa(ctx, r.empresa)) throw new HttpError(404);
  await residuos.del(id);
  await registrarHistorial({ empresa: r.empresa, entidad: 'residuo', entidadId: id, accion: 'eliminado', usuario });
}

/* ---------------------------------------------------------------- */
/* GESTORES AMBIENTALES                                               */
/* ---------------------------------------------------------------- */
const gestores = crearColeccionPorClave('ambiental:gestores');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function listarGestores(ctx, { empresa } = {}) {
  const todos = await gestores.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos.filter(g => g && canAccessEmpresa(ctx, g.empresa) && (!empresaFiltro || g.empresa === empresaFiltro));
}

export async function crearGestor(empresa, datos, usuario) {
  const id = nuevoId('ges');
  const correo = texto(datos.correo, 160, 'correo').toLowerCase();
  if (correo && !EMAIL_RE.test(correo)) throw new HttpError(422, 'Correo no válido.', { correo: 'Correo no válido.' });
  const gestor = {
    id, empresa,
    razonSocial: texto(datos.razonSocial, 160, 'razonSocial', { requerido: true }),
    nit: texto(datos.nit, 40, 'nit', { requerido: true }),
    representante: texto(datos.representante, 120, 'representante'),
    contacto: texto(datos.contacto, 120, 'contacto'),
    correo, telefono: texto(datos.telefono, 40, 'telefono'),
    direccion: texto(datos.direccion, 200, 'direccion'),
    servicios: texto(datos.servicios, 500, 'servicios'),
    autorizaciones: [], estado: 'activo',
    created_at: new Date().toISOString(), created_by: usuario, updated_at: new Date().toISOString(),
  };
  await gestores.set(gestor);
  await registrarHistorial({ empresa, entidad: 'gestor', entidadId: id, accion: 'creado', detalle: gestor.razonSocial, usuario });
  return gestor;
}

export async function actualizarGestor(ctx, id, datos, usuario) {
  const g = await gestores.get(id);
  if (!g || !canAccessEmpresa(ctx, g.empresa)) throw new HttpError(404);
  ['representante', 'contacto', 'telefono', 'direccion', 'servicios'].forEach(campo => {
    if (datos[campo] !== undefined) g[campo] = texto(datos[campo], 500, campo);
  });
  if (datos.estado !== undefined) g.estado = opcion(datos.estado, ['activo', 'inactivo'], 'estado');
  g.updated_at = new Date().toISOString();
  await gestores.set(g);
  await registrarHistorial({ empresa: g.empresa, entidad: 'gestor', entidadId: id, accion: 'actualizado', usuario });
  return g;
}

/** Agrega una autorización/documento de vencimiento del gestor (p. ej. licencia ambiental del transportador). */
export async function agregarAutorizacionGestor(ctx, id, { nombre, fechaVencimiento, archivo }, usuario) {
  const g = await gestores.get(id);
  if (!g || !canAccessEmpresa(ctx, g.empresa)) throw new HttpError(404);
  g.autorizaciones.push({ id: nuevoId('aut'), nombre: texto(nombre, 160, 'nombre', { requerido: true }), fechaVencimiento: fecha(fechaVencimiento, 'fechaVencimiento'), archivo: enlace(archivo, 'archivo') });
  g.updated_at = new Date().toISOString();
  await gestores.set(g);
  await registrarHistorial({ empresa: g.empresa, entidad: 'gestor', entidadId: id, accion: 'autorizacion_agregada', usuario });
  return g;
}

/* ---------------------------------------------------------------- */
/* MANIFIESTOS + CERTIFICADOS DE DISPOSICIÓN FINAL                   */
/* ---------------------------------------------------------------- */
const manifiestos = crearColeccionPorClave('ambiental:manifiestos');

export async function listarManifiestos(ctx, { empresa, sede } = {}) {
  const todos = await manifiestos.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos.filter(m => m && canAccessEmpresa(ctx, m.empresa) && (!empresaFiltro || m.empresa === empresaFiltro) && (!sede || !m.sede || m.sede === sede))
    .sort((a, b) => b.fechaRecoleccion.localeCompare(a.fechaRecoleccion));
}

export async function crearManifiesto(empresa, datos, usuario) {
  const id = nuevoId('man');
  const registro = {
    id, empresa,
    sede: texto(datos.sede, 120, 'sede'),
    numeroManifiesto: texto(datos.numeroManifiesto, 60, 'numeroManifiesto', { requerido: true }),
    gestorId: texto(datos.gestorId, 40, 'gestorId', { requerido: true }),
    fechaRecoleccion: fecha(datos.fechaRecoleccion, 'fechaRecoleccion', { requerido: true }),
    tipoResiduo: texto(datos.tipoResiduo, 120, 'tipoResiduo', { requerido: true }),
    cantidad: numero(datos.cantidad, 'cantidad', { min: 0 }),
    unidad: opcion(datos.unidad, UNIDADES_RESIDUO, 'unidad'),
    archivoManifiesto: enlace(datos.archivoManifiesto, 'archivoManifiesto'),
    certificado: null, // { numero, fechaDisposicion, archivo }
    observaciones: texto(datos.observaciones, 1000, 'observaciones'),
    created_at: new Date().toISOString(), created_by: usuario, updated_at: new Date().toISOString(),
  };
  // Verifica que el gestor exista y sea de la misma empresa (integridad referencial simple).
  const gestor = await gestores.get(registro.gestorId);
  if (!gestor || gestor.empresa !== empresa) throw new HttpError(422, 'El gestor ambiental no existe para esta empresa.', { gestorId: 'Gestor no válido.' });
  await manifiestos.set(registro);
  await registrarHistorial({ empresa, entidad: 'manifiesto', entidadId: id, accion: 'creado', detalle: registro.numeroManifiesto, usuario });
  return registro;
}

/** Vincula (o actualiza) el certificado de disposición final de un manifiesto ya existente. */
export async function vincularCertificado(ctx, id, { numero: numeroCert, fechaDisposicion, archivo }, usuario) {
  const m = await manifiestos.get(id);
  if (!m || !canAccessEmpresa(ctx, m.empresa)) throw new HttpError(404);
  m.certificado = {
    numero: texto(numeroCert, 60, 'numero', { requerido: true }),
    fechaDisposicion: fecha(fechaDisposicion, 'fechaDisposicion', { requerido: true }),
    archivo: enlace(archivo, 'archivo'),
  };
  m.updated_at = new Date().toISOString();
  await manifiestos.set(m);
  await registrarHistorial({ empresa: m.empresa, entidad: 'manifiesto', entidadId: id, accion: 'certificado_vinculado', detalle: m.certificado.numero, usuario });
  return m;
}

/* ---------------------------------------------------------------- */
/* AUDITORÍAS, HALLAZGOS Y PLANES DE ACCIÓN                           */
/* ---------------------------------------------------------------- */
const auditorias = crearColeccionPorClave('ambiental:auditorias');

export async function listarAuditorias(ctx, { empresa, sede } = {}) {
  const todas = await auditorias.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todas.filter(a => a && canAccessEmpresa(ctx, a.empresa) && (!empresaFiltro || a.empresa === empresaFiltro) && (!sede || !a.sede || a.sede === sede))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export async function obtenerAuditoria(ctx, id) {
  const a = await auditorias.get(id);
  if (!a || !canAccessEmpresa(ctx, a.empresa)) throw new HttpError(404);
  return a;
}

export async function crearAuditoria(empresa, datos, usuario) {
  const id = nuevoId('aud');
  const auditoria = {
    id, empresa,
    sede: texto(datos.sede, 120, 'sede'),
    fecha: fecha(datos.fecha, 'fecha', { requerido: true }),
    auditores: Array.isArray(datos.auditores) ? datos.auditores.map(a => texto(a, 120, 'auditores')).filter(Boolean) : [],
    alcance: texto(datos.alcance, 500, 'alcance', { requerido: true }),
    criterios: texto(datos.criterios, 1000, 'criterios'),
    hallazgos: [],
    created_at: new Date().toISOString(), created_by: usuario, updated_at: new Date().toISOString(),
  };
  await auditorias.set(auditoria);
  await registrarHistorial({ empresa, entidad: 'auditoria', entidadId: id, accion: 'creada', usuario });
  return auditoria;
}

export async function agregarHallazgo(ctx, auditoriaId, datos, usuario) {
  const a = await auditorias.get(auditoriaId);
  if (!a || !canAccessEmpresa(ctx, a.empresa)) throw new HttpError(404);
  const evidencia = enlace(datos.evidencia, 'evidencia');
  const hallazgo = {
    id: nuevoId('hal'),
    descripcion: texto(datos.descripcion, 1000, 'descripcion', { requerido: true }),
    clasificacion: opcion(datos.clasificacion, CLASIFICACIONES_HALLAZGO, 'clasificacion'),
    responsable: texto(datos.responsable, 120, 'responsable', { requerido: true }),
    fechaCompromiso: fecha(datos.fechaCompromiso, 'fechaCompromiso'),
    estado: 'abierto',
    evidencias: evidencia ? [evidencia] : [],
    planAccion: null, // { descripcion, responsable, fecha, estado }
  };
  a.hallazgos.push(hallazgo);
  a.updated_at = new Date().toISOString();
  await auditorias.set(a);
  await registrarHistorial({ empresa: a.empresa, entidad: 'auditoria', entidadId: auditoriaId, accion: 'hallazgo_agregado', detalle: hallazgo.descripcion, usuario });
  return a;
}

export async function actualizarHallazgo(ctx, auditoriaId, hallazgoId, datos, usuario) {
  const a = await auditorias.get(auditoriaId);
  if (!a || !canAccessEmpresa(ctx, a.empresa)) throw new HttpError(404);
  const h = a.hallazgos.find(x => x.id === hallazgoId);
  if (!h) throw new HttpError(404);
  if (datos.estado !== undefined) h.estado = opcion(datos.estado, ESTADOS_HALLAZGO, 'estado');
  if (datos.planAccion !== undefined) {
    const p = datos.planAccion;
    h.planAccion = p ? {
      descripcion: texto(p.descripcion, 1000, 'descripcion', { requerido: true }),
      responsable: texto(p.responsable, 120, 'responsable', { requerido: true }),
      fecha: fecha(p.fecha, 'fecha', { requerido: true }),
      estado: opcion(p.estado || 'pendiente', ['pendiente', 'en_proceso', 'completado'], 'estado'),
    } : null;
  }
  a.updated_at = new Date().toISOString();
  await auditorias.set(a);
  await registrarHistorial({ empresa: a.empresa, entidad: 'auditoria', entidadId: auditoriaId, accion: 'hallazgo_actualizado', detalle: h.descripcion, usuario });
  return a;
}

/* ---------------------------------------------------------------- */
/* ACTIVIDADES PERIÓDICAS (lavado de tanques, control de plagas...)  */
/* ---------------------------------------------------------------- */
const actividades = crearColeccionPorClave('ambiental:actividades');

export async function listarActividades(ctx, { empresa, tipo, sede } = {}) {
  const todas = await actividades.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todas.filter(a => a && canAccessEmpresa(ctx, a.empresa) && (!empresaFiltro || a.empresa === empresaFiltro) && (!tipo || a.tipo === tipo) && (!sede || !a.sede || a.sede === sede))
    .sort((a, b) => (b.fechaPrevista || '').localeCompare(a.fechaPrevista || ''));
}

export async function crearActividad(empresa, datos, usuario) {
  const id = nuevoId('act');
  const actividad = {
    id, empresa,
    sede: texto(datos.sede, 120, 'sede'),
    tipo: opcion(datos.tipo, TIPOS_ACTIVIDAD, 'tipo'),
    frecuencia: texto(datos.frecuencia, 80, 'frecuencia'),
    responsable: texto(datos.responsable, 120, 'responsable'),
    fechaPrevista: fecha(datos.fechaPrevista, 'fechaPrevista', { requerido: true }),
    observaciones: texto(datos.observaciones, 1000, 'observaciones'),
    estado: 'programada',
    historialEjecuciones: [], // { fecha, evidencia, observaciones }
    created_at: new Date().toISOString(), created_by: usuario, updated_at: new Date().toISOString(),
  };
  await actividades.set(actividad);
  await registrarHistorial({ empresa, entidad: 'actividad', entidadId: id, accion: 'creada', detalle: actividad.tipo, usuario });
  return actividad;
}

/** Registra la ejecución real de una actividad programada (con evidencia opcional). */
export async function registrarEjecucionActividad(ctx, id, { fechaEjecucion, evidencia, observaciones }, usuario) {
  const a = await actividades.get(id);
  if (!a || !canAccessEmpresa(ctx, a.empresa)) throw new HttpError(404);
  a.historialEjecuciones.push({ fecha: fecha(fechaEjecucion, 'fechaEjecucion', { requerido: true }), evidencia: enlace(evidencia, 'evidencia'), observaciones: texto(observaciones, 500, 'observaciones') });
  a.estado = 'ejecutada';
  a.updated_at = new Date().toISOString();
  await actividades.set(a);
  await registrarHistorial({ empresa: a.empresa, entidad: 'actividad', entidadId: id, accion: 'ejecutada', usuario });
  return a;
}

/* ---------------------------------------------------------------- */
/* TABLERO (dashboard) — indicadores documentales, operativos y alertas */
/* ---------------------------------------------------------------- */
export async function resumenTablero(ctx, empresa, { sede } = {}) {
  const [docs, resid, manif, audits, activs, categorias] = await Promise.all([
    listarDocumentos(ctx, { empresa, sede }),
    listarResiduos(ctx, { empresa, sede }),
    listarManifiestos(ctx, { empresa, sede }),
    listarAuditorias(ctx, { empresa, sede }),
    listarActividades(ctx, { empresa, sede }),
    listarCategorias(),
  ]);
  const hallazgosAbiertos = audits.flatMap(a => a.hallazgos).filter(h => h.estado !== 'cerrado');
  const planesAbiertos = audits.flatMap(a => a.hallazgos).filter(h => h.planAccion && h.planAccion.estado !== 'completado');
  const categoriasIncompletas = categorias.filter(cat => !docs.some(d => d.categoria === cat.id && !d.archivado));
  return {
    indicadoresDocumentales: {
      total: docs.length,
      vigentes: docs.filter(d => d.estado === 'vigente').length,
      porVencer: docs.filter(d => d.estado === 'por_vencer').length,
      vencidos: docs.filter(d => d.estado === 'vencido').length,
      pendientes: docs.filter(d => d.estado === 'pendiente').length,
      categoriasIncompletas: categoriasIncompletas.length,
      categoriasTotal: categorias.length,
    },
    indicadoresOperativos: {
      registrosResiduos: resid.length,
      manifiestosRegistrados: manif.length,
      certificadosRegistrados: manif.filter(m => m.certificado).length,
      auditoriasRealizadas: audits.length,
      hallazgosAbiertos: hallazgosAbiertos.length,
      planesPendientes: planesAbiertos.length,
      actividadesProgramadas: activs.filter(a => a.estado === 'programada').length,
    },
    alertas: docs.flatMap(d => d.alertas).sort((a, b) => a.dias - b.dias).slice(0, 20),
  };
}

/**
 * Comparación por sede DENTRO de una empresa concreta (requiere `empresa`; con "todas las
 * empresas" no hay un catálogo de sedes único al que comparar — el llamador debe pasar null en
 * ese caso). Se siembra con las sedes YA CONFIGURADAS de la empresa (lib/empresas.js), para que
 * una sede sin problemas también aparezca con ceros — no solo las que tienen datos cargados —
 * y se suma un balde `sede: null` ("toda la empresa") para los registros sin sede asignada.
 * Ordenada de peor a mejor (más vencidos/pendientes/hallazgos primero), con datos 100% reales:
 * nunca se inventa una cifra para una sede sin registros.
 */
export async function resumenPorSede(ctx, empresa) {
  if (!empresa) return [];
  const empresaInfo = await getEmpresa(empresa);
  const sedesConfiguradas = sedesDeModulo(empresaInfo, 'ambiental');
  const [docs, audits] = await Promise.all([
    listarDocumentos(ctx, { empresa }),
    listarAuditorias(ctx, { empresa }),
  ]);
  const vacio = () => ({ documentos: 0, vencidos: 0, porVencer: 0, pendientes: 0, hallazgosAbiertos: 0 });
  const porSede = new Map(sedesConfiguradas.map(s => [s, { sede: s, ...vacio() }]));
  const balde = (sede) => {
    const clave = sede || null;
    if (!porSede.has(clave)) porSede.set(clave, { sede: clave, ...vacio() });
    return porSede.get(clave);
  };
  docs.forEach(d => {
    if (d.archivado) return;
    const b = balde(d.sede);
    b.documentos += 1;
    if (d.estado === 'vencido') b.vencidos += 1;
    else if (d.estado === 'por_vencer') b.porVencer += 1;
    else if (d.estado === 'pendiente') b.pendientes += 1;
  });
  audits.forEach(a => {
    balde(a.sede).hallazgosAbiertos += a.hallazgos.filter(h => h.estado !== 'cerrado').length;
  });
  const gravedad = (s) => s.vencidos * 3 + s.pendientes * 2 + s.porVencer + s.hallazgosAbiertos * 2;
  return [...porSede.values()].sort((a, b) => gravedad(b) - gravedad(a));
}
