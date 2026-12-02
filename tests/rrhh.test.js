// tests/rrhh.test.js
// Módulo Gestión Humana (api/rrhh.js + lib/rrhh.js): permiso por módulo, aislamiento entre
// empresas, solo lectura, validación de entradas y reglas del contrato (renovación cada 3
// meses con alarma 1 mes y 1 día antes).

import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import login from '../api/login.js';
import admin from '../api/admin.js';
import equipos from '../api/equipos.js';
import rrhh from '../api/rrhh.js';
import { setupStore, call, cookieFrom } from './helpers.js';
import { renovarContrato, estadoContrato, fechaAlarmaContrato, sumarMeses } from '../lib/rrhh.js';

async function loginAs(user, pass) {
  return cookieFrom(await call(login, { method: 'POST', body: { user, pass } }));
}

async function crearUsuario(superCookie, email, { role = 'EMPRESA', empresa = 'MACROMED', modulos } = {}) {
  const body = { nombre: email, email, password: 'ClaveEmpresa-123', role, empresa_ids: [empresa], estado: 'activo' };
  if (modulos) body.modulos = modulos;
  const r = await call(admin, { method: 'POST', query: { resource: 'usuarios' }, cookie: superCookie, body });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return loginAs(email, 'ClaveEmpresa-123');
}

const COLABORADOR = {
  nombres: 'Ana', apellidos: 'Pérez', tipoDocumento: 'CC', documento: '1020304050', genero: 'Femenino',
  cargo: 'Analista', area: 'Administración', tipoContrato: 'Indefinido', fechaIngreso: '2026-01-10',
};

