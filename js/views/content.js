// Espacio de trabajo de un contenido: todas las etapas en pestañas sobre el mismo ID.
import { store } from '../core/store.js';
import { go } from '../core/app.js';
import { on } from '../core/events.js';
import { icon, tabs, toast, confirmDialog, promptDialog, emptyState, modal } from '../core/ui.js';
import { esc, fmtDateTime } from '../core/utils.js';
import { contentBundle, progressOf } from '../services/workflow.js';
import { brandTag } from './shared.js';
import * as ideaTab from './content-idea.js';
import * as scriptTab from './content-script.js';
import * as pubTab from './content-publish.js';
import * as editTab from './content-edit.js';
import * as recordTab from './content-record.js';

// Una pestaña por etapa del recorrido: Idea → Guion → Grabación → Edición → Publicación → Resultados.
const BASE_TABS = [
  { id: 'estrategia', label: 'Idea', icon: 'target' },
  { id: 'guion', label: 'Guion', icon: 'edit' },
  { id: 'grabacion', label: 'Grabación', icon: 'camera' },
  { id: 'edicion', label: 'Edición', icon: 'film' },
  { id: 'publicar', label: 'Publicación', icon: 'send' },
  { id: 'resultados', label: 'Resultados', icon: 'chart' },
];

function defaultTabFor(status, hasScript) {
  if (['aprobada', 'idea'].includes(status) || !hasScript) return 'estrategia';
  if (['guion', 'guion_aprobado'].includes(status)) return 'guion';
  if (status === 'por_grabar') return 'grabacion';
  if (status === 'grabado') return 'edicion';
  if (['listo', 'calendarizado'].includes(status)) return 'publicar';
  if (['publicado', 'analizado'].includes(status)) return 'resultados';
  return 'estrategia';
}

