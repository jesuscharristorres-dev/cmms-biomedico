// lib/rrhh.js
// Módulo GESTIÓN HUMANA: reglas de negocio y almacenamiento del expediente digital de cada
// colaborador. Lo usa api/rrhh.js; vive fuera de api/ para no exponerse como endpoint.
//
// ALMACENAMIENTO (misma interfaz kv que el resto: Vercel KV o PostgreSQL, ver lib/db.js):
//   cmms:rrhh:ids          → conjunto (SADD/SREM, atómico) con los ids de los colaboradores
//   cmms:rrhh:exp:<id>     → el expediente COMPLETO de un colaborador (datos, documentos,
//                            títulos, estudios, vacunas, contrato, dotación, historial)
//   cmms:rrhh:cargos       → { [empresaId]: [{ id, cargo, archivo }] } — funciones del cargo
// Cada expediente es su propio registro: editar uno no reescribe los de los demás (evita el
// problema de "una sola lista gigante" de los módulos antiguos).
//
// MULTIEMPRESA: cada expediente lleva `empresa` (empresa_id) y solo se lee o escribe si el
// usuario tiene acceso a esa empresa (lib/tenancy.js). Un id de otra empresa responde 404.
//
// DOCUMENTOS: como en el CMMS biomédico, la plataforma NO guarda archivos — solo el ENLACE
// (Drive, OneDrive, SharePoint…). `archivo` = { nombre, url, fechaCarga }.

import crypto from 'node:crypto';
import { kv } from './db.js';
import { HttpError } from './http.js';
import { canAccessEmpresa } from './tenancy.js';

export const IDS_KEY = 'cmms:rrhh:ids';
export const CARGOS_KEY = 'cmms:rrhh:cargos';
export const expKey = (id) => `cmms:rrhh:exp:${id}`;

const DIAS_ALERTA_VENCIMIENTO = 60;
export const MESES_RENOVACION_CONTRATO = 3;

export const DOCUMENTOS_BASE = [
  { clave: 'cedula', tipo: 'Cédula', nombre: 'Cédula de ciudadanía' },
  { clave: 'hv', tipo: 'Hoja de vida', nombre: 'Hoja de vida actualizada' },
  { clave: 'eps', tipo: 'Certificados', nombre: 'Certificado de afiliación a EPS' },
  { clave: 'arl', tipo: 'Certificados', nombre: 'Certificado de afiliación a ARL' },
  { clave: 'pension', tipo: 'Certificados', nombre: 'Certificado de fondo de pensiones' },
  { clave: 'caja', tipo: 'Certificados', nombre: 'Afiliación a caja de compensación' },
  { clave: 'rut', tipo: 'Certificados', nombre: 'RUT' },
  { clave: 'banco', tipo: 'Certificados', nombre: 'Certificación bancaria' },
  { clave: 'antecedentes', tipo: 'Certificados', nombre: 'Certificado de antecedentes' },
  { clave: 'examen_ingreso', tipo: 'Otros documentos', nombre: 'Examen médico ocupacional de ingreso' },
  { clave: 'examen_periodico', tipo: 'Otros documentos', nombre: 'Examen médico ocupacional periódico' },
  { clave: 'contrato', tipo: 'Contrato', nombre: 'Contrato laboral firmado' },
  { clave: 'confidencialidad', tipo: 'Otros documentos', nombre: 'Acuerdo de confidencialidad' },
];
export const CARGOS_BASE = ['Director', 'Coordinador', 'Analista', 'Auxiliar'];

