// api/ambiental.js
// Módulo GESTIÓN AMBIENTAL: documentación (15 categorías), residuos, gestores, manifiestos y
// certificados, auditorías/hallazgos/planes de acción, actividades periódicas e historial.
// Reglas y almacenamiento en lib/ambiental.js. Toda la autorización se decide aquí, en el
// servidor (mismo principio que api/rrhh.js):
//   - sesión válida y permiso del módulo 'ambiental' (lib/usuarios.js → modulos);
//   - aislamiento por empresa (lib/tenancy.js): un usuario de empresa solo ve y modifica lo
//     de su empresa activa; un id ajeno responde 404;
//   - LECTURA solo consulta; escribir exige EMPRESA o SUPER_ADMIN.
//
// GET  ?recurso=resumen[&empresa=][&sede=]                → tablero (indicadores + alertas)
// GET  ?recurso=resumenPorSede&empresa=                    → comparación por sede de esa empresa
// GET  ?recurso=categorias[&empresa=][&sede=]              → catálogo administrable + su estado agregado
// GET  ?recurso=categoriasAdmin                            → catálogo completo (incl. inactivas) — SUPER_ADMIN
// GET  ?recurso=documentos[&empresa=][&categoria=][&sede=][&estado=] → lista de documentos
// GET  ?recurso=documento&id=                      → un documento
// GET  ?recurso=residuos[&empresa=][&sede=]        → lista de registros de residuos (incl. RH1)
// GET  ?recurso=gestores[&empresa=]                → catálogo de gestores ambientales
// GET  ?recurso=manifiestos[&empresa=][&sede=]     → manifiestos + certificado si lo tienen
// GET  ?recurso=auditorias[&empresa=][&sede=]      → lista de auditorías
// GET  ?recurso=auditoria&id=                      → una auditoría con sus hallazgos
// GET  ?recurso=actividades[&empresa=][&tipo=][&sede=] → actividades periódicas
// GET  ?recurso=historial[&empresa=][&entidad=][&entidadId=] → trazabilidad
// POST { accion, ... }                             → crear/editar cada una de las entidades de arriba
//        crearCategoria/actualizarCategoria/cambiarEstadoCategoria exigen SUPER_ADMIN.
//        `datos.sede` (texto libre, opcional) se acepta en documentos/residuos/manifiestos/
//        auditorias/actividades — no es una dimensión de aislamiento (ver lib/ambiental.js).

import { requireAuth } from '../lib/auth.js';
import { empresaFilter, resolveEmpresaForWrite, assertEmpresaParticipaEnModulo } from '../lib/tenancy.js';
import { HttpError, withErrors, methodNotAllowed } from '../lib/http.js';
import {
  resumenCategorias, resumenTablero, resumenPorSede,
  listarCategorias, crearCategoria, actualizarCategoria, cambiarEstadoCategoria,
  listarDocumentos, obtenerDocumento, crearDocumento, actualizarDocumento, reemplazarArchivoDocumento, archivarDocumento, eliminarDocumento,
  listarResiduos, crearResiduo, actualizarResiduo, eliminarResiduo,
  listarGestores, crearGestor, actualizarGestor, agregarAutorizacionGestor,
  listarManifiestos, crearManifiesto, vincularCertificado,
  listarAuditorias, obtenerAuditoria, crearAuditoria, agregarHallazgo, actualizarHallazgo,
  listarActividades, crearActividad, registrarEjecucionActividad,
  listarHistorial,
} from '../lib/ambiental.js';

const MODULO = 'ambiental';

