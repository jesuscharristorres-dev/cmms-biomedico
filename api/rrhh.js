// api/rrhh.js
// Módulo GESTIÓN HUMANA: colaboradores y su expediente digital, y funciones del cargo.
// Reglas y almacenamiento en lib/rrhh.js. Toda la autorización se decide aquí, en el servidor:
//   - sesión válida y permiso del módulo 'rrhh' (lib/usuarios.js → modulos);
//   - aislamiento por empresa (lib/tenancy.js): un usuario de empresa solo ve y modifica los
//     colaboradores de su empresa activa; un id ajeno responde 404;
//   - LECTURA solo consulta; escribir exige EMPRESA o SUPER_ADMIN.
//
// GET  ?recurso=colaboradores[&empresa=]   → { colaboradores }  (resumen de cada expediente)
// GET  ?recurso=resumen[&empresa=]         → { indicadores, muestra }  (tablero de Inicio)
// GET  ?recurso=expediente&id=             → { expediente }
// GET  ?recurso=cargos[&empresa=]          → { cargos }  (funciones del cargo de UNA empresa)
// POST { accion, ... }                     → crear/eliminar colaborador, acciones del
//                                             expediente y de funciones del cargo.

import { requireAuth } from '../lib/auth.js';
import { empresaFilter, resolveEmpresaForWrite, assertKeyedWrite, assertEmpresaParticipaEnModulo } from '../lib/tenancy.js';
import { HttpError, withErrors, methodNotAllowed } from '../lib/http.js';
import { kv } from '../lib/db.js';
import {
  listarExpedientes, obtenerExpediente, crearColaborador, eliminarColaborador, ACCIONES_EXPEDIENTE,
  resumenColaborador, resumenTablero, vistaExpediente, expKey,
  listarCargos, guardarDocumentoCargo, agregarCargo, eliminarCargo,
} from '../lib/rrhh.js';

const MODULO = 'rrhh';

/** Empresa de las funciones del cargo: usuario de empresa → la suya; SUPER_ADMIN → la que elija. */
function empresaDeCargos(ctx, empresa) {
  if (!ctx.isSuperAdmin) return ctx.empresaId;
  if (typeof empresa !== 'string' || !empresa || empresa === 'TODAS') {
    throw new HttpError(422, 'Selecciona una empresa para ver sus funciones del cargo.');
  }
  return empresa;
}

export default withErrors('api/rrhh', 'No se pudo acceder a la base de datos de Gestión Humana.', async (req, res) => {
  if (req.method === 'GET') {
    const ctx = await requireAuth(req, { modulo: MODULO });
    const recurso = req.query?.recurso;
    if (recurso === 'colaboradores' || recurso === 'resumen') {
      const empresa = empresaFilter(ctx, req.query);
      if (ctx.isSuperAdmin) await assertEmpresaParticipaEnModulo(empresa, MODULO);
      const exps = await listarExpedientes(ctx, empresa);
      if (recurso === 'resumen') return res.status(200).json(resumenTablero(exps));
      return res.status(200).json({ colaboradores: exps.map(e => resumenColaborador(e)) });
    }
    if (recurso === 'expediente') {
      const exp = await obtenerExpediente(ctx, req.query?.id);
      return res.status(200).json({ expediente: vistaExpediente(exp) });
    }
    if (recurso === 'cargos') {
      const empresa = empresaDeCargos(ctx, req.query?.empresa);
      if (ctx.isSuperAdmin) await assertKeyedWrite(ctx, empresa, { modulo: MODULO }); // valida que exista y participe
      return res.status(200).json({ cargos: await listarCargos(empresa) });
    }
    throw new HttpError(400, 'Recurso no válido.');
  }

  if (req.method !== 'POST') return methodNotAllowed(res, 'GET, POST');

  const ctx = await requireAuth(req, { write: true, modulo: MODULO });
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const { accion } = body;
  const usuario = ctx.user.nombre || ctx.user.email || 'usuario';

  if (accion === 'crearColaborador') {
    const datos = body.datos && typeof body.datos === 'object' ? body.datos : {};
    const empresa = await resolveEmpresaForWrite(ctx, datos.empresa, { modulo: MODULO });
    const exp = await crearColaborador(empresa, datos, usuario);
    return res.status(201).json({ id: exp.id });
  }

  if (accion === 'eliminarColaborador') {
    const exp = await obtenerExpediente(ctx, body.id);
    await eliminarColaborador(exp);
    return res.status(200).json({ ok: true });
  }

  if (Object.prototype.hasOwnProperty.call(ACCIONES_EXPEDIENTE, accion)) {
    const exp = await obtenerExpediente(ctx, body.id);
    const datos = body.datos && typeof body.datos === 'object' && !Array.isArray(body.datos) ? body.datos : {};
    ACCIONES_EXPEDIENTE[accion](exp, datos, usuario);
    await kv.set(expKey(exp.id), exp);
    return res.status(200).json({ ok: true });
  }

  if (accion === 'guardarDocumentoCargo' || accion === 'agregarCargo' || accion === 'eliminarCargo') {
    const empresa = await assertKeyedWrite(ctx, empresaDeCargos(ctx, body.empresa), { modulo: MODULO });
    if (accion === 'guardarDocumentoCargo') await guardarDocumentoCargo(empresa, body.id, body.url);
    else if (accion === 'agregarCargo') await agregarCargo(empresa, body.cargo, body.url);
    else await eliminarCargo(empresa, body.id);
    return res.status(200).json({ ok: true });
  }

  throw new HttpError(400, 'Acción no válida.');
});
