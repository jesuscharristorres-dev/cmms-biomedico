// lib/auth.js
// Autenticación y autorización centralizadas para las funciones serverless de api/*.
// Vive FUERA de api/ a propósito: Vercel convierte cada archivo dentro de api/ en una
// ruta pública, así que un helper ahí quedaría expuesto como endpoint sin querer.
//
// Modelo de sesión (sin cambios de tecnología respecto a la versión anterior): cookie
// HttpOnly + Secure + SameSite=Lax con un token opaco (crypto.randomBytes); el estado real
// vive en Vercel KV bajo `session:<token>`. Lo nuevo es que la sesión guarda SOLO el
// `userId`: en CADA petición se vuelve a leer el usuario de KV, así que rol, empresa_id y
// estado siempre son los vigentes. Si el SUPER_ADMIN desactiva, elimina o cambia de empresa
// a un usuario, el cambio aplica en la siguiente petición de ese usuario — no hay
// privilegios "congelados" dentro de la sesión.
//
// Flujo de autorización:
//   cookie → sesión → usuario (activo) → rol → empresa asignada (activa) → contexto `ctx`
// Los endpoints NUNCA usan un empresa_id enviado por el cliente para decidir acceso: usan
// `ctx` (ver lib/tenancy.js).

import crypto from 'node:crypto';
import { kv } from './db.js';
import { HttpError } from './http.js';
import { getUsuario, empresaIdsDe, modulosDe } from './usuarios.js';
import { getEmpresa, empresaParticipaEnModulo } from './empresas.js';
import { ensureSchema } from './migrations.js';

export { hashPassword, verifyPassword } from './password.js';

const SESSION_COOKIE = 'cmms_session';
const SESSION_PREFIX = 'session:';
const USER_SESSIONS_PREFIX = 'user_sessions:';
const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 1 día — sesión "no recordada"
const REMEMBER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 días — "Mantener sesión iniciada"

function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const out = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) {
      try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
    }
  });
  return out;
}

function isProdRequest(req) {
  if (process.env.VERCEL_ENV === 'production') return true;
  if (process.env.VERCEL) return true; // cualquier despliegue en Vercel es HTTPS
  return req.headers?.['x-forwarded-proto'] === 'https';
}

function cookieString(req, name, value, { maxAge, clear } = {}) {
  const parts = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (isProdRequest(req)) parts.push('Secure');
  parts.push(clear ? 'Max-Age=0' : `Max-Age=${maxAge}`);
  return parts.join('; ');
}

/** Crea una sesión para `userId` y setea la cookie en la respuesta. `activeEmpresaId`: con
 * cuál de las empresas asignadas al usuario arranca la sesión (ver setActiveEmpresa para
 * cambiarla después) — ignorado para SUPER_ADMIN. */
export async function createSession(req, res, userId, { remember = false, activeEmpresaId = null } = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  const ttl = remember ? REMEMBER_TTL_SECONDS : DEFAULT_TTL_SECONDS;
  await kv.set(`${SESSION_PREFIX}${token}`, { userId, createdAt: Date.now(), remember, activeEmpresaId }, { ex: ttl });
  // Índice de sesiones por usuario — para poder cerrarlas todas al desactivar/eliminar.
  await kv.sadd(`${USER_SESSIONS_PREFIX}${userId}`, token);
  res.setHeader('Set-Cookie', cookieString(req, SESSION_COOKIE, token, { maxAge: ttl }));
  return token;
}

/**
 * Cambia la empresa "activa" de la sesión ACTUAL — la única forma de que un usuario con
 * varias empresas asignadas trabaje en una u otra sin volver a iniciar sesión. El llamador
 * (api/login.js) ya validó que `empresaId` esté entre las empresas asignadas al usuario antes
 * de llegar aquí; esta función solo reescribe el registro de sesión en KV, preservando su TTL
 * original (sliding: cada cambio de empresa también renueva la expiración, igual que
 * cualquier otra actividad de sesión).
 */
