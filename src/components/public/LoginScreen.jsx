// src/components/public/LoginScreen.jsx
import { useState } from 'react';
import {
  User, Eye, EyeOff, Lock, ArrowRight, ArrowLeft, Wrench, ShieldCheck, ShieldOff, AlertTriangle, Stethoscope, Handshake,
  Briefcase, Users, Award, Coins, TrendingUp, HeartHandshake, CalendarClock, ClipboardList,
  Syringe, Monitor, TestTube, Dna, Droplet, Thermometer, Activity, Cpu,
  Leaf, Recycle, TreePine, Trash2, FileText, Truck,
} from 'lucide-react';

// Empresas del grupo mostradas en el login — solo de marca, independiente de la lista de
// empresas (tenants) que vienen del servidor: aquí se ven las 7 aunque alguna todavía no
// exista como empresa en Administración (p. ej. MACROMED SAS/COOP y DISPOMED, antes de que se
// complete esa tarea manual). Si una empresa nueva del grupo no tiene tenant propio no afecta
// el login, solo esta vitrina visual.
const LOGOS_GRUPO = [
  { nombre: 'MACROMED S.A.S.', src: '/logos/MACROMED_SAS.png' },
  { nombre: 'MACROMED COOP', src: '/logos/MACROMED.png' },
  { nombre: 'MEIDE S.A.S.', src: '/logos/MEIDE.png' },
  { nombre: 'NP MEDICAL IPS S.A.S.', src: '/logos/NP_MEDICAL.png' },
  { nombre: 'DIAGNOSTIK LAB CLINIC', src: '/logos/DIAGNOSTIK.png' },
  { nombre: 'AUNAR SALUD S.A.S.', src: '/logos/AUNAR.png' },
  { nombre: 'DISPOMED SAS', src: '/logos/DISPOMED.jpg' },
];

