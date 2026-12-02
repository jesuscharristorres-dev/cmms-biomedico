// src/rrhh/rrhhService.js
// Cliente de la API de Gestión Humana (api/rrhh.js). Toda la lógica de negocio (estados de
// documentos, completitud, alertas, renovación de contratos) y la seguridad (permiso del
// módulo y aislamiento por empresa) viven en el servidor: aquí solo se llama a la API.
//
// `usuario` ya no se envía: el historial registra el nombre del usuario de la sesión, que
// decide el servidor (no se confía en un valor enviado por el navegador).

import { apiFetch } from '../services/apiFetch';

async function leer(params) {
  const res = await apiFetch(`/api/rrhh?${new URLSearchParams(params)}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'No se pudo cargar la información de Gestión Humana.');
  return body;
}

async function enviar(accion, datos) {
  const res = await apiFetch('/api/rrhh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, ...datos }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || 'No se pudo guardar el cambio.');
    err.details = body.details;
    throw err;
  }
  return body;
}

const filtroEmpresa = (empresa) => (empresa && empresa !== 'TODAS' ? { empresa } : {});

/* ---- consultas ---- */
export async function listarColaboradores(empresa) {
  return (await leer({ recurso: 'colaboradores', ...filtroEmpresa(empresa) })).colaboradores;
}
export async function obtenerResumen(empresa) {
  return leer({ recurso: 'resumen', ...filtroEmpresa(empresa) });
}
export async function obtenerExpediente(id) {
  return (await leer({ recurso: 'expediente', id })).expediente;
}
export async function listarFuncionesCargo(empresa) {
  return (await leer({ recurso: 'cargos', ...filtroEmpresa(empresa) })).cargos;
}

/* ---- colaboradores ---- */
export async function crearColaborador(datos) {
  return (await enviar('crearColaborador', { datos })).id;
}
export const eliminarColaborador = (id) => enviar('eliminarColaborador', { id });

/* ---- expediente ---- */
export const adjuntarArchivo = (id, ref, datos) => enviar('adjuntarArchivo', { id, datos: { ...datos, ref } });
export const agregarDocumento = (id, datos) => enviar('agregarDocumento', { id, datos });
export const agregarTitulo = (id, datos) => enviar('agregarTitulo', { id, datos });
export const agregarEstudio = (id, datos) => enviar('agregarEstudio', { id, datos });
export const registrarVacuna = (id, datos) => enviar('registrarVacuna', { id, datos });
export const actualizarContrato = (id, datos) => enviar('actualizarContrato', { id, datos });
export const registrarDotacion = (id, datos) => enviar('registrarDotacion', { id, datos });
export const actualizarColaborador = (id, datos) => enviar('actualizarColaborador', { id, datos });

/* ---- funciones del cargo (por empresa) ---- */
export const guardarDocumentoCargo = (empresa, id, url) => enviar('guardarDocumentoCargo', { empresa, id, url });
export const agregarCargo = (empresa, cargo, url) => enviar('agregarCargo', { empresa, cargo, url });
export const eliminarCargo = (empresa, id) => enviar('eliminarCargo', { empresa, id });