export default withErrors('api/ambiental', 'No se pudo acceder a la base de datos de Gestión Ambiental.', async (req, res) => {
  if (req.method === 'GET') {
    const ctx = await requireAuth(req, { modulo: MODULO });
    const recurso = req.query?.recurso;
    const empresa = empresaFilter(ctx, req.query);
    // Un usuario de empresa ya quedó bloqueado en requireAuth si su empresa no participa en
    // este módulo; falta este caso: SUPER_ADMIN pidiendo explícitamente una empresa que no.
    if (ctx.isSuperAdmin) await assertEmpresaParticipaEnModulo(empresa, MODULO);
    const sede = typeof req.query?.sede === 'string' && req.query.sede ? req.query.sede : null;

    if (recurso === 'resumen') return res.status(200).json(await resumenTablero(ctx, empresa, { sede }));
    if (recurso === 'resumenPorSede') return res.status(200).json({ porSede: await resumenPorSede(ctx, empresa) });
    if (recurso === 'categorias') return res.status(200).json({ categorias: await resumenCategorias(ctx, empresa, { sede }) });
    if (recurso === 'categoriasAdmin') {
      if (!ctx.isSuperAdmin) throw new HttpError(403);
      return res.status(200).json({ categorias: await listarCategorias({ incluirInactivas: true }) });
    }
    if (recurso === 'documentos') return res.status(200).json({ documentos: await listarDocumentos(ctx, { empresa, categoria: req.query?.categoria, sede, estado: req.query?.estado }) });
    if (recurso === 'documento') return res.status(200).json({ documento: await obtenerDocumento(ctx, req.query?.id) });
    if (recurso === 'residuos') return res.status(200).json({ residuos: await listarResiduos(ctx, { empresa, sede }) });
    if (recurso === 'gestores') return res.status(200).json({ gestores: await listarGestores(ctx, { empresa }) });
    if (recurso === 'manifiestos') return res.status(200).json({ manifiestos: await listarManifiestos(ctx, { empresa, sede }) });
    if (recurso === 'auditorias') return res.status(200).json({ auditorias: await listarAuditorias(ctx, { empresa, sede }) });
    if (recurso === 'auditoria') return res.status(200).json({ auditoria: await obtenerAuditoria(ctx, req.query?.id) });
    if (recurso === 'actividades') return res.status(200).json({ actividades: await listarActividades(ctx, { empresa, tipo: req.query?.tipo, sede }) });
    if (recurso === 'historial') return res.status(200).json({ historial: await listarHistorial(ctx, { empresa, entidad: req.query?.entidad, entidadId: req.query?.entidadId }) });
    throw new HttpError(400, 'Recurso no válido.');
  }

  if (req.method !== 'POST') return methodNotAllowed(res, 'GET, POST');

  const ctx = await requireAuth(req, { write: true, modulo: MODULO });
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const { accion } = body;
  const usuario = ctx.user.nombre || ctx.user.email || 'usuario';

  // Categorías documentales (catálogo administrable — SUPER_ADMIN, igual que lib/empresas.js)
  if (accion === 'crearCategoria') {
    if (!ctx.isSuperAdmin) throw new HttpError(403);
    return res.status(201).json({ categoria: await crearCategoria(body.datos || {}, usuario) });
  }
  if (accion === 'actualizarCategoria') {
    if (!ctx.isSuperAdmin) throw new HttpError(403);
    return res.status(200).json({ categoria: await actualizarCategoria(body.id, body.datos || {}, usuario) });
  }
  if (accion === 'cambiarEstadoCategoria') {
    if (!ctx.isSuperAdmin) throw new HttpError(403);
    return res.status(200).json({ categoria: await cambiarEstadoCategoria(body.id, !!body.activa, usuario) });
  }

  // Documentos
  if (accion === 'crearDocumento') {
    const empresa = await resolveEmpresaForWrite(ctx, body.empresa, { modulo: MODULO });
    return res.status(201).json({ documento: await crearDocumento(empresa, body.datos || {}, usuario) });
  }
  if (accion === 'actualizarDocumento') {
    return res.status(200).json({ documento: await actualizarDocumento(ctx, body.id, body.datos || {}, usuario) });
  }
  if (accion === 'reemplazarArchivoDocumento') {
    return res.status(200).json({ documento: await reemplazarArchivoDocumento(ctx, body.id, body.archivo || {}, usuario) });
  }
  if (accion === 'archivarDocumento') {
    return res.status(200).json({ documento: await archivarDocumento(ctx, body.id, usuario) });
  }
  if (accion === 'eliminarDocumento') {
    await eliminarDocumento(ctx, body.id, usuario);
    return res.status(200).json({ ok: true });
  }

  // Residuos
  if (accion === 'crearResiduo') {
    const empresa = await resolveEmpresaForWrite(ctx, body.empresa, { modulo: MODULO });
    return res.status(201).json({ residuo: await crearResiduo(empresa, body.datos || {}, usuario) });
  }
  if (accion === 'actualizarResiduo') {
    return res.status(200).json({ residuo: await actualizarResiduo(ctx, body.id, body.datos || {}, usuario) });
  }
  if (accion === 'eliminarResiduo') {
    await eliminarResiduo(ctx, body.id, usuario);
    return res.status(200).json({ ok: true });
  }

  // Gestores
  if (accion === 'crearGestor') {
    const empresa = await resolveEmpresaForWrite(ctx, body.empresa, { modulo: MODULO });
    return res.status(201).json({ gestor: await crearGestor(empresa, body.datos || {}, usuario) });
  }
  if (accion === 'actualizarGestor') {
    return res.status(200).json({ gestor: await actualizarGestor(ctx, body.id, body.datos || {}, usuario) });
  }
  if (accion === 'agregarAutorizacionGestor') {
    return res.status(200).json({ gestor: await agregarAutorizacionGestor(ctx, body.id, body.datos || {}, usuario) });
  }

  // Manifiestos + certificados
  if (accion === 'crearManifiesto') {
    const empresa = await resolveEmpresaForWrite(ctx, body.empresa, { modulo: MODULO });
    return res.status(201).json({ manifiesto: await crearManifiesto(empresa, body.datos || {}, usuario) });
  }
  if (accion === 'vincularCertificado') {
    return res.status(200).json({ manifiesto: await vincularCertificado(ctx, body.id, body.datos || {}, usuario) });
  }

  // Auditorías, hallazgos y planes de acción
  if (accion === 'crearAuditoria') {
    const empresa = await resolveEmpresaForWrite(ctx, body.empresa, { modulo: MODULO });
    return res.status(201).json({ auditoria: await crearAuditoria(empresa, body.datos || {}, usuario) });
  }
  if (accion === 'agregarHallazgo') {
    return res.status(200).json({ auditoria: await agregarHallazgo(ctx, body.id, body.datos || {}, usuario) });
  }
  if (accion === 'actualizarHallazgo') {
    return res.status(200).json({ auditoria: await actualizarHallazgo(ctx, body.id, body.hallazgoId, body.datos || {}, usuario) });
  }

  // Actividades periódicas
  if (accion === 'crearActividad') {
    const empresa = await resolveEmpresaForWrite(ctx, body.empresa, { modulo: MODULO });
    return res.status(201).json({ actividad: await crearActividad(empresa, body.datos || {}, usuario) });
  }
  if (accion === 'registrarEjecucionActividad') {
    return res.status(200).json({ actividad: await registrarEjecucionActividad(ctx, body.id, body.datos || {}, usuario) });
  }

  throw new HttpError(400, 'Acción no válida.');
});
