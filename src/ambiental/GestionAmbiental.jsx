// src/ambiental/GestionAmbiental.jsx
// Módulo GESTIÓN AMBIENTAL de la Plataforma Integral de Gestión: documentación (15
// categorías), residuos, gestores, manifiestos/certificados, auditorías/hallazgos/planes de
// acción y actividades periódicas. Toda la lectura/escritura pasa por
// ambientalService.js → api/ambiental.js, que aplica el permiso del módulo y el aislamiento
// por empresa. Se monta dentro de AmbientalApp (misma sesión/empresas/tema que Biomédica/RRHH).

import { useCallback, useEffect, useState } from 'react';
import {
  Leaf, FolderOpen, Trash2, Building2, Truck, ShieldCheck, ListChecks,
  AlertTriangle, FileWarning, FileX2, FileClock, Plus, Search,
  ExternalLink, Link2, History, Archive, Check, MapPin, Send, XCircle, RotateCcw,
  Calendar, ChevronLeft, ChevronRight,
} from 'lucide-react';
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import * as amb from './ambientalService';
import { companyOf, sedesDeModulo } from '../data/empresas.js';
import {
  COLOR_AMBIENTAL, ESTADO_DOCUMENTO, CLASIFICACION_HALLAZGO, ESTADO_HALLAZGO,
  ESTADO_PLAN, ESTADO_ACTIVIDAD, NIVEL_ALERTA, TIPO_ACTIVIDAD_LABEL, UNIDADES_RESIDUO,
  CLASIFICACIONES_HALLAZGO, ESTADOS_HALLAZGO, TIPOS_ACTIVIDAD, fmtFecha,
} from './formato';
import { Aviso, Boton, Card, EstadoPill, FormularioModal, Modal, Pill, Tabla } from './ui';

// Carga asíncrona con recarga por dependencias. Devuelve { datos, error, recargar }.
// `recargar()` fuerza un refetch (tras crear/editar algo) sin depender de que `deps` cambie.
function useDatos(cargar, deps) {
  const [estado, setEstado] = useState({ datos: null, error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let vivo = true;
    cargar()
      .then(d => { if (vivo) setEstado({ datos: d, error: '' }); })
      .catch(err => { if (vivo) setEstado({ datos: null, error: err.message || 'No se pudo cargar la información.' }); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...estado, recargar: () => setTick(v => v + 1) };
}

function ErrorCarga({ t, mensaje }) {
  return <div className={`py-16 text-center text-sm text-red-500 ${t.muted}`}>{mensaje}</div>;
}
function Cargando({ t, texto = 'Cargando…' }) {
  return <div className={`py-20 text-center text-sm ${t.muted}`}>{texto}</div>;
}

// KPI "flotante": se eleva con sombra y un resplandor del color propio al pasar el cursor —
// mismo dato de siempre, presentación con más peso visual.
function Kpi({ t, label, valor, sub, color, icono: Icono }) {
  return (
    <div className={`group rounded-2xl border p-4 relative overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${t.panel} ${t.border}`}>
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
        style={{ background: `radial-gradient(160px 90px at 100% 0%, ${color}22, transparent 70%)` }} aria-hidden="true" />
      <div className="absolute top-0 left-0 w-full h-[3px]" style={{ background: color }} />
      <div className="relative flex items-start justify-between gap-2">
        <div className={`text-3xs uppercase tracking-wide font-semibold ${t.muted}`}>{label}</div>
        <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `linear-gradient(135deg, ${color}29 0%, ${color}0d 100%)`, color }}><Icono size={17} /></span>
      </div>
      <div className="relative text-3xl font-bold font-mono mt-1.5" style={{ color }}>{valor}</div>
      {sub && <div className={`relative text-2xs mt-1 ${t.muted}`}>{sub}</div>}
    </div>
  );
}

// Anillo de progreso en SVG puro (sin recharts): a diferencia de un donut de recharts, SIEMPRE
// dibuja el aro completo — con 0 categorías completas se ve un aro vacío, nunca una caja en
// blanco. Lo usa el encabezado de Inicio para "salud documental".
function AnilloProgreso({ valor, total, color, size = 108, grosor = 11 }) {
  const pct = total > 0 ? Math.min(1, valor / total) : 0;
  const r = (size - grosor) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ffffff33" strokeWidth={grosor} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 700ms ease' }} />
    </svg>
  );
}

