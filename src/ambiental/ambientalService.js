// src/ambiental/ambientalService.js
// Cliente de la API de Gestión Ambiental (api/ambiental.js). Toda la lógica de negocio
// (estados de documentos, alertas, integridad referencial) y la seguridad (permiso del
// módulo y aislamiento por empresa) viven en el servidor: aquí solo se llama a la API.

import { apiFetch } from '../services/apiFetch';

async function leer(params) {
  const res = await apiFetch(`/api/ambiental?${new URLSearchParams(params)}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'No se pudo cargar la información de Gestión Ambiental.');
  return body;
}

async function enviar(accion, datos) {
  const res = await apiFetch('/api/ambiental', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...datos }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || 'No se pudo guardar el cambio.');
    err.details = body.details;
    err.status = res.status;
    throw err;
  }
  return body;
}

const filtroEmpresa = (empresa) => (empresa && empresa !== 'TODAS' ? { empresa } : {});
// `sede`: filtro opcional dentro de una empresa concreta (ver AmbientalApp/GestionAmbiental) —
// nunca se envía junto con "Todas las empresas", donde no tendría a qué empresa aplicar.
const filtroSede = (sede) => (sede ? { sede } : {});

/* ---- tablero y catálogo ---- */
export const obtenerResumen = (empresa, sede) => leer({ recurso: 'resumen', ...filtroEmpresa(empresa), ...filtroSede(sede) });
// Solo tiene sentido con UNA empresa concreta (no "TODAS"): comparación de sus propias sedes.
export const obtenerResumenPorSede = async (empresa) => (empresa && empresa !== 'TODAS' ? (await leer({ recurso: 'resumenPorSede', empresa })).porSede : []);

/* ---- categorías documentales (catálogo administrable — SUPER_ADMIN) ---- */
export const listarCategoriasAdmin = async () => (await leer({ recurso: 'categoriasAdmin' })).categorias;
export const crearCategoria = (datos) => enviar('crearCategoria', { datos });
export const actualizarCategoria = (id, datos) => enviar('actualizarCategoria', { id, datos });
export const cambiarEstadoCategoria = (id, activa) => enviar('cambiarEstadoCategoria', { id, activa });

/* ---- documentos ---- */
export const listarCategorias = async (empresa, sede) => (await leer({ recurso: 'categorias', ...filtroEmpresa(empresa), ...filtroSede(sede) })).categorias;
export const listarDocumentos = async (empresa, categoria, sede, estado) => (await leer({ recurso: 'documentos', ...filtroEmpresa(empresa), ...(categoria ? { categoria } : {}), ...filtroSede(sede), ...(estado ? { estado } : {}) })).documentos;
export const obtenerDocumento = async (id) => (await leer({ recurso: 'documento', id })).documento;
export const crearDocumento = (empresa, datos) => enviar('crearDocumento', { empresa, datos });
export const actualizarDocumento = (id, datos) => enviar('actualizarDocumento', { id, datos });
export const reemplazarArchivoDocumento = (id, archivo) => enviar('reemplazarArchivoDocumento', { id, archivo });
export const archivarDocumento = (id) => enviar('archivarDocumento', { id });
export const eliminarDocumento = (id) => enviar('eliminarDocumento', { id });

/* ---- residuos ---- */
export const listarResiduos = async (empresa, sede) => (await leer({ recurso: 'residuos', ...filtroEmpresa(empresa), ...filtroSede(sede) })).residuos;
export const crearResiduo = (empresa, datos) => enviar('crearResiduo', { empresa, datos });
export const actualizarResiduo = (id, datos) => enviar('actualizarResiduo', { id, datos });
export const eliminarResiduo = (id) => enviar('eliminarResiduo', { id });

/* ---- gestores ambientales ---- */
export const listarGestores = async (empresa) => (await leer({ recurso: 'gestores', ...filtroEmpresa(empresa) })).gestores;
export const crearGestor = (empresa, datos) => enviar('crearGestor', { empresa, datos });
export const actualizarGestor = (id, datos) => enviar('actualizarGestor', { id, datos });
export const agregarAutorizacionGestor = (id, datos) => enviar('agregarAutorizacionGestor', { id, datos });

/* ---- manifiestos + certificados ---- */
export const listarManifiestos = async (empresa, sede) => (await leer({ recurso: 'manifiestos', ...filtroEmpresa(empresa), ...filtroSede(sede) })).manifiestos;
export const crearManifiesto = (empresa, datos) => enviar('crearManifiesto', { empresa, datos });
export const vincularCertificado = (id, datos) => enviar('vincularCertificado', { id, datos });

/* ---- auditorías, hallazgos y planes de acción ---- */
export const listarAuditorias = async (empresa, sede) => (await leer({ recurso: 'auditorias', ...filtroEmpresa(empresa), ...filtroSede(sede) })).auditorias;
export const obtenerAuditoria = async (id) => (await leer({ recurso: 'auditoria', id })).auditoria;
export const crearAuditoria = (empresa, datos) => enviar('crearAuditoria', { empresa, datos });
export const agregarHallazgo = (id, datos) => enviar('agregarHallazgo', { id, datos });
export const actualizarHallazgo = (id, hallazgoId, datos) => enviar('actualizarHallazgo', { id, hallazgoId, datos });

/* ---- actividades periódicas ---- */
export const listarActividades = async (empresa, tipo, sede) => (await leer({ recurso: 'actividades', ...filtroEmpresa(empresa), ...(tipo ? { tipo } : {}), ...filtroSede(sede) })).actividades;
export const crearActividad = (empresa, datos) => enviar('crearActividad', { empresa, datos });
export const registrarEjecucionActividad = (id, datos) => enviar('registrarEjecucionActividad', { id, datos });

/* ---- historial / trazabilidad ---- */
export const listarHistorial = async (empresa, entidad, entidadId) => (await leer({ recurso: 'historial', ...filtroEmpresa(empresa), ...(entidad ? { entidad } : {}), ...(entidadId ? { entidadId } : {}) })).historial;