/* ---------------------------------------------------------------- */
/* PANTALLA DE ACCESO                                                 */
/* ---------------------------------------------------------------- */
// Fuera del componente a propósito: si viviera dentro de LoginScreen, React recrearía
// este string (y volvería a tocar el nodo <style>) en cada tecla que el usuario escribe
// en usuario/contraseña, justo la ventana en la que el formulario es más sensible a que
// un gestor de contraseñas u otra extensión también esté tocando ese mismo subárbol.
const LOGIN_SCREEN_STYLES = `
  @keyframes login-card-in { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes login-field-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  .login-card-wrap { width: 100%; animation: login-card-in .5s ease both; }
  @media (min-width: 1024px) { .login-card-wrap { width: 82%; max-width: 1180px; } }
  .login-field-in { animation: login-field-in .5s ease both; }
  .login-input { background: #F8FAFC; border-color: #E2E8F0; box-shadow: 0 1px 2px rgba(41,37,36,0.04); }
  .login-input:hover { border-color: #CBD5E1; }
  .login-input:focus { background: #FFFFFF; box-shadow: 0 0 0 3px rgba(47,143,209,0.16); border-color: #2F8FD1; }
  .login-btn-primary { transition: filter 150ms ease, transform 150ms ease; box-shadow: 0 6px 16px -6px var(--login-btn-shadow, rgba(15,23,42,0.35)); }
  .login-btn-primary:hover { filter: brightness(0.93); }
  .login-btn-primary:hover .login-btn-arrow { transform: translateX(2px); }
  .login-btn-primary:active { transform: scale(0.98); }
  .login-btn-arrow { transition: transform 150ms ease; }
  .login-btn-report { background: #D97706; transition: filter 150ms ease; }
  .login-btn-report:hover { filter: brightness(0.93); }
  .login-fast { transition: transform 150ms ease, border-color 150ms ease, background-color 150ms ease, color 150ms ease; }
  .login-dotgrid { background-image: radial-gradient(circle, #a8a29e26 1px, transparent 1px); background-size: 26px 26px; }
  @media (prefers-reduced-motion: reduce) {
    .login-card-wrap, .login-field-in { animation: none; }
  }
`;
// `modulo`: el área elegida en la landing ('biomedica' | 'rrhh' | 'ambiental'). Cada módulo
// tiene su propia identidad visual completa en el panel izquierdo (paleta, íconos de la
// constelación, insignia central) — mismo principio de "protagonismo real" que ya se aplicó
// a Biomédica y RRHH, extendido a Gestión Ambiental en vez de reutilizar la de Biomédica.
const TEMAS = {
  biomedica: {
    etiqueta: 'Biomédica',
    titulo: 'de Equipos Biomédicos', nombre: 'CMMS BIOMÉDICA',
    fondoPanel: 'linear-gradient(160deg, #D7E6EF 0%, #B9D1E0 50%, #A9C3D4 100%)',
    colorBienvenido: '#173B6C', colorTitulo: '#173B6C', colorLinea: '#173B6C',
    insigniaFondo: 'radial-gradient(circle at 32% 26%, #FDFEFF 0%, #EAF3F9 45%, #D9E9F2 100%)',
    insigniaSombra: 'rgba(23,59,108,0.35)', insigniaColorIcono: '#173B6C', ModuloIcon: Stethoscope,
    colorAccion: '#173B6C',
    decor: [
      { Icon: Syringe, size: 56, color: '#2F8FD1' },
      { Icon: Monitor, size: 56, color: '#3CAA55' },
      { Icon: TestTube, size: 56, color: '#F2994A' },
      { Icon: Dna, size: 56, color: '#4FC3E7' },
      { Icon: Droplet, size: 56, color: '#173B6C' },
      { Icon: Thermometer, size: 56, color: '#1E6FA8' },
      { Icon: Activity, size: 56, color: '#0E7490' },
      { Icon: Cpu, size: 56, color: '#1D4ED8' },
    ],
  },
  rrhh: {
    etiqueta: 'Gestión Humana',
    titulo: 'del Talento Humano', nombre: 'GESTIÓN HUMANA',
    fondoPanel: 'linear-gradient(160deg, #E9D4BE 0%, #D8B894 50%, #C9A478 100%)',
    colorBienvenido: '#9A3412', colorTitulo: '#7C2D12', colorLinea: '#9A3412',
    insigniaFondo: 'radial-gradient(circle at 32% 26%, #FFFDFB 0%, #FBEEE3 45%, #F3DCC8 100%)',
    insigniaSombra: 'rgba(154,52,18,0.45)', insigniaColorIcono: '#9A3412', ModuloIcon: Handshake,
    colorAccion: '#C2410C',
    decor: [
      { Icon: Briefcase, size: 56, color: '#C2410C' },
      { Icon: Users, size: 56, color: '#EA580C' },
      { Icon: Award, size: 56, color: '#F59E0B' },
      { Icon: Coins, size: 56, color: '#FB923C' },
      { Icon: TrendingUp, size: 56, color: '#9A3412' },
      { Icon: HeartHandshake, size: 56, color: '#DC2626' },
      { Icon: CalendarClock, size: 56, color: '#D97706' },
      { Icon: ClipboardList, size: 56, color: '#B45309' },
    ],
  },
  ambiental: {
    etiqueta: 'Gestión Ambiental',
    titulo: 'Ambiental', nombre: 'GESTIÓN AMBIENTAL',
    fondoPanel: 'linear-gradient(160deg, #D7ECD9 0%, #BBDCC0 50%, #9FCCA8 100%)',
    colorBienvenido: '#166534', colorTitulo: '#14532D', colorLinea: '#166534',
    insigniaFondo: 'radial-gradient(circle at 32% 26%, #FAFFF9 0%, #E7F7EA 45%, #D3EFD9 100%)',
    insigniaSombra: 'rgba(22,101,52,0.4)', insigniaColorIcono: '#166534', ModuloIcon: Leaf,
    colorAccion: '#15803D',
    decor: [
      { Icon: Leaf, size: 56, color: '#15803D' },
      { Icon: Recycle, size: 56, color: '#16A34A' },
      { Icon: Droplet, size: 56, color: '#0E7490' },
      { Icon: TreePine, size: 56, color: '#166534' },
      { Icon: Trash2, size: 56, color: '#65A30D' },
      { Icon: Truck, size: 56, color: '#0D9488' },
      { Icon: ShieldCheck, size: 56, color: '#4D7C0F' },
      { Icon: FileText, size: 56, color: '#84CC16' },
    ],
  },
};

