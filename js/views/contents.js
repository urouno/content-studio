// Contenidos: tarjetas de ideas aprobadas con barra segmentada de 4 pasos,
// filtros por etapa, formato y red social, identificación visual por color/icono y paginación.
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { on } from '../core/events.js';
import { statusIndex } from '../core/schema.js';
import { icon, emptyState } from '../core/ui.js';
import { esc, fmtDate, fmtRelative, todayISO } from '../core/utils.js';
import { PLATFORMS, lengthModeFor } from '../services/methodology.js';
import { pageHeader, platformShort, FLOW_STEPS } from './shared.js';
import { progressOf } from '../services/workflow.js';

export const PAGE_SIZE = 12;

export const STAGES = [
  { id: 'all', label: 'Todos', icon: 'grid', color: 'var(--accent)', statuses: null },
  { id: 'idea', label: 'Sin guion', icon: 'bulb', color: '#94a3b8', statuses: ['aprobada'], tab: 'estrategia' },
  { id: 'guion', label: 'Guion', icon: 'edit', color: '#6366f1', statuses: ['guion', 'guion_aprobado'], tab: 'guion' },
  { id: 'grabacion', label: 'Grabación', icon: 'camera', color: '#06b6d4', statuses: ['por_grabar'], tab: 'grabacion' },
  { id: 'edicion', label: 'Edición', icon: 'scissors', color: '#f43f5e', statuses: ['grabado'], tab: 'edicion' },
  { id: 'publicacion', label: 'Publicación', icon: 'send', color: '#8b5cf6', statuses: ['listo', 'calendarizado'], tab: 'publicar' },
  { id: 'publicado', label: 'Publicados', cardLabel: 'Publicado', icon: 'check', color: '#10b981', statuses: ['publicado', 'analizado'], tab: 'resultados' },
];

export function stageOf(status) {
  return STAGES.find((s) => s.statuses && s.statuses.includes(status)) || STAGES[1];
}

export function paginate(items, page = 1, pageSize = PAGE_SIZE) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const start = (cur - 1) * pageSize;
  const slice = items.slice(start, start + pageSize);
  return { items: slice, page: cur, totalPages, total, from: total ? start + 1 : 0, to: Math.min(total, start + slice.length) };
}

const state = { q: '', platform: '', format: '', stage: 'all', page: 1 };

function ringSvg(pct, size = 56) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  const color = pct === 100 ? 'var(--ok)' : 'var(--accent)';
  return `<div class="ring-wrap" style="--rs:${size}px" aria-label="${pct} % de avance en producción">
    <svg viewBox="0 0 52 52"><circle class="ring-bg" cx="26" cy="26" r="${r}"/><circle class="ring-fg" cx="26" cy="26" r="${r}" style="stroke:${color};stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${off.toFixed(1)}"/></svg>
    <span class="mono-meta">${pct}%</span>
  </div>`;
}