export const TIPO_CONTRATO_LARGO = {
  Indefinido: 'Contrato a término indefinido',
  'Término fijo': 'Contrato a término fijo',
  'Obra o labor': 'Contrato por obra o labor',
  'Prestación de servicios': 'Contrato de prestación de servicios',
  Aprendizaje: 'Contrato de aprendizaje',
};
export const TIPOS_CONTRATO = Object.keys(TIPO_CONTRATO_LARGO);
export const AREAS = ['Administración', 'Biomédica', 'Calidad', 'SST', 'Operaciones', 'Gestión Humana'];
export const TIPOS_DOCUMENTO = ['Cédula', 'Hoja de vida', 'Títulos', 'Actas de grado', 'Certificados', 'Estudios complementarios', 'Contrato', 'Otros documentos'];
const JORNADAS = ['Tiempo completo', 'Medio tiempo', 'Por horas'];
const NIVELES = ['Técnico', 'Tecnológico', 'Pregrado', 'Especialización', 'Maestría', 'Doctorado'];
const TIPOS_ESTUDIO = ['Curso', 'Diplomado', 'Certificación', 'Seminario'];
const TIPOS_ID = ['CC', 'CE', 'PA', 'TI', 'PPT'];

/* ---------------------------------------------------------------- */
/* FECHAS                                                            */
/* ---------------------------------------------------------------- */
// "Hoy" en Colombia (la fecha del servidor puede estar en UTC).
export const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
const fmtCorta = (iso) => iso.split('-').reverse().join('/');

