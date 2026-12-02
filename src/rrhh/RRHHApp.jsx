// src/rrhh/RRHHApp.jsx
// Contenedor del módulo GESTIÓN HUMANA: misma sesión, empresas, roles y modo oscuro que
// Biomédica, pero con su propio menú lateral y su propia paleta (coral), y sin el logo de
// Ingeniería Clínica, que es solo del área biomédica. No carga ningún dato de Biomédica:
// un usuario que solo tiene permiso de RRHH nunca llama a esas APIs.

import { useContext, useState } from 'react';
import {
  Users, LayoutDashboard, GraduationCap, BriefcaseBusiness, HeartPulse, Sun, Moon, X, Menu,
  UserCog, AlertTriangle, Lock,
} from 'lucide-react';
import GestionHumana from './GestionHumana';
import AuthUserContext from '../context/AuthUserContext.js';
import { COMPANIES, companyOf } from '../data/empresas.js';
import { ROLE_LABELS } from '../data/roles.js';
import { uiTheme } from '../utils/theme.js';
import { COLOR_RRHH, COLOR_RRHH_CLARO } from './formato';

const SECCIONES = [
  { key: 'inicio', label: 'Inicio', icon: LayoutDashboard },
  { key: 'colaboradores', label: 'Colaboradores', icon: Users },
  { key: 'capacitaciones', label: 'Capacitaciones de inducción y reinducción', icon: GraduationCap },
  { key: 'funciones', label: 'Funciones del cargo', icon: BriefcaseBusiness },
];

const SIDEBAR_RRHH = 'linear-gradient(180deg, #FFF1EC 0%, #FFF8F4 100%)';
const ACTIVO_RRHH = 'linear-gradient(135deg, #FFDCCD 0%, #FFE9DF 100%)';

function MarcaRRHH({ size = 36 }) {
  return (
    <span className="shrink-0 inline-flex items-center justify-center rounded-xl text-white"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${COLOR_RRHH} 0%, ${COLOR_RRHH_CLARO} 100%)` }}>
      <Users size={Math.round(size * 0.5)} />
    </span>
  );
}

function Fondo({ dark }) {
  const op = dark ? 0.22 : 0.13;
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div className="absolute rounded-full" style={{ width: '34rem', height: '34rem', top: '-10rem', right: '-8rem', backgroundColor: COLOR_RRHH_CLARO, opacity: op, filter: 'blur(95px)' }} />
      <div className="absolute rounded-full" style={{ width: '30rem', height: '30rem', bottom: '-12rem', left: '-8rem', backgroundColor: '#FDBA9C', opacity: op, filter: 'blur(100px)' }} />
      <div className="absolute rounded-full" style={{ width: '26rem', height: '26rem', top: '30%', left: '42%', backgroundColor: COLOR_RRHH, opacity: op * 0.6, filter: 'blur(110px)' }} />
    </div>
  );
}

function MenuRRHH({ t, dark, setDark, seccion, onSeccion, onLogout, onCambiarModulo, onCloseMobile }) {
  const user = useContext(AuthUserContext);
  return (
    <>
      <div className="h-1" style={{ background: `linear-gradient(90deg, ${COLOR_RRHH} 0%, ${COLOR_RRHH_CLARO} 100%)` }} />
      <div className="px-4 py-5 border-b flex items-center justify-between" style={{ borderColor: 'inherit' }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <MarcaRRHH />
          <div className="min-w-0">
            <div className="text-3xs uppercase tracking-widest truncate" style={{ color: COLOR_RRHH }}>Plataforma integral</div>
            <div className="text-sm font-bold mt-0.5 truncate">Gestión Humana</div>
          </div>
        </div>
        {onCloseMobile && (
          <button onClick={onCloseMobile} aria-label="Cerrar menú" className={`flex items-center justify-center w-11 h-11 -mr-2 ${t.muted}`}>
            <X size={18} />
          </button>
        )}
      </div>
      <nav className="flex-1 py-3 overflow-y-auto" aria-label="Gestión Humana">
        {SECCIONES.map(m => {
          const Icon = m.icon;
          const active = seccion === m.key;
          return (
            <button key={m.key} onClick={() => onSeccion(m.key)} aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-4 min-h-11 text-xs text-left transition ${active ? 'font-semibold' : t.muted}`}
              style={active
                ? (dark
                    ? { background: COLOR_RRHH_CLARO + '1A', color: COLOR_RRHH_CLARO, borderRight: `2px solid ${COLOR_RRHH_CLARO}` }
                    : { background: ACTIVO_RRHH, color: COLOR_RRHH, borderRight: `2px solid ${COLOR_RRHH}` })
                : {}}>
              <Icon size={15} className="shrink-0" /> {m.label}
            </button>
          );
        })}
        {onCambiarModulo && (
          <>
            <div className={`px-4 pt-5 pb-1 text-3xs uppercase tracking-widest font-semibold ${t.muted}`}>Otros módulos</div>
            <button onClick={onCambiarModulo} className={`w-full flex items-center gap-2.5 px-4 min-h-11 text-xs text-left transition ${t.muted} hover:bg-slate-500/10`}>
              <HeartPulse size={15} className="shrink-0" /> Ir a Biomédica
            </button>
          </>
        )}
      </nav>
      <div className="p-4 border-t space-y-2" style={{ borderColor: 'inherit' }}>
        {user && (
          <div className="flex items-center gap-2 min-w-0 pb-1">
            <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: COLOR_RRHH + '1A', color: COLOR_RRHH }}>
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
        <button onClick={() => setDark(!dark)} className={`w-full flex items-center justify-center gap-2 rounded-md min-h-11 text-xs border ${t.border}`}>
          {dark ? <Sun size={14} /> : <Moon size={14} />} {dark ? 'Modo claro' : 'Modo oscuro'}
        </button>
        <button onClick={onLogout} className={`w-full flex items-center justify-center rounded-md min-h-11 text-xs border ${t.border} ${t.muted}`}>
          Cerrar sesión
        </button>
      </div>
    </>
  );
}

