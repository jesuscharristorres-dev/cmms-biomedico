// lib/migrations.js
// Migraciones VERSIONADAS del esquema multiempresa sobre Vercel KV.
//
// Este proyecto no usa una base SQL: todo vive en Vercel KV (Redis) como documentos JSON bajo
// claves `cmms:*`. No hay ALTER TABLE ni FOREIGN KEY nativas, así que las "migraciones" son
// funciones idempotentes `up`/`down` registradas aquí, y la integridad referencial
// (empresa_id → empresas.id) se garantiza en la capa de acceso a datos (lib/tenancy.js,
// lib/usuarios.js) en cada escritura.
//
// Las migraciones aplicadas se registran en `cmms:schema_migrations`. Se ejecutan:
//   - automáticamente (ensureSchema) en la primera petición autenticada de cada instancia
//     serverless — así un despliegue nuevo funciona sin pasos manuales; y
//   - manualmente con `node scripts/migrate.mjs` (status / up / down <id>).
//
// Ninguna migración modifica ni borra registros existentes de negocio (equipos, personal,
// reportes...). El campo `empresa` que ya tenían es, desde ahora, la clave foránea
// `empresa_id`: las 5 empresas sembradas conservan exactamente esas claves.

import { kv } from './db.js';
import { EMPRESAS_KEY, EMPRESAS_SEED, listEmpresas, saveEmpresas, nuevaEmpresaBase, MODULOS_CON_SEDES_PROPIAS } from './empresas.js';
import { USUARIOS_KEY, listUsuarios, saveUsuarios } from './usuarios.js';
import { EQUIPOS_IDS_KEY, equipoItemKey, listEquipos, getEquipo, setEquipo } from './equipos.js';
import { PERSONAL_IDS_KEY, personalItemKey, listPersonal, getPersonal, setPersonal } from './personal.js';
import { REPORTES_FALLA_IDS_KEY, reporteFallaItemKey, listReportesFalla, getReporteFalla, setReporteFalla } from './reportes-falla.js';
import { CATEGORIAS_AMBIENTAL_IDS_KEY, categoriaAmbientalItemKey, sembrarCategoriasPorDefecto } from './ambiental.js';
import crypto from 'node:crypto';

export const MIGRATIONS_KEY = 'cmms:schema_migrations';
export const SIN_EMPRESA_KEY = 'cmms:migracion:sin_empresa';
const EQUIPOS_LEGACY_KEY = 'cmms:equipos';
const PERSONAL_LEGACY_KEY = 'cmms:personal';
const REPORTES_FALLA_LEGACY_KEY = 'cmms:reportesFalla';

// Colecciones de negocio con `empresa` por registro (arreglos) y por clave (objetos).
// `cargar`/`actualizarUno` son OPCIONALES: por defecto se lee/escribe `key` como un solo
// arreglo (formato histórico). `equipos` ya no vive así (ver migración 004 y lib/equipos.js —
// un equipo por clave, por el límite de 10 MB por escritura de Upstash/Vercel KV), así que
// aquí apunta a sus propias funciones en vez del arreglo bajo `cmms:equipos`.
export const COLECCIONES_ARRAY = [
  {
    coleccion: 'equipos', key: EQUIPOS_LEGACY_KEY,
    etiqueta: r => [r.equipo, r.marca, r.modelo, r.numeroSerie].filter(Boolean).join(' — '),
    cargar: listEquipos,
    async actualizarUno(id, cambios) {
      const actual = await getEquipo(id);
      if (!actual) return null;
      const actualizado = { ...actual, ...cambios };
      await setEquipo(actualizado);
      return actualizado;
    },
  },
  {
    coleccion: 'personal', key: PERSONAL_LEGACY_KEY,
    etiqueta: r => r.nombreCompleto || r.numeroDocumento || '',
    cargar: listPersonal,
    async actualizarUno(id, cambios) {
      const actual = await getPersonal(id);
      if (!actual) return null;
      const actualizado = { ...actual, ...cambios };
      await setPersonal(actualizado);
      return actualizado;
    },
  },
  {
    coleccion: 'reportesFalla', key: REPORTES_FALLA_LEGACY_KEY,
    etiqueta: r => [r.equipoNombre, r.fecha].filter(Boolean).join(' — '),
    cargar: listReportesFalla,
    async actualizarUno(id, cambios) {
      const actual = await getReporteFalla(id);
      if (!actual) return null;
      const actualizado = { ...actual, ...cambios };
      await setReporteFalla(actualizado);
      return actualizado;
    },
  },
];
export const COLECCIONES_OBJETO = [
  { coleccion: 'planesProgramas', key: 'cmms:planesProgramas' },
  { coleccion: 'tecnoReportes', key: 'cmms:tecnoReportes' },
  { coleccion: 'tecnoComites', key: 'cmms:tecnoComites' },
  { coleccion: 'limpiezaDesinfeccion', key: 'cmms:limpiezaDesinfeccion' },
  { coleccion: 'limpiezaPlantillas', key: 'cmms:limpiezaPlantillas' },
  { coleccion: 'checklistDotacion', key: 'cmms:checklistDotacion' },
  { coleccion: 'formatoTemperaturaHumedad', key: 'cmms:formatoTemperaturaHumedad' },
];