// `accesoNegadoInicial`: AppInner lo pasa en true cuando una sesión YA autenticada queda en
// un módulo para el que no tiene permiso (p. ej. estado local desactualizado/manipulado) —
// mismo mensaje que si lo hubiera descubierto el propio formulario de login, sin necesitar
// credenciales de nuevo.
export default function LoginScreen({ notice, onLogin, onReportarFalla, onBack, modulo = 'biomedica', accesoNegadoInicial = false }) {
  const tema = TEMAS[modulo] || TEMAS.biomedica;
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  // `notice` llega desde AppInner cuando el cierre de sesión fue automático (por
  // inactividad) — se muestra en el mismo cuadro que los errores de credenciales, y
  // desaparece apenas el usuario empieza a escribir de nuevo (igual que un error normal).
  const [error, setError] = useState(notice || '');
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // Pantalla de "módulo no autorizado" — reemplaza el formulario (no es un error inline más)
  // porque no se resuelve escribiendo de nuevo la contraseña: el usuario simplemente no tiene
  // ese módulo asignado. `setAccesoDenegado(false)` ("Volver a intentar") regresa al formulario
  // normal de este mismo módulo, por si el administrador le dio el permiso mientras tanto.
  const [accesoDenegado, setAccesoDenegado] = useState(accesoNegadoInicial);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: user.trim(), pass, remember, modulo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.details?.codigo === 'MODULO_NO_AUTORIZADO') {
          setAccesoDenegado(true);
        } else {
          setError(data.error || 'Usuario o contraseña incorrectos');
        }
        setSubmitting(false);
        return;
      }
      // Éxito: App() va a desmontar LoginScreen para mostrar MainApp en su lugar.
      // A propósito NO se hace setSubmitting(false) aquí — este componente está a
      // punto de desaparecer, y actualizar su estado justo en ese instante compite
      // con el desmontaje en el mismo ciclo de React.
      onLogin();
    } catch {
      setError('No se pudo conectar con el servidor. Verifica tu conexión e intenta de nuevo.');
      setSubmitting(false);
    }
  };

  // Constelación decorativa alrededor de la insignia del módulo — puramente visual (sin
  // texto, sin datos), con sus íconos conectados al centro por líneas finas (ver el <svg>
  // más abajo). Biomédica evoca equipos biomédicos reales + señales vitales; Gestión Humana
  // evoca contratación/reconocimiento/nómina/desempeño/bienestar/horarios/expediente; Gestión
  // Ambiental evoca residuos/reciclaje/agua/sostenibilidad/transporte/cumplimiento.
  // Posiciones en órbita (ver posOrbita), no una grilla de tarjetas.
  const DECOR_ICONS = tema.decor;
  // Posición de cada ícono en órbita alrededor del centro — ángulos repartidos en partes
  // iguales, empezando arriba. `radio` en px, igual para todos.
  const RADIO_ORBITA = 158;
  function posOrbita(i, total) {
    const ang = (-90 + (360 / total) * i) * (Math.PI / 180);
    return { x: Math.cos(ang) * RADIO_ORBITA, y: Math.sin(ang) * RADIO_ORBITA };
  }
  const ModuloIcon = tema.ModuloIcon;

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 lg:p-8 relative overflow-hidden"
      style={{ fontFamily: "'IBM Plex Sans', sans-serif", background: 'linear-gradient(160deg, #F7F3EC 0%, #FAF7F2 40%, #FFFFFF 70%, #F5EFE6 100%)' }}>
      <style>{LOGIN_SCREEN_STYLES}</style>

      {/* Fondo institucional — degradado cálido + patrón de puntos muy discreto (profundidad sin ruido) */}
      <div className="absolute inset-0 pointer-events-none login-dotgrid opacity-40" aria-hidden="true" />

      {/* Formas abstractas de gran tamaño — decorativas, muy difuminadas y a baja opacidad para
          que acompañen sin competir con la tarjeta (mismo criterio en todos los módulos: el
          panel izquierdo ya aporta el color institucional, esto solo da calidez al fondo). */}
      <div className="absolute -top-32 -left-24 w-[32rem] h-[32rem] rounded-full blur-3xl opacity-[0.10] pointer-events-none" style={{ background: '#C2410C' }} aria-hidden="true" />
      <div className="absolute -bottom-40 -right-28 w-[36rem] h-[36rem] rounded-full blur-3xl opacity-[0.12] pointer-events-none" style={{ background: '#A8A29E' }} aria-hidden="true" />
      <div className="hidden lg:block absolute top-1/3 right-1/4 w-80 h-80 rounded-full blur-3xl opacity-[0.08] pointer-events-none" style={{ background: '#D7B899' }} aria-hidden="true" />

      <div className="login-card-wrap flex flex-col lg:flex-row bg-white overflow-hidden relative border border-slate-200" style={{ borderRadius: 20, boxShadow: '0 4px 16px -4px rgba(15,23,42,0.12)' }}>

        {/* LADO IZQUIERDO — fondo más saturado (gris azulado para Biomédica, gris cálido para
            Gestión Humana) y texto centrado, para acercarse a la referencia que pidió el
            usuario: menos "panel blanco con formas pastel" y más una superficie propia donde
            la red de íconos y la tarjeta de empresas destacan por contraste real. */}
        <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden flex-col justify-between items-center text-center gap-6 p-10"
          style={{ background: tema.fondoPanel }}>

          {/* realce sutil de profundidad — un lavado radial muy suave, no un elemento nuevo */}
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true"
            style={{ background: 'radial-gradient(circle at 22% 16%, rgba(255,255,255,0.4), transparent 55%)' }} />

          {/* motas dispersas — textura sutil, no son datos ni decoración con significado */}
          {[[8,10],[92,16],[14,88],[88,80],[48,6],[6,52],[94,46],[30,94]].map(([lx, ly], i) => (
            <span key={i} className="absolute rounded-full bg-white" style={{ left: `${lx}%`, top: `${ly}%`, width: 3, height: 3, opacity: 0.55 }} />
          ))}

          {/* texto */}
          <div className="relative">
            <p className="text-xs font-bold tracking-[0.2em]" style={{ color: tema.colorBienvenido }}>BIENVENIDO</p>
            <h1 className="text-2xl font-extrabold tracking-tight mt-1.5 max-w-xs mx-auto leading-snug" style={{ color: tema.colorTitulo }}>
              Sistema Integral para la Gestión {tema.titulo}
            </h1>
          </div>

          {/* INSIGNIA DEL MÓDULO — elemento principal de la pantalla: halo, constelación de
              equipos/documentos flotando con movimiento propio (cada uno con su línea al
              centro, como una red), e insignia central estilo "vidrio esmerilado" (suave,
              con el ícono a color, no un bloque de color sólido). */}
          <div className="relative flex-1 flex items-center justify-center min-h-57.5">
            <div className="relative" style={{ width: 420, height: 394 }}>
              {/* líneas de la red — una por ícono, del centro a su posición en la órbita */}
              <svg className="absolute inset-0 w-full h-full opacity-50" aria-hidden="true">
                {DECOR_ICONS.map((_, i) => {
                  const { x, y } = posOrbita(i, DECOR_ICONS.length);
                  return <line key={i} x1="50%" y1="46%" x2={`calc(50% + ${x}px)`} y2={`calc(46% + ${y}px)`} stroke={tema.colorLinea} strokeWidth="1" />;
                })}
              </svg>

              {DECOR_ICONS.map(({ Icon, size, color }, i) => {
                const { x, y } = posOrbita(i, DECOR_ICONS.length);
                return (
                  <div key={i} className="absolute" style={{ left: `calc(50% + ${x}px)`, top: `calc(46% + ${y}px)`, marginLeft: -size / 2, marginTop: -size / 2 }}>
                    <div className="rounded-full flex items-center justify-center bg-white" style={{
                      width: size, height: size,
                      border: `1.5px solid ${color}40`,
                    }}>
                      <Icon size={size * 0.5} style={{ color }} strokeWidth={1.6} />
                    </div>
                  </div>
                );
              })}

              <div className="absolute inset-0 flex items-center justify-center z-10" style={{ top: '-4%' }}>
                <span className="relative flex items-center justify-center w-full h-full bg-white" style={{
                  width: 206, height: 206, borderRadius: 40,
                  border: `1.5px solid ${tema.colorAccion}30`,
                }}>
                  <ModuloIcon size={90} color={tema.insigniaColorIcono} strokeWidth={1.3} aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>

          {/* EMPRESAS DEL GRUPO — tarjeta blanca elevada (no una fila gris al fondo del
              formulario): así los logos se ven a color y con protagonismo real, igual que el
              resto de la identidad de esta pantalla. Solo de marca, ver LOGOS_GRUPO arriba. */}
          <div className="relative rounded-2xl bg-white p-5 border border-slate-200" style={{ boxShadow: '0 2px 8px -2px rgba(15,23,42,0.1)' }}>
            <p className="text-3xs uppercase tracking-wide text-slate-400 font-semibold text-center mb-3">Empresas del grupo</p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
              {LOGOS_GRUPO.map(({ nombre, src }) => (
                <img key={nombre} src={src} alt={nombre} title={nombre} style={{ height: 26, width: 'auto', objectFit: 'contain' }} />
              ))}
            </div>
          </div>
        </div>

        {/* LADO DERECHO — formulario. Fondo marfil cálido (no blanco plano) + un par de formas
            difuminadas en las esquinas, recortadas a este panel (overflow-hidden) para que no
            invadan el panel izquierdo. El formulario sigue siendo el protagonista: va en un
            contenedor con z-10 por encima de estas formas puramente decorativas. */}
        <div className="w-full lg:w-1/2 relative overflow-hidden flex flex-col justify-center p-8 sm:p-12" style={{ background: '#FFFCF7' }}>
          <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full blur-3xl opacity-[0.12] pointer-events-none" style={{ background: tema.colorAccion }} aria-hidden="true" />
          <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full blur-3xl opacity-[0.08] pointer-events-none" style={{ background: '#D7B899' }} aria-hidden="true" />

          <div className="relative z-10 w-full max-w-sm mx-auto">
            {onBack && (
              <button type="button" onClick={onBack}
                className="login-fast inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold mb-5 -mt-1 hover:-translate-x-0.5"
                style={{ color: tema.colorAccion, borderColor: `${tema.colorAccion}40`, background: `${tema.colorAccion}0D` }}>
                <ArrowLeft size={14} /> Volver al inicio
              </button>
            )}
            {accesoDenegado ? (
              <div className="login-field-in">
                <div className="rounded-full flex items-center justify-center mx-auto mb-4" style={{ width: 56, height: 56, background: '#FEE2E2', color: '#DC2626' }}>
                  <ShieldOff size={26} />
                </div>
                <h2 className="text-lg font-bold text-center text-slate-800">Acceso no autorizado al módulo</h2>
                <p className="text-sm text-slate-500 text-center mt-2 leading-relaxed">
                  Tu cuenta no tiene permisos para acceder al módulo de <strong>{tema.etiqueta}</strong>. Actualmente tienes acceso a otros módulos de la plataforma. Si consideras que esto es un error, contacta al administrador de tu organización.
                </p>
                <button type="button" onClick={() => { setAccesoDenegado(false); setUser(''); setPass(''); }}
                  style={{ background: tema.colorAccion }}
                  className="login-btn-primary w-full rounded-xl py-3 text-sm font-semibold text-white flex items-center justify-center gap-1.5 mt-6">
                  Volver al inicio de sesión de {tema.etiqueta}
                </button>
              </div>
            ) : (
              <>
                <div className="text-xl font-bold tracking-wide text-center" style={{ color: tema.colorAccion }}>{tema.nombre}</div>
                <p className="text-xs text-slate-400 mt-1 mb-7 text-center">Inicie sesión para continuar.</p>

                <form onSubmit={submit} className="space-y-4">
                  <div className="login-field-in">
                    <label className="text-3xs uppercase tracking-wide text-slate-500 font-semibold">Usuario o correo</label>
                    <div className="relative mt-1.5">
                      <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-user" name="username" autoComplete="username"
                        autoFocus value={user} onChange={e => { setUser(e.target.value); setError(''); }}
                        className="login-input login-fast w-full rounded-xl pl-10 pr-3 py-3 text-sm border text-slate-800 outline-none"
                      />
                    </div>
                  </div>

                  <div className="login-field-in" style={{ animationDelay: '.06s' }}>
                    <label className="text-3xs uppercase tracking-wide text-slate-500 font-semibold">Contraseña</label>
                    <div className="relative mt-1.5">
                      <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        id="login-pass" name="password" autoComplete="current-password"
                        type={showPass ? 'text' : 'password'} value={pass} onChange={e => { setPass(e.target.value); setError(''); }}
                        className="login-input login-fast w-full rounded-xl pl-10 pr-10 py-3 text-sm border text-slate-800 outline-none"
                      />
                      <button type="button" onClick={() => setShowPass(s => !s)} aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="login-fast absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                        {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-500 select-none cursor-pointer">
                    <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 accent-[#2F8FD1]" />
                    Mantener sesión iniciada
                  </label>

                  {error && (
                    <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5">
                      <AlertTriangle size={13} className="shrink-0" /> {error}
                    </div>
                  )}

                  <button type="submit" disabled={submitting} style={{ background: tema.colorAccion, '--login-btn-shadow': `${tema.colorAccion}4D` }}
                    className="login-btn-primary w-full rounded-xl py-3 text-sm font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-70">
                    {submitting ? 'Iniciando sesión…' : <>Iniciar sesión <ArrowRight size={15} className="login-btn-arrow" /></>}
                  </button>
                </form>

                {/* Reportar falla es del área biomédica (equipos), no de Gestión Humana ni Ambiental. */}
                {modulo === 'biomedica' && (
                  <>
                    <div className="flex items-center gap-2 mt-5 mb-1">
                      <div className="flex-1 h-px bg-slate-200" />
                      <span className="text-3xs uppercase tracking-wide text-slate-400 font-semibold">¿Eres coordinador de sede?</span>
                      <div className="flex-1 h-px bg-slate-200" />
                    </div>

                    <button onClick={onReportarFalla} type="button"
                      className="login-fast login-btn-report w-full mt-2 rounded-xl py-3 text-sm font-bold text-white flex items-center justify-center gap-2">
                      <Wrench size={16} /> Reportar una falla de equipo
                    </button>
                  </>
                )}
              </>
            )}

            <div className="flex items-center justify-center gap-3 text-3xs text-slate-400 mt-7">
              <span className="flex items-center gap-1"><Lock size={10} /> Conexión segura</span>
              <span className="text-slate-300">·</span>
              <span className="flex items-center gap-1"><ShieldCheck size={10} /> Datos protegidos</span>
            </div>
            <div className="text-center text-3xs text-slate-300 mt-1.5">Versión 2.0</div>
          </div>
        </div>
      </div>
    </div>
  );
}
