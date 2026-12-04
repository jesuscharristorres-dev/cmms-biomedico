// lib/sharepoint.js
// Integración con Microsoft SharePoint vía Microsoft Graph API, para el módulo de Gestión
// Ambiental: los ARCHIVOS binarios viven en SharePoint, nunca en Vercel KV — KV solo guarda
// metadatos (itemId, nombre, webUrl, tamaño, fecha) que apuntan a ese archivo.
//
// Autenticación: OAuth 2.0 Client Credentials (aplicación, no usuario) contra Azure AD —
// es el flujo correcto para una integración servidor-a-servidor sin usuario interactivo.
// Requiere que un administrador de Microsoft 365 haya registrado una aplicación en Azure AD
// con permiso de aplicación Sites.Selected (preferido: acceso solo al sitio de SharePoint que
// de verdad se usa, no a todos los sitios del tenant) o Sites.ReadWrite.All, concedido con
// consentimiento de administrador, y haya compartido ese permiso con el sitio concreto.
//
// VARIABLES DE ENTORNO REQUERIDAS (ninguna existe todavía en este proyecto — deben darse de
// alta en Vercel, Production y Preview, nunca en el frontend):
//   MS_GRAPH_TENANT_ID      — id del tenant de Azure AD (o su dominio, p. ej. "contoso.onmicrosoft.com").
//   MS_GRAPH_CLIENT_ID      — id de la aplicación (App registration) en Azure AD.
//   MS_GRAPH_CLIENT_SECRET  — secreto de cliente de esa aplicación.
//   MS_GRAPH_SITE_ID        — id del sitio de SharePoint (GET /sites/{hostname}:/{path} con el
//                             propio Graph Explorer para obtenerlo una vez).
//   MS_GRAPH_DRIVE_ID       — id de la biblioteca de documentos (drive) dentro de ese sitio
//                             (GET /sites/{siteId}/drives para listarlas).
//
// Mientras estas variables no estén configuradas, toda función de este archivo lanza un
// HttpError 503 explícito — nunca se simula una operación exitosa ni se guarda un metadato
// de un archivo que en realidad no se subió.
//
// LÍMITE CONOCIDO: la subida usada aquí (PUT .../content) es la "subida simple" de Graph,
// válida hasta 4 MB. Para archivos más grandes hace falta una sesión de carga por partes
// (createUploadSession) — no implementada todavía; si se necesita, es una extensión de este
// mismo archivo, no un cambio de arquitectura.

import { HttpError } from './http.js';

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const LOGIN_BASE = 'https://login.microsoftonline.com';
const LIMITE_SUBIDA_SIMPLE = 4 * 1024 * 1024; // 4 MB — límite real de Graph para PUT .../content

const VARS_REQUERIDAS = ['MS_GRAPH_TENANT_ID', 'MS_GRAPH_CLIENT_ID', 'MS_GRAPH_CLIENT_SECRET', 'MS_GRAPH_SITE_ID', 'MS_GRAPH_DRIVE_ID'];

/** true solo si TODAS las variables requeridas están presentes (no valida que sean correctas). */
export function sharepointConfigurado(env = process.env) {
  return VARS_REQUERIDAS.every(k => (env[k] || '').trim());
}

/** Qué falta configurar — para mostrarlo en el panel de Configuración del módulo, sin exponer valores. */
export function variablesFaltantes(env = process.env) {
  return VARS_REQUERIDAS.filter(k => !(env[k] || '').trim());
}

function env(nombre) {
  const v = (process.env[nombre] || '').trim();
  if (!v) {
    throw new HttpError(503,
      `La integración con SharePoint no está configurada: falta la variable de entorno ${nombre}. ` +
      'Un administrador debe configurarla en Vercel (ver lib/sharepoint.js para la lista completa y los permisos de Microsoft Graph necesarios).');
  }
  return v;
}

// Token cacheado EN MEMORIA del proceso (vive mientras la instancia serverless esté caliente;
// una instancia nueva simplemente lo vuelve a pedir — igual que el resto de la app no comparte
// estado entre instancias). Se renueva 60 s antes de expirar para no arriesgar una petición
// con un token que vence a mitad de camino.
let tokenCache = null;

async function obtenerToken() {
  const tenantId = env('MS_GRAPH_TENANT_ID');
  const clientId = env('MS_GRAPH_CLIENT_ID');
  const clientSecret = env('MS_GRAPH_CLIENT_SECRET');
  if (tokenCache && tokenCache.expiraEn > Date.now() + 60_000) return tokenCache.token;

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });
  let res;
  try {
    res = await fetch(`${LOGIN_BASE}/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
    });
  } catch (err) {
    throw new HttpError(502, 'No se pudo conectar con Microsoft (login.microsoftonline.com) para autenticar la integración de SharePoint.', { detalle: err.message });
  }
  if (!res.ok) {
    const detalle = await res.text().catch(() => '');
    tokenCache = null;
    throw new HttpError(502, 'Microsoft rechazó la autenticación de la integración con SharePoint. Revisa MS_GRAPH_CLIENT_ID/MS_GRAPH_CLIENT_SECRET/MS_GRAPH_TENANT_ID.', { detalle: detalle.slice(0, 500) });
  }
  const data = await res.json();
  tokenCache = { token: data.access_token, expiraEn: Date.now() + (data.expires_in || 3600) * 1000 };
  return tokenCache.token;
}

async function graph(path, options = {}) {
  const token = await obtenerToken();
  let res;
  try {
    res = await fetch(`${GRAPH_BASE}${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) } });
  } catch (err) {
    throw new HttpError(502, 'No se pudo conectar con Microsoft Graph.', { detalle: err.message });
  }
  if (res.status === 404) throw new HttpError(404, 'El archivo o la carpeta no existe en SharePoint.');
  if (!res.ok) {
    const detalle = await res.text().catch(() => '');
    throw new HttpError(502, 'Microsoft Graph devolvió un error al operar sobre SharePoint.', { detalle: detalle.slice(0, 500) });
  }
  if (res.status === 204) return null;
  return res.json();
}

