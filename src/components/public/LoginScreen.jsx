// src/components/public/LoginScreen.jsx
import { useState } from 'react';
import {
  User, Eye, EyeOff, Lock, ArrowRight, ArrowLeft, Wrench, ShieldCheck, AlertTriangle, Stethoscope, Handshake,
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
  @keyframes illus-float { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-8px); } }
  @keyframes decor-float { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-7px) scale(1.04); } }
  @keyframes bg-drift { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(14px, -10px); } }
  @keyframes glow-pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 0.6; } }
  .login-card-wrap { width: 100%; animation: login-card-in .5s ease both; }
  @media (min-width: 1024px) { .login-card-wrap { width: 82%; max-width: 1180px; } }
  .login-illus { animation: illus-float 5.5s ease-in-out infinite; }
  .login-decor { animation: decor-float 6.5s ease-in-out infinite; }
  .login-glow { animation: glow-pulse 5s ease-in-out infinite; }
  .login-bg-blob { animation: bg-drift 16s ease-in-out infinite; }
  .login-field-in { animation: login-field-in .5s ease both; }
  .login-input { background: #F8FAFC; border-color: #E2E8F0; }
  .login-input:hover { border-color: #CBD5E1; }
  .login-input:focus { background: #FFFFFF; box-shadow: 0 0 0 3px rgba(47,143,209,0.16); border-color: #2F8FD1; }
  .login-btn-primary { background: linear-gradient(135deg, #173B6C 0%, #2F8FD1 60%, #3CAA55 130%); box-shadow: 0 16px 32px -14px rgba(23,59,108,0.45); transition: filter 250ms ease, transform 250ms ease, box-shadow 250ms ease; }
  .login-btn-primary:hover { filter: brightness(1.08); box-shadow: 0 20px 36px -14px rgba(23,59,108,0.55); }
  .login-btn-primary:hover .login-btn-arrow { transform: translateX(3px); }
  .login-btn-primary:active { transform: scale(0.98); }
  .login-btn-arrow { transition: transform 200ms ease; }
  .login-btn-report { background: linear-gradient(135deg, #F59E0B 0%, #D97706 100%); box-shadow: 0 12px 24px -10px rgba(217,119,6,0.4); }
  .login-btn-report:hover { filter: brightness(1.06); box-shadow: 0 16px 28px -10px rgba(217,119,6,0.5); }
  .login-fast { transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease, background-color 200ms ease, color 200ms ease; }
  .login-dotgrid { background-image: radial-gradient(circle, #17417a20 1px, transparent 1px); background-size: 26px 26px; }
  @media (prefers-reduced-motion: reduce) {
    .login-illus, .login-decor, .login-glow, .login-bg-blob, .login-card-wrap, .login-field-in { animation: none; }
  }
`;
// `modulo`: el área elegida en la landing ('biomedica' | 'rrhh' | 'ambiental'). Cada módulo
// tiene su propia identidad visual completa en el panel izquierdo (paleta, íconos de la
// constelación, insignia central) — mismo principio de "protagonismo real" que ya se aplicó
// a Biomédica y RRHH, extendido a Gestión Ambiental en vez de reutilizar la de Biomédica.
const TEMAS = {
  biomedica: {
    titulo: 'de Equipos Biomédicos', nombre: 'CMMS BIOMÉDICA',
    fondoPanel: 'linear-gradient(160deg, #D7E6EF 0%, #B9D1E0 50%, #A9C3D4 100%)',
    colorBienvenido: '#173B6C', colorTitulo: '#173B6C', colorLinea: '#173B6C',
    glow: 'radial-gradient(circle, rgba(255,255,255,0.4) 0%, rgba(23,59,108,0.08) 55%, transparent 75%)',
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
    titulo: 'del Talento Humano', nombre: 'GESTIÓN HUMANA',
    fondoPanel: 'linear-gradient(160deg, #E9D4BE 0%, #D8B894 50%, #C9A478 100%)',
    colorBienvenido: '#9A3412', colorTitulo: '#7C2D12', colorLinea: '#9A3412',
    glow: 'radial-gradient(circle, rgba(249,255,255,0.4) 0%, rgba(154,52,18,0.08) 55%, transparent 75%)',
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
    titulo: 'Ambiental', nombre: 'GESTIÓN AMBIENTAL',
    fondoPanel: 'linear-gradient(160deg, #D7ECD9 0%, #BBDCC0 50%, #9FCCA8 100%)',
    colorBienvenido: '#166534', colorTitulo: '#14532D', colorLinea: '#166534',
    glow: 'radial-gradient(circle, rgba(240,253,244,0.4) 0%, rgba(22,101,52,0.08) 55%, transparent 75%)',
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

export default function LoginScreen({ notice, onLogin, onReportarFalla, onBack, modulo = 'biomedica' }) {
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

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: user.trim(), pass, remember }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Usuario o contraseña incorrectos');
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
      style={{ fontFamily: "'IBM Plex Sans', sans-serif", background: 'linear-gradient(160deg, #EAF5FB 0%, #F4FAF6 45%, #FFFFFF 75%, #EEF8F1 100%)' }}>
      <style>{LOGIN_SCREEN_STYLES}</style>

      {/* Fondo ambiental de toda la pantalla — degradado institucional + formas
          translúcidas a la deriva + patrón de puntos muy discreto (profundidad sin ruido) */}
      <div className="absolute inset-0 pointer-events-none login-dotgrid opacity-40" aria-hidden="true" />
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="login-bg-blob absolute rounded-full" style={{ width: '30rem', height: '30rem', top: '-12rem', left: '-8rem', background: '#2F8FD1', opacity: 0.16, filter: 'blur(90px)' }} />
        <div className="login-bg-blob absolute rounded-full" style={{ width: '26rem', height: '26rem', bottom: '-10rem', right: '-6rem', background: '#3CAA55', opacity: 0.14, filter: 'blur(90px)', animationDelay: '2s' }} />
        <div className="login-bg-blob absolute rounded-full" style={{ width: '18rem', height: '18rem', bottom: '10%', left: '8%', background: '#6EC6EA', opacity: 0.12, filter: 'blur(80px)', animationDelay: '4s' }} />
      </div>

      <div className="login-card-wrap flex flex-col lg:flex-row bg-white overflow-hidden relative" style={{ borderRadius: 28, boxShadow: '0 30px 70px -20px rgba(15,23,42,0.25)' }}>

        {/* LADO IZQUIERDO — fondo más saturado (gris azulado para Biomédica, gris cálido para
            Gestión Humana) y texto centrado, para acercarse a la referencia que pidió el
            usuario: menos "panel blanco con formas pastel" y más una superficie propia donde
            la red de íconos y la tarjeta de empresas destacan por contraste real. */}
        <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden flex-col justify-between items-center text-center gap-6 p-10"
          style={{ background: tema.fondoPanel }}>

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
              <div className="login-glow absolute rounded-full" style={{ width: 342, height: 342, left: '50%', top: '44%', transform: 'translate(-50%, -50%)', background: tema.glow }} aria-hidden="true" />

              {/* líneas de la red — una por ícono, del centro a su posición en la órbita */}
              <svg className="absolute inset-0 w-full h-full opacity-70" aria-hidden="true">
                {DECOR_ICONS.map((_, i) => {
                  const { x, y } = posOrbita(i, DECOR_ICONS.length);
                  return <line key={i} x1="50%" y1="46%" x2={`calc(50% + ${x}px)`} y2={`calc(46% + ${y}px)`} stroke={tema.colorLinea} strokeWidth="1" />;
                })}
              </svg>

              {DECOR_ICONS.map(({ Icon, size, color }, i) => {
                const { x, y } = posOrbita(i, DECOR_ICONS.length);
                return (
                  <div key={i} className="absolute" style={{ left: `calc(50% + ${x}px)`, top: `calc(46% + ${y}px)`, marginLeft: -size / 2, marginTop: -size / 2, animationDelay: `${(i * 0.35).toFixed(2)}s` }}>
                    {/* acabado "vidriado": degradado radial con brillo arriba-izquierda + sombra interna abajo, en vez de un relleno plano */}
                    <div className="login-decor rounded-full flex items-center justify-center" style={{
                      width: size, height: size,
                      background: `radial-gradient(circle at 32% 28%, #ffffff 0%, ${color}33 38%, ${color}1F 100%)`,
                      boxShadow: `0 10px 18px -8px ${color}55, inset 0 2px 3px rgba(255,255,255,0.8), inset 0 -4px 7px ${color}40`,
                      border: `1px solid ${color}30`,
                    }}>
                      <Icon size={size * 0.5} style={{ color }} strokeWidth={1.6} />
                    </div>
                  </div>
                );
              })}

              <div className="login-illus absolute inset-0 flex items-center justify-center z-10" style={{ top: '-4%' }}>
                <span className="relative flex items-center justify-center w-full h-full" style={{
                  width: 206, height: 206, borderRadius: 46,
                  background: tema.insigniaFondo,
                  boxShadow: `0 26px 50px -22px ${tema.insigniaSombra}, inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -8px 16px rgba(0,0,0,0.06)`,
                  border: '1.5px solid rgba(255,255,255,0.85)',
                }}>
                  <ModuloIcon size={90} color={tema.insigniaColorIcono} strokeWidth={1.3} aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>

          {/* EMPRESAS DEL GRUPO — tarjeta blanca elevada (no una fila gris al fondo del
              formulario): así los logos se ven a color y con protagonismo real, igual que el
              resto de la identidad de esta pantalla. Solo de marca, ver LOGOS_GRUPO arriba. */}
          <div className="relative rounded-2xl bg-white p-5" style={{ boxShadow: '0 20px 40px -24px rgba(15,23,42,0.35)', border: '1px solid rgba(226,232,240,0.8)' }}>
            <p className="text-3xs uppercase tracking-wide text-slate-400 font-semibold text-center mb-3">Empresas del grupo</p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
              {LOGOS_GRUPO.map(({ nombre, src }) => (
                <img key={nombre} src={src} alt={nombre} title={nombre} style={{ height: 26, width: 'auto', objectFit: 'contain' }} />
              ))}
            </div>
          </div>
        </div>

        {/* LADO DERECHO — formulario */}
        <div className="w-full lg:w-1/2 flex flex-col justify-center p-8 sm:p-12">
          <div className="w-full max-w-sm mx-auto">
            {onBack && (
              <button type="button" onClick={onBack}
                className="login-fast inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold mb-5 -mt-1 hover:-translate-x-0.5"
                style={{ color: tema.colorAccion, borderColor: `${tema.colorAccion}40`, background: `${tema.colorAccion}0D` }}>
                <ArrowLeft size={14} /> Volver al inicio
              </button>
            )}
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

              <button type="submit" disabled={submitting} className="login-btn-primary w-full rounded-xl py-3 text-sm font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-70">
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