export async function setActiveEmpresa(req, empresaId) {
  const session = await getSession(req);
  if (!session) throw new HttpError(401, 'Se requiere haber iniciado sesión para esta operación.');
  const ttl = session.remember ? REMEMBER_TTL_SECONDS : DEFAULT_TTL_SECONDS;
  await kv.set(`${SESSION_PREFIX}${session.token}`, { userId: session.userId, createdAt: session.createdAt, remember: session.remember, activeEmpresaId: empresaId }, { ex: ttl });
}

/** Lee la sesión asociada a la cookie de la petición, o null si no hay/expiró. */
export async function getSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const session = await kv.get(`${SESSION_PREFIX}${token}`);
  if (!session) return null;
  return { token, ...session };
}

/** Destruye la sesión actual en KV (logout real, no solo borrar la cookie del navegador). */
export async function destroySession(req) {
  const session = await getSession(req);
  if (!session) return;
  await kv.del(`${SESSION_PREFIX}${session.token}`);
  if (session.userId) await kv.srem(`${USER_SESSIONS_PREFIX}${session.userId}`, session.token);
}

/** Cierra TODAS las sesiones abiertas de un usuario (al desactivarlo, eliminarlo o moverlo de empresa). */
export async function destroyUserSessions(userId) {
  const key = `${USER_SESSIONS_PREFIX}${userId}`;
  const tokens = (await kv.smembers(key)) || [];
  if (tokens.length) await kv.del(...tokens.map(t => `${SESSION_PREFIX}${t}`));
  await kv.del(key);
}

export function clearSessionCookie(req, res) {
  res.setHeader('Set-Cookie', cookieString(req, SESSION_COOKIE, '', { clear: true }));
}

/**
 * Construye el contexto de autorización del usuario autenticado, o null si:
 *   - no hay sesión o expiró;
 *   - es una sesión del esquema anterior (sin userId) → obliga a iniciar sesión de nuevo;
 *   - el usuario ya no existe o está inactivo;
 *   - el usuario es de empresa y NINGUNA de sus empresas asignadas existe o está activa.
 *
 * Un usuario EMPRESA/LECTURA puede tener VARIAS empresas asignadas (empresaIdsDe) — pero
 * cada request sigue operando sobre UNA sola a la vez (`ctx.empresaId`, singular, como
 * siempre: lib/tenancy.js no cambia). Cuál de ellas es la activa lo decide la sesión
 * (`session.activeEmpresaId`, cambiable con setActiveEmpresa), nunca un valor enviado por el
 * cliente en la petición. Si esa empresa activa ya no es válida (se desactivó, o el usuario
 * ya no la tiene asignada), cae a la primera de sus empresas que sí lo sea.
 */
export async function getAuthContext(req) {
  await ensureSchema();
  const session = await getSession(req);
  if (!session || !session.userId) return null;
  const user = await getUsuario(session.userId);
  if (!user || user.estado !== 'activo') return null;

  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  let empresa = null;
  let empresaIds = null;
  if (!isSuperAdmin) {
    const asignadas = empresaIdsDe(user);
    const empresasValidas = (await Promise.all(asignadas.map(id => getEmpresa(id))))
      .filter(e => e && e.estado === 'activo');
    if (!empresasValidas.length) return null;
    empresaIds = empresasValidas.map(e => e.id);
    const activaId = session.activeEmpresaId && empresaIds.includes(session.activeEmpresaId)
      ? session.activeEmpresaId
      : empresaIds[0];
    empresa = empresasValidas.find(e => e.id === activaId);
  }
  return {
    user,
    userId: user.id,
    role: user.role,
    isSuperAdmin,
    // empresaId: null SOLO para SUPER_ADMIN (acceso global). Para cualquier otro rol es
    // obligatoriamente una de sus empresas asignadas — nunca un valor del cliente.
    empresaId: isSuperAdmin ? null : empresa.id,
    // empresaIds: TODAS las empresas asignadas (null para SUPER_ADMIN) — para que la UI
    // ofrezca el selector solo entre esas, y para validar un cambio de empresa activa.
    empresaIds,
    empresa,
    // modulos: áreas a las que el usuario tiene acceso (ver lib/usuarios.js → modulosDe).
    modulos: modulosDe(user),
    canWrite: isSuperAdmin || user.role === 'EMPRESA',
  };
}