/** Genera el informe de registros cuyo `empresa` no corresponde a ninguna empresa existente. */
export async function auditarSinEmpresa() {
  const ids = new Set((await listEmpresas()).map(e => e.id));
  const items = [];
  for (const c of COLECCIONES_ARRAY) {
    const list = c.cargar ? await c.cargar() : ((await kv.get(c.key)) || []);
    if (!Array.isArray(list)) continue;
    list.forEach(r => {
      if (!r || ids.has(r.empresa)) return;
      items.push({ coleccion: c.coleccion, id: r.id, empresaActual: r.empresa ?? null, etiqueta: c.etiqueta(r) });
    });
  }
  const clavesHuerfanas = [];
  for (const c of COLECCIONES_OBJETO) {
    const obj = (await kv.get(c.key)) || {};
    Object.keys(obj).forEach(k => { if (!ids.has(k)) clavesHuerfanas.push({ coleccion: c.coleccion, empresaKey: k }); });
  }
  const informe = { generatedAt: new Date().toISOString(), total: items.length, items, clavesHuerfanas };
  await kv.set(SIN_EMPRESA_KEY, informe);
  return informe;
}

function superAdminDesdeEnv() {
  const email = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const hash = process.env.SUPERADMIN_PASSWORD_HASH || process.env.AUTH_PASSWORD_HASH;
  const legacyUser = (process.env.AUTH_USER || '').trim();
  if (!hash || (!email && !legacyUser)) return null;
  const legacyEsEmail = legacyUser.includes('@');
  return {
    nombre: (process.env.SUPERADMIN_NOMBRE || '').trim() || 'Administrador global',
    email: email || (legacyEsEmail ? legacyUser.toLowerCase() : ''),
    username: legacyEsEmail ? '' : legacyUser,
    password_hash: hash,
  };
}