export function diasHasta(fechaISO, hoy = hoyISO()) {
  if (!fechaISO) return null;
  return Math.round((Date.parse(`${fechaISO}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / 86400000);
}

export function sumarMeses(fechaISO, meses) {
  const [a, m, d] = fechaISO.split('-').map(Number);
  const base = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(d, ultimoDia));
  return base.toISOString().slice(0, 10);
}

function restarDias(fechaISO, dias) {
  const f = new Date(`${fechaISO}T00:00:00Z`);
  f.setUTCDate(f.getUTCDate() - dias);
  return f.toISOString().slice(0, 10);
}

// La alarma del contrato suena desde 1 mes y 1 día antes de terminar el periodo.
export function fechaAlarmaContrato(fechaFin) {
  return fechaFin ? restarDias(sumarMeses(fechaFin, -1), 1) : null;
}

/* ---------------------------------------------------------------- */
/* REGLAS DE ESTADO                                                  */
/* ---------------------------------------------------------------- */
export function estadoDocumento(doc, hoy) {
  if (!doc.archivo) return 'pendiente';
  const dias = diasHasta(doc.fechaVencimiento, hoy);
  if (dias == null) return 'vigente';
  if (dias < 0) return 'vencido';
  if (dias <= DIAS_ALERTA_VENCIMIENTO) return 'por_vencer';
  return 'vigente';
}

export function estadoVacuna(v, hoy) {
  const dias = diasHasta(v.proximaDosis, hoy);
  if (dias == null) return 'completa';
  return dias < 0 ? 'vencida' : 'pendiente';
}

export function estadoContrato(c, hoy) {
  const dias = diasHasta(c.fechaFin, hoy);
  if (dias == null) return { clave: 'activo', dias: null, alarma: null };
  const alarma = fechaAlarmaContrato(c.fechaFin);
  if (dias < 0) return { clave: 'finalizado', dias, alarma };
  if (diasHasta(alarma, hoy) <= 0) return { clave: 'por_vencer', dias, alarma };
  return { clave: 'activo', dias, alarma };
}

/**
 * Renovación automática: cada periodo dura 3 meses desde la fecha de inicio; al cumplirse,
 * el contrato se renueva solo por otros 3 meses y queda en el historial. Muta `exp` y
 * devuelve true si hubo cambios (el llamador los guarda).
 */
export function renovarContrato(exp, hoy = hoyISO()) {
  const k = exp.contrato;
  if (!k || !k.fechaInicio) return false;
  let cambio = false;
  if (!k.fechaFin) { k.fechaFin = sumarMeses(k.fechaInicio, MESES_RENOVACION_CONTRATO); cambio = true; }
  let renovadas = 0;
  let ultima = null;
  while (k.fechaFin <= hoy && renovadas < 1000) {
    ultima = k.fechaFin;
    k.fechaFin = sumarMeses(k.fechaFin, MESES_RENOVACION_CONTRATO);
    renovadas += 1;
  }
  if (renovadas) {
    k.renovaciones = (k.renovaciones || 0) + renovadas;
    agregarHistorial(exp, 'Renovación automática del contrato',
      `Contrato renovado automáticamente por ${MESES_RENOVACION_CONTRATO} meses el ${fmtCorta(ultima)}; nueva terminación del periodo: ${fmtCorta(k.fechaFin)}.`,
      'contrato', null, ultima);
    cambio = true;
  }
  return cambio;
}

/** Todos los documentos del expediente en una lista (generales, títulos, actas, estudios, vacunas). */
export function documentosUnificados(exp, hoy = hoyISO()) {
  const lista = [];
  exp.documentos.forEach(d => lista.push({
    ref: { coleccion: 'documentos', id: d.id }, tipo: d.tipo, nombre: d.nombre, requerido: d.requerido,
    fechaExpedicion: d.fechaExpedicion, fechaVencimiento: d.fechaVencimiento, archivo: d.archivo,
  }));
  exp.titulos.forEach(t => {
    lista.push({ ref: { coleccion: 'titulos', id: t.id }, tipo: 'Títulos', nombre: `Título — ${t.titulo}`, requerido: true, fechaVencimiento: null, archivo: t.archivo });
    lista.push({ ref: { coleccion: 'actas', id: t.id }, tipo: 'Actas de grado', nombre: `Acta de grado — ${t.titulo}`, requerido: true, fechaVencimiento: null, archivo: t.acta?.archivo || null });
  });
  exp.estudios.forEach(s => lista.push({
    ref: { coleccion: 'estudios', id: s.id }, tipo: 'Estudios complementarios', nombre: `Certificado — ${s.nombre}`, requerido: true,
    fechaVencimiento: s.fechaVencimiento, archivo: s.archivo,
  }));
  exp.vacunas.forEach(v => lista.push({
    ref: { coleccion: 'vacunas', id: v.id }, tipo: 'Vacunación', nombre: `Soporte de vacunación — ${v.vacuna} (${v.dosis})`, requerido: true,
    fechaVencimiento: null, archivo: v.archivo,
  }));
  return lista.map(d => ({ ...d, id: `${d.ref.coleccion}:${d.ref.id}`, estado: estadoDocumento(d, hoy), fechaCarga: d.archivo?.fechaCarga || null }));
}

export function calcularCompletitud(documentos) {
  const requeridos = documentos.filter(d => d.requerido);
  const completos = requeridos.filter(d => d.estado === 'vigente' || d.estado === 'por_vencer');
  const pendientes = requeridos.filter(d => d.estado === 'pendiente' || d.estado === 'vencido').map(d => ({
    id: d.id, ref: d.ref, nombre: d.nombre, motivo: d.estado === 'vencido' ? 'Actualización de documento (vencido)' : 'Documento pendiente de carga',
  }));
  const total = requeridos.length;
  return { completos: completos.length, total, porcentaje: total ? Math.round((completos.length / total) * 100) : 100, pendientes };
}

function calcularAlertas(exp, documentos, hoy) {
  const alertas = [];
  documentos.forEach(d => {
    if (d.estado === 'vencido') alertas.push({ nivel: 'rojo', texto: `Documento vencido: ${d.nombre}`, ref: d.ref });
    else if (d.estado === 'pendiente') alertas.push({ nivel: 'rojo', texto: `Documento pendiente: ${d.nombre}`, ref: d.ref });
    else if (d.estado === 'por_vencer') alertas.push({ nivel: 'amarillo', texto: `${d.nombre} vence en ${diasHasta(d.fechaVencimiento, hoy)} días`, ref: d.ref });
  });
  exp.vacunas.forEach(v => {
    const est = estadoVacuna(v, hoy);
    if (est === 'vencida') alertas.push({ nivel: 'amarillo', texto: `Vacuna requiere actualización: ${v.vacuna}` });
    else if (est === 'pendiente') alertas.push({ nivel: 'amarillo', texto: `Próxima dosis de ${v.vacuna} programada` });
  });
  if (exp.contrato) {
    const ec = estadoContrato(exp.contrato, hoy);
    if (ec.clave === 'finalizado') alertas.push({ nivel: 'rojo', texto: 'Contrato finalizado' });
    else if (ec.clave === 'por_vencer') alertas.push({ nivel: 'amarillo', texto: `Alarma de contrato: el periodo termina el ${fmtCorta(exp.contrato.fechaFin)} (en ${ec.dias} días); se renovará automáticamente por ${MESES_RENOVACION_CONTRATO} meses` });
    else alertas.push({ nivel: 'verde', texto: 'Contrato vigente' });
  }
  const orden = { rojo: 0, amarillo: 1, verde: 2 };
  return alertas.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}

function estadoDocumentacion(completitud, documentos) {
  if (completitud.pendientes.length > 0) return 'Con pendientes';
  if (documentos.some(d => d.estado === 'por_vencer')) return 'Por vencer';
  return 'Completa';
}

export function resumenColaborador(exp, hoy = hoyISO()) {
  const documentos = documentosUnificados(exp, hoy);
  const completitud = calcularCompletitud(documentos);
  return {
    ...exp.colaborador,
    empresa: exp.empresa,
    tipoContrato: exp.contrato?.tipo || '—',
    completitud,
    documentacion: estadoDocumentacion(completitud, documentos),
    documentosTotal: documentos.filter(d => d.archivo).length,
  };
}

/** El expediente tal como lo muestra la pantalla (con estados y alertas calculados). */
export function vistaExpediente(exp, hoy = hoyISO()) {
  const documentos = documentosUnificados(exp, hoy);
  const docContrato = documentos.find(d => d.ref.coleccion === 'documentos' && d.ref.id === `${exp.id}-doc-contrato`) || null;
  return {
    colaborador: { ...exp.colaborador, empresa: exp.empresa },
    documentos,
    titulos: exp.titulos,
    estudios: exp.estudios.map(s => ({ ...s, estado: estadoDocumento(s, hoy) })),
    vacunas: exp.vacunas.map(v => ({ ...v, estado: estadoVacuna(v, hoy) })),
    contrato: exp.contrato ? { ...exp.contrato, estado: estadoContrato(exp.contrato, hoy), documento: docContrato } : null,
    historial: [...exp.historial].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    completitud: calcularCompletitud(documentos),
    alertas: calcularAlertas(exp, documentos, hoy),
  };
}

/** Indicadores del tablero de Inicio para un conjunto de expedientes. */
export function resumenTablero(exps, hoy = hoyISO()) {
  const colaboradores = exps.map(e => resumenColaborador(e, hoy));
  const porArea = {};
  colaboradores.forEach(c => { porArea[c.area] = (porArea[c.area] || 0) + 1; });
  const vencimientos = [];
  let documentosPorVencer = 0;
  exps.forEach(exp => documentosUnificados(exp, hoy).forEach(d => {
    if (d.estado === 'por_vencer') documentosPorVencer += 1;
    if (d.estado === 'por_vencer' || d.estado === 'vencido') {
      vencimientos.push({ colaboradorId: exp.id, colaborador: exp.colaborador.nombreCompleto, documento: d.nombre, estado: d.estado, fecha: d.fechaVencimiento, dias: diasHasta(d.fechaVencimiento, hoy) });
    }
  }));
  exps.forEach(exp => {
    if (!exp.contrato) return;
    const ec = estadoContrato(exp.contrato, hoy);
    if (ec.clave !== 'por_vencer') return;
    vencimientos.push({ colaboradorId: exp.id, colaborador: exp.colaborador.nombreCompleto, documento: 'Contrato laboral (renovación automática)', estado: 'por_vencer', fecha: exp.contrato.fechaFin, dias: ec.dias, esContrato: true });
  });
  const promedio = colaboradores.length ? Math.round(colaboradores.reduce((s, c) => s + c.completitud.porcentaje, 0) / colaboradores.length) : 0;
  return {
    indicadores: {
      colaboradoresActivos: colaboradores.filter(c => c.estado === 'Activo').length,
      documentosRegistrados: colaboradores.reduce((s, c) => s + c.documentosTotal, 0),
      documentosPorVencer,
      contratosActivos: exps.filter(e => e.contrato && estadoContrato(e.contrato, hoy).clave !== 'finalizado').length,
      documentacionPendiente: colaboradores.filter(c => c.documentacion === 'Con pendientes').length,
    },
    muestra: {
      total: colaboradores.length,
      completitudPromedio: promedio,
      porArea: Object.entries(porArea).sort((a, b) => b[1] - a[1]),
      menorCompletitud: [...colaboradores].sort((a, b) => a.completitud.porcentaje - b.completitud.porcentaje).slice(0, 5),
      vencimientos: vencimientos.sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0)).slice(0, 6),
    },
  };
}

/* ---------------------------------------------------------------- */
/* VALIDACIÓN DE ENTRADAS (whitelist: nada del cliente se guarda tal cual) */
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

function numero(v, campo, { min = 0, max = 100000 } = {}) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(422, 'Los datos enviados no son válidos.', { [campo]: 'Número no válido.' });
  return Math.round(n);
}

function nombreDesdeUrl(url) {
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (host.includes('drive.google') || host.includes('docs.google')) return 'Google Drive';
  if (host.includes('sharepoint')) return 'SharePoint';
  if (host.includes('onedrive') || host.includes('1drv.ms')) return 'OneDrive';
  if (host.includes('dropbox')) return 'Dropbox';
  return host;
}

/** Enlace a un documento: solo http(s) (nunca javascript:, data:, etc.). */
export function enlace(v, campo = 'archivo', { requerido = false } = {}) {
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

const nuevoId = (prefijo) => `${prefijo}_${crypto.randomBytes(8).toString('hex')}`;

function agregarHistorial(exp, titulo, detalle, tipo, usuario, fechaH = hoyISO()) {
  exp.historial.push({
    id: nuevoId('his'), fecha: fechaH, titulo,
    detalle: usuario ? `${detalle} Registrado por ${usuario}.` : detalle, tipo,
  });
}

/* ---------------------------------------------------------------- */
/* ALMACENAMIENTO                                                    */
/* ---------------------------------------------------------------- */
/** Expedientes visibles para el usuario (todas sus empresas o la filtrada). Aplica renovaciones. */
export async function listarExpedientes(ctx, filtroEmpresa) {
  const empresa = ctx.isSuperAdmin ? filtroEmpresa : ctx.empresaId;
  const ids = (await kv.smembers(IDS_KEY)) || [];
  const exps = (await Promise.all(ids.map(id => kv.get(expKey(id)))))
    .filter(e => e && canAccessEmpresa(ctx, e.empresa) && (!empresa || e.empresa === empresa));
  const hoy = hoyISO();
  await Promise.all(exps.map(exp => (renovarContrato(exp, hoy) ? kv.set(expKey(exp.id), exp) : null)));
  return exps;
}

/** Un expediente por id, SOLO si es de una empresa accesible (si no, 404 como si no existiera). */
export async function obtenerExpediente(ctx, id) {
  if (typeof id !== 'string' || !/^col_[0-9a-f]{16}$/.test(id)) throw new HttpError(404);
  const exp = await kv.get(expKey(id));
  if (!exp || !canAccessEmpresa(ctx, exp.empresa)) throw new HttpError(404);
  if (renovarContrato(exp)) await kv.set(expKey(exp.id), exp);
  return exp;
}

/** Crea un colaborador con su expediente vacío (documentos requeridos pendientes) y su contrato. */
export async function crearColaborador(empresa, datos, usuario) {
  const id = nuevoId('col');
  const nombres = texto(datos.nombres, 80, 'nombres', { requerido: true });
  const apellidos = texto(datos.apellidos, 80, 'apellidos', { requerido: true });
  const cargo = texto(datos.cargo, 120, 'cargo', { requerido: true });
  const area = opcion(datos.area, AREAS, 'area');
  const tipoContrato = opcion(datos.tipoContrato, TIPOS_CONTRATO, 'tipoContrato');
  const fechaIngreso = fecha(datos.fechaIngreso, 'fechaIngreso', { requerido: true });
  const exp = {
    id, empresa,
    colaborador: {
      id, nombres, apellidos, nombreCompleto: `${nombres} ${apellidos}`,
      genero: datos.genero === 'Femenino' ? 'F' : 'M',
      tipoDocumento: opcion(datos.tipoDocumento || 'CC', TIPOS_ID, 'tipoDocumento'),
      documento: texto(datos.documento, 30, 'documento', { requerido: true }),
      cargo, area, estado: 'Activo', fechaIngreso,
      fechaNacimiento: fecha(datos.fechaNacimiento, 'fechaNacimiento'),
      estadoCivil: '', ciudad: texto(datos.ciudad, 80, 'ciudad'), telefono: texto(datos.telefono, 40, 'telefono'),
      correo: texto(datos.correo, 160, 'correo'), direccion: '',
      contactoEmergencia: { nombre: '', parentesco: '', telefono: '' }, perfil: '', dotacion: null,
    },
    documentos: DOCUMENTOS_BASE.map(d => ({
      id: `${id}-doc-${d.clave}`, clave: d.clave, tipo: d.tipo, nombre: d.nombre, requerido: true,
      fechaExpedicion: null, fechaVencimiento: null, archivo: null,
    })),
    titulos: [], estudios: [], vacunas: [],
    contrato: {
      id: `${id}-contrato`, tipo: tipoContrato, tipoDescripcion: TIPO_CONTRATO_LARGO[tipoContrato],
      fechaInicio: fechaIngreso, fechaFin: null, cargo, area, jornada: 'Tiempo completo', renovaciones: 0,
    },
    historial: [],
  };
  agregarHistorial(exp, 'Ingreso a la organización', `Vinculación como ${cargo}.`, 'ingreso', usuario, fechaIngreso);
  renovarContrato(exp);
  await kv.set(expKey(id), exp);
  await kv.sadd(IDS_KEY, id);
  return exp;
}

export async function eliminarColaborador(exp) {
  await kv.del(expKey(exp.id));
  await kv.srem(IDS_KEY, exp.id);
}

const buscar = (lista, id) => {
  const x = lista.find(e => e.id === id);
  if (!x) throw new HttpError(404);
  return x;
};

/** Operaciones de escritura sobre un expediente (muta `exp`; el llamador lo guarda). */
export const ACCIONES_EXPEDIENTE = {
  adjuntarArchivo(exp, { ref, archivo, fechaExpedicion, fechaVencimiento }, usuario) {
    const nuevo = enlace(archivo, 'archivo', { requerido: true });
    const coleccion = ref?.coleccion;
    let nombre;
    if (coleccion === 'documentos') {
      const d = buscar(exp.documentos, ref.id);
      d.archivo = nuevo;
      d.fechaExpedicion = fecha(fechaExpedicion, 'fechaExpedicion') || hoyISO();
      d.fechaVencimiento = fecha(fechaVencimiento, 'fechaVencimiento');
      nombre = d.nombre;
    } else if (coleccion === 'titulos') {
      const t = buscar(exp.titulos, ref.id); t.archivo = nuevo; t.verificado = true; nombre = `Título — ${t.titulo}`;
    } else if (coleccion === 'actas') {
      const t = buscar(exp.titulos, ref.id); t.acta = { ...(t.acta || {}), archivo: nuevo }; nombre = `Acta de grado — ${t.titulo}`;
    } else if (coleccion === 'estudios') {
      const s = buscar(exp.estudios, ref.id); s.archivo = nuevo;
      if (fechaVencimiento !== undefined) s.fechaVencimiento = fecha(fechaVencimiento, 'fechaVencimiento');
      nombre = `Certificado — ${s.nombre}`;
    } else if (coleccion === 'vacunas') {
      const v = buscar(exp.vacunas, ref.id); v.archivo = nuevo; nombre = `Soporte de vacunación — ${v.vacuna}`;
    } else {
      throw new HttpError(400, 'Documento no válido.');
    }
    agregarHistorial(exp, 'Enlace de documento registrado', `${nombre}.`, 'documento', usuario);
  },

  agregarDocumento(exp, datos, usuario) {
    const tipo = opcion(datos.tipo, TIPOS_DOCUMENTO, 'tipo');
    const nombre = texto(datos.nombre, 160, 'nombre', { requerido: true });
    exp.documentos.push({
      id: nuevoId('doc'), clave: null, tipo, nombre, requerido: false,
      fechaExpedicion: fecha(datos.fechaExpedicion, 'fechaExpedicion') || hoyISO(),
      fechaVencimiento: fecha(datos.fechaVencimiento, 'fechaVencimiento'),
      archivo: enlace(datos.archivo),
    });
    agregarHistorial(exp, 'Nuevo documento', `${tipo}: ${nombre}.`, 'documento', usuario);
  },

  agregarTitulo(exp, datos, usuario) {
    const titulo = texto(datos.titulo, 160, 'titulo', { requerido: true });
    const institucion = texto(datos.institucion, 160, 'institucion', { requerido: true });
    const fechaActa = fecha(datos.fechaActa, 'fechaActa');
    const archivo = enlace(datos.archivo);
    exp.titulos.push({
      id: nuevoId('tit'), titulo, institucion, nivel: opcion(datos.nivel, NIVELES, 'nivel'),
      anio: numero(datos.anio, 'anio', { min: 1900, max: 2100 }), verificado: !!archivo, archivo,
      acta: { fecha: fechaActa ? fmtCorta(fechaActa) : '', archivo: enlace(datos.archivoActa, 'archivoActa') },
    });
    agregarHistorial(exp, 'Nuevo título académico', `${titulo} — ${institucion}.`, 'estudio', usuario);
  },

  agregarEstudio(exp, datos, usuario) {
    const nombre = texto(datos.nombre, 160, 'nombre', { requerido: true });
    const horas = numero(datos.horas, 'horas', { max: 10000 }) || 0;
    exp.estudios.push({
      id: nuevoId('est'), nombre, institucion: texto(datos.institucion, 160, 'institucion', { requerido: true }),
      tipo: opcion(datos.tipo, TIPOS_ESTUDIO, 'tipo'), horas, anio: numero(datos.anio, 'anio', { min: 1900, max: 2100 }),
      fechaVencimiento: fecha(datos.fechaVencimiento, 'fechaVencimiento'), archivo: enlace(datos.archivo),
    });
    agregarHistorial(exp, 'Nuevo estudio complementario', `${nombre} (${horas} horas).`, 'estudio', usuario);
  },

  registrarVacuna(exp, datos, usuario) {
    const vacuna = texto(datos.vacuna, 80, 'vacuna', { requerido: true });
    const dosis = texto(datos.dosis, 40, 'dosis', { requerido: true });
    exp.vacunas.push({
      id: nuevoId('vac'), vacuna, dosis, fecha: fecha(datos.fecha, 'fecha', { requerido: true }),
      lote: texto(datos.lote, 60, 'lote'), proximaDosis: fecha(datos.proximaDosis, 'proximaDosis'),
      archivo: enlace(datos.archivo),
    });
    agregarHistorial(exp, 'Vacuna registrada', `${vacuna} — ${dosis}.`, 'vacuna', usuario);
  },

  actualizarContrato(exp, datos, usuario) {
    const tipo = opcion(datos.tipo, TIPOS_CONTRATO, 'tipo');
    const cargo = texto(datos.cargo, 120, 'cargo', { requerido: true });
    const area = opcion(datos.area, AREAS, 'area');
    const archivo = enlace(datos.archivo);
    // La terminación se recalcula: periodos de 3 meses desde la (nueva) fecha de inicio.
    exp.contrato = {
      ...(exp.contrato || { id: `${exp.id}-contrato`, renovaciones: 0 }),
      tipo, tipoDescripcion: TIPO_CONTRATO_LARGO[tipo], fechaInicio: fecha(datos.fechaInicio, 'fechaInicio', { requerido: true }),
      fechaFin: null, cargo, area, jornada: opcion(datos.jornada, JORNADAS, 'jornada'),
    };
    exp.colaborador.cargo = cargo;
    exp.colaborador.area = area;
    if (archivo) {
      const d = exp.documentos.find(x => x.id === `${exp.id}-doc-contrato`);
      if (d) { d.archivo = archivo; d.fechaExpedicion = hoyISO(); }
    }
    agregarHistorial(exp, 'Actualización de contrato', `${tipo} — ${cargo}.`, 'contrato', usuario);
    renovarContrato(exp);
  },

  registrarDotacion(exp, { recibio, url, fecha: f }, usuario) {
    if (typeof recibio !== 'boolean') throw new HttpError(422, 'Indica si recibió dotación.', { recibio: 'Campo obligatorio.' });
    const fechaD = fecha(f, 'fecha') || hoyISO();
    exp.colaborador.dotacion = recibio
      ? { recibio: true, fecha: fechaD, archivo: enlace(url, 'archivo', { requerido: true }) }
      : { recibio: false, fecha: fechaD, archivo: null };
    agregarHistorial(exp, 'Dotación', recibio ? 'Se registró la entrega de dotación con su soporte.' : 'Se registró que el colaborador no recibió dotación.', 'documento', usuario);
  },

  actualizarColaborador(exp, cambios, usuario) {
    const c = exp.colaborador;
    const limites = { telefono: 40, correo: 160, direccion: 200, ciudad: 80, estadoCivil: 40, perfil: 2000 };
    Object.entries(limites).forEach(([k, max]) => { if (cambios[k] !== undefined) c[k] = texto(cambios[k], max, k); });
    if (cambios.contactoEmergencia && typeof cambios.contactoEmergencia === 'object') {
      c.contactoEmergencia = {
        ...c.contactoEmergencia,
        nombre: texto(cambios.contactoEmergencia.nombre, 120, 'emergenciaNombre'),
        telefono: texto(cambios.contactoEmergencia.telefono, 40, 'emergenciaTelefono'),
      };
    }
    agregarHistorial(exp, 'Actualización de información', 'Se actualizaron datos personales del colaborador.', 'documento', usuario);
  },
};

/* ---------------------------------------------------------------- */
/* FUNCIONES DEL CARGO (por empresa)                                 */
/* ---------------------------------------------------------------- */
async function leerCargos() {
  const data = await kv.get(CARGOS_KEY);
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

/** Cargos de una empresa; la primera vez arranca con Director, Coordinador, Analista y Auxiliar. */
export async function listarCargos(empresa) {
  const data = await leerCargos();
  return data[empresa] || CARGOS_BASE.map(cargo => ({ id: `cargo_${cargo.toLowerCase()}`, cargo, archivo: null }));
}

async function guardarCargos(empresa, lista) {
  const data = await leerCargos();
  data[empresa] = lista;
  await kv.set(CARGOS_KEY, data);
}

export async function guardarDocumentoCargo(empresa, id, url) {
  const lista = await listarCargos(empresa);
  buscar(lista, id).archivo = enlace(url, 'url', { requerido: true });
  await guardarCargos(empresa, lista);
}

export async function agregarCargo(empresa, cargo, url) {
  const lista = await listarCargos(empresa);
  lista.push({ id: nuevoId('cargo'), cargo: texto(cargo, 120, 'cargo', { requerido: true }), archivo: enlace(url, 'url') });
  await guardarCargos(empresa, lista);
}

export async function eliminarCargo(empresa, id) {
  const lista = await listarCargos(empresa);
  buscar(lista, id);
  await guardarCargos(empresa, lista.filter(x => x.id !== id));
}