/**
 * Exige sesión válida. Con `write: true`, además exige un rol con permiso de escritura.
 * `modulo`: el área a la que pertenece el endpoint — por defecto Biomédica (todos los
 * endpoints históricos); Gestión Humana pasa 'rrhh'. `null` para endpoints comunes a todas
 * las áreas (p. ej. la lista de empresas del usuario).
 */
export async function requireAuth(req, { write = false, modulo = 'biomedica' } = {}) {
  const ctx = await getAuthContext(req);
  if (!ctx) throw new HttpError(401, 'Se requiere haber iniciado sesión para esta operación.');
  if (modulo && !ctx.modulos.includes(modulo)) throw new HttpError(403, 'Tu usuario no tiene acceso a este módulo.');
  // Para un usuario de empresa (no SUPER_ADMIN), además de tener el módulo asignado, su
  // empresa ACTIVA debe participar en él (lib/empresas.js → empresaParticipaEnModulo): una
  // empresa puede quedar fuera de un módulo opcional (Administración → Empresas) sin que haga
  // falta revisar los módulos de cada uno de sus usuarios uno por uno.
  if (modulo && !ctx.isSuperAdmin && !empresaParticipaEnModulo(ctx.empresa, modulo)) {
    throw new HttpError(403, 'Tu empresa no tiene habilitado este módulo.');
  }
  if (write && !ctx.canWrite) throw new HttpError(403, 'Tu usuario es de solo lectura.');
  return ctx;
}

/** Exige sesión válida de SUPER_ADMIN. Común a todos los módulos (administración de empresas
 * y usuarios no pertenece a ninguno en particular) — `modulo: null` para no exigir además
 * acceso a Biomédica (el valor por defecto de requireAuth). */
export async function requireSuperAdmin(req) {
  const ctx = await requireAuth(req, { modulo: null });
  if (!ctx.isSuperAdmin) throw new HttpError(403);
  return ctx;
}

/* ---------------------------------------------------------------- */
/* FUERZA BRUTA — bloqueo temporal por cuenta Y por IP (no solo IP)  */
/* ---------------------------------------------------------------- */

const LOGIN_ATTEMPT_WINDOW_SECONDS = 15 * 60; // ventana de 15 minutos
const LOGIN_MAX_ATTEMPTS = 5;

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

export async function isLoginLocked(username, ip) {
  const [byUser, byIp] = await Promise.all([
    kv.get(`login_fail:user:${username.toLowerCase()}`),
    kv.get(`login_fail:ip:${ip}`),
  ]);
  return (typeof byUser === 'number' && byUser >= LOGIN_MAX_ATTEMPTS)
    || (typeof byIp === 'number' && byIp >= LOGIN_MAX_ATTEMPTS);
}

export async function recordFailedLogin(username, ip) {
  await Promise.all([
    bumpCounter(`login_fail:user:${username.toLowerCase()}`),
    bumpCounter(`login_fail:ip:${ip}`),
  ]);
}

export async function resetFailedLogins(username, ip) {
  await Promise.all([
    kv.del(`login_fail:user:${username.toLowerCase()}`),
    kv.del(`login_fail:ip:${ip}`),
  ]);
}

/**
 * Límite simple de frecuencia por clave (p. ej. IP) para endpoints PÚBLICOS. Devuelve true
 * si la petición se permite; false si ya se alcanzó `max` en la ventana.
 *
 * `kv.incr` es atómico (ver lib/db-postgres.js e implementaciones hermanas): dos peticiones
 * casi simultáneas ya no pueden leer el mismo valor "viejo" y escribir cada una su propio +1
 * (antes: get + set en dos pasos separados, una condición de carrera clásica que dejaba pasar
 * de más bajo ráfagas concurrentes). El TTL se fija solo en la primera petición de la ventana
 * (`current === 1`): igual que antes, no se reinicia en cada petición.
 */
export async function allowRate(key, max, windowSeconds) {
  const k = `rate:${key}`;
  const current = await kv.incr(k);
  if (current === 1) await kv.set(k, current, { ex: windowSeconds });
  return current <= max;
}

async function bumpCounter(key) {
  const current = await kv.incr(key);
  if (current === 1) await kv.set(key, current, { ex: LOGIN_ATTEMPT_WINDOW_SECONDS });
}