export const MIGRATIONS = [
  {
    id: '001_empresas',
    descripcion: 'Crea la colección de empresas con las 5 empresas existentes (ids = claves históricas).',
    async up() {
      const actuales = await listEmpresas();
      const existentes = new Set(actuales.map(e => e.id));
      const faltantes = EMPRESAS_SEED.filter(e => !existentes.has(e.id)).map(e => nuevaEmpresaBase(e));
      if (faltantes.length) await saveEmpresas([...actuales, ...faltantes]);
      return true;
    },
    async down() {
      const usuarios = await listUsuarios();
      if (usuarios.some(u => u.empresa_id)) throw new Error('Hay usuarios asignados a empresas; elimínalos o reasígnalos antes de revertir 001.');
      await kv.del(EMPRESAS_KEY);
    },
  },
  {
    id: '002_super_admin',
    descripcion: 'Crea el SUPER_ADMIN inicial a partir de variables de entorno (SUPERADMIN_* o las históricas AUTH_USER/AUTH_PASSWORD_HASH).',
    async up() {
      const usuarios = await listUsuarios();
      if (usuarios.some(u => u.role === 'SUPER_ADMIN')) return true;
      const datos = superAdminDesdeEnv();
      if (!datos) return false; // sin credenciales configuradas: se reintenta en la próxima ejecución
      const now = new Date().toISOString();
      await saveUsuarios([...usuarios, {
        id: `usr_${crypto.randomBytes(9).toString('hex')}`,
        ...datos,
        role: 'SUPER_ADMIN',
        empresa_id: null,
        estado: 'activo',
        creado_por_migracion: true,
        created_at: now,
        updated_at: now,
      }]);
      return true;
    },
    async down() {
      const usuarios = await listUsuarios();
      const restantes = usuarios.filter(u => !u.creado_por_migracion);
      if (restantes.length) await saveUsuarios(restantes);
      else await kv.del(USUARIOS_KEY);
    },
  },
  {
    id: '003_auditoria_sin_empresa',
    descripcion: 'Detecta registros existentes sin empresa válida y los lista para asignación manual (no modifica datos).',
    async up() {
      await auditarSinEmpresa();
      return true;
    },
    async down() {
      await kv.del(SIN_EMPRESA_KEY);
    },
  },
  {
    id: '004_equipos_por_clave',
    descripcion: 'Copia el inventario de equipos (arreglo bajo `cmms:equipos`) a una clave por equipo, para no toparse con el límite de 10 MB por escritura de Upstash/Vercel KV al crear o editar uno. NO borra ni modifica `cmms:equipos`: queda como respaldo histórico, igual que el resto de migraciones de este proyecto.',
    async up() {
      const heredados = (await kv.get(EQUIPOS_LEGACY_KEY)) || [];
      for (const e of heredados) {
        if (!e || typeof e !== 'object' || !e.id) continue;
        await kv.set(equipoItemKey(e.id), e);
        await kv.sadd(EQUIPOS_IDS_KEY, e.id);
      }
      return true;
    },
    async down() {
      const ids = await kv.smembers(EQUIPOS_IDS_KEY);
      if (ids.length) await kv.del(...ids.map(equipoItemKey));
      await kv.del(EQUIPOS_IDS_KEY);
    },
  },
  {
    id: '005_personal_por_clave',
    descripcion: 'Copia las hojas de vida del personal (arreglo bajo `cmms:personal`) a una clave por registro, mismo porqué que 004_equipos_por_clave. NO borra ni modifica `cmms:personal`.',
    async up() {
      const heredados = (await kv.get(PERSONAL_LEGACY_KEY)) || [];
      for (const p of heredados) {
        if (!p || typeof p !== 'object' || !p.id) continue;
        await kv.set(personalItemKey(p.id), p);
        await kv.sadd(PERSONAL_IDS_KEY, p.id);
      }
      return true;
    },
    async down() {
      const ids = await kv.smembers(PERSONAL_IDS_KEY);
      if (ids.length) await kv.del(...ids.map(personalItemKey));
      await kv.del(PERSONAL_IDS_KEY);
    },
  },
  {
    id: '006_reportes_falla_por_clave',
    descripcion: 'Copia los reportes de falla (arreglo bajo `cmms:reportesFalla`) a una clave por reporte, mismo porqué que 004_equipos_por_clave — este histórico crece sin límite. NO borra ni modifica `cmms:reportesFalla`.',
    async up() {
      const heredados = (await kv.get(REPORTES_FALLA_LEGACY_KEY)) || [];
      for (const r of heredados) {
        if (!r || typeof r !== 'object' || !r.id) continue;
        await kv.set(reporteFallaItemKey(r.id), r);
        await kv.sadd(REPORTES_FALLA_IDS_KEY, r.id);
      }
      return true;
    },
    async down() {
      const ids = await kv.smembers(REPORTES_FALLA_IDS_KEY);
      if (ids.length) await kv.del(...ids.map(reporteFallaItemKey));
      await kv.del(REPORTES_FALLA_IDS_KEY);
    },
  },
  {
    id: '007_ambiental_categorias_config',
    descripcion: 'Convierte las 15 categorías documentales de Gestión Ambiental (antes una constante fija en código) en una colección administrable en KV (`ambiental:categorias`), sembrada con esas mismas 15 por defecto. NO modifica los documentos existentes: siguen referenciando los mismos ids de categoría (contrato_gestor, pgirasa, ...).',
    async up() {
      return await sembrarCategoriasPorDefecto();
    },
    async down() {
      const ids = await kv.smembers(CATEGORIAS_AMBIENTAL_IDS_KEY);
      if (ids.length) await kv.del(...ids.map(categoriaAmbientalItemKey));
      await kv.del(CATEGORIAS_AMBIENTAL_IDS_KEY);
    },
  },
  {
    id: '008_sedes_modulos_snapshot',
    descripcion: 'Le da a cada módulo opcional (Gestión Humana, Gestión Ambiental) su PROPIA copia de sedes por empresa, para que dejen de depender en vivo de las sedes de Biomédica (antes, un módulo sin sedes propias configuradas usaba las de Biomédica, así que un cambio ahí se reflejaba también en los demás módulos — justo lo que esta migración separa). Para cada empresa, si `sedes_modulos.rrhh` o `sedes_modulos.ambiental` está vacío, lo llena con una COPIA de `sedes` tal como estaba en ese momento — ningún módulo se queda sin sedes, y ninguna que ya tuviera su propia lista configurada se toca. A partir de aquí, editar las sedes de Biomédica NUNCA cambia las de los otros módulos, y viceversa.',
    async up() {
      const empresas = await listEmpresas();
      let cambios = false;
      const actualizadas = empresas.map(e => {
        if (!e || typeof e !== 'object') return e;
        const sedesModulos = { ...(e.sedes_modulos && typeof e.sedes_modulos === 'object' ? e.sedes_modulos : {}) };
        let tocada = false;
        for (const modulo of MODULOS_CON_SEDES_PROPIAS) {
          if (!Array.isArray(sedesModulos[modulo]) || sedesModulos[modulo].length === 0) {
            sedesModulos[modulo] = Array.isArray(e.sedes) ? [...e.sedes] : ['Principal'];
            tocada = true;
          }
        }
        if (!tocada) return e;
        cambios = true;
        return { ...e, sedes_modulos: sedesModulos };
      });
      if (cambios) await saveEmpresas(actualizadas);
      return true;
    },
    async down() {
      // No revertible de forma segura: no hay manera de distinguir una lista que esta
      // migración sembró de una que el SUPER_ADMIN ya haya editado después, y revertirla
      // dejaría cada módulo sin sedes propias (y por tanto sin ninguna, al no haber ya un
      // fallback a `sedes` de Biomédica).
      throw new Error('008_sedes_modulos_snapshot no se puede revertir de forma segura.');
    },
  },
];

