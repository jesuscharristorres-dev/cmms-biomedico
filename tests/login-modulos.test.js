// tests/login-modulos.test.js
// El login SIEMPRE se hace desde la pantalla de un módulo concreto (Biomédica/RRHH/Ambiental)
// — api/login.js recibe ese módulo en `modulo` y debe exigir que el usuario tenga acceso
// EXACTAMENTE a ese módulo antes de crear la sesión. Nunca debe "caer" a otro módulo al que sí
// tenga acceso: si no lo tiene, 403 y ninguna cookie de sesión (ver lib/usuarios.js →
// modulosDe, api/login.js).

import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import login from '../api/login.js';
import admin from '../api/admin.js';
import equipos from '../api/equipos.js';
import rrhh from '../api/rrhh.js';
import { setupStore, call, cookieFrom } from './helpers.js';

async function loginAs(user, pass, modulo) {
  const r = await call(login, { method: 'POST', body: { user, pass, modulo } });
  return { r, cookie: cookieFrom(r) };
}

async function crearUsuario(superCookie, overrides) {
  const r = await call(admin, {
    method: 'POST', query: { resource: 'usuarios' }, cookie: superCookie,
    body: { nombre: 'Prueba', password: 'ClaveUsuario-123', role: 'EMPRESA', empresa_ids: ['MACROMED'], estado: 'activo', ...overrides },
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.usuario;
}

describe('Autorización por módulo en el login', () => {
  let superCookie;
  let store;

  before(async () => {
    store = setupStore();
    superCookie = (await loginAs('jesus.charris', 'ClaveSuperAdmin-2026')).cookie;
  });

  test('usuario de Ambiental intentando ingresar por Biomédica → 403, sin cookie de sesión', async () => {
    await crearUsuario(superCookie, { email: 'solo.ambiental@test.com', modulos: ['ambiental'] });
    const { r, cookie } = await loginAs('solo.ambiental@test.com', 'ClaveUsuario-123', 'biomedica');
    assert.equal(r.status, 403);
    assert.equal(r.body.details?.codigo, 'MODULO_NO_AUTORIZADO');
    assert.equal(cookie, '', 'no se entrega ninguna sesión');
  });

  test('usuario de Biomédica intentando ingresar por Ambiental → 403', async () => {
    await crearUsuario(superCookie, { email: 'solo.biomedica@test.com', modulos: ['biomedica'] });
    const { r, cookie } = await loginAs('solo.biomedica@test.com', 'ClaveUsuario-123', 'ambiental');
    assert.equal(r.status, 403);
    assert.equal(r.body.details?.codigo, 'MODULO_NO_AUTORIZADO');
    assert.equal(cookie, '');
  });

  test('usuario de RRHH intentando ingresar por Biomédica → 403', async () => {
    await crearUsuario(superCookie, { email: 'solo.rrhh@test.com', modulos: ['rrhh'] });
    const { r, cookie } = await loginAs('solo.rrhh@test.com', 'ClaveUsuario-123', 'biomedica');
    assert.equal(r.status, 403);
    assert.equal(r.body.details?.codigo, 'MODULO_NO_AUTORIZADO');
    assert.equal(cookie, '');
  });

  test('usuario autorizado para Biomédica ingresando por Biomédica → 200, sesión válida', async () => {
    await crearUsuario(superCookie, { email: 'biomedica.ok@test.com', modulos: ['biomedica'] });
    const { r, cookie } = await loginAs('biomedica.ok@test.com', 'ClaveUsuario-123', 'biomedica');
    assert.equal(r.status, 200);
    assert.ok(cookie, 'sí recibe una sesión');
    const eq = await call(equipos, { cookie });
    assert.equal(eq.status, 200);
  });

  test('usuario con varios módulos puede ingresar por cualquiera de ellos', async () => {
    await crearUsuario(superCookie, { email: 'multi.modulo@test.com', modulos: ['biomedica', 'ambiental'] });
    const porBio = await loginAs('multi.modulo@test.com', 'ClaveUsuario-123', 'biomedica');
    assert.equal(porBio.r.status, 200);
    const porAmb = await loginAs('multi.modulo@test.com', 'ClaveUsuario-123', 'ambiental');
    assert.equal(porAmb.r.status, 200);
    // No tiene rrhh asignado.
    const porRrhh = await loginAs('multi.modulo@test.com', 'ClaveUsuario-123', 'rrhh');
    assert.equal(porRrhh.r.status, 403);
  });

  test('usuario inactivo → 403 por estado, antes de llegar a revisar el módulo', async () => {
    await crearUsuario(superCookie, { email: 'inactivo@test.com', modulos: ['biomedica'], estado: 'inactivo' });
    const { r, cookie } = await loginAs('inactivo@test.com', 'ClaveUsuario-123', 'biomedica');
    assert.equal(r.status, 403);
    assert.equal(r.body.details?.codigo, undefined, 'el mensaje es el de usuario inactivo, no el de módulo');
    assert.match(r.body.error, /inactivo/i);
    assert.equal(cookie, '');
  });

  test('usuario sin ningún módulo asignado → 403, aunque las credenciales sean correctas', async () => {
    const creado = await crearUsuario(superCookie, { email: 'sin.modulos@test.com', modulos: ['biomedica'] });
    // La API de administración exige al menos un módulo; para la prueba del caso límite se
    // vacía directamente en el store, como ya hacen otras pruebas con datos "heredados"/edge.
    const usuarios = await store.get('cmms:usuarios');
    const idx = usuarios.findIndex(u => u.id === creado.id);
    usuarios[idx] = { ...usuarios[idx], modulos: [] };
    await store.set('cmms:usuarios', usuarios);

    const { r, cookie } = await loginAs('sin.modulos@test.com', 'ClaveUsuario-123', 'biomedica');
    assert.equal(r.status, 403);
    assert.match(r.body.error, /módulo/i);
    assert.equal(cookie, '');
  });

  test('credenciales incorrectas mantienen su propio mensaje, no el de módulo', async () => {
    const { r, cookie } = await loginAs('biomedica.ok@test.com', 'clave-equivocada', 'biomedica');
    assert.equal(r.status, 401);
    assert.equal(r.body.error, 'Usuario o contraseña incorrectos');
    assert.equal(cookie, '');
  });

  test('un valor de módulo que no existe se rechaza (400), nunca se asume uno por defecto', async () => {
    const r = await call(login, { method: 'POST', body: { user: 'biomedica.ok@test.com', pass: 'ClaveUsuario-123', modulo: 'contabilidad' } });
    assert.equal(r.status, 400);
  });

  test('sin `modulo` en la petición (compatibilidad), el login funciona igual que antes', async () => {
    const { r, cookie } = await loginAs('biomedica.ok@test.com', 'ClaveUsuario-123', undefined);
    assert.equal(r.status, 200);
    assert.ok(cookie);
  });

  test('acceso directo a una ruta interna de otro módulo con una sesión válida → 403 (ya protegido por módulo en cada endpoint)', async () => {
    const { cookie } = await loginAs('solo.ambiental@test.com', 'ClaveUsuario-123', 'ambiental');
    const eq = await call(equipos, { cookie }); // equipos.js exige 'biomedica'
    assert.equal(eq.status, 403);
    const rh = await call(rrhh, { cookie, query: { recurso: 'colaboradores' } }); // rrhh.js exige 'rrhh'
    assert.equal(rh.status, 403);
  });
});
