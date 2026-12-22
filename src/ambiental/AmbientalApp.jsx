// src/ambiental/AmbientalApp.jsx
// Contenedor del módulo GESTIÓN AMBIENTAL: misma sesión, empresas y roles que Biomédica/RRHH,
// pero con su propio menú lateral y su propia paleta (verde). No carga ningún dato de
// Biomédica ni de RRHH: un usuario que solo tiene permiso de Ambiental nunca llama a esas APIs
// (mismo principio que RRHHApp.jsx).

import { useContext, useState } from 'react';
import {
  Leaf, LayoutDashboard, FolderOpen, Trash2, Building2, Truck, ShieldCheck, ListChecks,
  CalendarClock, X, Menu, UserCog, AlertTriangle, Lock, Settings, FileCheck2,
} from 'lucide-react';
import GestionAmbiental from './GestionAmbiental';
import AuthUserContext from '../context/AuthUserContext.js';
import { COMPANIES, companyOf, participaEnModulo } from '../data/empresas.js';
import { ROLE_LABELS } from '../data/roles.js';
import { uiTheme } from '../utils/theme.js';
import { shade } from '../utils/color.js';
import { COLOR_AMBIENTAL, COLOR_AMBIENTAL_CLARO } from './formato';

// Agrupado en INICIO / GESTIÓN DOCUMENTAL / GESTIÓN AMBIENTAL / ADMINISTRACIÓN — las mismas 9
// secciones de siempre, solo reorganizadas (ninguna se eliminó), más "Categorías documentales"
// (nueva: expone en pantalla el catálogo administrable que ya existía desde la Fase 1, antes
// solo accesible por API). `soloSuperAdmin`: el grupo entero se oculta para quien no administra
// la plataforma — igual que Administración en Biomédica/RRHH.
const GRUPOS_SECCIONES = [
  { titulo: 'Inicio', items: [
    { key: 'inicio', label: 'Inicio', icon: LayoutDashboard },
  ] },
  { titulo: 'Gestión documental', items: [
    { key: 'documentos', label: 'Biblioteca documental', icon: FolderOpen },
    { key: 'manifiestos', label: 'Manifiestos', icon: Truck },
    { key: 'certificados', label: 'Certificados', icon: FileCheck2 },
    { key: 'gestores', label: 'Gestores ambientales', icon: Building2 },
  ] },
  { titulo: 'Gestión ambiental', items: [
    { key: 'residuos', label: 'Gestión de residuos', icon: Trash2 },
    { key: 'auditorias', label: 'Auditorías', icon: ShieldCheck },
    { key: 'planes', label: 'Planes de mejoramiento', icon: ListChecks },
    { key: 'actividades', label: 'Actividades ambientales', icon: CalendarClock },
    // 'reportes' se quitó del menú a pedido del usuario: era la única forma de llegar a esa
    // pantalla, así que se eliminó también el componente ReportesAmbiental en GestionAmbiental.jsx.
  ] },
  { titulo: 'Administración', soloSuperAdmin: true, items: [
    { key: 'categorias', label: 'Categorías documentales', icon: Settings },
  ] },
];

// Fondo del sidebar / resalte del ítem activo: un tinte MUY claro del color activo (empresa
// elegida, o verde del módulo si no hay ninguna) — mismo tono de "lavado" que antes, pero ya
// no fijo en verde.
const sidebarBg = (accent) => `linear-gradient(180deg, ${shade(accent, 0.94)} 0%, ${shade(accent, 0.97)} 100%)`;
const activoBg = (accent) => `linear-gradient(135deg, ${shade(accent, 0.78)} 0%, ${shade(accent, 0.88)} 100%)`;

function MarcaAmbiental({ size = 36, accentGradient }) {
  return (
    <span className="shrink-0 inline-flex items-center justify-center rounded-xl text-white"
      style={{ width: size, height: size, background: accentGradient || `linear-gradient(135deg, ${COLOR_AMBIENTAL} 0%, ${COLOR_AMBIENTAL_CLARO} 100%)` }}>
      <Leaf size={Math.round(size * 0.5)} />
    </span>
  );
}

function Fondo({ dark, accent }) {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div className="absolute inset-0" style={{ background: `radial-gradient(1100px 650px at 100% 0%, ${accent}${dark ? '1a' : '0f'}, transparent 60%)` }} />
    </div>
  );
}