// `onSwitchEmpresa`: cambia la empresa ACTIVA de la sesión (usuario con varias empresas);
// App.jsx vuelve a montar este componente con la empresa nueva.
// `onCambiarModulo`: solo si el usuario también tiene acceso a Biomédica.
export default function RRHHApp({ user, entorno, onLogout, onSwitchEmpresa, readOnly, onCambiarModulo }) {
  const [dark, setDark] = useState(false);
  const t = uiTheme(dark);
  const isSuper = user.role === 'SUPER_ADMIN';
  const misEmpresas = isSuper ? null : (user.empresa_ids?.length ? user.empresa_ids : (user.empresa_id ? [user.empresa_id] : []));
  const [empresa, setEmpresa] = useState(isSuper ? 'TODAS' : user.empresa_id);
  const [cambiandoEmpresa, setCambiandoEmpresa] = useState(false);
  const [nav, setNav] = useState({ seccion: 'inicio', n: 0 });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const empresas = COMPANIES.filter(c => c.estado !== 'inactivo' || c.key === empresa);
  const puedeCambiar = isSuper || misEmpresas.length > 1;
  const cambiarEmpresa = (k) => {
    if (isSuper) { setEmpresa(k); return; }
    if (k === empresa || !misEmpresas.includes(k)) return;
    setCambiandoEmpresa(true);
    onSwitchEmpresa(k).catch(() => setCambiandoEmpresa(false));
  };
  const irASeccion = (k) => { setNav(v => ({ seccion: k, n: v.n + 1 })); setMobileNavOpen(false); };
  const empresaLabel = empresa === 'TODAS' ? 'Todas las empresas' : (companyOf(empresa)?.nombre || empresa);

  const menu = (extra) => (
    <MenuRRHH t={t} dark={dark} setDark={setDark} seccion={nav.seccion} onSeccion={irASeccion}
      onLogout={onLogout} onCambiarModulo={onCambiarModulo} {...extra} />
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
        <div className="flex items-center gap-2 text-sm font-bold"><MarcaRRHH size={26} /> Gestión Humana</div>
        <div className="w-11 h-11" aria-hidden="true" />
      </div>

      <div className="flex flex-1 min-h-0 relative">
        {mobileNavOpen && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />}

        <div className={`hidden lg:flex lg:w-56 lg:shrink-0 border-r flex-col ${t.panel} ${t.border}`} style={!dark ? { background: SIDEBAR_RRHH } : undefined}>
          {menu()}
        </div>
        <div className={`lg:hidden fixed inset-y-0 left-0 z-50 w-64 border-r flex flex-col ${t.panel} ${t.border}`}
          style={{
            transform: mobileNavOpen ? 'translateX(0)' : 'translateX(-100%)', transition: 'transform 300ms cubic-bezier(0.23,1,0.32,1)',
            ...(!dark ? { background: SIDEBAR_RRHH } : {}),
          }}>
          {menu({ onCloseMobile: () => setMobileNavOpen(false) })}
        </div>

        <div className="flex-1 relative overflow-hidden">
          <Fondo dark={dark} />
          <div className="absolute inset-0 overflow-y-auto p-4 sm:p-6">
            <GestionHumana t={t} readOnly={readOnly} empresaLabel={empresaLabel} empresa={empresa} empresas={empresas}
              onCambiarEmpresa={puedeCambiar ? cambiarEmpresa : undefined} permitirTodas={isSuper} cambiandoEmpresa={cambiandoEmpresa}
              seccion={nav.seccion} onSeccion={(k) => setNav(v => ({ ...v, seccion: k }))} navegacion={nav.n} />
          </div>
        </div>
      </div>
    </div>
  );
}
