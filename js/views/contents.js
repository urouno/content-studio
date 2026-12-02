// Contenidos: tarjetas de ideas aprobadas con barra segmentada de 4 pasos y CTA directo al siguiente paso.
// Avance en 4 pasos: Guion, Grabación, Edición y Publicación (ver progressOf en workflow.js).
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { on } from '../core/events.js';
import { statusIndex } from '../core/schema.js';
import { icon, emptyState } from '../core/ui.js';
import { esc, fmtDate, fmtRelative } from '../core/utils.js';
import { PLATFORMS, lengthModeFor } from '../services/methodology.js';
import { pageHeader, platformShort, FLOW_STEPS } from './shared.js';
import { progressOf, PROCESS_STEPS } from '../services/workflow.js';

const state = { q: '', platform: '', pill: 'all', step: '' };

const NEXT_CTA = {
  guion: { label: 'Escribir o aprobar guion', icon: 'edit', tab: 'guion', cls: 'btn-primary' },
  grabacion: { label: 'Iniciar grabación', icon: 'camera', tab: 'grabacion', cls: 'btn-primary' },
  edicion: { label: 'Pasar a edición', icon: 'film', tab: 'edicion', cls: 'btn-primary' },
  publicacion: { label: 'Programar publicación', icon: 'send', tab: 'publicar', cls: 'btn-primary' },
};

function ringSvg(pct, size = 56) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
  const color = pct === 100 ? 'var(--ok)' : 'var(--accent)';
  return `<div class="ring-wrap" style="--rs:${size}px" aria-label="${pct} % de avance global">
    <svg viewBox="0 0 52 52"><circle class="ring-bg" cx="26" cy="26" r="${r}"/><circle class="ring-fg" cx="26" cy="26" r="${r}" style="stroke:${color};stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${off.toFixed(1)}"/></svg>
    <span class="mono-meta">${pct}%</span>
  </div>`;
}