export function render(main, { params }) {
  const [id, tabParam] = params;
  let cleanupTab = null;
  const b0 = contentBundle(id);
  if (!b0) { main.innerHTML = emptyState('Contenido no encontrado', 'Puede que se haya eliminado. Revisa la papelera en Ajustes.', '<a class="btn" href="#/ideas">Volver a ideas</a>', 'alert'); return; }
  if (b0.idea.deletedAt) { main.innerHTML = `<div class="notice warn">${icon('trash')}<div><b>Este contenido está en la papelera.</b><p><button class="btn btn-sm" data-restore>Restaurar</button></p></div></div>`; main.querySelector('[data-restore]').onclick = async () => { await store.restore('ideas', id); go(`/contenido/${id}`); }; return; }

  let pubSub = tabParam === 'copies' ? 'copies' : 'fechas';
  let tab = defaultTabFor(b0.idea.status, b0.versions.length > 0);
  if (tabParam === 'copies' || tabParam === 'publicacion') tab = 'publicar';
  else if (tabParam === 'historial' || BASE_TABS.some((t) => t.id === tabParam)) tab = tabParam;

  main.innerHTML = '<div class="content-head"></div><div class="content-tabs"></div><div class="content-body"></div>';
  const head = main.querySelector('.content-head');
  const tabsEl = main.querySelector('.content-tabs');
  const body = main.querySelector('.content-body');

  const switchTab = (next) => {
    if (next === 'copies') { tab = 'publicar'; pubSub = 'copies'; }
    else if (next === 'publicacion') { tab = 'publicar'; pubSub = 'fechas'; }
    else tab = next;
    history.replaceState(null, '', `#/contenido/${id}/${tab}`);
    drawTabs(); drawBody();
  };

  const drawHead = () => {
    const b = contentBundle(id); if (!b) return;
    const { idea } = b;
    const pr = progressOf(idea);
    const doneSteps = pr.steps.filter((s) => s.done).length;
    const stepNum = Math.min(4, doneSteps + (pr.pct === 100 ? 0 : 1));
    const isDone = pr.pct === 100;
    const stepText = !pr.started
      ? 'Idea · sin guion'
      : isDone
        ? `Paso 4 de 4 · 100%`
        : `Paso ${stepNum} de 4 · ${pr.pct}%`;
    const pillText = !pr.started ? 'Pendiente de guion' : isDone ? 'Publicado' : (pr.next ? `En ${pr.next.label.toLowerCase()}` : 'En curso');

    head.innerHTML = `<div class="crumbs"><a href="#/contenidos">${icon('back', 'ic-sm')}Contenidos</a>${icon('right', 'ic-sm')}${brandTag(idea.brandId)}</div>
      <div class="content-top">
        <div class="content-title-wrap"><h1 class="content-title">${esc(idea.title)}</h1><button type="button" class="icon-btn sm content-title-edit" data-edittitle title="Editar título" aria-label="Editar título">${icon('edit', 'ic-sm')}</button></div>
        <div class="head-actions">
          <button class="icon-btn" data-hist title="Historial de cambios" aria-label="Historial de cambios">${icon('history')}</button>
          <button class="icon-btn" data-del title="Enviar a la papelera" aria-label="Enviar a la papelera">${icon('trash')}</button></div></div>
      <div class="ct-stage-bar ${isDone ? 'is-done' : ''}">
        <div class="ct-stage-bar-top">
          <span class="ct-stage-step">${isDone ? icon('check', 'ic-sm') : ''}${esc(stepText)}</span>
          <span class="ct-stage-pill-r mono-meta ${isDone ? 'is-done' : !pr.started ? 'is-pending' : ''}">${esc(pillText)}</span>
        </div>
        <div class="ct-stage-track" role="progressbar" aria-valuenow="${pr.pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pr.pct}%"></i></div>
      </div>`;
    head.querySelector('[data-edittitle]').addEventListener('click', async () => {
      const next = await promptDialog({ title: 'Editar título', label: 'Título del contenido', value: idea.title });
      if (next && next !== idea.title) { await store.update('ideas', id, { title: next }, { summary: 'Título actualizado' }); toast('Título actualizado', 'success'); drawHead(); }
    });
    head.querySelector('[data-hist]').addEventListener('click', () => openHistoryModal(id, () => { drawHead(); drawTabs(); drawBody(); }));
    head.querySelector('[data-del]').addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Enviar a la papelera', message: 'El contenido y sus fichas quedarán en la papelera (Ajustes → Papelera) y podrás restaurarlo.', confirm: 'Enviar a la papelera', danger: true }))) return;
      const bb = contentBundle(id);
      for (const t of ['copies', 'calendar', 'publications', 'results']) for (const r of bb[t]) await store.remove(t, r.id);
      await store.remove('ideas', id);
      toast('Enviado a la papelera', 'success', { action: { label: 'Deshacer', fn: async () => { await store.restore('ideas', id); for (const t of ['copies', 'calendar', 'publications', 'results']) for (const r of bb[t]) await store.restore(t, r.id); go(`/contenido/${id}`); } } });
      go('/contenidos');
    });
  };

  const drawTabs = () => {
    const b = contentBundle(id);
    const pr = progressOf(b.idea);
    const visibleTabs = BASE_TABS;
    const pubCount = (b.calendar.length + b.copies.length) || null;
    const counts = { guion: b.versions.length || null, publicar: pubCount, resultados: b.results.length || null };
    const doneMap = {
      guion: pr.steps[0].done,
      grabacion: pr.steps[1].done,
      edicion: pr.steps[2].done,
      publicar: pr.steps[3].done,
    };
    tabsEl.innerHTML = tabs(visibleTabs.map((t) => ({ ...t, count: counts[t.id], done: !!doneMap[t.id] })), tab);
    tabsEl.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', () => switchTab(el.dataset.tab)));
  };

  const drawBody = () => {
    try { cleanupTab?.(); } catch (e) { console.error(e); }
    body.innerHTML = '';
    // Contenedor nuevo por pestaña: evita que se acumulen listeners entre pestañas.
    const host = document.createElement('div'); body.append(host);
    const b = contentBundle(id);
    const ctx = { id, refresh: () => { drawHead(); drawTabs(); drawBody(); }, setTab: switchTab };
    switch (tab) {
      case 'estrategia': cleanupTab = ideaTab.render(host, b, ctx); break;
      case 'guion': cleanupTab = scriptTab.render(host, b, ctx); break;
      case 'grabacion': cleanupTab = recordTab.render(host, b, ctx); break;
      case 'edicion': cleanupTab = editTab.render(host, b, ctx); break;
      case 'publicar': cleanupTab = publishUnifiedTab(host, b, ctx, pubSub, (sub) => { pubSub = sub; }); break;
      case 'resultados': cleanupTab = pubTab.renderResults(host, b, ctx); break;
      case 'historial': cleanupTab = historyTab(host, b, ctx); break;
      default: break;
    }
  };

  drawHead(); drawTabs(); drawBody();
  const off = on('change:ideas', (p) => { if (p.id === id) drawHead(); });
  const off2 = on('change', (p) => { if (p?.remote) { drawHead(); drawTabs(); } });
  return () => { off(); off2(); try { cleanupTab?.(); } catch { /* */ } };
}

