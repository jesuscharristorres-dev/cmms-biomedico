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
// ARCHIVOS: a diferencia de Biomédica/RRHH (que solo guardan un ENLACE externo), este módulo
// sube el archivo de verdad a SharePoint vía lib/sharepoint.js — aquí solo se guardan sus
// metadatos (itemId, nombre, webUrl, tamaño, fecha). Nunca se guarda el binario en KV.
//
// ALERTAS: se CALCULAN al leer (igual que calcularAlertas de lib/rrhh.js), nunca se guardan
// como registros aparte — así no hay que preocuparse por "no duplicar una alerta ya emitida":
// no existe tal cosa, se vuelve a derivar de las fechas cada vez. Los umbrales (30/15/7/0 días)
// son los que pide la especificación; quedan como constantes fáciles de ajustar.

import crypto from 'node:crypto';
import { HttpError } from './http.js';
import { canAccessEmpresa } from './tenancy.js';
import { crearColeccionPorClave } from './coleccion-por-clave.js';
import { subirArchivo } from './sharepoint.js';

/* ---------------------------------------------------------------- */
/* CATÁLOGOS FIJOS                                                   */
/* ---------------------------------------------------------------- */

// Las 15 categorías documentales de la especificación. El `id` es estable (se usa como clave
// foránea desde cada documento) — el orden es el de presentación en la cuadrícula de carpetas.
export const CATEGORIAS_DOCUMENTALES = [
  { id: 'contrato_gestor', codigo: 'CAT-01', nombre: 'Contrato gestor de residuos', descripcion: 'Contrato vigente con el gestor autorizado para la recolección y disposición de residuos.' },
  { id: 'pgirasa', codigo: 'CAT-02', nombre: 'PGIRASA', descripcion: 'Plan de Gestión Integral de Residuos Generados en la Atención en Salud y Otras Actividades.' },
  { id: 'concepto_higienico', codigo: 'CAT-03', nombre: 'Concepto higiénico sanitario', descripcion: 'Concepto emitido por la autoridad sanitaria sobre las condiciones del establecimiento.' },
  { id: 'plan_saneamiento', codigo: 'CAT-04', nombre: 'Plan de saneamiento básico', descripcion: 'Plan de saneamiento básico de la sede.' },
  { id: 'procedimiento_limpieza', codigo: 'CAT-05', nombre: 'Procedimiento técnico de limpieza y desinfección', descripcion: 'Procedimiento documentado de limpieza y desinfección.' },
  { id: 'lavado_tanques', codigo: 'CAT-06', nombre: 'Lavado de tanques', descripcion: 'Soportes del lavado periódico de tanques de almacenamiento de agua.' },
  { id: 'control_plagas', codigo: 'CAT-07', nombre: 'Control de plagas', descripcion: 'Soportes del control de plagas realizado por proveedor autorizado.' },
  { id: 'rh1', codigo: 'CAT-08', nombre: 'Formato RH1', descripcion: 'Registro de generación de residuos hospitalarios y similares (RH1).' },
  { id: 'manifiestos', codigo: 'CAT-09', nombre: 'Manifiestos', descripcion: 'Manifiestos de recolección y transporte de residuos.' },
  { id: 'ruta_sanitaria', codigo: 'CAT-10', nombre: 'Plano ruta sanitaria', descripcion: 'Plano de la ruta sanitaria interna de residuos.' },
  { id: 'vertimientos', codigo: 'CAT-11', nombre: 'Vertimientos', descripcion: 'Seguimiento y permisos de vertimientos.' },
  { id: 'sirho', codigo: 'CAT-12', nombre: 'SIRHO', descripcion: 'Reporte al Sistema de Información de Residuos Hospitalarios.' },
  { id: 'certificados_disposicion', codigo: 'CAT-13', nombre: 'Certificados de disposición final', descripcion: 'Certificados de disposición final emitidos por el gestor.' },
  { id: 'auditorias', codigo: 'CAT-14', nombre: 'Auditorías', descripcion: 'Informes de auditoría ambiental.' },
  { id: 'rua', codigo: 'CAT-15', nombre: 'Reporte de RUA', descripcion: 'Reporte Único Ambiental.' },
];
const CATEGORIA_IDS = new Set(CATEGORIAS_DOCUMENTALES.map(c => c.id));