export function render(mainEl, { query }) {
  const main = document.createElement('div'); mainEl.append(main);
  // Compatibilidad con los enlaces del panel (?g=guion, ?g=proceso, ?st=…): si no viene filtro, limpia el anterior.
  const fromG = { ideas: 'guion', guion: 'guion', proceso: 'proceso', grabar: 'grabacion', editar: 'edicion', publicar: 'publicacion', publicado: 'hecho' };
  if (query.g && fromG[query.g]) { state.step = fromG[query.g]; state.pill = state.step === 'hecho' ? 'done' : 'all'; }
  else if (query.st) { const g = FLOW_STEPS.find((f) => f.statuses.includes(query.st))?.id; state.step = (g && fromG[g]) || ''; state.pill = 'all'; }
  else { state.step = ''; }

  const draw = () => {
    const bId = app.brandId;
    const all = store.all('ideas', { brandId: bId }).filter((i) => statusIndex(i.status) >= statusIndex('aprobada'));
    const enriched = all.map((i) => {
      const p = progressOf(i);
      const mode = lengthModeFor({ lengthMode: i.pitch?.lengthMode, platform: (i.platforms || [])[0], structureId: i.format }) === 'largo' ? 'largo' : 'corto';
      const cal = store.filter('calendar', (x) => x.ideaId === i.id).sort((a, b) => a.date.localeCompare(b.date))[0];
      return { i, p, mode, cal };
    });

    const q = state.q.trim().toLowerCase();
    const rows = enriched
      .filter(({ i, p, mode }) => {
        if (state.platform && !(i.platforms || []).includes(state.platform)) return false;
        if (q && !i.title.toLowerCase().includes(q)) return false;
        if (state.pill === 'pending' && i.status !== 'aprobada') return false;
        if (state.pill === 'corto' && mode !== 'corto') return false;
        if (state.pill === 'largo' && mode !== 'largo') return false;
        if (state.pill === 'active' && p.pct >= 100) return false;
        if (state.pill === 'done' && p.pct < 100) return false;
        if (state.step) {
          if (state.step === 'hecho') return !p.next;
          if (state.step === 'proceso') return ['por_grabar', 'grabado', 'listo'].includes(i.status);
          return p.next?.id === state.step;
        }
        return true;
      })
      .sort((a, b) => (a.p.pct === 100) - (b.p.pct === 100) || a.p.pct - b.p.pct || b.i.updatedAt.localeCompare(a.i.updatedAt));

    const pendingCount = enriched.filter(({ i }) => i.status === 'aprobada').length;
    const doneCount = enriched.filter(({ p }) => p.pct === 100).length;
    const readyCount = enriched.filter(({ i }) => ['listo', 'calendarizado'].includes(i.status)).length;
    const avgPct = enriched.length ? Math.round(enriched.reduce((s, x) => s + x.p.pct, 0) / enriched.length) : 0;

    const pills = [
      { id: 'all', label: 'Todos', count: enriched.length },
      { id: 'pending', label: 'Por desarrollar', count: pendingCount },
      { id: 'corto', label: 'Cortos', count: enriched.filter((x) => x.mode === 'corto').length },
      { id: 'largo', label: 'Largos', count: enriched.filter((x) => x.mode === 'largo').length },
      { id: 'active', label: 'En curso', count: enriched.filter((x) => x.p.pct < 100).length },
      { id: 'done', label: '100%', count: doneCount },
    ];

    const stepFilters = [
      { value: '', label: 'Cualquier paso' },
      ...PROCESS_STEPS.map((s) => ({ value: s.id, label: `Falta: ${s.label.toLowerCase()}` })),
      { value: 'proceso', label: 'En proceso (grabar/editar/publicar)' },
      { value: 'hecho', label: 'Terminados' },
    ];

    main.innerHTML = `${pageHeader({ title: 'Contenidos', sub: 'Producción activa de ideas aprobadas. El avance se actualiza solo.' })}
      <section class="card ct-hero">
        <div class="ct-hero-l">
          <span class="eyebrow">Producción activa</span>
          <h2>Contenidos en marcha</h2>
          <p class="small muted">${all.length} pieza${all.length === 1 ? '' : 's'} aprobada${all.length === 1 ? '' : 's'}${pendingCount ? ` · ${pendingCount} pendiente${pendingCount === 1 ? '' : 's'} por desarrollar` : ''} · ${readyCount} lista${readyCount === 1 ? '' : 's'} para publicar · ${doneCount} publicada${doneCount === 1 ? '' : 's'}</p>
        </div>
        ${ringSvg(avgPct, 60)}
      </section>

      <div class="ct-filters">
        <div class="pill-row" role="tablist" aria-label="Filtrar contenidos">
          ${pills.map((pl) => `<button type="button" role="tab" class="fpill ${state.pill === pl.id ? 'on' : ''}" aria-selected="${state.pill === pl.id}" data-pill="${pl.id}">${pl.label}<span class="mono-meta">${pl.count}</span></button>`).join('')}
        </div>
        <div class="ct-controls">
          <label class="searchbox">${icon('search', 'ic-sm')}<input class="input input-sm" type="search" data-q value="${esc(state.q)}" placeholder="Buscar contenido…" aria-label="Buscar contenido"></label>
          <select class="input input-sm" data-step aria-label="Filtrar por paso">${stepFilters.map((o) => `<option value="${o.value}" ${state.step === o.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>
          <select class="input input-sm" data-platform aria-label="Filtrar por plataforma"><option value="">Todas las redes</option>${PLATFORMS.map((p) => `<option value="${p.id}" ${state.platform === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
        </div>
      </div>

      ${rows.length ? `<div class="ct-grid">${rows.map(({ i, p, mode, cal }) => {
        const isPending = i.status === 'aprobada';
        const isDone = p.pct === 100;
        const doneSteps = p.steps.filter((s) => s.done).length;
        const stepNum = Math.min(4, doneSteps + (isDone ? 0 : 1));
        const nextKey = p.next?.id;
        const cta = isPending
          ? { label: 'Comenzar desarrollo', icon: 'sparkle', tab: 'estrategia', cls: 'btn-primary' }
          : isDone
            ? { label: 'Ver métricas', icon: 'chart', tab: 'resultados', cls: 'btn-ok' }
            : (NEXT_CTA[nextKey] || { label: 'Abrir ficha', icon: 'right', tab: 'estrategia', cls: 'btn-primary' });
        const stageLabel = isPending ? 'Pendiente por desarrollar' : isDone ? 'Publicado' : (p.next ? `Siguiente: ${p.next.label}` : 'En curso');
        const plats = (i.platforms || []).map((x) => platformShort(x)).join(' · ');
        const dur = Number(i.pitch?.durationSec) ? (i.pitch.durationSec >= 90 ? `${Math.round(i.pitch.durationSec / 60)}m` : `${i.pitch.durationSec}s`) : '';
        return `<article class="card ct-card ${isDone ? 'is-done' : ''}" data-id="${i.id}">
          <div class="ct-card-top">
            <span class="fmt-pill ${mode === 'largo' ? 'fmt-long' : 'fmt-short'}">${mode === 'largo' ? 'Formato Largo' : 'Formato Corto'}</span>
            ${isPending ? '<span class="badge dot" style="--bc:var(--warn)">Por desarrollar</span>' : ''}
            <span class="mono-meta ct-plat">${esc([plats, dur].filter(Boolean).join(' · ') || 'Sin red')}</span>
            <span class="xs muted ct-age">${esc(fmtRelative(i.updatedAt))}</span>
          </div>
          <h3 class="ct-card-t"><a href="#/contenido/${i.id}">${esc(i.title)}</a></h3>
          ${cal && !isDone ? `<p class="xs muted ct-sched">${icon('calendar', 'ic-sm')}Programado para ${esc(fmtDate(cal.date))}</p>` : ''}
          <div class="ct-prog-box ${isDone ? 'is-done' : ''}">
            <div class="ct-prog-h">
              <span class="ct-prog-st"><b class="mono-meta">${p.pct}%</b> · ${esc(stageLabel)}</span>
              <span class="mono-meta xs muted">${isPending ? 'Sin iniciar' : isDone ? 'Completado' : `Paso ${stepNum} de 4`}</span>
            </div>
            <div class="seg4" aria-label="Avance en 4 pasos">
              ${p.steps.map((st) => `<div class="seg4-item ${st.done ? 'done' : st.current ? 'cur' : ''}"><i></i><span>${esc(st.label)}</span></div>`).join('')}
            </div>
          </div>
          <div class="ct-card-f">
            <button type="button" class="btn ${cta.cls} ct-cta" data-go="/contenido/${i.id}/${cta.tab}">${icon(cta.icon, 'ic-sm')}${esc(cta.label)}</button>
            <a class="btn btn-ghost btn-sm" href="#/contenido/${i.id}" title="Abrir ficha completa">Ficha</a>
          </div>
        </article>`;
      }).join('')}</div>` : `<div class="card">${emptyState(all.length ? 'Nada coincide con los filtros' : 'Aún no hay ideas aprobadas', all.length ? 'Prueba con otro filtro o limpia la búsqueda.' : 'Aprueba una idea en «Ideas» y aparecerá aquí para desarrollarla.', all.length ? '' : `<a class="btn btn-primary" href="#/ideas">${icon('bulb')}Ir a Ideas</a>`, 'film')}</div>`}`;

    main.querySelectorAll('[data-pill]').forEach((b) => b.addEventListener('click', () => { state.pill = b.dataset.pill; if (state.pill !== 'all') state.step = ''; draw(); }));
    main.querySelector('[data-step]')?.addEventListener('change', (e) => { state.step = e.target.value; draw(); });
    main.querySelector('[data-platform]')?.addEventListener('change', (e) => { state.platform = e.target.value; draw(); });
    const qi = main.querySelector('[data-q]');
    qi?.addEventListener('input', () => {
      state.q = qi.value;
      clearTimeout(draw._t);
      draw._t = setTimeout(() => { draw(); const s = main.querySelector('[data-q]'); s?.focus(); s?.setSelectionRange(s.value.length, s.value.length); }, 250);
    });
    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); go(b.dataset.go); }));
    main.querySelectorAll('.ct-card').forEach((card) => card.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      go(`/contenido/${card.dataset.id}`);
    }));
  };

  draw();
  const off = on('change', (p) => { if (!p?.remote) draw(); });
  return () => { clearTimeout(draw._t); off(); };
}