function MenuAmbiental({ t, dark, accent, accentGradient, seccion, onSeccion, onLogout, onCloseMobile }) {
  const user = useContext(AuthUserContext);
  return (
    <>
      <div className="h-1" style={{ background: accentGradient }} />
      <div className="px-4 py-5 border-b flex items-center justify-between" style={{ borderColor: 'inherit' }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <MarcaAmbiental accentGradient={accentGradient} />
          <div className="min-w-0">
            <div className="text-3xs uppercase tracking-widest truncate" style={{ color: accent }}>Plataforma integral</div>
            <div className="text-sm font-bold mt-0.5 truncate">Gestión Ambiental</div>
          </div>
        </div>
        {onCloseMobile && (
          <button onClick={onCloseMobile} aria-label="Cerrar menú" className={`flex items-center justify-center w-11 h-11 -mr-2 ${t.muted}`}>
            <X size={18} />
          </button>
        )}
      </div>
      <nav className="flex-1 py-2 overflow-y-auto" aria-label="Gestión Ambiental">
        {GRUPOS_SECCIONES.filter(g => !g.soloSuperAdmin || user?.role === 'SUPER_ADMIN').map(grupo => (
          <div key={grupo.titulo} className="pt-3 first:pt-1">
            <div className={`px-4 pb-1 text-3xs font-semibold uppercase tracking-wide ${t.muted}`}>{grupo.titulo}</div>
            {grupo.items.map(m => {
              const Icon = m.icon;
              const active = seccion === m.key;
              return (
                <button key={m.key} onClick={() => onSeccion(m.key)} aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-4 min-h-11 text-xs text-left transition ${active ? 'font-semibold' : t.muted}`}
                  style={active
                    ? (dark
                        ? { background: accent + '1A', color: accent, borderRight: `2px solid ${accent}` }
                        : { background: activoBg(accent), color: accent, borderRight: `2px solid ${accent}` })
                    : {}}>
                  <Icon size={15} className="shrink-0" /> {m.label}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="p-4 border-t space-y-2" style={{ borderColor: 'inherit' }}>
        {user && (
          <div className="flex items-center gap-2 min-w-0 pb-1">
            <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: accent + '1A', color: accent }}>
              <UserCog size={15} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate" title={user.email}>{user.nombre || user.email}</div>
              <div className={`text-3xs truncate ${t.muted}`}>
                {ROLE_LABELS[user.role] || user.role}{user.empresa_id ? ` · ${companyOf(user.empresa_id)?.nombre || user.empresa_id}` : ''}
              </div>
            </div>
          </div>
        )}
        <button onClick={onLogout} className={`w-full flex items-center justify-center rounded-md min-h-11 text-xs border ${t.border} ${t.muted}`}>
          Cerrar sesión
        </button>
      </div>
    </>
  );
}

// Para un usuario con varias empresas, `onSwitchEmpresa` hace que App.jsx vuelva a montar
// este componente de cero con la empresa nueva (cambia la `key` en App.jsx) — así no queda
// estado de la empresa anterior a medio cargar. Pero eso también perdía en qué sección estaba
// el usuario (siempre volvía a "Inicio", incluso si estaba viendo la Biblioteca documental):
// se guarda la sección actual justo antes de pedir el cambio, y el remonte la recupera.
const SECCION_PENDIENTE_KEY = 'ambiental:seccionPendienteTrasCambioEmpresa';
function leerYLimpiarSeccionPendiente() {
  try {
    const v = window.sessionStorage.getItem(SECCION_PENDIENTE_KEY);
    if (v) window.sessionStorage.removeItem(SECCION_PENDIENTE_KEY);
    return v || 'inicio';
  } catch { return 'inicio'; }
}

// `onSwitchEmpresa`: cambia la empresa ACTIVA de la sesión (usuario con varias empresas);
// App.jsx vuelve a montar este componente con la empresa nueva.
export default function AmbientalApp({ user, entorno, onLogout, onSwitchEmpresa, readOnly }) {
  const dark = false;
  const t = uiTheme(dark);
  const isSuper = user.role === 'SUPER_ADMIN';
  const misEmpresas = isSuper ? null : (user.empresa_ids?.length ? user.empresa_ids : (user.empresa_id ? [user.empresa_id] : []));
  const [empresa, setEmpresa] = useState(isSuper ? 'TODAS' : user.empresa_id);
  // `sede`: contexto DENTRO de la empresa activa (ver GestionAmbiental → selector Empresa/Sede).
  // Vive aquí, por encima de `nav`, para que se mantenga al navegar entre secciones — y se
  // reinicia cada vez que cambia la empresa activa, porque las sedes de una no aplican a otra.
  const [sede, setSede] = useState(null);
  const [cambiandoEmpresa, setCambiandoEmpresa] = useState(false);
  const [nav, setNav] = useState(() => ({ seccion: leerYLimpiarSeccionPendiente(), n: 0 }));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const empresas = COMPANIES.filter(c => (c.estado !== 'inactivo' && participaEnModulo(c, 'ambiental')) || c.key === empresa);
  const puedeCambiar = isSuper || misEmpresas.length > 1;
  const cambiarEmpresa = (k) => {
    if (isSuper) { setEmpresa(k); setSede(null); return; }
    if (k === empresa || !misEmpresas.includes(k)) return;
    try { window.sessionStorage.setItem(SECCION_PENDIENTE_KEY, nav.seccion); } catch { /* best-effort */ }
    setCambiandoEmpresa(true);
    onSwitchEmpresa(k).catch(() => setCambiandoEmpresa(false));
    // Si falla, App.jsx no remonta con una empresa nueva: `empresa` (estado de arriba) sigue
    // siendo la misma, así que no hace falta reiniciar `sede` en el catch — sigue siendo válida.
  };
  const irASeccion = (k) => { setNav(v => ({ seccion: k, n: v.n + 1 })); setMobileNavOpen(false); };
  const empresaLabel = empresa === 'TODAS' ? 'Todas las empresas' : (companyOf(empresa)?.nombre || empresa);

  // Con una empresa específica elegida, toda la interfaz se tiñe con su color institucional
  // (mismo principio que Biomédica: `theme`/`accent` dependientes de la empresa activa); con
  // "Todas las empresas" (o sin selector, usuario de una sola empresa fija) cae al verde propio
  // del módulo — nunca queda "a medias" entre dos marcas.
  const empresaActiva = empresa !== 'TODAS' ? companyOf(empresa) : null;
  const accent = empresaActiva?.color || COLOR_AMBIENTAL;
  const accentGradient = empresaActiva?.gradient || `linear-gradient(135deg, ${COLOR_AMBIENTAL} 0%, ${COLOR_AMBIENTAL_CLARO} 100%)`;

  const menu = (extra) => (
    <MenuAmbiental t={t} dark={dark} accent={accent} accentGradient={accentGradient} seccion={nav.seccion} onSeccion={irASeccion}
      onLogout={onLogout} {...extra} />
  );

  return (
    <div className={`flex flex-col min-h-dvh font-sans ${t.bg} ${t.text}`} style={{ fontFamily: "'IBM Plex Sans', sans-serif" }}>
      {entorno && entorno !== 'production' && (
        <div className="shrink-0 flex items-center justify-center gap-2 py-1.5 text-2xs font-semibold text-white" style={{ background: '#7C3AED' }}>
          <AlertTriangle size={12} /> Entorno de pruebas ({entorno}) — los datos de aquí NO son los de producción
        </div>
      )}
      {readOnly && (
        <div className="shrink-0 flex items-center justify-center gap-2 py-1.5 text-2xs font-semibold text-white" style={{ background: '#B45309' }}>
          <Lock size={12} /> Usuario de solo lectura — no se pueden guardar cambios
        </div>
      )}
      {/* BARRA SUPERIOR MÓVIL */}
      <div className={`lg:hidden shrink-0 flex items-center justify-between px-2 border-b ${t.panel} ${t.border}`} style={{ minHeight: 52 }}>
        <button onClick={() => setMobileNavOpen(true)} aria-label="Abrir menú" className={`flex items-center justify-center w-11 h-11 rounded-md ${t.muted}`}>
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2 text-sm font-bold"><MarcaAmbiental size={26} accentGradient={accentGradient} /> Gestión Ambiental</div>
        <div className="w-11 h-11" aria-hidden="true" />
      </div>

      <div className="flex flex-1 min-h-0 relative">
        {mobileNavOpen && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />}

        <div className={`hidden lg:flex lg:w-56 lg:shrink-0 border-r flex-col ${t.panel} ${t.border}`} style={!dark ? { background: sidebarBg(accent) } : undefined}>
          {menu()}
        </div>
        <div className={`lg:hidden fixed inset-y-0 left-0 z-50 w-64 border-r flex flex-col ${t.panel} ${t.border}`}
          style={{
            transform: mobileNavOpen ? 'translateX(0)' : 'translateX(-100%)', transition: 'transform 300ms cubic-bezier(0.23,1,0.32,1)',
            ...(!dark ? { background: sidebarBg(accent) } : {}),
          }}>
          {menu({ onCloseMobile: () => setMobileNavOpen(false) })}
        </div>

        <div className="flex-1 relative overflow-hidden">
          <Fondo dark={dark} accent={accent} />
          <div className="absolute inset-0 overflow-y-auto p-4 sm:p-6">
            <GestionAmbiental t={t} readOnly={readOnly} empresaLabel={empresaLabel} empresa={empresa} empresas={empresas}
              onCambiarEmpresa={puedeCambiar ? cambiarEmpresa : undefined} permitirTodas={isSuper} cambiandoEmpresa={cambiandoEmpresa}
              sede={sede} onCambiarSede={setSede}
              seccion={nav.seccion} onSeccion={(k) => setNav(v => ({ ...v, seccion: k }))} navegacion={nav.n}
              accent={accent} accentGradient={accentGradient} />
          </div>
        </div>
      </div>
    </div>
  );
}
