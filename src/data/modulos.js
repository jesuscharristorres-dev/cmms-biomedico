// src/data/modulos.js
// Catálogo de módulos de la plataforma (lib/usuarios.js → MODULOS), con el mismo ícono y
// color de marca que cada módulo ya usa en su propia pantalla de login (LoginScreen.jsx →
// TEMAS). Único lugar donde vive esta lista: Administración → Usuarios y Administración →
// Empresas la reutilizan en vez de mantener cada una su propia copia.
import { Stethoscope, Handshake, Leaf } from 'lucide-react';

export const MODULOS_INFO = [
  { key: 'biomedica', label: 'Biomédica', icon: Stethoscope, color: '#173B6C' },
  { key: 'rrhh', label: 'Gestión Humana', icon: Handshake, color: '#C2410C' },
  { key: 'ambiental', label: 'Gestión Ambiental', icon: Leaf, color: '#15803D' },
];

// Módulos que pueden tener su propia lista de sedes, distinta de la base de la empresa
// (Biomédica) — ver lib/empresas.js → MODULOS_CON_SEDES_PROPIAS, con la misma lista.
export const MODULOS_CON_SEDES_PROPIAS = MODULOS_INFO.filter((m) => m.key !== 'biomedica');
