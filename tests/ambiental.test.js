// tests/ambiental.test.js
// Módulo Gestión Ambiental (api/ambiental.js + lib/ambiental.js): permiso por módulo,
// aislamiento entre empresas, solo lectura, validación de entradas, cálculo de estados de
// documentos, y que los documentos se manejan por ENLACE externo (igual que Biomédica/RRHH),
// nunca subiendo el archivo.

import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';

import login from '../api/login.js';
import admin from '../api/admin.js';
import ambiental from '../api/ambiental.js';
import { setupStore, call, cookieFrom } from './helpers.js';
import { calcularEstadoDocumento, diasHasta, CATEGORIAS_DOCUMENTALES } from '../lib/ambiental.js';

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

describe('Gestión Ambiental — reglas puras', () => {
  test('las 15 categorías documentales están definidas, con id/codigo/nombre únicos', () => {
    assert.equal(CATEGORIAS_DOCUMENTALES.length, 15);
    assert.equal(new Set(CATEGORIAS_DOCUMENTALES.map(c => c.id)).size, 15);
    assert.equal(new Set(CATEGORIAS_DOCUMENTALES.map(c => c.codigo)).size, 15);
  });

  test('calcularEstadoDocumento: sin archivo = pendiente; archivado manda sobre todo lo demás', () => {
    const hoy = '2026-06-15';
    assert.equal(calcularEstadoDocumento({ archivo: null }, hoy), 'pendiente');
    assert.equal(calcularEstadoDocumento({ archivo: {}, archivado: true, fechaVencimiento: '2020-01-01' }, hoy), 'archivado');
    assert.equal(calcularEstadoDocumento({ archivo: {}, enRevision: true }, hoy), 'en_revision');
  });

  test('calcularEstadoDocumento: vigente / por_vencer (≤30 días) / vencido, por fecha', () => {
    const hoy = '2026-06-15';
    assert.equal(calcularEstadoDocumento({ archivo: {}, fechaVencimiento: '2026-12-01' }, hoy), 'vigente');
    assert.equal(calcularEstadoDocumento({ archivo: {}, fechaVencimiento: '2026-06-20' }, hoy), 'por_vencer');
    assert.equal(calcularEstadoDocumento({ archivo: {}, fechaVencimiento: '2026-06-01' }, hoy), 'vencido');
    assert.equal(calcularEstadoDocumento({ archivo: {}, fechaVencimiento: null }, hoy), 'vigente');
  });

  test('diasHasta calcula la diferencia en días calendario completos', () => {
    assert.equal(diasHasta('2026-06-20', '2026-06-15'), 5);
    assert.equal(diasHasta('2026-06-10', '2026-06-15'), -5);
    assert.equal(diasHasta(null, '2026-06-15'), null);
  });
});