describe('Gestión Humana', () => {
  let superCookie, rrhhMacromed, rrhhMeide, soloBio, lectura, idMacromed;

  before(async () => {
    setupStore();
    superCookie = await loginAs('jesus.charris', 'ClaveSuperAdmin-2026');
    rrhhMacromed = await crearUsuario(superCookie, 'rh@macromed.test', { modulos: ['rrhh'] });
    rrhhMeide = await crearUsuario(superCookie, 'rh@meide.test', { empresa: 'MEIDE', modulos: ['biomedica', 'rrhh'] });
    soloBio = await crearUsuario(superCookie, 'bio@macromed.test');
    lectura = await crearUsuario(superCookie, 'lee@macromed.test', { role: 'LECTURA', modulos: ['rrhh'] });
  });

  test('un usuario nuevo sin módulos indicados queda solo con Biomédica', async () => {
    const r = await call(login, { cookie: soloBio });
    assert.deepEqual(r.body.user.modulos, ['biomedica']);
  });

  test('sin el permiso del módulo, la API de RRHH responde 403', async () => {
    const r = await call(rrhh, { query: { recurso: 'colaboradores' }, cookie: soloBio });
    assert.equal(r.status, 403);
  });

  test('un usuario solo de RRHH no puede leer los datos de Biomédica', async () => {
    const r = await call(equipos, { cookie: rrhhMacromed });
    assert.equal(r.status, 403);
  });

  test('crear un colaborador lo deja en la empresa del usuario, con su expediente', async () => {
    const r = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: { accion: 'crearColaborador', datos: { ...COLABORADOR, empresa: 'MACROMED' } } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    idMacromed = r.body.id;
    const exp = await call(rrhh, { query: { recurso: 'expediente', id: idMacromed }, cookie: rrhhMacromed });
    assert.equal(exp.status, 200);
    assert.equal(exp.body.expediente.colaborador.empresa, 'MACROMED');
    assert.ok(exp.body.expediente.documentos.length >= 13);
    assert.equal(exp.body.expediente.historial[0].titulo, 'Renovación automática del contrato');
  });

  test('un usuario de empresa no puede crear colaboradores en otra empresa', async () => {
    const r = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: { accion: 'crearColaborador', datos: { ...COLABORADOR, empresa: 'MEIDE' } } });
    assert.equal(r.status, 403);
  });

  test('otra empresa no ve ni modifica el colaborador (404, como si no existiera)', async () => {
    const lista = await call(rrhh, { query: { recurso: 'colaboradores' }, cookie: rrhhMeide });
    assert.equal(lista.body.colaboradores.length, 0);
    const exp = await call(rrhh, { query: { recurso: 'expediente', id: idMacromed }, cookie: rrhhMeide });
    assert.equal(exp.status, 404);
    const del = await call(rrhh, { method: 'POST', cookie: rrhhMeide, body: { accion: 'eliminarColaborador', id: idMacromed } });
    assert.equal(del.status, 404);
  });

  test('LECTURA consulta pero no modifica', async () => {
    const lista = await call(rrhh, { query: { recurso: 'colaboradores' }, cookie: lectura });
    assert.equal(lista.body.colaboradores.length, 1);
    const r = await call(rrhh, { method: 'POST', cookie: lectura, body: { accion: 'registrarDotacion', id: idMacromed, datos: { recibio: false } } });
    assert.equal(r.status, 403);
  });

  test('los enlaces de documentos solo aceptan http(s)', async () => {
    const r = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: {
      accion: 'adjuntarArchivo', id: idMacromed,
      datos: { ref: { coleccion: 'documentos', id: `${idMacromed}-doc-cedula` }, archivo: 'javascript:alert(1)' },
    } });
    assert.equal(r.status, 422);
    const ok = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: {
      accion: 'adjuntarArchivo', id: idMacromed,
      datos: { ref: { coleccion: 'documentos', id: `${idMacromed}-doc-cedula` }, archivo: 'https://drive.google.com/file/d/abc/view' },
    } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const exp = await call(rrhh, { query: { recurso: 'expediente', id: idMacromed }, cookie: rrhhMacromed });
    const cedula = exp.body.expediente.documentos.find(d => d.ref.id === `${idMacromed}-doc-cedula`);
    assert.equal(cedula.archivo.nombre, 'Google Drive');
    assert.equal(cedula.estado, 'vigente');
  });

  test('dotación: sí exige el enlace del acta; no, queda marcado', async () => {
    const sinUrl = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: { accion: 'registrarDotacion', id: idMacromed, datos: { recibio: true } } });
    assert.equal(sinUrl.status, 422);
    const no = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: { accion: 'registrarDotacion', id: idMacromed, datos: { recibio: false } } });
    assert.equal(no.status, 200);
    const exp = await call(rrhh, { query: { recurso: 'expediente', id: idMacromed }, cookie: rrhhMacromed });
    assert.equal(exp.body.expediente.colaborador.dotacion.recibio, false);
  });

  test('funciones del cargo: separadas por empresa', async () => {
    const base = await call(rrhh, { query: { recurso: 'cargos' }, cookie: rrhhMacromed });
    assert.deepEqual(base.body.cargos.map(c => c.cargo), ['Director', 'Coordinador', 'Analista', 'Auxiliar']);
    const add = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: { accion: 'agregarCargo', cargo: 'Gerente', url: 'https://ex.com/f.pdf' } });
    assert.equal(add.status, 200);
    const meide = await call(rrhh, { query: { recurso: 'cargos' }, cookie: rrhhMeide });
    assert.ok(!meide.body.cargos.some(c => c.cargo === 'Gerente'));
    const sinEmpresa = await call(rrhh, { query: { recurso: 'cargos' }, cookie: superCookie });
    assert.equal(sinEmpresa.status, 422, 'el super administrador debe elegir la empresa');
  });

  test('eliminar un colaborador borra su expediente', async () => {
    const r = await call(rrhh, { method: 'POST', cookie: rrhhMacromed, body: { accion: 'eliminarColaborador', id: idMacromed } });
    assert.equal(r.status, 200);
    const exp = await call(rrhh, { query: { recurso: 'expediente', id: idMacromed }, cookie: superCookie });
    assert.equal(exp.status, 404);
  });
});

describe('Contratos: renovación cada 3 meses', () => {
  test('la alarma suena desde 1 mes y 1 día antes del fin del periodo', () => {
    assert.equal(fechaAlarmaContrato('2026-04-10'), '2026-03-09');
    assert.equal(estadoContrato({ fechaFin: '2026-04-10' }, '2026-03-08').clave, 'activo');
    assert.equal(estadoContrato({ fechaFin: '2026-04-10' }, '2026-03-09').clave, 'por_vencer');
  });

  test('al cumplirse el periodo se renueva solo y queda en el historial', () => {
    const exp = { contrato: { fechaInicio: '2026-01-10', fechaFin: null }, historial: [] };
    assert.equal(renovarContrato(exp, '2026-07-15'), true);
    assert.equal(exp.contrato.fechaFin, '2026-10-10');
    assert.equal(exp.contrato.renovaciones, 2);
    assert.equal(exp.historial.length, 1);
    assert.equal(renovarContrato(exp, '2026-07-15'), false, 'no se renueva dos veces el mismo periodo');
  });

  test('sumarMeses respeta fin de mes', () => {
    assert.equal(sumarMeses('2026-11-30', 3), '2027-02-28');
  });
});