export function render(mainEl, { query }) {
  const main = document.createElement('div'); mainEl.append(main);
  // Compatibilidad con enlaces del panel (?g=guion, ?g=grabar, ?st=…).
  const fromG = { ideas: 'idea', guion: 'guion', proceso: 'grabacion', grabar: 'grabacion', editar: 'edicion', publicar: 'publicacion', publicado: 'publicado' };
  if (query.g && fromG[query.g]) { state.stage = fromG[query.g]; state.page = 1; }
  else if (query.st) { const g = FLOW_STEPS.find((f) => f.statuses.includes(query.st))?.id; state.stage = (g && fromG[g]) || 'all'; state.page = 1; }
  else { state.stage = 'all'; }

  const draw = () => {
    const bId = app.brandId;
    const today = todayISO();
    const all = store.all('ideas', { brandId: bId }).filter((i) => statusIndex(i.status) >= statusIndex('aprobada'));
    const enriched = all.map((i) => {
      const p = progressOf(i);
      const st = stageOf(i.status);
      const mode = lengthModeFor({ lengthMode: i.pitch?.lengthMode, platform: (i.platforms || [])[0], structureId: i.format }) === 'largo' ? 'largo' : 'corto';
      const cal = store.filter('calendar', (x) => x.ideaId === i.id).sort((a, b) => a.date.localeCompare(b.date))[0];
      return { i, p, st, mode, cal };
    });

    const q = state.q.trim().toLowerCase();
    // Más recientemente editado arriba; más antiguo sin abrir abajo.
    const rows = enriched
      .filter(({ i, st, mode }) => {
        if (state.stage !== 'all' && st.id !== state.stage) return false;
        if (state.format && mode !== state.format) return false;
        if (state.platform && !(i.platforms || []).includes(state.platform)) return false;
        if (q && !`${i.title} ${i.notes || ''}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => (b.i.updatedAt || b.i.createdAt || '').localeCompare(a.i.updatedAt || a.i.createdAt || ''));

    const pg = paginate(rows, state.page, PAGE_SIZE);
    state.page = pg.page;

    const pendingCount = enriched.filter(({ p }) => !p.started).length;
    const started = enriched.filter(({ p }) => p.started);
    const doneCount = enriched.filter(({ p }) => p.pct === 100).length;
    const inProdCount = started.length - doneCount;
    const readyCount = enriched.filter(({ i }) => ['listo', 'calendarizado'].includes(i.status)).length;
    const avgPct = started.length ? Math.round(started.reduce((s, x) => s + x.p.pct, 0) / started.length) : 0;

    const stageCounts = Object.fromEntries(STAGES.map((s) => [s.id, s.id === 'all' ? enriched.length : enriched.filter((x) => x.st.id === s.id).length]));
    const hasFilters = state.stage !== 'all' || !!state.format || !!state.platform || !!q;

    main.innerHTML = `${pageHeader({ title: 'Contenidos' })}
      <section class="card ct-hero">
        <div class="ct-hero-l">
          <h2>Contenidos en marcha</h2>
          <p class="small muted">${inProdCount} en producción${pendingCount ? ` · ${pendingCount} sin guion` : ''} · ${readyCount} lista${readyCount === 1 ? '' : 's'} para publicar · ${doneCount} publicada${doneCount === 1 ? '' : 's'}</p>
        </div>
        ${ringSvg(avgPct, 60)}
      </section>

      <div class="ct-filters">
        <div class="pill-row" role="tablist" aria-label="Filtrar por etapa">
          ${STAGES.map((s) => `<button type="button" role="tab" class="fpill ${state.stage === s.id ? 'on' : ''}" aria-selected="${state.stage === s.id}" data-stage="${s.id}" style="--sc:${s.color}">
            ${s.id !== 'all' ? `<i class="fpill-dot"></i>` : ''}${esc(s.label)}<span class="mono-meta">${stageCounts[s.id]}</span>
          </button>`).join('')}
        </div>
        <div class="ct-controls">
          <label class="searchbox">${icon('search', 'ic-sm')}<input class="input input-sm" type="search" data-q value="${esc(state.q)}" placeholder="Buscar contenido…" aria-label="Buscar contenido"></label>
          <select class="input input-sm" data-format aria-label="Filtrar por formato">
            <option value="">Todos los formatos</option>
            <option value="corto" ${state.format === 'corto' ? 'selected' : ''}>Formato corto</option>
            <option value="largo" ${state.format === 'largo' ? 'selected' : ''}>Formato largo</option>
          </select>
          <select class="input input-sm" data-platform aria-label="Filtrar por red social">
            <option value="">Todas las redes</option>
            ${PLATFORMS.map((p) => `<option value="${p.id}" ${state.platform === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select>
          ${hasFilters ? '<button type="button" class="btn btn-sm btn-ghost" data-clear>Limpiar</button>' : ''}
        </div>
      </div>

      ${pg.items.length ? `<div class="ct-grid">${pg.items.map(({ i, p, st, mode, cal }) => {
        const isPending = !p.started;
        const isDone = p.pct === 100;
        const isLate = !!(cal && !isDone && cal.status !== 'publicado' && cal.date < today);
        const doneSteps = p.steps.filter((s) => s.done).length;
        const stepNum = Math.min(4, doneSteps + (isDone ? 0 : 1));
        const stageLabel = isPending ? 'Idea · sin guion' : isDone ? 'Publicado' : (p.next ? `En ${p.next.label.toLowerCase()}` : 'En curso');
        const plats = (i.platforms || []).filter(Boolean);
        const dur = Number(i.pitch?.durationSec) ? (i.pitch.durationSec >= 90 ? `${Math.round(i.pitch.durationSec / 60)}m` : `${i.pitch.durationSec}s`) : '';
        const targetTab = st.tab || 'estrategia';

        return `<article class="card ct-card ${isDone ? 'is-done' : ''} ${isPending ? 'is-pending' : ''}" style="--stage-c:${st.color}" data-id="${i.id}">
          <div class="ct-card-top">
            <span class="ct-stage-pill" style="--sc:${st.color}">${icon(st.icon, 'ic-sm')}${esc(st.cardLabel || st.label)}</span>
            <span class="fmt-pill ${mode === 'largo' ? 'fmt-long' : 'fmt-short'}">${mode === 'largo' ? 'Largo' : 'Corto'}</span>
            ${plats.map((pl) => `<span class="plat-pill plat-${esc(pl)}">${esc(platformShort(pl))}</span>`).join('')}
            ${dur ? `<span class="mono-meta xs muted">${esc(dur)}</span>` : ''}
            <span class="xs muted ct-age">${esc(fmtRelative(i.updatedAt))}</span>
          </div>
          <h3 class="ct-card-t"><a href="#/contenido/${i.id}/${targetTab}">${esc(i.title)}</a></h3>
          ${cal && !isDone ? `<p class="xs ${isLate ? 'ct-sched is-late' : 'muted ct-sched'}">${icon(isLate ? 'alert' : 'calendar', 'ic-sm')}Programado para ${esc(fmtDate(cal.date))}${isLate ? ' · retrasado' : ''}</p>` : ''}
          <div class="ct-prog-box ${isDone ? 'is-done' : ''} ${isPending ? 'is-pending' : ''}">
            <div class="ct-prog-h">
              <span class="ct-prog-st">${isPending ? esc(stageLabel) : `<b class="mono-meta">${p.pct}%</b> · ${esc(stageLabel)}`}</span>
              <span class="mono-meta xs muted">${isPending ? 'Pega el guion para iniciar' : isDone ? 'Completado' : `Paso ${stepNum} de 4`}</span>
            </div>
            <div class="seg4" aria-label="Avance en 4 pasos">
              ${p.steps.map((step) => `<div class="seg4-item ${step.done ? 'done' : step.current ? 'cur' : ''}"><i></i><span>${esc(step.label)}</span></div>`).join('')}
            </div>
          </div>
          <div class="ct-card-f">
            <button type="button" class="btn ct-cta" data-go="/contenido/${i.id}/${targetTab}">${icon(isDone ? 'chart' : 'arrow', 'ic-sm')}${isDone ? 'Ver detalle' : 'Trabajar'}</button>
          </div>
        </article>`;
      }).join('')}</div>
      ${paginationBar(pg)}` : `<div class="card">${emptyState(all.length ? 'Nada coincide con los filtros' : 'Aún no hay ideas aprobadas', all.length ? 'Prueba con otra etapa, formato o red social.' : 'Aprueba una idea en «Ideas» y aparecerá aquí para desarrollarla.', all.length ? '<button type="button" class="btn btn-sm" data-clear>Limpiar filtros</button>' : `<a class="btn btn-primary" href="#/ideas">${icon('bulb')}Ir a Ideas</a>`, 'film')}</div>`}`;

    main.querySelectorAll('[data-stage]').forEach((b) => b.addEventListener('click', () => { state.stage = b.dataset.stage; state.page = 1; draw(); }));
    main.querySelector('[data-format]')?.addEventListener('change', (e) => { state.format = e.target.value; state.page = 1; draw(); });
    main.querySelector('[data-platform]')?.addEventListener('change', (e) => { state.platform = e.target.value; state.page = 1; draw(); });
    main.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', () => { state.stage = 'all'; state.format = ''; state.platform = ''; state.q = ''; state.page = 1; draw(); }));
    main.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => { state.page = Number(b.dataset.page); draw(); main.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    const qi = main.querySelector('[data-q]');
    qi?.addEventListener('input', () => {
      state.q = qi.value;
      state.page = 1;
      clearTimeout(draw._t);
      draw._t = setTimeout(() => { draw(); const s = main.querySelector('[data-q]'); s?.focus(); s?.setSelectionRange(s.value.length, s.value.length); }, 250);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); go(b.dataset.go); }));
    main.querySelectorAll('.ct-card').forEach((card) => card.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      const item = store.get('ideas', card.dataset.id);
      const tab = stageOf(item?.status).tab || 'estrategia';
      go(`/contenido/${card.dataset.id}/${tab}`);
    }));
  };

  draw();
  const off1 = on('change', (p) => { if (!p?.remote) draw(); });
  const off2 = on('brand', () => { state.page = 1; draw(); });
  return () => { clearTimeout(draw._t); off1(); off2(); };
}

function paginationBar(pg) {
  if (pg.totalPages <= 1) return '';
  const pages = [];
  for (let p = 1; p <= pg.totalPages; p++) {
    if (p === 1 || p === pg.totalPages || Math.abs(p - pg.page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  return `<nav class="ct-pager" aria-label="Paginación de contenidos">
    <span class="xs muted mono-meta">Mostrando ${pg.from}–${pg.to} de ${pg.total}</span>
    <div class="ct-pager-btns">
      <button type="button" class="btn btn-sm" data-page="${pg.page - 1}" ${pg.page <= 1 ? 'disabled' : ''}>${icon('left', 'ic-sm')}Anterior</button>
      ${pages.map((p) => (p === '…'
        ? '<span class="ct-pager-gap">…</span>'
        : `<button type="button" class="btn btn-sm ${p === pg.page ? 'btn-primary' : 'btn-ghost'}" data-page="${p}" aria-current="${p === pg.page ? 'page' : 'false'}">${p}</button>`)).join('')}
      <button type="button" class="btn btn-sm" data-page="${pg.page + 1}" ${pg.page >= pg.totalPages ? 'disabled' : ''}>Siguiente${icon('right', 'ic-sm')}</button>
    </div>
  </nav>`;
}