function sitioYBiblioteca() {
  return { siteId: env('MS_GRAPH_SITE_ID'), driveId: env('MS_GRAPH_DRIVE_ID') };
}

function rutaLimpia(carpeta, nombreArchivo) {
  const ruta = `${carpeta || ''}/${nombreArchivo}`.replace(/\/{2,}/g, '/').replace(/^\//, '');
  if (!ruta || ruta.includes('..')) throw new HttpError(400, 'Ruta de archivo no válida.');
  return ruta;
}

function itemAMetadatos(item) {
  return {
    itemId: item.id,
    nombre: item.name,
    webUrl: item.webUrl,
    tamano: item.size ?? null,
    modificado: item.lastModifiedDateTime || null,
    carpeta: !!item.folder,
  };
}

/**
 * Sube un archivo (subida simple, < 4 MB) a `carpeta` (ruta relativa a la raíz de la
 * biblioteca, p. ej. "Gestion Ambiental/PGIRASA") dentro del drive configurado. La carpeta se
 * crea automáticamente si no existe (comportamiento de Graph al usar `root:/ruta:/content`).
 * `contenido` es un Buffer. Devuelve los metadatos a guardar en KV — nunca el archivo en sí.
 */
export async function subirArchivo(carpeta, nombreArchivo, contenido, mimeType) {
  if (!Buffer.isBuffer(contenido)) throw new HttpError(400, 'El contenido del archivo debe ser binario.');
  if (contenido.length > LIMITE_SUBIDA_SIMPLE) {
    throw new HttpError(413, `El archivo supera el límite de ${LIMITE_SUBIDA_SIMPLE / (1024 * 1024)} MB admitido por esta integración.`);
  }
  const { siteId, driveId } = sitioYBiblioteca();
  const ruta = rutaLimpia(carpeta, nombreArchivo);
  const item = await graph(`/sites/${siteId}/drives/${driveId}/root:/${encodeURI(ruta)}:/content`, {
    method: 'PUT',
    headers: { 'Content-Type': mimeType || 'application/octet-stream' },
    body: contenido,
  });
  return itemAMetadatos(item);
}

/** Metadatos actuales de un archivo ya subido (para refrescar tamaño/nombre/fecha de modificación). */
export async function obtenerMetadatos(itemId) {
  if (typeof itemId !== 'string' || !itemId) throw new HttpError(400, 'Falta el identificador del archivo en SharePoint.');
  const { siteId, driveId } = sitioYBiblioteca();
  const item = await graph(`/sites/${siteId}/drives/${driveId}/items/${encodeURIComponent(itemId)}`);
  return itemAMetadatos(item);
}

/** Enlace temporal de descarga directa del archivo (Graph lo expone en `@microsoft.graph.downloadUrl`). */
export async function obtenerEnlaceDescarga(itemId) {
  if (typeof itemId !== 'string' || !itemId) throw new HttpError(400, 'Falta el identificador del archivo en SharePoint.');
  const { siteId, driveId } = sitioYBiblioteca();
  const item = await graph(`/sites/${siteId}/drives/${driveId}/items/${encodeURIComponent(itemId)}`);
  return item['@microsoft.graph.downloadUrl'] || item.webUrl;
}

/** Lista el contenido de una carpeta (para explorar la estructura documental ya existente en SharePoint). */
export async function listarCarpeta(carpeta) {
  const { siteId, driveId } = sitioYBiblioteca();
  const ruta = (carpeta || '').replace(/\/{2,}/g, '/').replace(/^\//, '');
  const path = ruta ? `/sites/${siteId}/drives/${driveId}/root:/${encodeURI(ruta)}:/children` : `/sites/${siteId}/drives/${driveId}/root/children`;
  const data = await graph(path);
  return (data.value || []).map(itemAMetadatos);
}

/**
 * Elimina un archivo de SharePoint. Se usa SOLO cuando el usuario reemplaza una versión y
 * decide explícitamente no conservar la anterior en SharePoint (por defecto, las versiones
 * anteriores se conservan — ver lib/ambiental.js → actualizarDocumento) — nunca se llama de
 * forma automática al archivar un documento lógicamente.
 */
export async function eliminarArchivo(itemId) {
  if (typeof itemId !== 'string' || !itemId) throw new HttpError(400, 'Falta el identificador del archivo en SharePoint.');
  const { siteId, driveId } = sitioYBiblioteca();
  await graph(`/sites/${siteId}/drives/${driveId}/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
}
