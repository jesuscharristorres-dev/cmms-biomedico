// lib/db.js
// Punto ÚNICO de acceso al almacenamiento (Vercel KV / Upstash Redis) para todo el backend.
// Todos los endpoints de api/* y los helpers de lib/* importan `kv` desde aquí, nunca desde
// '@vercel/kv' directamente. Así:
//   1) la capa de acceso a datos queda centralizada (una sola puerta para aplicar reglas
//      multiempresa, ver lib/tenancy.js);
//   2) cada ENTORNO de Vercel trabaja en su propio espacio de claves (ver "Namespaces"); y
//   3) los tests pueden reemplazar el cliente real por uno en memoria (setKvForTests).
//
// NAMESPACES — separación Preview / Production
// ---------------------------------------------
// Auditado en Vercel (2026-09-29): KV_URL, KV_REST_API_URL, KV_REST_API_TOKEN,
// KV_REST_API_READ_ONLY_TOKEN y REDIS_URL del proyecto apuntan al MISMO store para
// Production y Preview. Sin esta capa, cualquier login o cambio hecho en una URL de Preview
// escribía directamente sobre los datos reales de Production.
//
// Cada clave se prefija según el entorno:
//   production  → sin prefijo       (las claves históricas `cmms:*` de siempre: 100 % compatible)
//   preview     → `preview:cmms:*`
//   development → `development:cmms:*`   (vercel dev)
//   sin VERCEL_ENV (scripts/tests locales) → `local:cmms:*`
// KV_NAMESPACE (opcional) fuerza el namespace: "production" = sin prefijo; cualquier otro
// valor [a-z0-9_-] = ese prefijo. Aunque Preview y Production compartan base de datos, sus
// datos, usuarios, sesiones y contadores de login quedan completamente separados.
//
// FALLA CERRADO: con el cliente REAL de KV, si no hay ni KV_NAMESPACE ni VERCEL_ENV (p. ej. si
// alguien desactiva "Automatically expose System Environment Variables" en Vercel), toda
// operación lanza un error en vez de caer en silencio a un namespace equivocado — Production
// y Preview nunca pueden terminar compartiendo el mismo espacio de claves por accidente.
//
// Importante: `kv` es un binding "vivo" (export let) — quien lo importe ve siempre la
// implementación vigente, también después de setKvForTests().

import { kv as vercelKv } from '@vercel/kv';
import pg from 'pg';
import { createPostgresKv } from './db-postgres.js';

const PRODUCTION = 'production';
const NAMESPACE_RE = /^[a-z0-9_-]{1,32}$/;

/** true si el entorno se puede determinar explícitamente (KV_NAMESPACE o VERCEL_ENV conocido). */
export function namespaceExplicito(env = process.env) {
  if ((env.KV_NAMESPACE || '').trim()) return true;
  return ['production', 'preview', 'development'].includes((env.VERCEL_ENV || '').trim().toLowerCase());
}

/** Nombre del namespace activo ("production", "preview", "development", "local" u otro). */
export function currentNamespace(env = process.env) {
  const explicito = (env.KV_NAMESPACE || '').trim().toLowerCase();
  if (explicito) {
    if (!NAMESPACE_RE.test(explicito)) throw new Error('KV_NAMESPACE no es válido (usa solo a-z, 0-9, "_" o "-").');
    return explicito;
  }
  const vercelEnv = (env.VERCEL_ENV || '').trim().toLowerCase();
  if (vercelEnv === 'production' || vercelEnv === 'preview' || vercelEnv === 'development') return vercelEnv;
  return 'local';
}

export function keyPrefix(env = process.env) {
  const ns = currentNamespace(env);
  return ns === PRODUCTION ? '' : `${ns}:`;
}

/**
 * Envuelve un cliente KV para que todas las claves vayan al namespace del entorno actual.
 * `strict` (cliente real): exige que el entorno esté determinado explícitamente.
 */
