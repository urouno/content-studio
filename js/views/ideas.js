// Ideas: tablero kanban de post-its pastel (Algún día → En valoración → Aprobadas).
// Se arrastran entre columnas (escritorio) o se mueven con el botón «Mover» (celular).
// Cualquier idea se puede aprobar desde cualquier columna.
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { on } from '../core/events.js';
import { icon, toast, modal, emptyState } from '../core/ui.js';
import { esc, fmtRelative } from '../core/utils.js';
import { lengthModeFor } from '../services/methodology.js';
import { pageHeader, platformShort } from './shared.js';
import { LANES, laneOf, moveToLane, approveIdea, ideaRefs, refImage } from '../services/ideas.js';
import { openIdeaNote, openAiIdeas } from './idea-note.js';

const state = { q: '', lane: 'review', showDiscarded: false };

export function render(mainEl) {
  // Contenedor propio: sus escuchas desaparecen al cambiar de vista.
  const main = document.createElement('div'); main.className = 'ideas-view'; mainEl.append(main);
  const draw = () => {
    const bId = app.brandId;
    if (!bId) { main.innerHTML = `<div class="card">${emptyState('Primero crea una marca', 'Las ideas viven dentro de cada marca.', `<a class="btn btn-primary" href="#/marcas?new=1">${icon('plus')}Crear marca</a>`, 'brand')}</div>`; return; }
    const all = store.all('ideas', { brandId: bId });
    const q = state.q.trim().toLowerCase();
    const match = (i) => !q || `${i.title} ${i.notes || ''}`.toLowerCase().includes(q);
    const ideas = all.filter((i) => laneOf(i) && match(i)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const discarded = all.filter((i) => i.status === 'descartada');
    const by = Object.fromEntries(LANES.map((l) => [l.id, ideas.filter((i) => laneOf(i) === l.id)]));

    main.innerHTML = `${pageHeader({ title: 'Ideas', sub: `${esc(app.brand()?.name || '')} · anota rápido, valora y aprueba`,
      actions: `<button class="btn btn-ai" data-ai>${icon('sparkle')}Proponer / Multiplicar</button><button class="btn btn-primary" data-new>${icon('plus')}Nueva idea</button>` })}
      <div class="ideas-bar">
        <label class="searchbox">${icon('search', 'ic-sm')}<input class="input input-sm" type="search" data-q value="${esc(state.q)}" placeholder="Buscar ideas" aria-label="Buscar ideas"></label>
        <span class="mono-meta ideas-count">${ideas.length} activa${ideas.length === 1 ? '' : 's'}</span>
        <button type="button" class="btn btn-sm btn-ghost ${state.showDiscarded ? 'active' : ''}" data-disc>${icon('trash', 'ic-sm')}Descartadas <em class="mono-meta">${discarded.length}</em></button>
      </div>
      ${state.showDiscarded ? discardedList(discarded) : ''}
      <div class="lane-tabs" role="tablist" aria-label="Columnas">${LANES.map((l) => `<button type="button" role="tab" class="lane-tab ${l.id === state.lane ? 'on' : ''}" aria-selected="${l.id === state.lane}" data-tab="${l.id}" style="--lc:${l.color}"><span>${esc(l.name)}</span><em class="mono-meta">(${by[l.id].length})</em></button>`).join('')}</div>
      <div class="lanes">${LANES.map((l) => `<section class="lane ${l.id === state.lane ? 'cur' : ''}" data-lane="${l.id}" style="--lc:${l.color}" aria-label="${esc(l.name)}">
        <header><i></i><h3>${esc(l.name)}</h3><em class="mono-meta">${by[l.id].length}</em><button type="button" class="icon-btn sm" data-quick="${l.id}" title="Añadir idea en ${esc(l.name)}" aria-label="Añadir idea en ${esc(l.name)}">${icon('plus', 'ic-sm')}</button></header>
        <div class="lane-b">${by[l.id].map(note).join('') || `<div class="lane-empty">${q ? 'Sin coincidencias' : esc(l.hint)}</div>`}</div>
        <button type="button" class="lane-add" data-quick="${l.id}">${icon('plus', 'ic-sm')}Añadir idea</button>
      </section>`).join('')}</div>
      <button type="button" class="ai-fab" data-ai-fab aria-label="IA: Proponer o multiplicar ideas">${icon('sparkle', 'ic-sm')}<span>IA: Proponer / Multiplicar</span></button>`;
    wire(main, draw);
  };
  draw();
  main.addEventListener('click', async (e) => {
    const ap = e.target.closest('[data-approve]'); const mv = e.target.closest('[data-move]'); const qk = e.target.closest('[data-quick]'); const ro = e.target.closest('[data-reopen]');
    if (ap) { e.stopPropagation(); await approveIdea(ap.dataset.approve); toast('Idea aprobada', 'success', { action: { label: 'Desarrollar', fn: () => go(`/contenido/${ap.dataset.approve}`) } }); draw(); return; }
    if (mv) { e.stopPropagation(); moveMenu(mv.dataset.move, draw); return; }
    if (qk) { openIdeaNote({ lane: qk.dataset.quick, onSaved: draw }); return; }
    if (ro) { await moveToLane(ro.dataset.reopen, 'review'); state.lane = 'review'; toast('Idea recuperada en «En valoración»', 'success'); draw(); return; }
    if (e.target.closest('[data-stop]')) return;
    const c = e.target.closest('.note'); if (c) openIdeaNote({ idea: store.get('ideas', c.dataset.id), onSaved: draw });
  });
  main.addEventListener('keydown', (e) => { const c = e.target.closest('.note'); if (c && e.key === 'Enter' && e.target === c) openIdeaNote({ idea: store.get('ideas', c.dataset.id), onSaved: draw }); });

  const off1 = on('change', (p) => { if (!p?.remote && (!p?.table || ['ideas', 'references', 'assets'].includes(p.table))) { if (!document.querySelector('.modal-backdrop')) draw(); } });
  const off2 = on('brand', draw);
  return () => { off1(); off2(); };
}

function note(i) {
  const refs = ideaRefs(i.id);
  const img = refs.map(refImage).find(Boolean);
  const n = { link: refs.filter((r) => r.kind === 'link').length, nota: refs.filter((r) => r.kind === 'nota').length, imagen: refs.filter((r) => r.kind === 'imagen').length };
  const lane = laneOf(i);
  const mode = lengthModeFor({ lengthMode: i.pitch?.lengthMode, platform: (i.platforms || [])[0], structureId: i.format }) === 'largo' ? 'Largo' : 'Corto';
  const tone = lane === 'approved' ? 'tone-mint' : lane === 'someday' ? 'tone-lavender' : (i.source === 'ai' ? 'tone-lavender' : 'tone-amber');
  const plats = (i.platforms || []).map((p) => platformShort(p)).join(' · ');
  const snippet = String(i.notes || '').trim();
  const refChips = [
    n.link ? `<span class="nchip">${icon('link', 'ic-sm')}${n.link} enlace${n.link === 1 ? '' : 's'}</span>` : '',
    n.imagen ? `<span class="nchip">${icon('image', 'ic-sm')}${n.imagen} img</span>` : '',
    n.nota ? `<span class="nchip">${icon('text', 'ic-sm')}${n.nota} nota${n.nota === 1 ? '' : 's'}</span>` : '',
  ].filter(Boolean).join('');

  return `<article class="note ${tone}" draggable="true" tabindex="0" data-id="${i.id}">
    <div class="note-top">
      <div class="note-chips">
        <span class="nchip nchip-fmt mono-meta">${mode}</span>
        ${refChips}
      </div>
      <span class="note-ic" title="${i.source === 'ai' ? 'Propuesta con IA' : 'Idea'}">${icon(i.source === 'ai' ? 'sparkle' : 'bulb', 'ic-sm')}</span>
    </div>
    ${img ? `<img class="note-img" src="${esc(img)}" alt="" loading="lazy">` : ''}
    <p class="note-t">${esc(i.title)}</p>
    ${snippet ? `<p class="note-sub">${esc(snippet)}</p>` : ''}
    <div class="note-f">
      <span class="note-meta mono-meta">${plats ? `<span>${esc(plats)}</span>` : `<span class="note-age">${esc(fmtRelative(i.updatedAt))}</span>`}</span>
      <span class="note-act">
        ${lane === 'approved'
          ? `<a class="btn btn-sm note-btn-dev" href="#/contenido/${i.id}" data-stop>${icon('sparkle', 'ic-sm')}Desarrollar ficha</a>`
          : `<button type="button" class="btn btn-sm note-btn-ok" data-approve="${i.id}" title="Aprobar idea">${icon('check', 'ic-sm')}Aprobar</button>`}
        <button type="button" class="icon-btn sm note-move" data-move="${i.id}" title="Mover a otra columna" aria-label="Mover a otra columna">${icon('arrow', 'ic-sm')}</button>
      </span>
    </div>
  </article>`;
}

function discardedList(list) {
  return `<section class="card disc-list"><div class="card-h"><h3>Descartadas</h3><span class="xs muted mono-meta">${list.length}</span></div>
    ${list.length ? `<ul>${list.map((i) => `<li><span>${esc(i.title)}</span><button type="button" class="btn btn-sm" data-reopen="${i.id}">Recuperar</button></li>`).join('')}</ul>` : '<p class="card-b muted small" style="margin:0">No hay ideas descartadas.</p>'}</section>`;
}

function wire(main, draw) {
  main.querySelector('[data-new]').onclick = () => openIdeaNote({ lane: state.lane === 'approved' ? 'review' : state.lane, onSaved: draw });
  main.querySelector('[data-ai]').onclick = () => openAiIdeas({ onDone: draw });
  main.querySelector('[data-ai-fab]')?.addEventListener('click', () => openAiIdeas({ onDone: draw }));
  main.querySelector('[data-disc]').onclick = () => { state.showDiscarded = !state.showDiscarded; draw(); };
  const qi = main.querySelector('[data-q]');
  let t; qi.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { state.q = qi.value; draw(); const s = main.querySelector('[data-q]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); }, 250); });

  main.querySelector('.lane-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    state.lane = b.dataset.tab;
    main.querySelectorAll('.lane-tab').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    main.querySelectorAll('.lane').forEach((x) => x.classList.toggle('cur', x.dataset.lane === state.lane));
  });

  // Arrastrar y soltar entre columnas (escritorio).
  const lanes = main.querySelector('.lanes');
  let dragId = null;
  lanes.addEventListener('dragstart', (e) => { const c = e.target.closest('.note'); if (!c) return; dragId = c.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
  lanes.addEventListener('dragend', (e) => { e.target.closest('.note')?.classList.remove('dragging'); lanes.querySelectorAll('.lane.over').forEach((x) => x.classList.remove('over')); });
  lanes.addEventListener('dragover', (e) => { const l = e.target.closest('.lane'); if (!l) return; e.preventDefault(); lanes.querySelectorAll('.lane.over').forEach((x) => x !== l && x.classList.remove('over')); l.classList.add('over'); });
  lanes.addEventListener('dragleave', (e) => { const l = e.target.closest('.lane'); if (l && !l.contains(e.relatedTarget)) l.classList.remove('over'); });
  lanes.addEventListener('drop', async (e) => {
    const l = e.target.closest('.lane'); if (!l) return; e.preventDefault(); l.classList.remove('over');
    const id = e.dataTransfer.getData('text/plain') || dragId; if (!id) return;
    const before = laneOf(store.get('ideas', id));
    if (before === l.dataset.lane) return;
    await moveToLane(id, l.dataset.lane);
    if (l.dataset.lane === 'approved') toast('Idea aprobada', 'success', { action: { label: 'Desarrollar', fn: () => go(`/contenido/${id}`) } });
    draw();
  });
}

function moveMenu(id, draw) {
  const idea = store.get('ideas', id); if (!idea) return;
  const cur = laneOf(idea);
  const m = modal({ title: 'Mover a…', size: 'sm', body: `<p class="small muted" style="margin-top:0">${esc(idea.title.slice(0, 140))}</p><div class="move-list">${LANES.map((l) => `<button type="button" class="btn ${l.id === cur ? 'active' : ''}" data-to="${l.id}" ${l.id === cur ? 'disabled' : ''}><span class="dotc" style="background:${l.color}"></span>${esc(l.name)}${l.id === cur ? ' <span class="muted">(actual)</span>' : ''}</button>`).join('')}</div>`, actions: [{ label: 'Cancelar' }] });
  m.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-to]'); if (!b) return;
    m.close(); await moveToLane(id, b.dataset.to); state.lane = b.dataset.to;
    if (b.dataset.to === 'approved') toast('Idea aprobada', 'success');
    draw();
  });
}