describe('Gestión Ambiental — endpoint y aislamiento', () => {
  let superCookie, ambMacromed, ambMeide, soloBio, lectura;

  before(async () => {
    setupStore();
    superCookie = await loginAs('jesus.charris', 'ClaveSuperAdmin-2026');
    ambMacromed = await crearUsuario(superCookie, 'amb@macromed.test', { modulos: ['ambiental'] });
    ambMeide = await crearUsuario(superCookie, 'amb@meide.test', { empresa: 'MEIDE', modulos: ['ambiental'] });
    soloBio = await crearUsuario(superCookie, 'bio@macromed.test');
    lectura = await crearUsuario(superCookie, 'lee@macromed.test', { role: 'LECTURA', modulos: ['ambiental'] });
  });

  test('sin el permiso del módulo, la API responde 403', async () => {
    const r = await call(ambiental, { query: { recurso: 'categorias' }, cookie: soloBio });
    assert.equal(r.status, 403);
  });

  test('sin sesión responde 401', async () => {
    const r = await call(ambiental, { query: { recurso: 'categorias' } });
    assert.equal(r.status, 401);
  });

  test('categorías: siempre las 15, incluso sin documentos (estado "sin_documentos")', async () => {
    const r = await call(ambiental, { query: { recurso: 'categorias' }, cookie: ambMacromed });
    assert.equal(r.status, 200);
    assert.equal(r.body.categorias.length, 15);
    assert.ok(r.body.categorias.every(c => c.estadoGeneral === 'sin_documentos' && c.totalDocumentos === 0));
  });

  let docId;
  test('crear un documento exige el enlace desde el inicio (un solo paso, igual que Biomédica/RRHH)', async () => {
    const sinUrl = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearDocumento', datos: { categoria: 'pgirasa', nombre: 'PGIRASA 2026' },
    } });
    assert.equal(sinUrl.status, 422);

    const r = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearDocumento',
      datos: { categoria: 'pgirasa', nombre: 'PGIRASA 2026', responsable: 'Juan Pérez', fechaVencimiento: '2027-01-01', url: 'https://drive.google.com/file/d/xyz/view' },
    } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    docId = r.body.documento.id;
    assert.equal(r.body.documento.archivo.nombre, 'Google Drive');
    assert.notEqual(r.body.documento.estado, 'pendiente');
    assert.equal(r.body.documento.empresa, 'MACROMED');
  });

  test('categoría "pgirasa" ahora refleja 1 documento con enlace cargado', async () => {
    const r = await call(ambiental, { query: { recurso: 'categorias' }, cookie: ambMacromed });
    const pgirasa = r.body.categorias.find(c => c.id === 'pgirasa');
    assert.equal(pgirasa.totalDocumentos, 1);
    assert.notEqual(pgirasa.estadoGeneral, 'pendiente');
  });

  test('otra empresa no ve el documento (404, como si no existiera) ni puede editarlo', async () => {
    const lista = await call(ambiental, { query: { recurso: 'documentos' }, cookie: ambMeide });
    assert.equal(lista.body.documentos.length, 0);
    const ver = await call(ambiental, { query: { recurso: 'documento', id: docId }, cookie: ambMeide });
    assert.equal(ver.status, 404);
    const editar = await call(ambiental, { method: 'POST', cookie: ambMeide, body: { accion: 'actualizarDocumento', id: docId, datos: { nombre: 'hackeado' } } });
    assert.equal(editar.status, 404);
  });

  test('un usuario de empresa no puede crear documentos en otra empresa', async () => {
    const r = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearDocumento', empresa: 'MEIDE', datos: { categoria: 'rh1', nombre: 'RH1 ajeno' },
    } });
    assert.equal(r.status, 403);
  });

  test('categoría inválida se rechaza con 422', async () => {
    const r = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearDocumento', datos: { categoria: 'no_existe', nombre: 'X' },
    } });
    assert.equal(r.status, 422);
  });

  test('LECTURA consulta pero no puede crear ni modificar', async () => {
    const lista = await call(ambiental, { query: { recurso: 'documentos' }, cookie: lectura });
    assert.equal(lista.body.documentos.length, 1);
    const r = await call(ambiental, { method: 'POST', cookie: lectura, body: { accion: 'crearResiduo', datos: { fecha: '2026-06-01', area: 'Urgencias', tipoResiduo: 'Cortopunzante', unidad: 'kg' } } });
    assert.equal(r.status, 403);
  });

  test('un enlace que no empieza por http(s) se rechaza con 422, y el documento conserva el enlace anterior', async () => {
    const r = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'reemplazarArchivoDocumento', id: docId, archivo: { url: 'javascript:alert(1)' },
    } });
    assert.equal(r.status, 422);
    const sigue = await call(ambiental, { query: { recurso: 'documento', id: docId }, cookie: ambMacromed });
    assert.equal(sigue.body.documento.archivo.url, 'https://drive.google.com/file/d/xyz/view');
    assert.equal(sigue.body.documento.version, 1);
  });

  test('reemplazar el archivo de un documento con un enlace de SharePoint detecta el proveedor por el host y suma una versión', async () => {
    const r = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'reemplazarArchivoDocumento', id: docId, archivo: { url: 'https://miempresa.sharepoint.com/sites/x/pgirasa.pdf' },
    } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.documento.archivo.nombre, 'SharePoint');
    assert.equal(r.body.documento.archivo.url, 'https://miempresa.sharepoint.com/sites/x/pgirasa.pdf');
    assert.equal(r.body.documento.version, 2);
    assert.equal(r.body.documento.versiones.length, 1);
    assert.equal(r.body.documento.versiones[0].archivo.nombre, 'Google Drive');
  });

  test('archivar un documento (borrado lógico) lo marca "archivado" sin eliminar el registro', async () => {
    const r = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: { accion: 'archivarDocumento', id: docId } });
    assert.equal(r.status, 200);
    assert.equal(r.body.documento.estado, 'archivado');
    const historial = await call(ambiental, { query: { recurso: 'historial', entidad: 'documento', entidadId: docId }, cookie: ambMacromed });
    assert.ok(historial.body.historial.some(h => h.accion === 'archivado'));
    assert.ok(historial.body.historial.some(h => h.accion === 'creado'));
  });

  test('gestores: crear, y un manifiesto exige un gestor válido de la MISMA empresa', async () => {
    const gestor = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearGestor', datos: { razonSocial: 'Gestor Ambiental S.A.S.', nit: '900123456-1', correo: 'contacto@gestor.test' },
    } });
    assert.equal(gestor.status, 201, JSON.stringify(gestor.body));

    const manifiestoOtroGestor = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearGestor', datos: { razonSocial: 'Gestor Meide', nit: '900999999-9' },
    } });
    assert.equal(manifiestoOtroGestor.status, 201);

    const manifiestoCruzado = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearManifiesto',
      datos: { numeroManifiesto: 'M-001', gestorId: manifiestoOtroGestor.body.gestor.id, fechaRecoleccion: '2026-06-01', tipoResiduo: 'Biosanitario', unidad: 'kg' },
    } });
    assert.equal(manifiestoCruzado.status, 422, JSON.stringify(manifiestoCruzado.body));

    const manifiestoOk = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearManifiesto',
      datos: { numeroManifiesto: 'M-002', gestorId: gestor.body.gestor.id, fechaRecoleccion: '2026-06-01', tipoResiduo: 'Biosanitario', unidad: 'kg' },
    } });
    assert.equal(manifiestoOk.status, 201, JSON.stringify(manifiestoOk.body));
  });

  test('auditorías: crear, agregar hallazgo, registrar plan de acción y cerrar', async () => {
    const aud = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearAuditoria', datos: { fecha: '2026-06-01', alcance: 'Gestión de residuos sede Bogotá' },
    } });
    assert.equal(aud.status, 201);
    const auditoriaId = aud.body.auditoria.id;

    const conHallazgo = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'agregarHallazgo', id: auditoriaId,
      datos: { descripcion: 'Rótulos de residuos incompletos', clasificacion: 'no_conformidad_menor', responsable: 'Juan Pérez' },
    } });
    assert.equal(conHallazgo.status, 200, JSON.stringify(conHallazgo.body));
    const hallazgoId = conHallazgo.body.auditoria.hallazgos[0].id;
    assert.equal(conHallazgo.body.auditoria.hallazgos[0].estado, 'abierto');

    const conPlan = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'actualizarHallazgo', id: auditoriaId, hallazgoId,
      datos: { estado: 'en_proceso', planAccion: { descripcion: 'Reponer rótulos', responsable: 'Juan Pérez', fecha: '2026-06-15' } },
    } });
    assert.equal(conPlan.status, 200);
    assert.equal(conPlan.body.auditoria.hallazgos[0].planAccion.descripcion, 'Reponer rótulos');

    const cerrado = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'actualizarHallazgo', id: auditoriaId, hallazgoId, datos: { estado: 'cerrado' },
    } });
    assert.equal(cerrado.body.auditoria.hallazgos[0].estado, 'cerrado');

    // otra empresa no puede ver ni modificar la auditoría ajena
    const ajena = await call(ambiental, { query: { recurso: 'auditoria', id: auditoriaId }, cookie: ambMeide });
    assert.equal(ajena.status, 404);
  });

  test('tablero: resumen con indicadores documentales y operativos reales (no datos ficticios)', async () => {
    const r = await call(ambiental, { query: { recurso: 'resumen' }, cookie: ambMacromed });
    assert.equal(r.status, 200);
    assert.equal(r.body.indicadoresDocumentales.total, 1); // el PGIRASA, ya archivado
    assert.equal(r.body.indicadoresOperativos.manifiestosRegistrados, 1);
    assert.equal(r.body.indicadoresOperativos.auditoriasRealizadas, 1);
    assert.equal(r.body.indicadoresOperativos.hallazgosAbiertos, 0); // se cerró en la prueba anterior
  });
});