// ---------- Publicar (Fechas + Copies unificados) ----------
function publishUnifiedTab(host, b, ctx, initialSub, onSubChange) {
  let sub = initialSub || 'fechas';
  let innerCleanup = null;
  host.innerHTML = `<div class="subtabs" role="tablist" aria-label="Publicación">
    <button type="button" class="subtab ${sub === 'fechas' ? 'active' : ''}" data-psub="fechas">${icon('calendar', 'ic-sm')}Fechas y publicación${b.calendar.length ? ` <span class="count">${b.calendar.length}</span>` : ''}</button>
    <button type="button" class="subtab ${sub === 'copies' ? 'active' : ''}" data-psub="copies">${icon('text', 'ic-sm')}Copies y textos${b.copies.length ? ` <span class="count">${b.copies.length}</span>` : ''}</button>
  </div><div data-phost></div>`;
  const phost = host.querySelector('[data-phost]');
  const drawSub = () => {
    try { innerCleanup?.(); } catch { /* */ }
    phost.innerHTML = '';
    const inner = document.createElement('div'); phost.append(inner);
    const cur = contentBundle(b.idea.id);
    innerCleanup = sub === 'copies' ? pubTab.renderCopies(inner, cur, ctx) : pubTab.renderPublishing(inner, cur, ctx);
  };
  host.querySelectorAll('[data-psub]').forEach((btn) => btn.addEventListener('click', () => {
    sub = btn.dataset.psub;
    onSubChange?.(sub);
    host.querySelectorAll('[data-psub]').forEach((x) => x.classList.toggle('active', x.dataset.psub === sub));
    drawSub();
  }));
  drawSub();
  return () => { try { innerCleanup?.(); } catch { /* */ } };
}

// Markdown mínimo y seguro (escapa antes de formatear).
export function mdLite(t) {
  return esc(t).replace(/^### (.*)$/gm, '<h4>$1</h4>').replace(/^## (.*)$/gm, '<h4>$1</h4>').replace(/^# (.*)$/gm, '<h4>$1</h4>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*] (.*)$/gm, '<li>$1</li>').replace(/^\s*\d+\. (.*)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`).replace(/\n{2,}/g, '<br><br>');
}

// ---------- Historial (modal desde cabecera o ruta directa) ----------
function openHistoryModal(id, onReverted) {
  const b = contentBundle(id); if (!b) return;
  const host = document.createElement('div');
  const m = modal({ title: 'Historial de cambios', size: 'lg', body: host, actions: [{ label: 'Cerrar' }] });
  historyTab(host, b, { refresh: () => { m.close(); onReverted?.(); } });
}

function historyTab(host, b, ctx) {
  const ids = [b.idea.id, b.script?.id, ...b.versions.map((v) => v.id), ...b.copies.map((c) => c.id), ...b.calendar.map((c) => c.id), ...b.publications.map((p) => p.id), ...b.results.map((r) => r.id)].filter(Boolean);
  const entries = ids.flatMap((rid) => store.historyFor(rid)).sort((a, c) => c.createdAt.localeCompare(a.createdAt));
  const labels = { ideas: 'Idea', scripts: 'Guion', scriptVersions: 'Versión de guion', copies: 'Copy', calendar: 'Calendario', publications: 'Publicación', results: 'Resultado' };
  host.innerHTML = `<div class="card">${entries.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Elemento</th><th>Cambio</th><th>Dispositivo</th><th></th></tr></thead><tbody>
    ${entries.map((h) => `<tr><td class="nowrap small">${fmtDateTime(h.createdAt)}</td><td class="small">${labels[h.table] || h.table}</td><td class="small">${esc(h.summary)}</td><td class="xs muted mono">${esc(h.updatedBy || '').slice(-6)}</td><td class="nowrap">${h.before ? `<button class="btn btn-sm" data-view="${h.id}">${icon('eye', 'ic-sm')}Ver</button> <button class="btn btn-sm" data-revert="${h.id}">${icon('history', 'ic-sm')}Restaurar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>` : emptyState('Sin historial', 'Los cambios aparecerán aquí.', '', 'history')}</div>`;
  host.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-view]'); const r = e.target.closest('[data-revert]');
    if (v) {
      const h = entries.find((x) => x.id === v.dataset.view);
      if (h?.before) {
        const snap = typeof h.before === 'string' ? JSON.parse(h.before) : h.before;
        modal({ title: 'Versión anterior', size: 'lg', body: `<pre class="xs">${esc(JSON.stringify(snap, null, 2))}</pre>`, actions: [{ label: 'Cerrar' }] });
      }
    }
    if (r) {
      if (!(await confirmDialog({ title: 'Restaurar versión anterior', message: 'El estado actual se guardará en el historial, así que también podrás deshacer esta restauración.', confirm: 'Restaurar' }))) return;
      try { await store.revert(r.dataset.revert); toast('Versión restaurada', 'success'); ctx.refresh(); } catch (err) { toast(err.message, 'error'); }
    }
  });
}
