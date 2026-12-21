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
import { calcularEstadoDocumento, diasHasta, sembrarCategoriasPorDefecto } from '../lib/ambiental.js';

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
  test('calcularEstadoDocumento: sin archivo = pendiente; archivado manda sobre todo lo demás', () => {
    const hoy = '2026-06-15';
    assert.equal(calcularEstadoDocumento({ archivo: null }, hoy), 'pendiente');
    assert.equal(calcularEstadoDocumento({ archivo: {}, archivado: true, fechaVencimiento: '2020-01-01' }, hoy), 'archivado');
    assert.equal(calcularEstadoDocumento({ archivo: {}, enRevision: true }, hoy), 'en_revision');
  });

  test('calcularEstadoDocumento: no_aplica y rechazado mandan sobre en_revision/pendiente/fechas (pero no sobre archivado)', () => {
    const hoy = '2026-06-15';
    assert.equal(calcularEstadoDocumento({ archivo: null, noAplica: true }, hoy), 'no_aplica');
    assert.equal(calcularEstadoDocumento({ archivo: {}, fechaVencimiento: '2020-01-01', rechazado: true }, hoy), 'rechazado');
    assert.equal(calcularEstadoDocumento({ archivo: null, noAplica: true, rechazado: true }, hoy), 'no_aplica');
    assert.equal(calcularEstadoDocumento({ archivo: null, noAplica: true, archivado: true }, hoy), 'archivado');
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
  let superCookie, ambMacromed, ambMeide, ambNpMedical, soloBio, lectura;

  before(async () => {
    setupStore();
    superCookie = await loginAs('jesus.charris', 'ClaveSuperAdmin-2026');
    ambMacromed = await crearUsuario(superCookie, 'amb@macromed.test', { modulos: ['ambiental'] });
    ambMeide = await crearUsuario(superCookie, 'amb@meide.test', { empresa: 'MEIDE', modulos: ['ambiental'] });
    ambNpMedical = await crearUsuario(superCookie, 'amb@npmedical.test', { empresa: 'NP MEDICAL', modulos: ['ambiental'] });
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

  test('categorías ahora son un catálogo administrable (migración 007): sembrado idempotente, con los campos de configuración', async () => {
    // El login en el `before()` ya disparó ensureSchema() (y por tanto la migración 007); un
    // segundo intento de sembrar no debe duplicar nada.
    assert.equal(await sembrarCategoriasPorDefecto(), false);

    const r = await call(ambiental, { query: { recurso: 'categoriasAdmin' }, cookie: superCookie });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.categorias.length, 15);
    assert.equal(new Set(r.body.categorias.map(c => c.id)).size, 15);
    assert.equal(new Set(r.body.categorias.map(c => c.codigo)).size, 15);
    const pgirasa = r.body.categorias.find(c => c.id === 'pgirasa');
    assert.equal(pgirasa.alcance, 'sede');
    assert.equal(pgirasa.activa, true);
    assert.deepEqual(pgirasa.camposObligatorios, []);
  });

  test('categoriasAdmin exige SUPER_ADMIN (un usuario de empresa recibe 403)', async () => {
    const r = await call(ambiental, { query: { recurso: 'categoriasAdmin' }, cookie: ambMacromed });
    assert.equal(r.status, 403);
  });

  test('crearCategoria/actualizarCategoria/cambiarEstadoCategoria exigen SUPER_ADMIN, y nunca borran — solo desactivan', async () => {
    const intento = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: { accion: 'crearCategoria', datos: { nombre: 'Residuos químicos' } } });
    assert.equal(intento.status, 403);

    const creada = await call(ambiental, { method: 'POST', cookie: superCookie, body: {
      accion: 'crearCategoria', datos: { id: 'residuos_quimicos', nombre: 'Residuos químicos', alcance: 'sede', exigeVencimiento: true },
    } });
    assert.equal(creada.status, 201, JSON.stringify(creada.body));
    assert.equal(creada.body.categoria.activa, true);

    const editada = await call(ambiental, { method: 'POST', cookie: superCookie, body: {
      accion: 'actualizarCategoria', id: 'residuos_quimicos', datos: { nombre: 'Residuos químicos y peligrosos' },
    } });
    assert.equal(editada.status, 200);
    assert.equal(editada.body.categoria.nombre, 'Residuos químicos y peligrosos');

    const desactivada = await call(ambiental, { method: 'POST', cookie: superCookie, body: { accion: 'cambiarEstadoCategoria', id: 'residuos_quimicos', activa: false } });
    assert.equal(desactivada.status, 200);
    assert.equal(desactivada.body.categoria.activa, false);

    // Desactivada: ya no aparece en el catálogo normal (resumenCategorias)...
    const activas = await call(ambiental, { query: { recurso: 'categorias' }, cookie: ambMacromed });
    assert.ok(!activas.body.categorias.some(c => c.id === 'residuos_quimicos'));
    // ...pero sigue existiendo (soft-delete) para quien ve todo el catálogo.
    const todas = await call(ambiental, { query: { recurso: 'categoriasAdmin' }, cookie: superCookie });
    assert.ok(todas.body.categorias.some(c => c.id === 'residuos_quimicos' && c.activa === false));

    // Y un documento nuevo ya no puede usarla (solo las categorías activas son válidas).
    const docRechazado = await call(ambiental, { method: 'POST', cookie: ambMacromed, body: {
      accion: 'crearDocumento', datos: { categoria: 'residuos_quimicos', nombre: 'X', url: 'https://drive.google.com/x' },
    } });
    assert.equal(docRechazado.status, 422);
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

  test('sede es un campo libre opcional (no de aislamiento): filtrar por sede nunca oculta un documento de toda la empresa (sin sede)', async () => {
    const conSede = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearDocumento', datos: { categoria: 'rh1', nombre: 'RH1 La Dorada', sede: 'La Dorada', url: 'https://drive.google.com/x1' },
    } });
    assert.equal(conSede.status, 201, JSON.stringify(conSede.body));
    assert.equal(conSede.body.documento.sede, 'La Dorada');

    const sinSede = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearDocumento', datos: { categoria: 'manifiestos', nombre: 'Política toda la empresa', url: 'https://drive.google.com/x2' },
    } });
    assert.equal(sinSede.status, 201, JSON.stringify(sinSede.body));
    assert.equal(sinSede.body.documento.sede, '');

    const todas = await call(ambiental, { query: { recurso: 'documentos' }, cookie: ambMeide });
    assert.equal(todas.body.documentos.length, 2);

    const porLaDorada = await call(ambiental, { query: { recurso: 'documentos', sede: 'La Dorada' }, cookie: ambMeide });
    assert.equal(porLaDorada.body.documentos.length, 2, 'incluye el de La Dorada Y el de toda la empresa (sin sede)');

    const porOtraSede = await call(ambiental, { query: { recurso: 'documentos', sede: 'Tunja' }, cookie: ambMeide });
    assert.equal(porOtraSede.body.documentos.length, 1, 'solo el de toda la empresa — el de La Dorada no aplica a Tunja');
    assert.equal(porOtraSede.body.documentos[0].nombre, 'Política toda la empresa');

    const editado = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'actualizarDocumento', id: sinSede.body.documento.id, datos: { sede: 'Tunja' },
    } });
    assert.equal(editado.body.documento.sede, 'Tunja');
  });

  test('residuos también aceptan sede opcional y se filtran con el mismo criterio', async () => {
    const r = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearResiduo', datos: { fecha: '2026-06-02', area: 'Laboratorio', tipoResiduo: 'Químico', unidad: 'kg', sede: 'La Dorada' },
    } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.residuo.sede, 'La Dorada');

    const porSede = await call(ambiental, { query: { recurso: 'residuos', sede: 'La Dorada' }, cookie: ambMeide });
    assert.equal(porSede.body.residuos.length, 1);
    const porOtra = await call(ambiental, { query: { recurso: 'residuos', sede: 'Tunja' }, cookie: ambMeide });
    assert.equal(porOtra.body.residuos.length, 0);
  });

  test('noAplica: un documento puede declarar que la categoría no aplica, sin exigir enlace', async () => {
    const sinUrlNormal = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearDocumento', datos: { categoria: 'control_plagas', nombre: 'Control de plagas' },
    } });
    assert.equal(sinUrlNormal.status, 422, 'sin noAplica, el enlace sigue siendo obligatorio');

    const noAplica = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearDocumento', datos: { categoria: 'control_plagas', nombre: 'Control de plagas', noAplica: true, observaciones: 'Sede sin bodega de insumos, no aplica.' },
    } });
    assert.equal(noAplica.status, 201, JSON.stringify(noAplica.body));
    assert.equal(noAplica.body.documento.estado, 'no_aplica');
    assert.equal(noAplica.body.documento.archivo, null);
  });

  test('rechazar un documento exige motivo, lo saca de "en revisión" y se puede reabrir', async () => {
    const creado = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'crearDocumento', datos: { categoria: 'vertimientos', nombre: 'Permiso de vertimientos', url: 'https://drive.google.com/vert' },
    } });
    const id = creado.body.documento.id;

    const sinMotivo = await call(ambiental, { method: 'POST', cookie: ambMeide, body: { accion: 'actualizarDocumento', id, datos: { rechazado: true } } });
    assert.equal(sinMotivo.status, 422);

    const rechazado = await call(ambiental, { method: 'POST', cookie: ambMeide, body: {
      accion: 'actualizarDocumento', id, datos: { rechazado: true, motivoRechazo: 'El documento está vencido, se necesita una versión nueva.' },
    } });
    assert.equal(rechazado.status, 200, JSON.stringify(rechazado.body));
    assert.equal(rechazado.body.documento.estado, 'rechazado');
    assert.equal(rechazado.body.documento.enRevision, false);

    const reabierto = await call(ambiental, { method: 'POST', cookie: ambMeide, body: { accion: 'actualizarDocumento', id, datos: { rechazado: false } } });
    assert.equal(reabierto.status, 200);
    assert.equal(reabierto.body.documento.estado, 'en_revision');
    assert.equal(reabierto.body.documento.motivoRechazo, '');
  });

  test('recurso=documentos filtra por estado', async () => {
    const vencidos = await call(ambiental, { query: { recurso: 'documentos', estado: 'no_aplica' }, cookie: ambMeide });
    assert.ok(vencidos.body.documentos.length >= 1);
    assert.ok(vencidos.body.documentos.every(d => d.estado === 'no_aplica'));
  });

  test('resumenPorSede: compara sedes de UNA empresa con datos reales, sembrando en ceros incluso las sedes sin problemas', async () => {
    const vencido = await call(ambiental, { method: 'POST', cookie: ambNpMedical, body: {
      accion: 'crearDocumento', datos: { categoria: 'pgirasa', nombre: 'PGIRASA vencido', sede: 'Bogotá Samper', url: 'https://drive.google.com/a', fechaVencimiento: '2020-01-01' },
    } });
    assert.equal(vencido.status, 201, JSON.stringify(vencido.body));

    const noAplica = await call(ambiental, { method: 'POST', cookie: ambNpMedical, body: {
      accion: 'crearDocumento', datos: { categoria: 'rh1', nombre: 'RH1 no aplica', sede: 'Bogotá Sur', noAplica: true },
    } });
    assert.equal(noAplica.status, 201, JSON.stringify(noAplica.body));

    const sinSede = await call(ambiental, { method: 'POST', cookie: ambNpMedical, body: {
      accion: 'crearDocumento', datos: { categoria: 'manifiestos', nombre: 'Política toda la empresa', url: 'https://drive.google.com/b' },
    } });
    assert.equal(sinSede.status, 201, JSON.stringify(sinSede.body));

    const aud = await call(ambiental, { method: 'POST', cookie: ambNpMedical, body: {
      accion: 'crearAuditoria', datos: { fecha: '2026-01-01', alcance: 'Sede Fontibón', sede: 'Fontibón' },
    } });
    assert.equal(aud.status, 201, JSON.stringify(aud.body));
    const conHallazgo = await call(ambiental, { method: 'POST', cookie: ambNpMedical, body: {
      accion: 'agregarHallazgo', id: aud.body.auditoria.id,
      datos: { descripcion: 'Rótulo faltante', clasificacion: 'observacion', responsable: 'Ana' },
    } });
    assert.equal(conHallazgo.status, 200, JSON.stringify(conHallazgo.body));

    const r = await call(ambiental, { query: { recurso: 'resumenPorSede', empresa: 'NP MEDICAL' }, cookie: ambNpMedical });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const porSede = r.body.porSede;
    // Las 5 sedes configuradas de NP MEDICAL + el balde "sin sede" (la política de toda la empresa).
    assert.equal(porSede.length, 6);

    const samper = porSede.find(s => s.sede === 'Bogotá Samper');
    assert.equal(samper.documentos, 1);
    assert.equal(samper.vencidos, 1);

    const sur = porSede.find(s => s.sede === 'Bogotá Sur');
    assert.equal(sur.documentos, 1);
    assert.equal(sur.vencidos, 0, 'un documento "no aplica" no cuenta como vencido ni pendiente');
    assert.equal(sur.pendientes, 0);

    const fontibon = porSede.find(s => s.sede === 'Fontibón');
    assert.equal(fontibon.documentos, 0);
    assert.equal(fontibon.hallazgosAbiertos, 1);

    const girardot = porSede.find(s => s.sede === 'Girardot');
    assert.deepEqual(girardot, { sede: 'Girardot', documentos: 0, vencidos: 0, porVencer: 0, pendientes: 0, hallazgosAbiertos: 0 }, 'una sede sin problemas igual aparece, en ceros');

    const sinSedeFila = porSede.find(s => s.sede === null);
    assert.equal(sinSedeFila.documentos, 1);

    // Ordenado de peor a mejor: Bogotá Samper (1 vencido) debe ir antes que Girardot (todo en cero).
    assert.equal(porSede[0].sede, 'Bogotá Samper');

    // Sin empresa concreta ("todas las empresas"), no hay un catálogo de sedes único que comparar.
    const todas = await call(ambiental, { query: { recurso: 'resumenPorSede' }, cookie: superCookie });
    assert.deepEqual(todas.body.porSede, []);
  });

  test('sedes_modulos.ambiental: una empresa puede configurar para Ambiental una lista de sedes distinta de la de Biomédica, totalmente independiente', async () => {
    const ambDiagnostik = await crearUsuario(superCookie, 'amb@diagnostik.test', { empresa: 'DIAGNOSTIK', modulos: ['ambiental'] });

    // Tras la migración 008, DIAGNOSTIK ya arrancó con una COPIA de sus sedes de Biomédica en
    // sedes_modulos.ambiental (y en .rrhh) — nunca una referencia en vivo.
    const antes = await call(admin, { query: { resource: 'empresas' }, cookie: superCookie });
    const diagAntes = antes.body.empresas.find(e => e.id === 'DIAGNOSTIK');
    assert.deepEqual(diagAntes.sedes_modulos.ambiental, ['Bogotá Galán', 'Villavicencio']);
    assert.deepEqual(diagAntes.sedes_modulos.rrhh, ['Bogotá Galán', 'Villavicencio']);

    // DIAGNOSTIK en Biomédica sigue con sus 2 sedes (Bogotá Galán, Villavicencio), pero
    // Ambiental solo debe seguir "Bogotá" (consolidando Bogotá Galán en una sola etiqueta).
    const patch = await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'DIAGNOSTIK' }, cookie: superCookie,
      body: { sedes_modulos: { ambiental: ['Bogotá', 'Villavicencio'] } },
    });
    assert.equal(patch.status, 200, JSON.stringify(patch.body));
    assert.deepEqual(patch.body.empresa.sedes, ['Bogotá Galán', 'Villavicencio'], 'Biomédica no cambia');
    assert.deepEqual(patch.body.empresa.sedes_modulos.ambiental, ['Bogotá', 'Villavicencio']);
    // Guardar Ambiental no toca la lista de rrhh, aunque el PATCH no la haya mencionado (fusión,
    // no reemplazo del mapa completo — ver actualizarEmpresa en lib/empresas.js).
    assert.deepEqual(patch.body.empresa.sedes_modulos.rrhh, ['Bogotá Galán', 'Villavicencio'], 'rrhh no se pierde al guardar ambiental');

    const doc = await call(ambiental, { method: 'POST', cookie: ambDiagnostik, body: {
      accion: 'crearDocumento', datos: { categoria: 'rh1', nombre: 'RH1 Bogotá', sede: 'Bogotá', url: 'https://drive.google.com/d' },
    } });
    assert.equal(doc.status, 201, JSON.stringify(doc.body));

    const r = await call(ambiental, { query: { recurso: 'resumenPorSede', empresa: 'DIAGNOSTIK' }, cookie: ambDiagnostik });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    // Solo "Bogotá" y "Villavicencio" (de sedes_modulos.ambiental) — nunca "Bogotá Galán", que es de Biomédica.
    assert.deepEqual(r.body.porSede.map(s => s.sede).sort(), ['Bogotá', 'Villavicencio']);
    assert.equal(r.body.porSede.find(s => s.sede === 'Bogotá').documentos, 1);

    // Editar DESPUÉS las sedes de Biomédica (agregar una sede nueva, sin equipos) no cambia en
    // nada las de Ambiental — cada módulo es independiente desde la creación de la empresa.
    // Nota: el equipo sembrado de prueba para DIAGNOSTIK está en "Chapinero" (ver SEDES en
    // tests/helpers.js), así que se conserva esa sede en la lista para no chocar con el bloqueo
    // de "sedes con equipos" — eso no es lo que está bajo prueba aquí.
    const patchBiomedica = await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'DIAGNOSTIK' }, cookie: superCookie,
      body: { sedes: ['Bogotá Galán', 'Villavicencio', 'Chapinero', 'Sede Nueva'] },
    });
    assert.equal(patchBiomedica.status, 200, JSON.stringify(patchBiomedica.body));
    assert.deepEqual(patchBiomedica.body.empresa.sedes_modulos.ambiental, ['Bogotá', 'Villavicencio'], 'Ambiental no se entera del cambio en Biomédica');

    // Cada empresa ya seedeada tiene su propia copia en Ambiental (snapshot de la migración
    // 008), no una referencia en vivo a Biomédica — mismo resultado de antes, por otro camino.
    const npMedical = await call(ambiental, { query: { recurso: 'resumenPorSede', empresa: 'NP MEDICAL' }, cookie: ambNpMedical });
    assert.equal(npMedical.body.porSede.length, 6); // ya probado arriba: 5 sedes + balde "sin sede"
  });

  test('sedes_modulos nunca activa el bloqueo de "sedes con equipos" — esa protección es solo de Biomédica', async () => {
    // NP MEDICAL tiene equipos reales en, entre otras, "Bogotá Samper" (sembrados en
    // datosHeredados()/EMPRESAS_SEED). Quitar esa sede de Ambiental debe funcionar sin
    // problema, aunque jamás se podría quitar de `sedes` (Biomédica) mientras tenga equipos ahí.
    const soloAmbiental = await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'NP MEDICAL' }, cookie: superCookie,
      body: { sedes_modulos: { ambiental: ['Tunja'] } },
    });
    assert.equal(soloAmbiental.status, 200, JSON.stringify(soloAmbiental.body));
    assert.deepEqual(soloAmbiental.body.empresa.sedes_modulos.ambiental, ['Tunja']);
    assert.deepEqual(soloAmbiental.body.empresa.sedes, ['Bogotá Samper', 'Bogotá Sur', 'Fontibón', 'Girardot', 'Tunja'], 'Biomédica intacta');

    // Restaurar, para no afectar otras pruebas de este archivo que asumen las 5 sedes de NP MEDICAL.
    await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'NP MEDICAL' }, cookie: superCookie,
      body: { sedes_modulos: { ambiental: ['Bogotá Samper', 'Bogotá Sur', 'Fontibón', 'Girardot', 'Tunja'] } },
    });
  });

  test('sedes_modulos: cada módulo configurado exige al menos una sede, igual que Biomédica', async () => {
    const vacio = await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'MACROMED' }, cookie: superCookie,
      body: { sedes_modulos: { ambiental: [] } },
    });
    assert.equal(vacio.status, 422, JSON.stringify(vacio.body));
  });

  test('modulos_desactivados: una empresa puede no participar en Ambiental, sin perder sus registros ya creados', async () => {
    const ambMeideCrudo = await crearUsuario(superCookie, 'amb2@meide.test', { empresa: 'MEIDE', modulos: ['ambiental'] });
    const doc = await call(ambiental, { method: 'POST', cookie: ambMeideCrudo, body: {
      accion: 'crearDocumento', datos: { categoria: 'rh1', nombre: 'RH1 MEIDE', url: 'https://drive.google.com/meide' },
    } });
    assert.equal(doc.status, 201, JSON.stringify(doc.body));

    const desactivar = await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'MEIDE' }, cookie: superCookie,
      body: { modulos_desactivados: ['ambiental'] },
    });
    assert.equal(desactivar.status, 200, JSON.stringify(desactivar.body));
    assert.deepEqual(desactivar.body.empresa.modulos_desactivados, ['ambiental']);

    // El usuario de MEIDE con 'ambiental' asignado queda bloqueado (su EMPRESA ya no participa),
    // aunque su cuenta siga teniendo el módulo marcado.
    const bloqueado = await call(ambiental, { query: { recurso: 'categorias' }, cookie: ambMeideCrudo });
    assert.equal(bloqueado.status, 403, JSON.stringify(bloqueado.body));

    // SUPER_ADMIN pidiendo explícitamente esa empresa también queda bloqueado.
    const bloqueadoSuper = await call(ambiental, { query: { recurso: 'resumenPorSede', empresa: 'MEIDE' }, cookie: superCookie });
    assert.equal(bloqueadoSuper.status, 403, JSON.stringify(bloqueadoSuper.body));

    // Reactivar el módulo restaura el acceso, y el documento creado antes de desactivar sigue ahí.
    const reactivar = await call(admin, {
      method: 'PATCH', query: { resource: 'empresas', id: 'MEIDE' }, cookie: superCookie,
      body: { modulos_desactivados: [] },
    });
    assert.equal(reactivar.status, 200, JSON.stringify(reactivar.body));
    const restaurado = await call(ambiental, { query: { recurso: 'documentos', empresa: 'MEIDE' }, cookie: ambMeideCrudo });
    assert.equal(restaurado.status, 200, JSON.stringify(restaurado.body));
    assert.ok(restaurado.body.documentos.some(d => d.id === doc.body.documento.id));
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
