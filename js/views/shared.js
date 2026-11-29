// Piezas de interfaz compartidas entre vistas.
import { store } from '../core/store.js';
import { go } from '../core/app.js';
import { statusInfo } from '../core/schema.js';
import { PLATFORMS, byId } from '../services/methodology.js';
import { icon, toast, badge } from '../core/ui.js';
import { esc } from '../core/utils.js';
import { aiAvailable } from '../services/ai.js';
import { openIdeaNote } from './idea-note.js';

// Pasos del flujo para Inicio y para filtrar Contenidos (?g=…). Cada paso agrupa una o más etapas.
export const FLOW_STEPS = [
  { id: 'ideas', name: 'Ideas', statuses: ['idea', 'aprobada'] },
  { id: 'guion', name: 'Guion', statuses: ['guion', 'guion_aprobado'] },
  { id: 'grabar', name: 'Por grabar', statuses: ['por_grabar'] },
  { id: 'editar', name: 'Por editar', statuses: ['grabado'] },
  { id: 'publicar', name: 'Por publicar', statuses: ['listo', 'calendarizado'] },
  { id: 'publicado', name: 'Publicados', statuses: ['publicado', 'analizado'] },
];

export const statusBadge = (s) => { const i = statusInfo(s); return badge(i.name, i.color, 'dot'); };
export function brandTag(brandId) {
  const b = store.get('brands', brandId) || store.getAny('brands', brandId);
  return b ? `<span class="btag"><span class="brand-dot" style="background:${esc(b.color)}"></span><span class="small">${esc(b.name)}</span></span>` : '';
}
export const platformLabel = (id) => byId(PLATFORMS, id)?.name || id || '—';
export const platformShort = (id) => ({ tiktok: 'TT', instagram: 'IG', facebook: 'FB', youtube: 'YT', youtube_long: 'YT Largo', linkedin: 'IN' }[id] || id);

export function pageHeader({ title, sub = '', actions = '', crumbs = '' }) {
  return `<div class="page-h"><div>${crumbs ? `<div class="crumbs">${crumbs}</div>` : ''}<h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="actions">${actions}</div></div>`;
}

export function openIdeaModal({ idea = null, preset = {}, onSaved } = {}) {
  return openIdeaNote({ idea, lane: preset.lane || 'review', onSaved });
}

export function aiGuard() {
  const a = aiAvailable();
  if (!a.ok) { toast(a.reason, 'error', { action: { label: 'Ajustes', fn: () => go('/ajustes/ia') } }); return false; }
  return true;
}

export function filterBar(filters, values) {
  const search = filters.filter((f) => f.type === 'search'); const sels = filters.filter((f) => f.type !== 'search');
  const active = sels.filter((f) => values[f.name] && values[f.name] !== f.def).length;
  const wide = typeof matchMedia === 'function' && matchMedia('(min-width: 761px)').matches;
  const sel = (f) => `<select class="input input-sm" name="${f.name}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: todas</option>${f.options.map((o) => `<option value="${esc(o.value)}" ${String(values[f.name] ?? '') === String(o.value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
  // En celular los filtros quedan dentro de un botón "Filtros"; en escritorio siempre visibles.
  return `<div class="filterbar">${search.map((f) => `<label class="searchbox">${icon('search', 'ic-sm')}<input class="input input-sm" type="search" name="${f.name}" value="${esc(values[f.name] || '')}" placeholder="${esc(f.placeholder || 'Buscar…')}" aria-label="Buscar"></label>`).join('')}
    ${sels.length ? `<details class="fdet" ${wide || active ? 'open' : ''}><summary class="btn btn-sm">${icon('filter', 'ic-sm')}Filtros${active ? ` <em>${active}</em>` : ''}</summary><div class="fdet-b">${sels.map(sel).join('')}</div></details>` : ''}</div>`;
}