export function namespaced(raw, { strict = false } = {}) {
  const k = (key) => {
    if (strict && !namespaceExplicito()) {
      throw new Error('[lib/db] No se pudo determinar el entorno (falta VERCEL_ENV y KV_NAMESPACE): se bloquea el acceso a KV para no mezclar datos de Preview y Production.');
    }
    return `${keyPrefix()}${key}`;
  };
  // DIAGNÓSTICO TEMPORAL (2026-12-03): se reportó la app muy lenta incluso después de quitar
  // el candado de migraciones innecesario — hasta el logout (2-3 operaciones de KV) tarda más
  // de 15 s. Para confirmar si el cuello de botella real está en las llamadas a Upstash (y no
  // en otra parte), cada operación se cronometra y se registra cuando tarda más de 200 ms.
  // Quitar este wrapper una vez identificada la causa.
  const DESPACIO_MS = 200;
  const medir = (op, key, fn) => {
    const inicio = Date.now();
    return fn().finally(() => {
      const ms = Date.now() - inicio;
      if (ms > DESPACIO_MS) console.warn(`[kv-timing] ${op} ${key} tardó ${ms} ms`);
    });
  };
  return {
    get: async (key) => medir('get', key, () => raw.get(k(key))),
    mget: async (...keys) => medir('mget', `${keys.length} claves`, () => raw.mget(...keys.map(k))),
    incr: async (key) => medir('incr', key, () => raw.incr(k(key))),
    set: async (key, value, opts) => medir('set', key, () => (opts ? raw.set(k(key), value, opts) : raw.set(k(key), value))),
    del: async (...keys) => medir('del', `${keys.length} claves`, () => raw.del(...keys.map(k))),
    sadd: async (key, ...members) => medir('sadd', key, () => raw.sadd(k(key), ...members)),
    smembers: async (key) => medir('smembers', key, () => raw.smembers(k(key))),
    srem: async (key, ...members) => medir('srem', key, () => raw.srem(k(key), ...members)),
  };
}

/**
 * El backend real se elige por variable de entorno:
 *   DATABASE_URL definida  → PostgreSQL (servidor propio, fuera de Vercel)
 *   sin DATABASE_URL       → Vercel KV (comportamiento histórico, sin cambios)
 * Ambos implementan la misma interfaz (get/set/del/sadd/smembers/srem), así que ningún otro
 * archivo del proyecto necesita saber cuál está activo.
 */
function buildRawKv() {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (!databaseUrl) return vercelKv;
  const pool = new pg.Pool({ connectionString: databaseUrl });
  return createPostgresKv(pool);
}

export let rawKv = buildRawKv();
export let kv = namespaced(rawKv, { strict: true });

/** Solo para tests: reemplaza el cliente KV por una implementación en memoria. */
export function setKvForTests(impl, { strict = false } = {}) {
  rawKv = impl;
  kv = namespaced(impl, { strict });
}

/**
 * Implementación mínima en memoria con la misma interfaz que usa este proyecto
 * (get/set/del/sadd/smembers/srem). La usan los tests (tests/*.test.js).
 */
export function createMemoryKv(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, structuredClone(v)]));
  return {
    store,
    async get(key) { return store.has(key) ? structuredClone(store.get(key)) : null; },
    async mget(...keys) { return keys.map(key => store.has(key) ? structuredClone(store.get(key)) : null); },
    async incr(key) {
      const actual = store.has(key) ? store.get(key) : 0;
      const siguiente = (typeof actual === 'number' ? actual : 0) + 1;
      store.set(key, siguiente);
      return siguiente;
    },
    async set(key, value, opts) {
      if (opts?.nx && store.has(key)) return null; // SET NX, igual que Redis
      store.set(key, structuredClone(value));
      return 'OK';
    },
    async del(...keys) { let n = 0; keys.forEach(k => { if (store.delete(k)) n++; }); return n; },
    async sadd(key, ...members) {
      const s = new Set(store.get(key) || []);
      members.forEach(m => s.add(m));
      store.set(key, [...s]);
      return members.length;
    },
    async smembers(key) { return [...(store.get(key) || [])]; },
    async srem(key, ...members) {
      const s = new Set(store.get(key) || []);
      members.forEach(m => s.delete(m));
      store.set(key, [...s]);
      return members.length;
    },
  };
}
