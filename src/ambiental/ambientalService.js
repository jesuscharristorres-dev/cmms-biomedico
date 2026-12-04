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

/* ---- tablero y catálogo ---- */
export const obtenerResumen = (empresa) => leer({ recurso: 'resumen', ...filtroEmpresa(empresa) });
export const obtenerSharepointEstado = async () => leer({ recurso: 'sharepoint-estado' });

/* ---- documentos ---- */
export const listarCategorias = async (empresa) => (await leer({ recurso: 'categorias', ...filtroEmpresa(empresa) })).categorias;
export const listarDocumentos = async (empresa, categoria) => (await leer({ recurso: 'documentos', ...filtroEmpresa(empresa), ...(categoria ? { categoria } : {}) })).documentos;
export const obtenerDocumento = async (id) => (await leer({ recurso: 'documento', id })).documento;
export const crearDocumento = (empresa, datos) => enviar('crearDocumento', { empresa, datos });
export const actualizarDocumento = (id, datos) => enviar('actualizarDocumento', { id, datos });
export const reemplazarArchivoDocumento = (id, archivo) => enviar('reemplazarArchivoDocumento', { id, archivo });
export const archivarDocumento = (id) => enviar('archivarDocumento', { id });

/* ---- residuos ---- */
export const listarResiduos = async (empresa) => (await leer({ recurso: 'residuos', ...filtroEmpresa(empresa) })).residuos;
export const crearResiduo = (empresa, datos) => enviar('crearResiduo', { empresa, datos });
export const actualizarResiduo = (id, datos) => enviar('actualizarResiduo', { id, datos });
export const eliminarResiduo = (id) => enviar('eliminarResiduo', { id });

/* ---- gestores ambientales ---- */
export const listarGestores = async (empresa) => (await leer({ recurso: 'gestores', ...filtroEmpresa(empresa) })).gestores;
export const crearGestor = (empresa, datos) => enviar('crearGestor', { empresa, datos });
export const actualizarGestor = (id, datos) => enviar('actualizarGestor', { id, datos });
export const agregarAutorizacionGestor = (id, datos) => enviar('agregarAutorizacionGestor', { id, datos });

/* ---- manifiestos + certificados ---- */
export const listarManifiestos = async (empresa) => (await leer({ recurso: 'manifiestos', ...filtroEmpresa(empresa) })).manifiestos;
export const crearManifiesto = (empresa, datos) => enviar('crearManifiesto', { empresa, datos });
export const vincularCertificado = (id, datos) => enviar('vincularCertificado', { id, datos });

/* ---- auditorías, hallazgos y planes de acción ---- */
export const listarAuditorias = async (empresa) => (await leer({ recurso: 'auditorias', ...filtroEmpresa(empresa) })).auditorias;
export const obtenerAuditoria = async (id) => (await leer({ recurso: 'auditoria', id })).auditoria;
export const crearAuditoria = (empresa, datos) => enviar('crearAuditoria', { empresa, datos });
export const agregarHallazgo = (id, datos) => enviar('agregarHallazgo', { id, datos });
export const actualizarHallazgo = (id, hallazgoId, datos) => enviar('actualizarHallazgo', { id, hallazgoId, datos });

/* ---- actividades periódicas ---- */
export const listarActividades = async (empresa, tipo) => (await leer({ recurso: 'actividades', ...filtroEmpresa(empresa), ...(tipo ? { tipo } : {}) })).actividades;
export const crearActividad = (empresa, datos) => enviar('crearActividad', { empresa, datos });
export const registrarEjecucionActividad = (id, datos) => enviar('registrarEjecucionActividad', { id, datos });

/* ---- historial / trazabilidad ---- */
export const listarHistorial = async (empresa, entidad, entidadId) => (await leer({ recurso: 'historial', ...filtroEmpresa(empresa), ...(entidad ? { entidad } : {}), ...(entidadId ? { entidadId } : {}) })).historial;