export async function getAplicadas() {
  const list = await kv.get(MIGRATIONS_KEY);
  return Array.isArray(list) ? list : [];
}

const LOCK_KEY = 'cmms:schema_migrations:lock';
const LOCK_TTL_SECONDS = 30;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Ejecuta las migraciones pendientes en orden, bajo un candado (SET NX con expiración) para
 * que dos instancias serverless arrancando a la vez no las ejecuten en paralelo (p. ej. dos
 * SUPER_ADMIN creados por la 002). Si otra instancia tiene el candado, espera a que termine.
 * Devuelve los ids aplicados en esta corrida.
 *
 * INCIDENTE 2026-12-03: con todas las migraciones ya aplicadas (el caso normal de un sistema
 * en producción, que no cambia de un despliegue a otro), esta función igual tomaba el candado
 * en CADA instancia serverless que arrancaba fría — y cada endpoint de api/* es su propia
 * función, así que un login disparaba varias en paralelo (equipos, reportes, etc.), cada una
 * fría. Solo una de ellas obtenía el candado; las demás esperaban sondeando cada 500 ms hasta
 * que se liberaba, aunque no hubiera nada pendiente que migrar — sumando hasta varios segundos
 * de espera pura por el candado en cada carga, justo la lentitud reportada tras iniciar
 * sesión. Ahora se revisa primero (sin candado) si ya está todo aplicado; el candado solo se
 * toma cuando de verdad hay algo pendiente (la primera petición tras un despliegue nuevo).
 */
export async function runPending() {
  const hechas = new Set((await getAplicadas()).map(a => a.id));
  if (MIGRATIONS.every(m => hechas.has(m.id))) return [];
  for (let intento = 0; intento < 20; intento++) {
    const obtenido = await kv.set(LOCK_KEY, Date.now(), { nx: true, ex: LOCK_TTL_SECONDS });
    if (obtenido) {
      try {
        return await aplicarPendientes();
      } finally {
        await kv.del(LOCK_KEY);
      }
    }
    await sleep(500);
  }
  throw new Error('No se pudo obtener el candado de migraciones (otra instancia lo mantiene).');
}

async function aplicarPendientes() {
  const aplicadas = await getAplicadas();
  const hechas = new Set(aplicadas.map(a => a.id));
  const nuevas = [];
  for (const m of MIGRATIONS) {
    if (hechas.has(m.id)) continue;
    const ok = await m.up();
    if (!ok) continue;
    aplicadas.push({ id: m.id, appliedAt: new Date().toISOString() });
    await kv.set(MIGRATIONS_KEY, aplicadas);
    nuevas.push(m.id);
  }
  return nuevas;
}

export async function revert(id) {
  const m = MIGRATIONS.find(x => x.id === id);
  if (!m) throw new Error(`Migración desconocida: ${id}`);
  await m.down();
  const aplicadas = (await getAplicadas()).filter(a => a.id !== id);
  await kv.set(MIGRATIONS_KEY, aplicadas);
}

// Memo por instancia serverless: solo la primera petición paga el costo de revisar.
let ensurePromise = null;
export function ensureSchema() {
  if (!ensurePromise) {
    ensurePromise = runPending().catch(err => { ensurePromise = null; throw err; });
  }
  return ensurePromise;
}
/** Solo para tests. */
export function resetEnsureSchemaForTests() { ensurePromise = null; }