// Encabezado de Inicio: banda con gradiente del color activo — rompe la monotonía de tarjetas
// blancas sobre fondo gris y siempre se ve "llena" (el aro y los chips existen aunque todo esté
// en cero, a diferencia de un gráfico que se oculta sin datos).
function HeroSaludDocumental({ d, o, accentGradient }) {
  const completas = Math.max(0, d.categoriasTotal - d.categoriasIncompletas);
  const pct = d.categoriasTotal > 0 ? Math.round((completas / d.categoriasTotal) * 100) : 0;
  const enRiesgo = d.porVencer + d.vencidos;
  const chips = [
    { label: 'Documentos', valor: d.total, icono: FolderOpen },
    { label: 'En riesgo', valor: enRiesgo, icono: AlertTriangle },
    { label: 'Registros operativos', valor: o.registrosResiduos + o.manifiestosRegistrados + o.auditoriasRealizadas, icono: ShieldCheck },
    { label: 'Hallazgos abiertos', valor: o.hallazgosAbiertos, icono: ListChecks },
  ];
  return (
    <div className="rounded-2xl p-5 sm:p-6 relative overflow-hidden text-white" style={{ background: accentGradient }}>
      <div className="absolute inset-0 opacity-20" style={{ background: 'radial-gradient(500px 260px at 100% 0%, #ffffff, transparent 60%)' }} aria-hidden="true" />
      <div className="relative flex flex-wrap items-center gap-6">
        <div className="relative shrink-0" style={{ width: 108, height: 108 }}>
          <AnilloProgreso valor={completas} total={d.categoriasTotal} color="#ffffff" />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="text-2xl font-bold font-mono">{pct}%</div>
            <div className="text-[9px] uppercase tracking-wide opacity-80">completo</div>
          </div>
        </div>
        <div className="min-w-[140px]">
          <div className="text-2xs uppercase tracking-widest opacity-80 font-semibold">Salud documental</div>
          <div className="text-sm font-semibold mt-0.5">{completas} de {d.categoriasTotal} categorías con documentos</div>
          {d.categoriasIncompletas > 0 && (
            <div className="text-2xs mt-1 opacity-90">{d.categoriasIncompletas} categoría{d.categoriasIncompletas === 1 ? '' : 's'} sin documentar todavía</div>
          )}
        </div>
        <div className="flex flex-wrap gap-3 ml-auto">
          {chips.map((c, i) => {
            const Icono = c.icono;
            return (
              <div key={i} className="rounded-xl px-3.5 py-2.5 min-w-[108px]" style={{ background: '#ffffff1f' }}>
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide opacity-80"><Icono size={12} /> {c.label}</div>
                <div className="text-xl font-bold font-mono mt-0.5">{c.valor}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Mismo estilo de tooltip de recharts que el tablero de Biomédica (src/components/dashboard),
// adaptado a superficie clara.
const estiloTooltip = { background: '#0f172a', border: 'none', borderRadius: 8, fontSize: 12, color: '#f1f5f9' };

function Leyenda({ t, items }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 justify-center mt-1">
      {items.map((e, i) => (
        <span key={i} className="flex items-center gap-1 text-3xs">
          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: e.fill }} />
          <span className={t.muted}>{e.name}</span>
          <span className="font-mono font-semibold">{e.value}</span>
        </span>
      ))}
    </div>
  );
}

// Dona de estado documental: mismos 4 estados y colores que las tarjetas KPI de arriba, solo
// que aquí se ve la proporción de un vistazo. Sin documentos se dibuja igual, como un aro vacío
// (AnilloProgreso en vez de recharts) — la tarjeta nunca se reduce a un simple texto.
function DonutDocumentos({ t, d, accent }) {
  const data = [
    { name: 'Vigentes', value: d.vigentes, fill: '#16A34A' },
    { name: 'Por vencer', value: d.porVencer, fill: '#D97706' },
    { name: 'Vencidos', value: d.vencidos, fill: '#DC2626' },
    { name: 'Pendientes', value: d.pendientes, fill: '#64748B' },
  ];
  const conDatos = data.filter(e => e.value > 0);
  return (
    <div className={`rounded-2xl border p-5 ${t.panel} ${t.border}`}>
      <div className={`text-2xs uppercase tracking-wide font-semibold mb-1 ${t.muted}`}>Estado documental</div>
      <div className="relative flex items-center justify-center" style={{ height: 180 }}>
        {conDatos.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={conDatos} dataKey="value" nameKey="name" innerRadius={54} outerRadius={78} paddingAngle={3} stroke="none">
                {conDatos.map((e, i) => <Cell key={i} fill={e.fill} />)}
              </Pie>
              <Tooltip contentStyle={estiloTooltip} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <AnilloProgreso valor={0} total={1} color="#CBD5E1" size={156} grosor={20} />
        )}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <div className="text-2xl font-bold font-mono" style={{ color: accent }}>{d.total}</div>
          <div className={`text-3xs uppercase ${t.muted}`}>documentos</div>
        </div>
      </div>
      {conDatos.length > 0
        ? <Leyenda t={t} items={conDatos} />
        : <p className={`text-2xs text-center mt-1 ${t.muted}`}>Aún no hay documentos cargados.</p>}
    </div>
  );
}

// Barra horizontal de actividad operativa: compara registros de residuos, manifiestos,
// auditorías y hallazgos abiertos — mismos colores que sus tarjetas KPI. El eje y la cuadrícula
// se dibujan siempre, aunque todas las barras estén en cero, para que la tarjeta no se vea plana.
function BarraOperativa({ t, o }) {
  const data = [
    { name: 'Residuos', value: o.registrosResiduos, fill: '#0D9488' },
    { name: 'Manifiestos', value: o.manifiestosRegistrados, fill: '#2563EB' },
    { name: 'Auditorías', value: o.auditoriasRealizadas, fill: '#7C3AED' },
    { name: 'Hallazgos abiertos', value: o.hallazgosAbiertos, fill: '#DC2626' },
  ];
  const vacio = data.every(e => e.value === 0);
  return (
    <div className={`rounded-2xl border p-5 ${t.panel} ${t.border}`}>
      <div className={`text-2xs uppercase tracking-wide font-semibold mb-2 ${t.muted}`}>Actividad operativa</div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} layout="vertical" margin={{ left: 10, right: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" horizontal={false} />
          <XAxis type="number" domain={vacio ? [0, 1] : undefined} tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} width={110} />
          <Tooltip contentStyle={estiloTooltip} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={16} minPointSize={vacio ? 2 : 0}>
            {data.map((e, i) => <Cell key={i} fill={vacio ? '#CBD5E1' : e.fill} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {vacio && <p className={`text-2xs text-center -mt-2 ${t.muted}`}>Aún no hay registros operativos.</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* INICIO — tablero de Gestión Ambiental                              */
/* ---------------------------------------------------------------- */
function ComparacionSedes({ t, empresa, sede, accent }) {
  // Solo aplica con una empresa concreta y sin una sede ya elegida (si ya se filtró a una sede
  // no hay nada que comparar). Datos 100% reales — una sede sin problemas aparece con ceros,
  // nunca se omite ni se inventa una cifra.
  const { datos: porSede, error } = useDatos(
    () => (empresa !== 'TODAS' && !sede ? amb.obtenerResumenPorSede(empresa) : Promise.resolve([])),
    [empresa, sede],
  );
  if (empresa === 'TODAS' || sede) return null;
  if (error) return null;
  if (!porSede || porSede.length === 0) return null;
  const datosGrafico = porSede.map(s => ({
    name: s.sede || 'Toda la empresa (sin sede)',
    Vencidos: s.vencidos, 'Por vencer': s.porVencer, Pendientes: s.pendientes, Hallazgos: s.hallazgosAbiertos,
  }));
  const hayProblemas = datosGrafico.some(s => s.Vencidos || s['Por vencer'] || s.Pendientes || s.Hallazgos);
  return (
    <Card t={t} titulo="Comparación por sede" icono={MapPin} color={accent}>
      <ResponsiveContainer width="100%" height={Math.max(140, datosGrafico.length * 42)}>
        <BarChart data={datosGrafico} layout="vertical" margin={{ left: 10, right: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b833" horizontal={false} />
          <XAxis type="number" domain={hayProblemas ? undefined : [0, 1]} tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
          <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} width={130} />
          <Tooltip contentStyle={estiloTooltip} />
          {hayProblemas && <Legend wrapperStyle={{ fontSize: 11 }} />}
          <Bar dataKey="Vencidos" stackId="s" fill={hayProblemas ? '#DC2626' : '#CBD5E1'} minPointSize={hayProblemas ? 0 : 2} />
          <Bar dataKey="Por vencer" stackId="s" fill={hayProblemas ? '#D97706' : '#CBD5E1'} />
          <Bar dataKey="Pendientes" stackId="s" fill={hayProblemas ? '#64748B' : '#CBD5E1'} />
          <Bar dataKey="Hallazgos" stackId="s" fill={hayProblemas ? '#7C3AED' : '#CBD5E1'} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
      {!hayProblemas && <p className={`text-2xs text-center -mt-2 mb-2 ${t.muted}`}>Ninguna sede tiene vencidos, pendientes o hallazgos abiertos todavía.</p>}
      <Tabla t={t} filas={porSede} columnas={[
        { key: 'sede', label: 'Sede', render: s => <span className="font-semibold">{s.sede || 'Toda la empresa (sin sede)'}</span> },
        { key: 'documentos', label: 'Documentos' },
        { key: 'vencidos', label: 'Vencidos', render: s => <span style={{ color: s.vencidos ? '#DC2626' : undefined }}>{s.vencidos}</span> },
        { key: 'porVencer', label: 'Por vencer', render: s => <span style={{ color: s.porVencer ? '#D97706' : undefined }}>{s.porVencer}</span> },
        { key: 'pendientes', label: 'Pendientes', render: s => <span style={{ color: s.pendientes ? '#DC2626' : undefined }}>{s.pendientes}</span> },
        { key: 'hallazgosAbiertos', label: 'Hallazgos abiertos', render: s => <span style={{ color: s.hallazgosAbiertos ? '#DC2626' : undefined }}>{s.hallazgosAbiertos}</span> },
      ]} />
    </Card>
  );
}

function InicioAmbiental({ t, empresa, sede, accent, accentGradient }) {
  const { datos: resumen, error } = useDatos(() => amb.obtenerResumen(empresa, sede), [empresa, sede]);
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!resumen) return <Cargando t={t} texto="Cargando indicadores…" />;
  const d = resumen.indicadoresDocumentales;
  const o = resumen.indicadoresOperativos;
  return (
    <div className="space-y-5">
      <HeroSaludDocumental d={d} o={o} accentGradient={accentGradient} />
      {resumen.alertas.length > 0 && (
        <Card t={t} titulo="Alertas prioritarias" icono={AlertTriangle} color="#DC2626">
          <ul className={`divide-y ${t.border}`}>
            {resumen.alertas.map((a, i) => (
              <li key={i} className="flex items-center gap-3 py-2">
                <Pill color={NIVEL_ALERTA[a.nivel]?.color || '#DC2626'}>{NIVEL_ALERTA[a.nivel]?.label || a.nivel}</Pill>
                <span className="text-xs flex-1 min-w-0 truncate">{a.texto}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div>
        <div className={`text-2xs uppercase tracking-wide font-semibold mb-2 ${t.muted}`}>Documentos</div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Kpi t={t} label="Documentos totales" valor={d.total} color={accent} icono={FolderOpen} />
          <Kpi t={t} label="Vigentes" valor={d.vigentes} color="#16A34A" icono={Check} />
          <Kpi t={t} label="Por vencer" valor={d.porVencer} sub="≤ 30 días" color="#D97706" icono={FileClock} />
          <Kpi t={t} label="Vencidos" valor={d.vencidos} color="#DC2626" icono={FileX2} />
          <Kpi t={t} label="Categorías incompletas" valor={d.categoriasIncompletas} color="#DC2626" icono={FileWarning} />
        </div>
      </div>
      <div>
        <div className={`text-2xs uppercase tracking-wide font-semibold mb-2 ${t.muted}`}>Operación</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi t={t} label="Registros de residuos" valor={o.registrosResiduos} color="#0D9488" icono={Trash2} />
          <Kpi t={t} label="Manifiestos" valor={o.manifiestosRegistrados} sub={`${o.certificadosRegistrados} con certificado`} color="#2563EB" icono={Truck} />
          <Kpi t={t} label="Auditorías realizadas" valor={o.auditoriasRealizadas} color="#7C3AED" icono={ShieldCheck} />
          <Kpi t={t} label="Hallazgos abiertos" valor={o.hallazgosAbiertos} sub={`${o.planesPendientes} planes pendientes`} color="#DC2626" icono={ListChecks} />
        </div>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <DonutDocumentos t={t} d={d} accent={accent} />
        <BarraOperativa t={t} o={o} />
      </div>
      <ComparacionSedes t={t} empresa={empresa} sede={sede} accent={accent} />
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* DOCUMENTOS — biblioteca documental: tabla filtrable (empresa/sede ya */
/* vienen del contexto activo; aquí se suma categoría/estado/búsqueda). */
/* ---------------------------------------------------------------- */
function DetalleDocumento({ t, doc, accent, onClose, onGuardado, readOnly, notificar }) {
  const [formEnlace, setFormEnlace] = useState(false);
  const [formRechazo, setFormRechazo] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const eliminar = async () => {
    await amb.eliminarDocumento(doc.id);
    notificar('Documento eliminado.');
    onGuardado();
    onClose();
  };
  const transicion = async (datos, mensaje) => {
    await amb.actualizarDocumento(doc.id, datos);
    notificar(mensaje);
    onGuardado();
  };
  return (
    <Modal t={t} titulo={doc.nombre} subtitulo={`Versión ${doc.version} · ${doc.codigo || 'sin código'}`} onClose={onClose} ancho="max-w-2xl" pie={
      <Boton color={accent} onClick={onClose}>Cerrar</Boton>
    }>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <EstadoPill mapa={ESTADO_DOCUMENTO} valor={doc.estado} />
          {doc.responsable && <span className={`text-2xs ${t.muted}`}>Responsable: {doc.responsable}</span>}
          {doc.sede && <span className={`text-2xs ${t.muted}`}>Sede: {doc.sede}</span>}
        </div>
        {doc.descripcion && <p className="text-xs">{doc.descripcion}</p>}
        <div className="grid grid-cols-2 gap-3 text-2xs">
          <div><span className={t.muted}>Fecha de elaboración:</span> {fmtFecha(doc.fechaElaboracion)}</div>
          <div><span className={t.muted}>Fecha de aprobación:</span> {fmtFecha(doc.fechaAprobacion)}</div>
          <div><span className={t.muted}>Fecha de vencimiento:</span> {fmtFecha(doc.fechaVencimiento)}</div>
          <div><span className={t.muted}>Última actualización:</span> {fmtFecha(doc.updated_at?.slice(0, 10))}</div>
        </div>
        {doc.observaciones && <p className={`text-2xs italic ${t.muted}`}>{doc.observaciones}</p>}
        {doc.rechazado && doc.motivoRechazo && (
          <div className="rounded-xl border p-3 text-2xs" style={{ borderColor: '#DC262655', background: '#DC262610', color: '#DC2626' }}>
            <span className="font-semibold">Motivo del rechazo:</span> {doc.motivoRechazo}
          </div>
        )}

        {!doc.noAplica && (
          <div className={`rounded-xl border p-3 ${t.border}`}>
            <div className="text-2xs font-semibold mb-2">Enlace del documento</div>
            {doc.archivo ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs truncate">{doc.archivo.nombre}</span>
                <a href={doc.archivo.url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-2xs font-semibold shrink-0" style={{ color: accent }}>
                  <ExternalLink size={12} /> Abrir
                </a>
              </div>
            ) : (
              <p className={`text-xs ${t.muted}`}>Sin enlace cargado todavía.</p>
            )}
            {!readOnly && (
              <Boton pequeno color={accent} icono={Link2} className="mt-2" onClick={() => setFormEnlace(true)}>
                {doc.archivo ? 'Reemplazar enlace (nueva versión)' : 'Cargar enlace'}
              </Boton>
            )}
          </div>
        )}

        {doc.versiones?.length > 0 && (
          <div>
            <div className="text-2xs font-semibold mb-1 flex items-center gap-1.5"><History size={13} /> Versiones anteriores</div>
            <ul className="space-y-1">
              {[...doc.versiones].reverse().map((v, i) => (
                <li key={i} className="flex items-center justify-between text-2xs">
                  <span>Versión {v.numero} — {fmtFecha(v.fecha?.slice(0, 10))} ({v.usuario})</span>
                  {v.archivo?.url && <a href={v.archivo.url} target="_blank" rel="noopener noreferrer" style={{ color: accent }}><ExternalLink size={12} /></a>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {!readOnly && !doc.archivado && (
          <div className="flex flex-wrap gap-2 pt-1">
            {doc.rechazado ? (
              <Boton pequeno color={accent} icono={RotateCcw} onClick={() => transicion({ rechazado: false }, 'Documento reabierto para revisión.')}>
                Reabrir revisión
              </Boton>
            ) : doc.enRevision ? (
              <>
                <Boton pequeno color="#16A34A" icono={Check} onClick={() => transicion({ enRevision: false }, 'Documento aprobado.')}>Aprobar</Boton>
                <Boton pequeno color="#DC2626" icono={XCircle} onClick={() => setFormRechazo(true)}>Rechazar</Boton>
              </>
            ) : (
              <Boton pequeno color={accent} icono={Send} onClick={() => transicion({ enRevision: true }, 'Documento enviado a revisión.')}>
                Enviar a revisión
              </Boton>
            )}
            <Boton pequeno color="#64748B" icono={Archive} onClick={async () => { await amb.archivarDocumento(doc.id); notificar('Documento archivado.'); onGuardado(); onClose(); }}>
              Archivar
            </Boton>
          </div>
        )}
        {!readOnly && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Boton pequeno color="#DC2626" icono={Trash2} onClick={() => setConfirmarEliminar(true)}>
              Eliminar
            </Boton>
          </div>
        )}
      </div>
      {confirmarEliminar && (
        <Modal t={t} titulo="¿Eliminar documento?" onClose={() => setConfirmarEliminar(false)} ancho="max-w-sm" pie={
          <>
            <Boton onClick={() => setConfirmarEliminar(false)}>Cancelar</Boton>
            <Boton color="#DC2626" icono={Trash2} onClick={eliminar}>Eliminar</Boton>
          </>
        }>
          <p className="text-xs">
            {doc.nombre ? `"${doc.nombre}" se ` : 'Se '}eliminará por completo, incluidas sus versiones anteriores. Esta acción no se puede deshacer.
          </p>
        </Modal>
      )}
      {formEnlace && (
        <FormularioModal t={t} titulo="Cargar enlace del documento" color={accent} textoGuardar="Guardar"
          onClose={() => setFormEnlace(false)}
          campos={[{ name: 'url', label: 'Enlace del documento', type: 'url', required: true }]}
          onGuardar={async ({ url }) => { await amb.reemplazarArchivoDocumento(doc.id, { url }); notificar('Enlace guardado.'); onGuardado(); }}
        />
      )}
      {formRechazo && (
        <FormularioModal t={t} titulo="Rechazar documento" color="#DC2626" textoGuardar="Rechazar"
          onClose={() => setFormRechazo(false)}
          campos={[{ name: 'motivoRechazo', label: 'Motivo del rechazo', type: 'textarea', required: true, full: true }]}
          onGuardar={async ({ motivoRechazo }) => transicion({ rechazado: true, motivoRechazo }, 'Documento rechazado.')}
        />
      )}
    </Modal>
  );
}

function DocumentosAmbiental({ t, empresa, sede, accent, readOnly, notificar }) {
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const { datos: categorias, error: errorCategorias } = useDatos(() => amb.listarCategorias(empresa, sede), [empresa, sede]);
  const { datos: documentos, error, recargar } = useDatos(
    () => amb.listarDocumentos(empresa, filtroCategoria || undefined, sede, filtroEstado || undefined),
    [empresa, sede, filtroCategoria, filtroEstado],
  );
  const sedesEmpresa = empresa !== 'TODAS' ? (sedesDeModulo(companyOf(empresa), 'ambiental')) : [];
  const [formAbierto, setFormAbierto] = useState(false);
  const [verDoc, setVerDoc] = useState(null);

  if (error || errorCategorias) return <ErrorCarga t={t} mensaje={error || errorCategorias} />;
  if (!documentos || !categorias) return <Cargando t={t} />;

  const nombreCategoria = (id) => categorias.find(c => c.id === id)?.nombre || id;
  const visibles = busqueda.trim()
    ? documentos.filter(d => d.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()))
    : documentos;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Biblioteca documental</h2>
        {!readOnly && <Boton color={accent} icono={Plus} variante="primario" onClick={() => setFormAbierto(true)} disabled={!categorias.length}>Nuevo documento</Boton>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 border ${t.border} ${t.panel}`}>
          <Search size={13} className={t.muted} />
          <input type="text" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por nombre..."
            className={`bg-transparent text-xs w-44 outline-none ${t.text}`} />
        </div>
        <select value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)} className={`rounded-md px-2 py-1.5 text-xs border ${t.input}`}>
          <option value="">Toda categoría</option>
          {categorias.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)} className={`rounded-md px-2 py-1.5 text-xs border ${t.input}`}>
          <option value="">Todo estado</option>
          {Object.keys(ESTADO_DOCUMENTO).map(e => <option key={e} value={e}>{ESTADO_DOCUMENTO[e].label}</option>)}
        </select>
      </div>

      <Tabla t={t} vacio="Sin documentos con estos filtros." filas={visibles} onFila={d => setVerDoc(d)} columnas={[
        ...(empresa === 'TODAS' ? [{ key: 'empresa', label: 'Empresa', render: d => companyOf(d.empresa)?.nombre || d.empresa }] : []),
        { key: 'categoria', label: 'Categoría', render: d => nombreCategoria(d.categoria) },
        { key: 'nombre', label: 'Nombre', render: d => <span className="font-semibold">{d.nombre}</span> },
        { key: 'sede', label: 'Sede', render: d => d.sede || '—' },
        { key: 'responsable', label: 'Responsable' },
        { key: 'version', label: 'Versión', render: d => `v${d.version}` },
        { key: 'fechaVencimiento', label: 'Vencimiento', render: d => fmtFecha(d.fechaVencimiento) },
        { key: 'estado', label: 'Estado', render: d => <EstadoPill mapa={ESTADO_DOCUMENTO} valor={d.estado} /> },
      ]} />
      {verDoc && <DetalleDocumento t={t} doc={visibles.find(d => d.id === verDoc.id) || verDoc} accent={accent} readOnly={readOnly} notificar={notificar} onClose={() => setVerDoc(null)} onGuardado={recargar} />}
      {formAbierto && (
        <FormularioModal t={t} titulo="Nuevo documento" color={accent} textoGuardar="Crear"
          onClose={() => setFormAbierto(false)} inicial={{ sede: sede || '', categoria: filtroCategoria || '' }}
          campos={[
            { name: 'categoria', label: 'Categoría', type: 'select', required: true, options: categorias.map(c => ({ value: c.id, label: c.nombre })) },
            { name: 'nombre', label: 'Nombre del documento', required: true },
            { name: 'noAplica', label: 'Aplicabilidad', type: 'checkbox', placeholder: 'Esta categoría no aplica (sin documento que cargar)' },
            { name: 'url', label: 'Enlace del documento', type: 'url', visible: v => !v.noAplica },
            { name: 'codigo', label: 'Código documental' },
            ...(sedesEmpresa.length ? [{ name: 'sede', label: 'Sede', type: 'select', options: sedesEmpresa }] : []),
            { name: 'responsable', label: 'Responsable' },
            { name: 'fechaElaboracion', label: 'Fecha de elaboración', type: 'date', visible: v => !v.noAplica },
            { name: 'fechaAprobacion', label: 'Fecha de aprobación', type: 'date', visible: v => !v.noAplica },
            { name: 'fechaVencimiento', label: 'Fecha de vencimiento', type: 'date', visible: v => !v.noAplica },
            { name: 'descripcion', label: 'Descripción', type: 'textarea', full: true },
            { name: 'observaciones', label: 'Observaciones (p. ej. por qué no aplica)', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => { await amb.crearDocumento(empresa, datos); notificar('Documento creado.'); recargar(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* RESIDUOS                                                          */
/* ---------------------------------------------------------------- */
function ResiduosAmbiental({ t, empresa, sede, accent, readOnly, notificar }) {
  const { datos: residuos, error, recargar } = useDatos(() => amb.listarResiduos(empresa, sede), [empresa, sede]);
  const [formAbierto, setFormAbierto] = useState(false);
  const sedesEmpresa = empresa !== 'TODAS' ? (sedesDeModulo(companyOf(empresa), 'ambiental')) : [];
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!residuos) return <Cargando t={t} />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Gestión de residuos</h2>
        {!readOnly && <Boton color={accent} icono={Plus} variante="primario" onClick={() => setFormAbierto(true)}>Registrar residuo</Boton>}
      </div>
      <Tabla t={t} vacio="Sin registros de residuos todavía." filas={residuos} columnas={[
        { key: 'fecha', label: 'Fecha', render: r => fmtFecha(r.fecha) },
        { key: 'area', label: 'Área generadora' },
        { key: 'tipoResiduo', label: 'Tipo de residuo' },
        { key: 'cantidad', label: 'Cantidad', render: r => `${r.cantidad ?? '—'} ${r.unidad || ''}` },
        { key: 'esRH1', label: 'RH1', render: r => r.esRH1 ? <Pill color="#2563EB">RH1</Pill> : '—' },
        { key: 'responsable', label: 'Responsable' },
      ]} />
      {formAbierto && (
        <FormularioModal t={t} titulo="Registrar residuo" color={accent} textoGuardar="Registrar"
          onClose={() => setFormAbierto(false)} inicial={{ sede: sede || '' }}
          campos={[
            { name: 'fecha', label: 'Fecha', type: 'date', required: true },
            { name: 'area', label: 'Área generadora', required: true },
            { name: 'tipoResiduo', label: 'Tipo de residuo', required: true },
            { name: 'cantidad', label: 'Cantidad', type: 'number' },
            { name: 'unidad', label: 'Unidad', type: 'select', options: UNIDADES_RESIDUO, required: true },
            ...(sedesEmpresa.length ? [{ name: 'sede', label: 'Sede', type: 'select', options: sedesEmpresa }] : []),
            { name: 'responsable', label: 'Responsable' },
            { name: 'esRH1', label: 'Registro RH1', type: 'checkbox', placeholder: 'Este registro corresponde al formato RH1' },
            { name: 'observaciones', label: 'Observaciones', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => { await amb.crearResiduo(empresa, datos); notificar('Residuo registrado.'); recargar(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* GESTORES AMBIENTALES                                              */
/* ---------------------------------------------------------------- */
function GestoresAmbiental({ t, empresa, accent, readOnly, notificar }) {
  const { datos: gestores, error, recargar } = useDatos(() => amb.listarGestores(empresa), [empresa]);
  const [formAbierto, setFormAbierto] = useState(false);
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!gestores) return <Cargando t={t} />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Gestores ambientales</h2>
        {!readOnly && <Boton color={accent} icono={Plus} variante="primario" onClick={() => setFormAbierto(true)}>Nuevo gestor</Boton>}
      </div>
      <Tabla t={t} vacio="Sin gestores registrados todavía." filas={gestores} columnas={[
        { key: 'razonSocial', label: 'Razón social', render: g => <span className="font-semibold">{g.razonSocial}</span> },
        { key: 'nit', label: 'NIT' },
        { key: 'contacto', label: 'Contacto' },
        { key: 'telefono', label: 'Teléfono' },
        { key: 'estado', label: 'Estado', render: g => <Pill color={g.estado === 'activo' ? '#16A34A' : '#64748B'}>{g.estado === 'activo' ? 'Activo' : 'Inactivo'}</Pill> },
      ]} />
      {formAbierto && (
        <FormularioModal t={t} titulo="Nuevo gestor ambiental" color={accent} textoGuardar="Crear"
          onClose={() => setFormAbierto(false)}
          campos={[
            { name: 'razonSocial', label: 'Razón social', required: true },
            { name: 'nit', label: 'NIT', required: true },
            { name: 'representante', label: 'Representante legal' },
            { name: 'contacto', label: 'Persona de contacto' },
            { name: 'correo', label: 'Correo', type: 'email' },
            { name: 'telefono', label: 'Teléfono' },
            { name: 'direccion', label: 'Dirección', full: true },
            { name: 'servicios', label: 'Servicios prestados', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => { await amb.crearGestor(empresa, datos); notificar('Gestor creado.'); recargar(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* MANIFIESTOS                                                       */
/* ---------------------------------------------------------------- */
// El certificado de disposición final vive como un sub-dato DEL manifiesto (no hay una
// colección propia de "certificados" en el backend: amb.vincularCertificado lo cuelga del
// manifiesto por su id) — pero a pedido del usuario se separan en dos pantallas distintas del
// menú: aquí solo manifiestos (crear, listar), y en CertificadosAmbiental solo certificados
// (vincular/consultar), ambas leyendo la misma lista de manifiestos.
function ManifiestosAmbiental({ t, empresa, sede, accent, readOnly, notificar }) {
  const { datos: manifiestos, error, recargar } = useDatos(() => amb.listarManifiestos(empresa, sede), [empresa, sede]);
  const { datos: gestores } = useDatos(() => amb.listarGestores(empresa), [empresa]);
  const [formAbierto, setFormAbierto] = useState(false);
  const sedesEmpresa = empresa !== 'TODAS' ? (sedesDeModulo(companyOf(empresa), 'ambiental')) : [];
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!manifiestos) return <Cargando t={t} />;
  const nombreGestor = (id) => gestores?.find(g => g.id === id)?.razonSocial || id;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Manifiestos de disposición final</h2>
        {!readOnly && <Boton color={accent} icono={Plus} variante="primario" onClick={() => setFormAbierto(true)} disabled={!gestores?.length}>Nuevo manifiesto</Boton>}
      </div>
      {!gestores?.length && <p className={`text-xs ${t.muted}`}>Registra primero un gestor ambiental para poder crear manifiestos.</p>}
      <Tabla t={t} vacio="Sin manifiestos registrados todavía." filas={manifiestos} columnas={[
        { key: 'numeroManifiesto', label: 'N° manifiesto', render: m => <span className="font-semibold">{m.numeroManifiesto}</span> },
        { key: 'gestorId', label: 'Gestor', render: m => nombreGestor(m.gestorId) },
        { key: 'fechaRecoleccion', label: 'Recolección', render: m => fmtFecha(m.fechaRecoleccion) },
        { key: 'tipoResiduo', label: 'Residuo', render: m => `${m.tipoResiduo} (${m.cantidad ?? '—'} ${m.unidad})` },
        { key: 'certificado', label: 'Certificado', render: m => m.certificado
          ? <Pill color="#16A34A">N° {m.certificado.numero}</Pill>
          : <Pill color="#D97706">Pendiente</Pill> },
      ]} />
      {formAbierto && (
        <FormularioModal t={t} titulo="Nuevo manifiesto" color={accent} textoGuardar="Crear"
          onClose={() => setFormAbierto(false)} inicial={{ sede: sede || '' }}
          campos={[
            { name: 'numeroManifiesto', label: 'Número de manifiesto', required: true },
            { name: 'gestorId', label: 'Gestor ambiental', type: 'select', required: true, options: (gestores || []).map(g => ({ value: g.id, label: g.razonSocial })) },
            { name: 'fechaRecoleccion', label: 'Fecha de recolección', type: 'date', required: true },
            { name: 'tipoResiduo', label: 'Tipo de residuo', required: true },
            { name: 'cantidad', label: 'Cantidad', type: 'number' },
            { name: 'unidad', label: 'Unidad', type: 'select', options: UNIDADES_RESIDUO, required: true },
            ...(sedesEmpresa.length ? [{ name: 'sede', label: 'Sede', type: 'select', options: sedesEmpresa }] : []),
            { name: 'observaciones', label: 'Observaciones', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => { await amb.crearManifiesto(empresa, datos); notificar('Manifiesto creado.'); recargar(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* CERTIFICADOS                                                      */
/* ---------------------------------------------------------------- */
function CertificadosAmbiental({ t, empresa, sede, accent, readOnly, notificar }) {
  const { datos: manifiestos, error, recargar } = useDatos(() => amb.listarManifiestos(empresa, sede), [empresa, sede]);
  const { datos: gestores } = useDatos(() => amb.listarGestores(empresa), [empresa]);
  const [certificarId, setCertificarId] = useState(null);
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!manifiestos) return <Cargando t={t} />;
  const nombreGestor = (id) => gestores?.find(g => g.id === id)?.razonSocial || id;
  const pendientes = manifiestos.filter(m => !m.certificado).length;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Certificados de disposición final</h2>
        {!readOnly && pendientes > 0 && <span className={`text-2xs ${t.muted}`}>{pendientes} manifiesto{pendientes === 1 ? '' : 's'} sin certificado</span>}
      </div>
      <Tabla t={t} vacio="No hay manifiestos registrados todavía." filas={manifiestos} columnas={[
        { key: 'numeroManifiesto', label: 'N° manifiesto', render: m => <span className="font-semibold">{m.numeroManifiesto}</span> },
        { key: 'gestorId', label: 'Gestor', render: m => nombreGestor(m.gestorId) },
        { key: 'certificadoNumero', label: 'N° certificado', render: m => m.certificado ? m.certificado.numero : '—' },
        { key: 'fechaDisposicion', label: 'Fecha de disposición', render: m => m.certificado ? fmtFecha(m.certificado.fechaDisposicion) : '—' },
        { key: 'archivo', label: 'Archivo', render: m => m.certificado?.archivo
          ? <a href={m.certificado.archivo} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-2xs font-semibold underline" style={{ color: accent }} onClick={(e) => e.stopPropagation()}><ExternalLink size={12} /> Ver</a>
          : '—' },
        { key: 'estado', label: 'Estado', render: m => m.certificado
          ? <Pill color="#16A34A">Vinculado</Pill>
          : (!readOnly
              ? <button onClick={(e) => { e.stopPropagation(); setCertificarId(m.id); }} className="text-2xs font-semibold underline" style={{ color: accent }}>Vincular certificado</button>
              : <Pill color="#D97706">Pendiente</Pill>) },
      ]} />
      {certificarId && (
        <FormularioModal t={t} titulo="Vincular certificado de disposición final" color={accent} textoGuardar="Vincular"
          onClose={() => setCertificarId(null)}
          campos={[
            { name: 'numero', label: 'Número de certificado', required: true },
            { name: 'fechaDisposicion', label: 'Fecha de disposición', type: 'date', required: true },
            { name: 'archivo', label: 'Enlace del certificado', type: 'url' },
          ]}
          onGuardar={async (datos) => { await amb.vincularCertificado(certificarId, datos); notificar('Certificado vinculado.'); recargar(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* AUDITORÍAS, HALLAZGOS Y PLANES DE ACCIÓN                          */
/* ---------------------------------------------------------------- */
function DetalleAuditoria({ t, auditoria, accent, readOnly, notificar, onClose, onGuardado }) {
  const [formHallazgo, setFormHallazgo] = useState(false);
  const [editarHallazgo, setEditarHallazgo] = useState(null);
  return (
    <Modal t={t} titulo={`Auditoría — ${fmtFecha(auditoria.fecha)}`} subtitulo={auditoria.alcance} onClose={onClose} ancho="max-w-3xl" pie={<Boton color={accent} onClick={onClose}>Cerrar</Boton>}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-xs"><span className={t.muted}>Auditores:</span> {auditoria.auditores.join(', ') || '—'}</div>
          {!readOnly && <Boton pequeno color={accent} icono={Plus} onClick={() => setFormHallazgo(true)}>Agregar hallazgo</Boton>}
        </div>
        <Tabla t={t} vacio="Sin hallazgos registrados." filas={auditoria.hallazgos} onFila={!readOnly ? (h => setEditarHallazgo(h)) : undefined} columnas={[
          { key: 'descripcion', label: 'Hallazgo', render: h => <span className="font-semibold">{h.descripcion}</span> },
          { key: 'clasificacion', label: 'Clasificación', render: h => <EstadoPill mapa={CLASIFICACION_HALLAZGO} valor={h.clasificacion} /> },
          { key: 'responsable', label: 'Responsable' },
          { key: 'estado', label: 'Estado', render: h => <EstadoPill mapa={ESTADO_HALLAZGO} valor={h.estado} /> },
          { key: 'plan', label: 'Plan de acción', render: h => h.planAccion ? <EstadoPill mapa={ESTADO_PLAN} valor={h.planAccion.estado} /> : '—' },
        ]} />
      </div>
      {formHallazgo && (
        <FormularioModal t={t} titulo="Agregar hallazgo" color={accent} textoGuardar="Agregar"
          onClose={() => setFormHallazgo(false)}
          campos={[
            { name: 'descripcion', label: 'Descripción del hallazgo', type: 'textarea', required: true, full: true },
            { name: 'clasificacion', label: 'Clasificación', type: 'select', required: true, options: CLASIFICACIONES_HALLAZGO.map(c => ({ value: c, label: CLASIFICACION_HALLAZGO[c].label })) },
            { name: 'responsable', label: 'Responsable', required: true },
            { name: 'fechaCompromiso', label: 'Fecha de compromiso', type: 'date' },
            { name: 'evidencia', label: 'Enlace de evidencia (opcional)', type: 'url' },
          ]}
          onGuardar={async (datos) => { await amb.agregarHallazgo(auditoria.id, datos); notificar('Hallazgo agregado.'); onGuardado(); }}
        />
      )}
      {editarHallazgo && (
        <FormularioModal t={t} titulo="Actualizar hallazgo" color={accent} textoGuardar="Guardar"
          onClose={() => setEditarHallazgo(null)}
          inicial={{
            estado: editarHallazgo.estado,
            planDescripcion: editarHallazgo.planAccion?.descripcion || '',
            planResponsable: editarHallazgo.planAccion?.responsable || '',
            planFecha: editarHallazgo.planAccion?.fecha || '',
            planEstado: editarHallazgo.planAccion?.estado || 'pendiente',
          }}
          campos={[
            { name: 'estado', label: 'Estado del hallazgo', type: 'select', required: true, options: ESTADOS_HALLAZGO.map(e => ({ value: e, label: ESTADO_HALLAZGO[e].label })) },
            { name: 'planDescripcion', label: 'Plan de acción — descripción', type: 'textarea', full: true },
            { name: 'planResponsable', label: 'Plan de acción — responsable' },
            { name: 'planFecha', label: 'Plan de acción — fecha', type: 'date' },
            { name: 'planEstado', label: 'Plan de acción — estado', type: 'select', options: Object.keys(ESTADO_PLAN).map(e => ({ value: e, label: ESTADO_PLAN[e].label })) },
          ]}
          onGuardar={async (v) => {
            const planAccion = v.planDescripcion ? { descripcion: v.planDescripcion, responsable: v.planResponsable, fecha: v.planFecha, estado: v.planEstado } : null;
            await amb.actualizarHallazgo(auditoria.id, editarHallazgo.id, { estado: v.estado, planAccion });
            notificar('Hallazgo actualizado.'); onGuardado();
          }}
        />
      )}
    </Modal>
  );
}

function AuditoriasAmbiental({ t, empresa, sede, accent, readOnly, notificar }) {
  const { datos: auditorias, error, recargar } = useDatos(() => amb.listarAuditorias(empresa, sede), [empresa, sede]);
  const [formAbierto, setFormAbierto] = useState(false);
  const [verId, setVerId] = useState(null);
  const sedesEmpresa = empresa !== 'TODAS' ? (sedesDeModulo(companyOf(empresa), 'ambiental')) : [];
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!auditorias) return <Cargando t={t} />;
  const abierta = auditorias.find(a => a.id === verId);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Auditorías ambientales</h2>
        {!readOnly && <Boton color={accent} icono={Plus} variante="primario" onClick={() => setFormAbierto(true)}>Nueva auditoría</Boton>}
      </div>
      <Tabla t={t} vacio="Sin auditorías registradas todavía." filas={auditorias} onFila={a => setVerId(a.id)} columnas={[
        { key: 'fecha', label: 'Fecha', render: a => fmtFecha(a.fecha) },
        { key: 'alcance', label: 'Alcance' },
        { key: 'auditores', label: 'Auditores', render: a => a.auditores.join(', ') || '—' },
        { key: 'hallazgos', label: 'Hallazgos', render: a => `${a.hallazgos.length} (${a.hallazgos.filter(h => h.estado !== 'cerrado').length} abiertos)` },
      ]} />
      {formAbierto && (
        <FormularioModal t={t} titulo="Nueva auditoría" color={accent} textoGuardar="Crear"
          onClose={() => setFormAbierto(false)} inicial={{ sede: sede || '' }}
          campos={[
            { name: 'fecha', label: 'Fecha', type: 'date', required: true },
            { name: 'alcance', label: 'Alcance', required: true, full: true },
            ...(sedesEmpresa.length ? [{ name: 'sede', label: 'Sede', type: 'select', options: sedesEmpresa }] : []),
            { name: 'criterios', label: 'Criterios de evaluación', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => {
            const auditores = (datos.auditores || '').split(',').map(a => a.trim()).filter(Boolean);
            await amb.crearAuditoria(empresa, { ...datos, auditores }); notificar('Auditoría creada.'); recargar();
          }}
        />
      )}
      {abierta && <DetalleAuditoria t={t} auditoria={abierta} accent={accent} readOnly={readOnly} notificar={notificar} onClose={() => setVerId(null)} onGuardado={recargar} />}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* PLANES DE MEJORAMIENTO — vista derivada de los hallazgos con plan  */
/* ---------------------------------------------------------------- */
function PlanesAmbiental({ t, empresa, sede }) {
  const { datos: auditorias, error } = useDatos(() => amb.listarAuditorias(empresa, sede), [empresa, sede]);
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!auditorias) return <Cargando t={t} />;
  const planes = auditorias.flatMap(a => a.hallazgos.filter(h => h.planAccion).map(h => ({ ...h.planAccion, hallazgo: h.descripcion, auditoriaFecha: a.fecha, id: h.id })));
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">Planes de mejoramiento</h2>
      <p className={`text-xs ${t.muted}`}>Planes de acción asociados a hallazgos de auditoría. Se gestionan desde el detalle de cada auditoría.</p>
      <Tabla t={t} vacio="Sin planes de mejoramiento registrados." filas={planes} columnas={[
        { key: 'hallazgo', label: 'Hallazgo', render: p => <span className="font-semibold">{p.hallazgo}</span> },
        { key: 'descripcion', label: 'Acción' },
        { key: 'responsable', label: 'Responsable' },
        { key: 'fecha', label: 'Fecha compromiso', render: p => fmtFecha(p.fecha) },
        { key: 'estado', label: 'Estado', render: p => <EstadoPill mapa={ESTADO_PLAN} valor={p.estado} /> },
      ]} />
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* CALENDARIO DE PENDIENTES — combina actividades programadas         */
/* (fechaPrevista) y vencimientos de documentos (fechaVencimiento) en  */
/* un solo calendario mensual, marcando el día con el nombre que      */
/* corresponde (tipo de actividad o documento).                       */
/* ---------------------------------------------------------------- */
const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// Agrupa por fecha (YYYY-MM-DD) los pendientes a marcar en el calendario: actividades
// todavía programadas y documentos con fecha de vencimiento (se excluyen archivados y los
// que no aplican, que no representan un pendiente real).
function eventosPorFecha(actividades, documentos) {
  const mapa = {};
  const agregar = (fecha, evento) => {
    const clave = String(fecha || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clave)) return;
    (mapa[clave] = mapa[clave] || []).push(evento);
  };
  (actividades || []).filter(a => a.estado === 'programada' && a.fechaPrevista).forEach(a => {
    agregar(a.fechaPrevista, { tipo: 'actividad', titulo: TIPO_ACTIVIDAD_LABEL[a.tipo] || a.tipo, color: ESTADO_ACTIVIDAD.programada.color });
  });
  (documentos || []).filter(d => d.fechaVencimiento && !d.archivado && d.estado !== 'no_aplica').forEach(d => {
    agregar(d.fechaVencimiento, { tipo: 'documento', titulo: d.nombre, color: (ESTADO_DOCUMENTO[d.estado] || ESTADO_DOCUMENTO.vigente).color });
  });
  return mapa;
}

function CalendarioPendientes({ t, empresa, sede, accent }) {
  const [mesActual, setMesActual] = useState(() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), 1); });
  const [diaSeleccionado, setDiaSeleccionado] = useState(null);
  const { datos: actividades, error: errorAct } = useDatos(() => amb.listarActividades(empresa, undefined, sede), [empresa, sede]);
  const { datos: documentos, error: errorDoc } = useDatos(() => amb.listarDocumentos(empresa, undefined, sede), [empresa, sede]);

  if (errorAct || errorDoc) return <ErrorCarga t={t} mensaje={errorAct || errorDoc} />;
  if (!actividades || !documentos) return <Cargando t={t} texto="Cargando calendario…" />;

  const eventos = eventosPorFecha(actividades, documentos);
  const anio = mesActual.getFullYear();
  const mes = mesActual.getMonth();
  const primerDiaSemana = (new Date(anio, mes, 1).getDay() + 6) % 7; // 0 = lunes
  const diasEnMes = new Date(anio, mes + 1, 0).getDate();
  const celdas = [...Array(primerDiaSemana).fill(null), ...Array.from({ length: diasEnMes }, (_, i) => i + 1)];
  const hoy = new Date().toISOString().slice(0, 10);
  const claveFecha = (d) => `${anio}-${String(mes + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const eventosDelDia = diaSeleccionado ? (eventos[diaSeleccionado] || []) : [];

  return (
    <Card t={t} titulo="Calendario de pendientes" icono={Calendar} color={accent}>
      <div className="flex items-center justify-between mb-3">
        <button type="button" onClick={() => setMesActual(new Date(anio, mes - 1, 1))} aria-label="Mes anterior"
          className={`w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-500/10 ${t.muted}`}>
          <ChevronLeft size={16} />
        </button>
        <span className="text-sm font-bold">{MESES[mes]} {anio}</span>
        <button type="button" onClick={() => setMesActual(new Date(anio, mes + 1, 1))} aria-label="Mes siguiente"
          className={`w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-500/10 ${t.muted}`}>
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {DIAS_SEMANA.map(d => <div key={d} className={`text-3xs uppercase font-semibold py-1 ${t.muted}`}>{d}</div>)}
        {celdas.map((d, i) => {
          if (!d) return <div key={`vacio-${i}`} />;
          const clave = claveFecha(d);
          const items = eventos[clave] || [];
          const esHoy = clave === hoy;
          const seleccionado = clave === diaSeleccionado;
          return (
            <button type="button" key={clave} onClick={() => setDiaSeleccionado(seleccionado ? null : clave)}
              title={items.map(e => e.titulo).join(', ') || undefined}
              className={`relative aspect-square rounded-lg flex flex-col items-center justify-center gap-0.5 text-2xs border transition ${seleccionado ? '' : t.border} ${esHoy ? 'font-bold' : ''}`}
              style={seleccionado ? { borderColor: accent, background: accent + '1A' } : esHoy ? { borderColor: accent + '80' } : {}}>
              <span>{d}</span>
              {items.length > 0 && (
                <span className="flex gap-0.5">
                  {items.slice(0, 3).map((e, idx) => <span key={idx} className="w-1.5 h-1.5 rounded-full" style={{ background: e.color }} />)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {diaSeleccionado ? (
        <div className={`mt-3 pt-3 border-t ${t.border}`}>
          <div className="text-2xs font-semibold mb-1.5">{fmtFecha(diaSeleccionado)}</div>
          {eventosDelDia.length === 0 ? (
            <p className={`text-xs ${t.muted}`}>Sin pendientes para este día.</p>
          ) : (
            <ul className="space-y-1.5">
              {eventosDelDia.map((e, i) => (
                <li key={i} className="flex items-center gap-2 text-xs">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ background: e.color }} />
                  <span className={`text-3xs uppercase font-semibold shrink-0 ${t.muted}`}>{e.tipo === 'documento' ? 'Documento' : 'Actividad'}</span>
                  <span className="truncate">{e.titulo}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className={`text-3xs mt-3 ${t.muted}`}>Haz clic en un día para ver el detalle. Cada punto es una actividad programada o el vencimiento de un documento; pasa el cursor sobre el día para ver el nombre.</p>
      )}
    </Card>
  );
}

/* ---------------------------------------------------------------- */
/* ACTIVIDADES PERIÓDICAS                                            */
/* ---------------------------------------------------------------- */
function ActividadesAmbiental({ t, empresa, sede, accent, readOnly, notificar }) {
  const { datos: actividades, error, recargar } = useDatos(() => amb.listarActividades(empresa, undefined, sede), [empresa, sede]);
  const [formAbierto, setFormAbierto] = useState(false);
  const [ejecutarId, setEjecutarId] = useState(null);
  const sedesEmpresa = empresa !== 'TODAS' ? (sedesDeModulo(companyOf(empresa), 'ambiental')) : [];
  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!actividades) return <Cargando t={t} />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Actividades ambientales periódicas</h2>
        {!readOnly && <Boton color={accent} icono={Plus} variante="primario" onClick={() => setFormAbierto(true)}>Programar actividad</Boton>}
      </div>
      <CalendarioPendientes t={t} empresa={empresa} sede={sede} accent={accent} />
      <Tabla t={t} vacio="Sin actividades programadas todavía." filas={actividades} columnas={[
        { key: 'tipo', label: 'Tipo', render: a => TIPO_ACTIVIDAD_LABEL[a.tipo] || a.tipo },
        { key: 'frecuencia', label: 'Frecuencia' },
        { key: 'responsable', label: 'Responsable' },
        { key: 'fechaPrevista', label: 'Fecha prevista', render: a => fmtFecha(a.fechaPrevista) },
        { key: 'estado', label: 'Estado', render: a => <EstadoPill mapa={ESTADO_ACTIVIDAD} valor={a.estado} /> },
        { key: 'accion', label: '', render: a => !readOnly && a.estado === 'programada' && (
          <button onClick={(e) => { e.stopPropagation(); setEjecutarId(a.id); }} className="text-2xs font-semibold underline" style={{ color: accent }}>Registrar ejecución</button>
        ) },
      ]} />
      {formAbierto && (
        <FormularioModal t={t} titulo="Programar actividad" color={accent} textoGuardar="Programar"
          onClose={() => setFormAbierto(false)} inicial={{ sede: sede || '' }}
          campos={[
            { name: 'tipo', label: 'Tipo de actividad', type: 'select', required: true, options: TIPOS_ACTIVIDAD.map(t2 => ({ value: t2, label: TIPO_ACTIVIDAD_LABEL[t2] })) },
            { name: 'frecuencia', label: 'Frecuencia', placeholder: 'Ej. Mensual, trimestral...' },
            ...(sedesEmpresa.length ? [{ name: 'sede', label: 'Sede', type: 'select', options: sedesEmpresa }] : []),
            { name: 'responsable', label: 'Responsable' },
            { name: 'fechaPrevista', label: 'Fecha prevista', type: 'date', required: true },
            { name: 'observaciones', label: 'Observaciones', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => { await amb.crearActividad(empresa, datos); notificar('Actividad programada.'); recargar(); }}
        />
      )}
      {ejecutarId && (
        <FormularioModal t={t} titulo="Registrar ejecución" color={accent} textoGuardar="Registrar"
          onClose={() => setEjecutarId(null)}
          campos={[
            { name: 'fechaEjecucion', label: 'Fecha de ejecución', type: 'date', required: true },
            { name: 'evidencia', label: 'Enlace de evidencia (opcional)', type: 'url' },
            { name: 'observaciones', label: 'Observaciones', type: 'textarea', full: true },
          ]}
          onGuardar={async (datos) => { await amb.registrarEjecucionActividad(ejecutarId, datos); notificar('Ejecución registrada.'); recargar(); }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* ADMINISTRACIÓN — categorías documentales (catálogo global, SUPER_ADMIN)  */
/* ---------------------------------------------------------------- */
function CategoriasAdmin({ t, accent, notificar }) {
  const { datos: categorias, error, recargar } = useDatos(() => amb.listarCategoriasAdmin(), []);
  const [formAbierto, setFormAbierto] = useState(false);
  const [editar, setEditar] = useState(null);

  if (error) return <ErrorCarga t={t} mensaje={error} />;
  if (!categorias) return <Cargando t={t} />;

  const abrir = (c) => { setEditar(c || null); setFormAbierto(true); };
  const guardar = async (datos) => {
    const payload = {
      ...datos,
      exigeVencimiento: !!datos.exigeVencimiento,
      camposObligatorios: (datos.camposObligatorios || '').split(',').map(c => c.trim()).filter(Boolean),
    };
    if (editar) await amb.actualizarCategoria(editar.id, payload);
    else await amb.crearCategoria(payload);
    notificar(editar ? 'Categoría actualizada.' : 'Categoría creada.');
    recargar();
  };
  const cambiarEstado = async (c, e) => {
    e.stopPropagation();
    await amb.cambiarEstadoCategoria(c.id, !c.activa);
    notificar(c.activa ? 'Categoría desactivada.' : 'Categoría activada.');
    recargar();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Categorías documentales</h2>
          <p className={`text-xs ${t.muted}`}>Catálogo global (aplica a todas las empresas y sedes). Nunca se borran: se desactivan, y los documentos ya cargados con una categoría desactivada siguen intactos.</p>
        </div>
        <Boton color={accent} icono={Plus} variante="primario" onClick={() => abrir(null)}>Nueva categoría</Boton>
      </div>
      <Tabla t={t} vacio="Sin categorías." filas={categorias} onFila={abrir} columnas={[
        { key: 'codigo', label: 'Código' },
        { key: 'nombre', label: 'Nombre', render: c => <span className="font-semibold">{c.nombre}</span> },
        { key: 'alcance', label: 'Alcance', render: c => c.alcance === 'empresa' ? 'Toda la empresa' : 'Por sede' },
        { key: 'exigeVencimiento', label: 'Exige vencimiento', render: c => c.exigeVencimiento ? 'Sí' : 'No' },
        { key: 'activa', label: 'Estado', render: c => <Pill color={c.activa ? '#16A34A' : '#64748B'}>{c.activa ? 'Activa' : 'Inactiva'}</Pill> },
        { key: 'accion', label: '', render: c => (
          <button onClick={e => cambiarEstado(c, e)} className="text-2xs font-semibold underline" style={{ color: accent }}>
            {c.activa ? 'Desactivar' : 'Activar'}
          </button>
        ) },
      ]} />
      {formAbierto && (
        <FormularioModal t={t} titulo={editar ? 'Editar categoría' : 'Nueva categoría'} color={accent} textoGuardar={editar ? 'Guardar' : 'Crear'}
          onClose={() => setFormAbierto(false)}
          inicial={editar ? { ...editar, camposObligatorios: (editar.camposObligatorios || []).join(', ') } : { alcance: 'sede' }}
          campos={[
            { name: 'nombre', label: 'Nombre', required: true },
            { name: 'codigo', label: 'Código' },
            ...(!editar ? [{ name: 'id', label: 'Identificador (opcional — se genera solo si lo dejas vacío)', placeholder: 'ej. residuos_quimicos' }] : []),
            { name: 'alcance', label: 'Alcance', type: 'select', options: [{ value: 'sede', label: 'Por sede' }, { value: 'empresa', label: 'Toda la empresa' }] },
            { name: 'periodicidad', label: 'Periodicidad', placeholder: 'Ej. anual, semestral...' },
            { name: 'responsable', label: 'Responsable por defecto' },
            { name: 'exigeVencimiento', label: 'Vencimiento', type: 'checkbox', placeholder: 'Esta categoría exige fecha de vencimiento' },
            { name: 'camposObligatorios', label: 'Campos obligatorios (separados por coma)', full: true },
            { name: 'documentosEsperados', label: 'Documentos esperados', type: 'textarea', full: true },
            { name: 'descripcion', label: 'Descripción', type: 'textarea', full: true },
            { name: 'reglasCumplimiento', label: 'Reglas de cumplimiento', type: 'textarea', full: true },
          ]}
          onGuardar={guardar}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* CONTENEDOR                                                        */
/* ---------------------------------------------------------------- */
// `accent`/`accentGradient`: color institucional de la empresa activa (calculado en
// AmbientalApp, misma fuente que `empresas`) — al elegir "Todas las empresas" caen al verde
// propio del módulo (COLOR_AMBIENTAL), igual que antes de que existiera este cambio.
export default function GestionAmbiental({ t, readOnly, empresaLabel, empresa = 'TODAS', empresas = [], onCambiarEmpresa, permitirTodas = true, cambiandoEmpresa = false, sede = null, onCambiarSede, seccion = 'inicio', accent = COLOR_AMBIENTAL, accentGradient }) {
  const [aviso, setAviso] = useState('');
  const notificar = useCallback((msg) => setAviso(msg), []);
  const gradiente = accentGradient || `linear-gradient(135deg, ${COLOR_AMBIENTAL} 0%, #22C55E 100%)`;
  // Segundo nivel del contexto Empresa → Sede: solo tiene sentido con UNA empresa concreta
  // elegida (con "Todas las empresas" no hay un catálogo de sedes único al que aplicarlo).
  const sedesDisponibles = empresa !== 'TODAS' ? (sedesDeModulo(companyOf(empresa), 'ambiental')) : [];

  return (
    <div className="pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-white shadow-md" style={{ background: gradiente }}>
            <Leaf size={22} />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Gestión Ambiental</h1>
            <p className={`text-xs sm:text-sm mt-1 ${t.muted}`}>Documentación, residuos, gestores, auditorías y seguimiento ambiental de la empresa.</p>
          </div>
        </div>
      </div>

      {seccion !== 'categorias' && (
      <div className="mb-5 space-y-2">
        <div>
          <div className={`text-3xs uppercase tracking-wide font-semibold mb-1.5 ${t.muted}`}>Empresa</div>
          <div className="flex gap-2 flex-wrap" role="group" aria-label="Empresa">
            {onCambiarEmpresa ? (
              <>
                {permitirTodas && (
                  <button type="button" onClick={() => { onCambiarEmpresa('TODAS'); onCambiarSede?.(null); }} aria-pressed={empresa === 'TODAS'}
                    className={`px-3 min-h-10 flex items-center rounded-full text-2xs font-mono border transition ${empresa === 'TODAS' ? 'font-semibold' : t.border}`}
                    style={empresa === 'TODAS' ? { background: COLOR_AMBIENTAL + '1A', borderColor: COLOR_AMBIENTAL, color: COLOR_AMBIENTAL } : {}}>
                    Todas las empresas
                  </button>
                )}
                {empresas.map(e => (
                  <button type="button" key={e.key} onClick={() => { onCambiarEmpresa(e.key); onCambiarSede?.(null); }} aria-pressed={empresa === e.key} disabled={cambiandoEmpresa}
                    className={`px-3 min-h-10 flex items-center rounded-full text-2xs font-mono border transition ${empresa === e.key ? 'text-white font-semibold' : t.border}`}
                    style={empresa === e.key ? { background: e.gradient || e.color, borderColor: e.color } : {}}>
                    {e.nombre}
                  </button>
                ))}
              </>
            ) : (
              <span className="px-3 min-h-10 flex items-center gap-1.5 rounded-full text-2xs font-mono border text-white font-semibold"
                style={{ background: empresas.find(e => e.key === empresa)?.gradient || COLOR_AMBIENTAL }}>
                <Building2 size={12} /> {empresaLabel}
              </span>
            )}
          </div>
        </div>

        {onCambiarSede && sedesDisponibles.length > 0 && (
          <div>
            <div className={`text-3xs uppercase tracking-wide font-semibold mb-1.5 ${t.muted}`}>Sede</div>
            <div className="flex gap-2 flex-wrap" role="group" aria-label="Sede">
              <button type="button" onClick={() => onCambiarSede(null)} aria-pressed={!sede}
                className={`px-3 min-h-9 flex items-center gap-1.5 rounded-full text-2xs border transition ${!sede ? 'font-semibold' : t.border}`}
                style={!sede ? { background: accent + '1A', borderColor: accent, color: accent } : {}}>
                <MapPin size={12} /> Todas las sedes
              </button>
              {sedesDisponibles.map(s => (
                <button type="button" key={s} onClick={() => onCambiarSede(s)} aria-pressed={sede === s}
                  className={`px-3 min-h-9 flex items-center rounded-full text-2xs border transition ${sede === s ? 'font-semibold' : t.border}`}
                  style={sede === s ? { background: accent + '1A', borderColor: accent, color: accent } : {}}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      )}

      {seccion === 'inicio' && <InicioAmbiental t={t} empresa={empresa} sede={sede} accent={accent} accentGradient={gradiente} />}
      {seccion === 'documentos' && <DocumentosAmbiental t={t} empresa={empresa} sede={sede} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'residuos' && <ResiduosAmbiental t={t} empresa={empresa} sede={sede} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'gestores' && <GestoresAmbiental t={t} empresa={empresa} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'manifiestos' && <ManifiestosAmbiental t={t} empresa={empresa} sede={sede} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'certificados' && <CertificadosAmbiental t={t} empresa={empresa} sede={sede} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'auditorias' && <AuditoriasAmbiental t={t} empresa={empresa} sede={sede} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'planes' && <PlanesAmbiental t={t} empresa={empresa} sede={sede} />}
      {seccion === 'actividades' && <ActividadesAmbiental t={t} empresa={empresa} sede={sede} accent={accent} readOnly={readOnly} notificar={notificar} />}
      {seccion === 'categorias' && <CategoriasAdmin t={t} accent={accent} notificar={notificar} />}
      <Aviso mensaje={aviso} onCerrar={() => setAviso('')} />
    </div>
  );
}
