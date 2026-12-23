// Ajustes del dispositivo. No contienen claves de Gemini (esas viven en Apps Script o, en modo
// desarrollo, solo en sessionStorage durante la sesión del navegador).
import { emit } from './events.js';

const KEY = 'cs.settings';
const DEFAULTS = {
  syncUrl: '', token: '', autoSync: true,
  aiMode: 'proxy', // proxy | direct | off
  // Proveedores de IA en orden: si uno falla, responde el siguiente (ver js/services/ai.js).
  aiChain: null, // null = valor por defecto (groq, gemini, openrouter, cerebras)
  aiModels: {}, // modelo por proveedor ("auto" = el mejor disponible en la cuenta)
  aiProvider: 'gemini', // antiguo: proveedor único (se migra a aiChain)
  model: 'gemini-flash-latest', modelClaude: 'claude-opus-5-5', temperature: 0.9,
  claudeCodeTasks: [], // tareas que resuelve Claude Code en tu computadora (ver js/services/claudecode.js)
  aiDailyLimit: 150, theme: 'light', currentBrand: '', userName: '',
};

function read() {
  let s;
  try { s = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { s = { ...DEFAULTS }; }
  // Migración: antes había un solo proveedor. Quien usaba Claude lo conserva primero.
  if (!Array.isArray(s.aiChain) || !s.aiChain.length) {
    s.aiChain = s.aiProvider === 'claude' ? ['claude', 'groq', 'gemini', 'openrouter', 'cerebras'] : ['groq', 'gemini', 'openrouter', 'cerebras'];
  }
  // v3 (diseño nuevo, claro y ordenado): el tema claro pasa a ser el predeterminado una sola vez; luego respeta lo que elijas.
  if ((s.uiVersion || 0) < 3) { s.theme = 'light'; s.uiVersion = 3; }
  return s;
}
let current = read();

export const settings = {
  get: (k) => (k ? current[k] : { ...current }),
  set(patch) {
    current = { ...current, ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* modo privado */ }
    emit('settings', current);
  },
  // Clave directa (solo desarrollo local): sessionStorage, se borra al cerrar el navegador.
  getDirectKey() { try { return sessionStorage.getItem('cs.gk') || ''; } catch { return ''; } },
  setDirectKey(v) { try { v ? sessionStorage.setItem('cs.gk', v) : sessionStorage.removeItem('cs.gk'); } catch { /* */ } },
};

// «Según el sistema» se resuelve a claro u oscuro para que apliquen los mismos estilos que al elegirlo a mano.
const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
darkQuery?.addEventListener?.('change', () => { if (settings.get('theme') === 'system') applyTheme(); });

export function applyTheme() {
  const t = settings.get('theme');
  const resolved = t === 'system' ? (darkQuery?.matches ? 'dark' : 'light') : t;
  document.documentElement.setAttribute('data-theme', resolved);
  // La barra del teléfono toma el fondo del tema elegido, aunque el sistema esté en el otro.
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = bg; });
}