export const ESTADOS_DOCUMENTO = ['vigente', 'por_vencer', 'vencido', 'pendiente', 'en_revision', 'archivado'];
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
/* ARCHIVOS (SharePoint, vía lib/sharepoint.js — nunca el binario en KV) */
/* ---------------------------------------------------------------- */
const MIME_PERMITIDOS = new Set(['application/pdf', 'image/png', 'image/jpeg', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel']);

/**
 * Sube un archivo adjunto a SharePoint (carpeta por empresa + categoría/entidad, para que la
 * estructura de SharePoint quede ordenada igual que la de la app) y devuelve los metadatos a
 * guardar. `base64` y `nombreArchivo`/`mimeType` vienen del formulario de carga. Si la subida
 * falla (incluida la integración sin configurar) se propaga el error: nunca se guarda un
 * metadato de un archivo que en realidad no llegó a SharePoint.
 */
export async function subirAdjunto({ empresa, carpeta, nombreArchivo, base64, mimeType }) {
  if (typeof base64 !== 'string' || !base64) throw new HttpError(422, 'Falta el archivo a subir.', { archivo: 'Campo obligatorio.' });
  if (typeof nombreArchivo !== 'string' || !nombreArchivo.trim() || nombreArchivo.length > 200) {
    throw new HttpError(422, 'Nombre de archivo no válido.', { nombreArchivo: 'Nombre no válido.' });
  }
  if (mimeType && !MIME_PERMITIDOS.has(mimeType)) {
    throw new HttpError(422, 'Tipo de archivo no permitido.', { archivo: 'Formatos permitidos: PDF, Word, Excel, PNG, JPG.' });
  }
  let contenido;
  try { contenido = Buffer.from(base64, 'base64'); } catch { throw new HttpError(422, 'El archivo enviado no es válido.'); }
  if (!contenido.length) throw new HttpError(422, 'El archivo está vacío.');
  const nombreSeguro = nombreArchivo.replace(/[\\/:*?"<>|]/g, '_');
  const rutaCarpeta = `Gestion Ambiental/${empresa}/${carpeta}`.replace(/\/{2,}/g, '/');
  const stamp = Date.now();
  const subido = await subirArchivo(rutaCarpeta, `${stamp}_${nombreSeguro}`, contenido, mimeType);
  return { ...subido, fechaCarga: hoyISO() };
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
/* DOCUMENTOS (las 15 categorías)                                     */
/* ---------------------------------------------------------------- */
const documentos = crearColeccionPorClave('ambiental:documentos');

/** Estado calculado: archivado manda; luego en_revision manual; si no hay archivo, pendiente; con fecha de vencimiento, vigente/por_vencer/vencido. */
export function calcularEstadoDocumento(doc, hoy = hoyISO()) {
  if (doc.archivado) return 'archivado';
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
  if (dias == null || doc.archivado) return [];
  const umbral = ALERTA_UMBRALES_DIAS.find(u => dias <= u);
  if (umbral === undefined && dias >= 0) return [];
  const nivel = dias < 0 ? 'rojo' : (dias <= 7 ? 'rojo' : 'amarillo');
  const texto = dias < 0 ? `Vencido hace ${Math.abs(dias)} día(s)` : dias === 0 ? 'Vence hoy' : `Vence en ${dias} día(s)`;
  return [{ nivel, texto: `${doc.nombre}: ${texto}`, dias }];
}

function vistaDocumento(doc, hoy = hoyISO()) {
  return { ...doc, estado: calcularEstadoDocumento(doc, hoy), alertas: alertasDocumento(doc, hoy) };
}

export async function listarDocumentos(ctx, { empresa, categoria } = {}) {
  const todos = await documentos.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos
    .filter(d => d && canAccessEmpresa(ctx, d.empresa) && (!empresaFiltro || d.empresa === empresaFiltro) && (!categoria || d.categoria === categoria))
    .map(d => vistaDocumento(d))
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
}

export async function obtenerDocumento(ctx, id) {
  if (typeof id !== 'string' || !id) throw new HttpError(404);
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  return vistaDocumento(doc);
}

/** Resumen por categoría para la vista de carpetas/tarjetas (requisito: nombre, código, descripción, nº documentos, responsable, estado general, última actualización). */
export async function resumenCategorias(ctx, empresa) {
  const docs = await listarDocumentos(ctx, { empresa });
  return CATEGORIAS_DOCUMENTALES.map(cat => {
    const delCategoria = docs.filter(d => d.categoria === cat.id);
    const responsables = [...new Set(delCategoria.map(d => d.responsable).filter(Boolean))];
    const hayVencido = delCategoria.some(d => d.estado === 'vencido');
    const hayPorVencer = delCategoria.some(d => d.estado === 'por_vencer');
    const hayPendiente = delCategoria.some(d => d.estado === 'pendiente');
    const estadoGeneral = delCategoria.length === 0 ? 'sin_documentos'
      : hayVencido ? 'vencido' : hayPendiente ? 'pendiente' : hayPorVencer ? 'por_vencer' : 'vigente';
    const ultimaActualizacion = delCategoria.reduce((max, d) => (d.updated_at > max ? d.updated_at : max), '');
    return { ...cat, totalDocumentos: delCategoria.length, responsables, estadoGeneral, ultimaActualizacion: ultimaActualizacion || null };
  });
}

/** Crea un documento (sin archivo todavía: queda "pendiente" hasta que se le adjunte uno). */
export async function crearDocumento(empresa, datos, usuario) {
  const categoria = opcion(datos.categoria, [...CATEGORIA_IDS], 'categoria');
  const id = nuevoId('doc');
  const doc = {
    id, empresa, categoria,
    nombre: texto(datos.nombre, 160, 'nombre', { requerido: true }),
    descripcion: texto(datos.descripcion, 1000, 'descripcion'),
    codigo: texto(datos.codigo, 60, 'codigo'),
    version: 1,
    fechaElaboracion: fecha(datos.fechaElaboracion, 'fechaElaboracion'),
    fechaAprobacion: fecha(datos.fechaAprobacion, 'fechaAprobacion'),
    fechaVencimiento: fecha(datos.fechaVencimiento, 'fechaVencimiento'),
    responsable: texto(datos.responsable, 120, 'responsable'),
    observaciones: texto(datos.observaciones, 2000, 'observaciones'),
    enRevision: false, archivado: false,
    archivo: null, // { itemId, nombre, webUrl, tamano, fechaCarga }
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
  if (datos.nombre !== undefined) doc.nombre = texto(datos.nombre, 160, 'nombre', { requerido: true });
  if (datos.descripcion !== undefined) doc.descripcion = texto(datos.descripcion, 1000, 'descripcion');
  if (datos.codigo !== undefined) doc.codigo = texto(datos.codigo, 60, 'codigo');
  if (datos.fechaElaboracion !== undefined) doc.fechaElaboracion = fecha(datos.fechaElaboracion, 'fechaElaboracion');
  if (datos.fechaAprobacion !== undefined) doc.fechaAprobacion = fecha(datos.fechaAprobacion, 'fechaAprobacion');
  if (datos.fechaVencimiento !== undefined) doc.fechaVencimiento = fecha(datos.fechaVencimiento, 'fechaVencimiento');
  if (datos.responsable !== undefined) doc.responsable = texto(datos.responsable, 120, 'responsable');
  if (datos.observaciones !== undefined) doc.observaciones = texto(datos.observaciones, 2000, 'observaciones');
  if (datos.enRevision !== undefined) doc.enRevision = !!datos.enRevision;
  doc.updated_at = new Date().toISOString();
  await documentos.set(doc);
  await registrarHistorial({ empresa: doc.empresa, entidad: 'documento', entidadId: id, accion: 'actualizado', detalle: doc.nombre, usuario });
  return vistaDocumento(doc);
}

/**
 * Reemplaza el archivo de un documento: sube el nuevo a SharePoint, mueve el archivo vigente
 * actual (si había uno) al historial de versiones, y sube la versión. Si la subida a
 * SharePoint falla, el documento queda EXACTAMENTE como estaba (nunca se pierde el archivo
 * anterior ni se guarda un metadato de algo que no se subió).
 */
export async function reemplazarArchivoDocumento(ctx, id, { nombreArchivo, base64, mimeType }, usuario) {
  const doc = await documentos.get(id);
  if (!doc || !canAccessEmpresa(ctx, doc.empresa)) throw new HttpError(404);
  const nuevo = await subirAdjunto({ empresa: doc.empresa, carpeta: doc.categoria, nombreArchivo, base64, mimeType });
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

/* ---------------------------------------------------------------- */
/* RESIDUOS (incluye RH1: es un registro de residuos con `categoria: 'rh1'`) */
/* ---------------------------------------------------------------- */
const residuos = crearColeccionPorClave('ambiental:residuos');

export async function listarResiduos(ctx, { empresa } = {}) {
  const todos = await residuos.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos.filter(r => r && canAccessEmpresa(ctx, r.empresa) && (!empresaFiltro || r.empresa === empresaFiltro))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export async function crearResiduo(empresa, datos, usuario) {
  const id = nuevoId('res');
  const soporte = datos.soporte ? await subirAdjunto({ empresa, carpeta: 'residuos', ...datos.soporte }) : null;
  const registro = {
    id, empresa,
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
  const subida = archivo ? await subirAdjunto({ empresa: g.empresa, carpeta: `gestores/${id}`, ...archivo }) : null;
  g.autorizaciones.push({ id: nuevoId('aut'), nombre: texto(nombre, 160, 'nombre', { requerido: true }), fechaVencimiento: fecha(fechaVencimiento, 'fechaVencimiento'), archivo: subida });
  g.updated_at = new Date().toISOString();
  await gestores.set(g);
  await registrarHistorial({ empresa: g.empresa, entidad: 'gestor', entidadId: id, accion: 'autorizacion_agregada', usuario });
  return g;
}

/* ---------------------------------------------------------------- */
/* MANIFIESTOS + CERTIFICADOS DE DISPOSICIÓN FINAL                   */
/* ---------------------------------------------------------------- */
const manifiestos = crearColeccionPorClave('ambiental:manifiestos');

export async function listarManifiestos(ctx, { empresa } = {}) {
  const todos = await manifiestos.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todos.filter(m => m && canAccessEmpresa(ctx, m.empresa) && (!empresaFiltro || m.empresa === empresaFiltro))
    .sort((a, b) => b.fechaRecoleccion.localeCompare(a.fechaRecoleccion));
}

export async function crearManifiesto(empresa, datos, usuario) {
  const id = nuevoId('man');
  const registro = {
    id, empresa,
    numeroManifiesto: texto(datos.numeroManifiesto, 60, 'numeroManifiesto', { requerido: true }),
    gestorId: texto(datos.gestorId, 40, 'gestorId', { requerido: true }),
    fechaRecoleccion: fecha(datos.fechaRecoleccion, 'fechaRecoleccion', { requerido: true }),
    tipoResiduo: texto(datos.tipoResiduo, 120, 'tipoResiduo', { requerido: true }),
    cantidad: numero(datos.cantidad, 'cantidad', { min: 0 }),
    unidad: opcion(datos.unidad, UNIDADES_RESIDUO, 'unidad'),
    archivoManifiesto: datos.archivoManifiesto ? await subirAdjunto({ empresa, carpeta: 'manifiestos', ...datos.archivoManifiesto }) : null,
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
  const subida = archivo ? await subirAdjunto({ empresa: m.empresa, carpeta: `manifiestos/${id}/certificado`, ...archivo }) : null;
  m.certificado = {
    numero: texto(numeroCert, 60, 'numero', { requerido: true }),
    fechaDisposicion: fecha(fechaDisposicion, 'fechaDisposicion', { requerido: true }),
    archivo: subida,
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

export async function listarAuditorias(ctx, { empresa } = {}) {
  const todas = await auditorias.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todas.filter(a => a && canAccessEmpresa(ctx, a.empresa) && (!empresaFiltro || a.empresa === empresaFiltro))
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
  const evidencia = datos.evidencia ? await subirAdjunto({ empresa: a.empresa, carpeta: `auditorias/${auditoriaId}`, ...datos.evidencia }) : null;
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

export async function listarActividades(ctx, { empresa, tipo } = {}) {
  const todas = await actividades.list();
  const empresaFiltro = ctx.isSuperAdmin ? empresa : ctx.empresaId;
  return todas.filter(a => a && canAccessEmpresa(ctx, a.empresa) && (!empresaFiltro || a.empresa === empresaFiltro) && (!tipo || a.tipo === tipo))
    .sort((a, b) => (b.fechaPrevista || '').localeCompare(a.fechaPrevista || ''));
}

export async function crearActividad(empresa, datos, usuario) {
  const id = nuevoId('act');
  const actividad = {
    id, empresa,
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
  const subida = evidencia ? await subirAdjunto({ empresa: a.empresa, carpeta: `actividades/${id}`, ...evidencia }) : null;
  a.historialEjecuciones.push({ fecha: fecha(fechaEjecucion, 'fechaEjecucion', { requerido: true }), evidencia: subida, observaciones: texto(observaciones, 500, 'observaciones') });
  a.estado = 'ejecutada';
  a.updated_at = new Date().toISOString();
  await actividades.set(a);
  await registrarHistorial({ empresa: a.empresa, entidad: 'actividad', entidadId: id, accion: 'ejecutada', usuario });
  return a;
}

/* ---------------------------------------------------------------- */
/* TABLERO (dashboard) — indicadores documentales, operativos y alertas */
/* ---------------------------------------------------------------- */
export async function resumenTablero(ctx, empresa) {
  const [docs, resid, manif, audits, activs] = await Promise.all([
    listarDocumentos(ctx, { empresa }),
    listarResiduos(ctx, { empresa }),
    listarManifiestos(ctx, { empresa }),
    listarAuditorias(ctx, { empresa }),
    listarActividades(ctx, { empresa }),
  ]);
  const hallazgosAbiertos = audits.flatMap(a => a.hallazgos).filter(h => h.estado !== 'cerrado');
  const planesAbiertos = audits.flatMap(a => a.hallazgos).filter(h => h.planAccion && h.planAccion.estado !== 'completado');
  const categoriasIncompletas = CATEGORIAS_DOCUMENTALES.filter(cat => !docs.some(d => d.categoria === cat.id && !d.archivado));
  return {
    indicadoresDocumentales: {
      total: docs.length,
      vigentes: docs.filter(d => d.estado === 'vigente').length,
      porVencer: docs.filter(d => d.estado === 'por_vencer').length,
      vencidos: docs.filter(d => d.estado === 'vencido').length,
      pendientes: docs.filter(d => d.estado === 'pendiente').length,
      categoriasIncompletas: categoriasIncompletas.length,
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
