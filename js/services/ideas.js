// Ideas como post-it: columnas del tablero (Algún día → En valoración → Aprobadas) y sus referencias.
// No cambia el esquema de Google Sheets (no hay que volver a implementar Apps Script):
//  · Aprobadas = estado «aprobada».
//  · Algún día = estado «idea» con prioridad 3 (Baja). En valoración = estado «idea» con otra prioridad.
//  · Referencias = filas de la tabla «Referencias» con ideaId (tipo link | nota | imagen).
//    Una imagen subida se guarda en «Recursos» (solo en este dispositivo) y la referencia apunta a «asset:ID».
import { store } from '../core/store.js';
import { statusIndex } from '../core/schema.js';
import { setStatus } from './workflow.js';
import { PLATFORMS } from './methodology.js';

export const SOMEDAY_PRIORITY = 3;
export const LANES = [
  { id: 'someday', name: 'Algún día', desc: 'Ideas en el tintero', hint: 'Ideas en el tintero para más adelante', color: '#94a3b8' },
  { id: 'review', name: 'En valoración', desc: 'Potenciales de aprobación', hint: 'Ideas potenciales de aprobación', color: '#f59e0b' },
  { id: 'approved', name: 'Aprobadas', desc: 'Listas para desarrollar', hint: 'Ideas que se van a desarrollar', color: '#10b981' },
];

export function laneOf(idea) {
  if (!idea) return null;
  if (idea.status === 'aprobada') return 'approved';
  if (idea.status === 'idea') return Number(idea.priority) === SOMEDAY_PRIORITY ? 'someday' : 'review';
  return null;
}
/** Ideas aprobadas que ya pasaron a desarrollo (guion, grabación, edición, publicación o análisis). */
export function isDeveloped(idea) {
  if (!idea || idea.status === 'descartada') return false;
  return statusIndex(idea.status) > statusIndex('aprobada');
}
export function hasPlatform(idea) {
  return Array.isArray(idea?.platforms) && idea.platforms.filter(Boolean).length > 0;
}
export const laneInfo = (id) => LANES.find((l) => l.id === id) || LANES[1];
export const laneIdeas = (brandId) => store.all('ideas', { brandId }).filter((i) => laneOf(i));
export const developedIdeas = (brandId) => store.all('ideas', { brandId }).filter(isDeveloped).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
export const reviewCount = (brandId) => store.all('ideas', { brandId }).filter((i) => laneOf(i) === 'review').length;

/** Agrupa ideas por su red social principal conservando el orden por fecha (más recientes primero). */
export function groupIdeasByPlatform(ideas) {
  const sorted = [...(ideas || [])].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const map = new Map();
  for (const idea of sorted) {
    const pid = (Array.isArray(idea.platforms) && idea.platforms.find(Boolean)) || '_none';
    if (!map.has(pid)) map.set(pid, []);
    map.get(pid).push(idea);
  }
  const order = PLATFORMS.map((p) => p.id);
  const groups = [];
  for (const pid of order) {
    if (map.has(pid)) {
      const info = PLATFORMS.find((p) => p.id === pid);
      groups.push({ id: pid, name: info?.name || pid, items: map.get(pid) });
      map.delete(pid);
    }
  }
  for (const [pid, items] of map.entries()) {
    if (pid === '_none') continue;
    groups.push({ id: pid, name: pid, items });
  }
  if (map.has('_none')) groups.push({ id: '_none', name: 'Sin red asignada', items: map.get('_none') });
  return groups;
}

/** Datos para crear una idea en una columna. */
export function laneFields(lane) {
  if (lane === 'approved') return { status: 'aprobada', priority: 2 };
  return { status: 'idea', priority: lane === 'someday' ? SOMEDAY_PRIORITY : 2 };
}

export async function moveToLane(ideaId, lane) {
  const idea = store.get('ideas', ideaId);
  if (!idea || laneOf(idea) === lane) return idea;
  if (lane === 'approved') return approveIdea(ideaId);
  const priority = lane === 'someday' ? SOMEDAY_PRIORITY : 2;
  if (idea.status !== 'idea') await setStatus(ideaId, 'idea', lane === 'someday' ? 'A «Algún día»' : 'A «En valoración»');
  return store.update('ideas', ideaId, { priority });
}

export async function approveIdea(ideaId) {
  const idea = store.get('ideas', ideaId);
  if (!idea) return null;
  if (!hasPlatform(idea)) throw new Error('Asigna al menos una red social antes de aprobar la idea.');
  if (Number(idea.priority) === SOMEDAY_PRIORITY) await store.update('ideas', ideaId, { priority: 2 }, { silent: true });
  return setStatus(ideaId, 'aprobada', 'Idea aprobada');
}

// ---------- Referencias ----------
export const ideaRefs = (ideaId) => store.filter('references', (r) => r.ideaId === ideaId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export function refImage(ref) {
  if (ref.kind !== 'imagen') return '';
  if (String(ref.url).startsWith('asset:')) return store.get('assets', ref.url.slice(6))?.dataUrl || '';
  return ref.url || '';
}
export async function addRef(idea, { kind, url = '', notes = '', title = '' }) {
  return store.create('references', { brandId: idea.brandId, ideaId: idea.id, kind, title, url, metrics: '', notes });
}
export async function addImageRef(idea, file) {
  const dataUrl = await shrinkImage(file);
  const asset = await store.create('assets', { brandId: idea.brandId, kind: 'imagen', name: file.name || 'imagen', url: '', dataUrl, notes: `Referencia de la idea ${idea.id}` });
  return addRef(idea, { kind: 'imagen', url: `asset:${asset.id}`, title: file.name || '' });
}
export async function removeRef(ref) {
  if (String(ref.url).startsWith('asset:')) await store.remove('assets', ref.url.slice(6)).catch(() => {});
  return store.remove('references', ref.id);
}
/** Texto de las referencias para la IA (las imágenes solo se nombran). */
export function refsForAi(ideaId) {
  return ideaRefs(ideaId).map((r) => (r.kind === 'nota' ? `Nota: ${r.notes}` : r.kind === 'imagen' ? `Imagen de referencia${r.title ? `: ${r.title}` : ''}${r.url && !r.url.startsWith('asset:') ? ` (${r.url})` : ''}` : `Enlace: ${r.url}${r.notes ? ` — ${r.notes}` : ''}`));
}

/** Reduce una imagen a máx. 1000 px en JPEG para no llenar el almacenamiento del navegador. */
export function shrinkImage(file, max = 1000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}
