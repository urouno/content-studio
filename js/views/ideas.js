// Ideas: 3 acciones principales (Nueva idea, Generar idea, Inspiración) y tablero kanban
// de post-its pastel (Algún día → En valoración → Aprobadas con desplegable de Desarrolladas).
// Se arrastran entre columnas (escritorio) o se mueven con el botón «Mover» (celular).
// Ninguna idea puede aprobarse sin tener asignada al menos una red social.
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { on } from '../core/events.js';
import { statusInfo } from '../core/schema.js';
import { icon, toast, modal, emptyState } from '../core/ui.js';
import { esc, fmtRelative } from '../core/utils.js';
import { PLATFORMS, lengthModeFor } from '../services/methodology.js';
import { pageHeader, platformShort } from './shared.js';
import { LANES, laneOf, isDeveloped, hasPlatform, groupIdeasByPlatform, moveToLane, approveIdea, ideaRefs, refImage } from '../services/ideas.js';
import { openIdeaNote, openAiIdeas } from './idea-note.js';
import { openInspirationModal } from './idea-inspiration.js';

const state = { q: '', lane: 'review', showDiscarded: false, showDeveloped: false, groupReview: false };

export function render(mainEl) {
  // Contenedor propio: sus escuchas desaparecen al cambiar de vista.
  const main = document.createElement('div'); main.className = 'ideas-view'; mainEl.append(main);
  const draw = () => {
    const bId = app.brandId;
    if (!bId) { main.innerHTML = `<div class="card">${emptyState('Primero crea una marca', 'Las ideas viven dentro de cada marca.', `<a class="btn btn-primary" href="#/marcas?new=1">${icon('plus')}Crear marca</a>`, 'brand')}</div>`; return; }
    const all = store.all('ideas', { brandId: bId });
    const q = state.q.trim().toLowerCase();
    const match = (i) => !q || `${i.title} ${i.notes || ''}`.toLowerCase().includes(q);
    // Orden cronológico: más recientes arriba, más antiguas abajo.
    const byDateDesc = (a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
    const ideas = all.filter((i) => laneOf(i) && match(i)).sort(byDateDesc);
    const developed = all.filter((i) => isDeveloped(i) && match(i)).sort(byDateDesc);
    const discarded = all.filter((i) => i.status === 'descartada');
    const by = Object.fromEntries(LANES.map((l) => [l.id, ideas.filter((i) => laneOf(i) === l.id)]));

    main.innerHTML = `${pageHeader({ title: 'Ideas', sub: esc(app.brand()?.name || '') })}
      <div class="ideas-actions" role="toolbar" aria-label="Acciones principales de ideas">
        <button type="button" class="idea-act-btn idea-act-new" data-new>
          <span class="idea-act-ic">${icon('plus')}</span>
          <span class="idea-act-txt"><b>Nueva idea</b><small>Anota una idea rápido</small></span>
        </button>
        <button type="button" class="idea-act-btn idea-act-ai" data-ai>
          <span class="idea-act-ic">${icon('sparkle')}</span>
          <span class="idea-act-txt"><b>Generar idea</b><small>Propuestas con IA</small></span>
        </button>
        <button type="button" class="idea-act-btn idea-act-insp" data-insp>
          <span class="idea-act-ic">${icon('compass')}</span>
          <span class="idea-act-txt"><b>Inspiración</b><small>Videos en TikTok y Reels</small></span>
        </button>
      </div>
      <div class="ideas-bar">
        <label class="searchbox">${icon('search', 'ic-sm')}<input class="input input-sm" type="search" data-q value="${esc(state.q)}" placeholder="Buscar ideas" aria-label="Buscar ideas"></label>
        <span class="mono-meta ideas-count">${ideas.length} activa${ideas.length === 1 ? '' : 's'}</span>
        <button type="button" class="btn btn-sm btn-ghost ${state.showDiscarded ? 'active' : ''}" data-disc>${icon('trash', 'ic-sm')}Descartadas <em class="mono-meta">${discarded.length}</em></button>
      </div>
      ${state.showDiscarded ? discardedList(discarded) : ''}
      <div class="lane-tabs" role="tablist" aria-label="Columnas">${LANES.map((l) => `<button type="button" role="tab" class="lane-tab ${l.id === state.lane ? 'on' : ''}" aria-selected="${l.id === state.lane}" data-tab="${l.id}" style="--lc:${l.color}"><span>${esc(l.name)}</span><em class="mono-meta">(${by[l.id].length})</em></button>`).join('')}</div>
      <div class="lanes">${LANES.map((l) => `<section class="lane ${l.id === state.lane ? 'cur' : ''}" data-lane="${l.id}" style="--lc:${l.color}" aria-label="${esc(l.name)}">
        <header>
          <i></i>
          <div class="lane-h-meta">
            <h3>${esc(l.name)}</h3>
            ${l.desc ? `<span class="lane-desc">${esc(l.desc)}</span>` : ''}
          </div>
          ${l.id === 'review' ? `<button type="button" class="btn btn-sm btn-ghost lane-grp-btn ${state.groupReview ? 'active' : ''}" data-group-review title="Agrupar por red social" aria-pressed="${state.groupReview}">${icon('layers', 'ic-sm')}<span>Por red</span></button>` : ''}
          <em class="mono-meta">${by[l.id].length}</em>
          <button type="button" class="icon-btn sm" data-quick="${l.id}" title="Añadir idea en ${esc(l.name)}" aria-label="Añadir idea en ${esc(l.name)}">${icon('plus', 'ic-sm')}</button>
        </header>
        <div class="lane-b">${laneBody(l, by[l.id], q)}</div>
        ${l.id === 'approved' ? developedSection(developed, q) : ''}
        <button type="button" class="lane-add" data-quick="${l.id}">${icon('plus', 'ic-sm')}Añadir idea</button>
      </section>`).join('')}</div>`;
    wire(main, draw);
  };
  draw();
  main.addEventListener('click', async (e) => {
    const rv = e.target.closest('[data-review]'); const ap = e.target.closest('[data-approve]'); const mv = e.target.closest('[data-move]'); const qk = e.target.closest('[data-quick]'); const ro = e.target.closest('[data-reopen]');
    if (rv) { e.stopPropagation(); await moveToLane(rv.dataset.review, 'review'); toast('Idea movida a «En valoración»', 'success'); draw(); return; }
    if (ap) { e.stopPropagation(); await tryApprove(ap.dataset.approve, draw); return; }
    if (mv) { e.stopPropagation(); moveMenu(mv.dataset.move, draw); return; }
    if (qk) { openIdeaNote({ lane: qk.dataset.quick, lockLane: true, onSaved: draw }); return; }
    if (ro) { await moveToLane(ro.dataset.reopen, 'review'); state.lane = 'review'; toast('Idea recuperada en «En valoración»', 'success'); draw(); return; }
    if (e.target.closest('[data-stop]')) return;
    const c = e.target.closest('.note'); if (c) openIdeaNote({ idea: store.get('ideas', c.dataset.id), onSaved: draw });
  });
  main.addEventListener('keydown', (e) => { const c = e.target.closest('.note'); if (c && e.key === 'Enter' && e.target === c) openIdeaNote({ idea: store.get('ideas', c.dataset.id), onSaved: draw }); });

  const off1 = on('change', (p) => { if (!p?.remote && (!p?.table || ['ideas', 'references', 'assets'].includes(p.table))) { if (!document.querySelector('.modal-backdrop')) draw(); } });
  const off2 = on('brand', draw);
  return () => { off1(); off2(); };
}

function laneBody(lane, items, q) {
  if (!items.length) return `<div class="lane-empty">${q ? 'Sin coincidencias' : esc(lane.hint)}</div>`;
  if (lane.id === 'review' && state.groupReview) {
    return groupIdeasByPlatform(items).map((g) => `<div class="lane-group">
      <div class="lane-group-h"><span class="plat-pill plat-${esc(g.id)}">${esc(g.name)}</span><em class="mono-meta">${g.items.length}</em></div>
      ${g.items.map(note).join('')}
    </div>`).join('');
  }
  return items.map(note).join('');
}

async function tryApprove(id, draw) {
  const idea = store.get('ideas', id);
  if (!idea) return;
  if (!hasPlatform(idea)) {
    pickPlatformAndApprove(idea, draw);
    return;
  }
  await approveIdea(id);
  toast('Idea aprobada · disponible en Contenidos', 'success', { action: { label: 'Ir a Contenidos', fn: () => go('/contenidos') } });
  draw();
}

function pickPlatformAndApprove(idea, draw) {
  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `<p class="small muted" style="margin:0">Antes de aprobar <b>«${esc(idea.title.slice(0, 90))}»</b>, elige para qué red social va enfocada (se usará al generar el guion).</p>
    <div class="chips" data-pick-plats>${PLATFORMS.map((p) => `<label class="chip-opt"><input type="checkbox" value="${esc(p.id)}"><span>${esc(p.name)}</span></label>`).join('')}</div>`;
  modal({
    title: 'Red social requerida para aprobar',
    body,
    size: 'sm',
    actions: [
      { label: 'Cancelar' },
      { label: `${icon('check', 'ic-sm')}Guardar y aprobar`, kind: 'primary', onClick: async (w) => {
        const plats = [...w.querySelectorAll('[data-pick-plats] input:checked')].map((c) => c.value);
        if (!plats.length) { toast('Selecciona al menos una red social', 'error'); return false; }
        await store.update('ideas', idea.id, { platforms: plats });
        await approveIdea(idea.id);
        toast('Idea aprobada · disponible en Contenidos', 'success', { action: { label: 'Ir a Contenidos', fn: () => go('/contenidos') } });
        draw();
        return true;
      } },
    ],
  });
}

function developedSection(list, q) {
  return `<details class="lane-dev" data-dev-det ${state.showDeveloped ? 'open' : ''}>
    <summary>
      <span class="lane-dev-l">${icon('down', 'ic-sm')}<span>Desarrolladas</span></span>
      <em class="mono-meta">${list.length}</em>
    </summary>
    <div class="lane-dev-list">
      ${list.length
        ? list.map((i) => {
          const st = statusInfo(i.status);
          return `<a class="dev-item" href="#/contenido/${i.id}" data-stop>
            <span class="dev-item-t">${esc(i.title)}</span>
            <span class="dev-item-st" style="--sc:${st.color}"><i></i>${esc(st.name)}</span>
          </a>`;
        }).join('')
        : `<p class="lane-dev-empty">${q ? 'Sin coincidencias en desarrolladas.' : 'Las ideas aprobadas que ya se estén trabajando en Contenidos aparecerán aquí.'}</p>`}
    </div>
  </details>`;
}

function note(i) {
  const refs = ideaRefs(i.id);
  const img = refs.map(refImage).find(Boolean);
  const n = { link: refs.filter((r) => r.kind === 'link').length, nota: refs.filter((r) => r.kind === 'nota').length, imagen: refs.filter((r) => r.kind === 'imagen').length };
  const lane = laneOf(i);
  const mode = lengthModeFor({ lengthMode: i.pitch?.lengthMode, platform: (i.platforms || [])[0], structureId: i.format }) === 'largo' ? 'Largo' : 'Corto';
  const tone = lane === 'approved'
    ? 'tone-mint'
    : lane === 'someday'
      ? 'tone-lavender'
      : i.source === 'ai'
        ? 'tone-lavender'
        : i.source === 'inspiracion'
          ? 'tone-sky'
          : 'tone-amber';
  const sourceIcon = i.source === 'ai' ? 'sparkle' : i.source === 'inspiracion' ? 'compass' : 'bulb';
  const sourceTitle = i.source === 'ai' ? 'Propuesta con IA' : i.source === 'inspiracion' ? 'Desde inspiración' : 'Idea';
  const plats = (i.platforms || []).filter(Boolean);
  const snippet = String(i.notes || '').trim();
  const refChips = [
    n.link ? `<span class="nchip">${icon('link', 'ic-sm')}${n.link} enlace${n.link === 1 ? '' : 's'}</span>` : '',
    n.imagen ? `<span class="nchip">${icon('image', 'ic-sm')}${n.imagen} img</span>` : '',
    n.nota ? `<span class="nchip">${icon('text', 'ic-sm')}${n.nota} nota${n.nota === 1 ? '' : 's'}</span>` : '',
  ].filter(Boolean).join('');
  const platChips = plats.map((p) => `<span class="plat-pill plat-${esc(p)}">${esc(platformShort(p))}</span>`).join('');
  const actionBtn = lane === 'someday'
    ? `<button type="button" class="btn btn-sm note-btn-review" data-review="${i.id}" title="Pasar a «En valoración»">${icon('arrow', 'ic-sm')}Valorar</button>`
    : lane === 'review'
      ? `<button type="button" class="btn btn-sm note-btn-ok" data-approve="${i.id}" title="${plats.length ? 'Aprobar idea' : 'Asigna una red social para aprobar'}">${icon('check', 'ic-sm')}Aprobar</button>`
      : '';

  return `<article class="note ${tone}" draggable="true" tabindex="0" data-id="${i.id}">
    <div class="note-top">
      <div class="note-chips">
        <span class="nchip nchip-fmt mono-meta">${mode}</span>
        ${platChips}
        ${refChips}
      </div>
      <span class="note-ic" title="${sourceTitle}">${icon(sourceIcon, 'ic-sm')}</span>
    </div>
    ${img ? `<img class="note-img" src="${esc(img)}" alt="" loading="lazy">` : ''}
    <p class="note-t">${esc(i.title)}</p>
    ${snippet ? `<p class="note-sub">${esc(snippet)}</p>` : ''}
    <div class="note-f">
      <span class="note-meta mono-meta"><span class="note-age">${esc(fmtRelative(i.updatedAt))}</span></span>
      ${lane === 'approved' ? '' : `<span class="note-act">
        ${actionBtn}
        <button type="button" class="icon-btn sm note-move" data-move="${i.id}" title="Mover a otra columna" aria-label="Mover a otra columna">${icon('arrow', 'ic-sm')}</button>
      </span>`}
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
  main.querySelector('[data-insp]').onclick = () => openInspirationModal({ onSaved: draw });
  main.querySelector('[data-disc]').onclick = () => { state.showDiscarded = !state.showDiscarded; draw(); };
  main.querySelector('[data-group-review]')?.addEventListener('click', () => { state.groupReview = !state.groupReview; draw(); });
  main.querySelector('[data-dev-det]')?.addEventListener('toggle', (e) => { state.showDeveloped = e.currentTarget.open; });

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
    if (l.dataset.lane === 'approved') { await tryApprove(id, draw); return; }
    await moveToLane(id, l.dataset.lane);
    draw();
  });
}

function moveMenu(id, draw) {
  const idea = store.get('ideas', id); if (!idea) return;
  const cur = laneOf(idea);
  const m = modal({ title: 'Mover a…', size: 'sm', body: `<p class="small muted" style="margin-top:0">${esc(idea.title.slice(0, 140))}</p><div class="move-list">${LANES.map((l) => `<button type="button" class="btn ${l.id === cur ? 'active' : ''}" data-to="${l.id}" ${l.id === cur ? 'disabled' : ''}><span class="dotc" style="background:${l.color}"></span>${esc(l.name)}${l.id === cur ? ' <span class="muted">(actual)</span>' : ''}</button>`).join('')}</div>`, actions: [{ label: 'Cancelar' }] });
  m.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-to]'); if (!b) return;
    m.close();
    if (b.dataset.to === 'approved') { await tryApprove(id, draw); return; }
    await moveToLane(id, b.dataset.to); state.lane = b.dataset.to;
    draw();
  });
}
