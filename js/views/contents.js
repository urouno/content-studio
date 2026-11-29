// Contenidos: lista de las ideas aprobadas y su avance. Todo se calcula solo (no se llena nada aquí).
// Avance en 4 pasos: Guion, Grabación, Edición y Publicación (ver progressOf en workflow.js).
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { on } from '../core/events.js';
import { statusIndex, statusInfo } from '../core/schema.js';
import { icon, emptyState } from '../core/ui.js';
import { esc, fmtDate, fmtRelative } from '../core/utils.js';
import { PLATFORMS, lengthModeFor } from '../services/methodology.js';
import { pageHeader, filterBar, statusBadge, platformShort, FLOW_STEPS } from './shared.js';
import { progressOf, PROCESS_STEPS } from '../services/workflow.js';

const state = { q: '', platform: '', step: '' };
const STEP_FILTERS = [{ value: '', label: 'Todos' }, ...PROCESS_STEPS.map((s) => ({ value: s.id, label: `Falta: ${s.label.toLowerCase()}` })), { value: 'proceso', label: 'En proceso (grabar/editar/publicar)' }, { value: 'hecho', label: 'Terminados' }];
const check = (on, label) => `<span class="pchk ${on ? 'on' : ''}" title="${esc(label)}: ${on ? 'sí' : 'no'}">${on ? icon('check', 'ic-sm') : ''}</span>`;

export function render(mainEl, { query }) {
  const main = document.createElement('div'); mainEl.append(main);
  // Compatibilidad con los enlaces del panel (?g=guion, ?g=proceso, ?st=…): si no viene filtro, limpia el anterior.
  const fromG = { ideas: 'guion', guion: 'guion', proceso: 'proceso', grabar: 'grabacion', editar: 'edicion', publicar: 'publicacion', publicado: 'hecho' };
  if (query.g && fromG[query.g]) state.step = fromG[query.g];
  else if (query.st) { const g = FLOW_STEPS.find((f) => f.statuses.includes(query.st))?.id; state.step = (g && fromG[g]) || ''; }
  else state.step = '';
  const draw = () => {
    const bId = app.brandId;
    const all = store.all('ideas', { brandId: bId }).filter((i) => statusIndex(i.status) >= statusIndex('aprobada'));
    const q = state.q.trim().toLowerCase();
    const rows = all.map((i) => ({ i, p: progressOf(i) }))
      .filter(({ i, p }) => (!state.platform || (i.platforms || []).includes(state.platform))
        && (!q || i.title.toLowerCase().includes(q))
        && (!state.step || (state.step === 'hecho' ? !p.next : state.step === 'proceso' ? ['por_grabar', 'grabado', 'listo'].includes(i.status) : p.next?.id === state.step)))
      .sort((a, b) => a.p.pct - b.p.pct || b.i.updatedAt.localeCompare(a.i.updatedAt));
    const done = all.filter((i) => !progressOf(i).next).length;
    main.innerHTML = `${pageHeader({ title: 'Contenidos', sub: `${all.length} ideas aprobadas · ${done} terminadas. El avance se actualiza solo.` })}
      <div class="toolbar">${filterBar([
        { type: 'search', name: 'q', placeholder: 'Buscar contenido…' },
        { name: 'step', label: 'Paso', options: STEP_FILTERS.slice(1) },
        { name: 'platform', label: 'Plataforma', options: PLATFORMS.map((p) => ({ value: p.id, label: p.name })) },
      ], state)}</div>
      <div class="card">${rows.length ? `<div class="table-wrap"><table class="tbl ctbl"><thead><tr><th>Contenido</th><th>Etapa</th><th>Plataformas</th><th class="c">Guion</th><th class="c">Grabado</th><th class="c">Editado</th><th>Publicado</th><th>Avance</th><th>Actualizado</th></tr></thead><tbody>
        ${rows.map(({ i, p }) => {
          const cal = store.filter('calendar', (x) => x.ideaId === i.id).sort((a, b) => a.date.localeCompare(b.date))[0];
          const pub = p.steps[3].done;
          const mode = lengthModeFor({ lengthMode: i.pitch?.lengthMode, platform: (i.platforms || [])[0], structureId: i.format }) === 'largo' ? 'Largo' : 'Corto';
          return `<tr class="clickable" data-id="${i.id}">
            <td class="ct-title"><b>${esc(i.title)}</b><span class="xs muted">${mode}${p.next ? ` · Sigue: ${esc(p.next.label.toLowerCase())}` : ' · Terminado'}</span></td>
            <td>${statusBadge(i.status)}</td>
            <td>${(i.platforms || []).map((x) => `<span class="tag">${platformShort(x)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
            <td class="c">${check(p.steps[0].done, 'Guion aprobado')}</td>
            <td class="c">${check(p.steps[1].done, 'Grabado')}</td>
            <td class="c">${check(p.steps[2].done, 'Editado')}</td>
            <td class="small">${pub ? `${check(true, 'Publicado')}` : cal ? `<span class="muted">Programado ${fmtDate(cal.date)}</span>` : '<span class="muted">—</span>'}</td>
            <td><div class="prog" title="${p.pct} % de avance"><div class="prog-bar"><i style="width:${p.pct}%;background:${p.pct === 100 ? 'var(--ok)' : statusInfo(i.status).color}"></i></div><b>${p.pct} %</b></div></td>
            <td class="small muted ct-upd">${esc(fmtRelative(i.updatedAt))}</td></tr>`;
        }).join('')}
        </tbody></table></div>` : emptyState(all.length ? 'Nada coincide con los filtros' : 'Aún no hay ideas aprobadas', all.length ? 'Prueba con otro filtro.' : 'Aprueba una idea en «Ideas» y aparecerá aquí para desarrollarla.', all.length ? '' : `<a class="btn btn-primary" href="#/ideas">${icon('bulb')}Ir a Ideas</a>`, 'film')}</div>`;
    main.querySelector('tbody')?.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) go(`/contenido/${tr.dataset.id}`); });
    main.querySelector('.filterbar').addEventListener('input', (e) => {
      state[e.target.name] = e.target.value;
      if (e.target.type !== 'search') { draw(); return; }
      clearTimeout(draw._t); draw._t = setTimeout(() => { draw(); const s = main.querySelector('[name="q"]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 250);
    });
  };
  draw();
  const off = on('change', (p) => { if (!p?.remote) draw(); });
  return () => { clearTimeout(draw._t); off(); };
}
