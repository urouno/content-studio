import { initStore, store } from './core/store.js';
import { requestPersistence } from './core/db.js';
import { settings, applyTheme } from './core/settings.js';
import { on } from './core/events.js';
import { app, go } from './core/app.js';
import { icon, toast, delegate } from './core/ui.js';
import { esc, fmtRelative } from './core/utils.js';
import { startAutoSync, syncState, syncNow } from './services/sync.js';
import { isConfigured } from './services/api.js';
import { migrateLegacyStatuses } from './services/workflow.js';
import { openIdeaModal } from './views/shared.js';
import { reviewCount } from './services/ideas.js';

import * as dashboard from './views/dashboard.js';
// Las demás pantallas se descargan al abrirlas; el modo sin internet las guarda todas al instalarse
const al = {
  ideas: () => import('./views/ideas.js'),
  contents: () => import('./views/contents.js'),
  content: () => import('./views/content.js'),
  recording: () => import('./views/recording.js'),
  calendar: () => import('./views/calendar.js'),
  results: () => import('./views/results.js'),
  brands: () => import('./views/brands.js'),
  method: () => import('./views/method.js'),
  settingsView: () => import('./views/settings.js'),
};

const NAV = [
  { path: '/', label: 'Inicio', icon: 'grid', view: dashboard },
  { path: '/ideas', label: 'Ideas', icon: 'bulb', view: al.ideas },
  { path: '/contenidos', label: 'Contenidos', icon: 'columns', view: al.contents },
  { path: '/calendario', label: 'Calendario', icon: 'calendar', view: al.calendar },
  { path: '/resultados', label: 'Resultados', icon: 'trend', view: al.results },
  { path: '/marcas', label: 'Marcas', icon: 'brand', view: al.brands },
];
// Escritorio: barra lateral con NAV + pie (Método y Ajustes).
const SIDE_FOOT = [
  { path: '/metodo', label: 'Método', icon: 'book' }, { path: '/ajustes', label: 'Ajustes', icon: 'settings' },
];
// Celular: Inicio, Ideas, [Crear], Contenidos y "Más" (el resto).
const BOTTOM_L = ['/', '/ideas'];
const BOTTOM_R = ['/contenidos'];
const MORE = [
  { path: '/calendario', label: 'Calendario', icon: 'calendar' }, { path: '/resultados', label: 'Resultados', icon: 'trend' }, { path: '/marcas', label: 'Marcas', icon: 'brand' },
  { path: '/metodo', label: 'Método (guía de guiones)', icon: 'book' }, { path: '/ajustes', label: 'Ajustes', icon: 'settings' },
];
const ROUTES = [
  ...NAV,
  { path: '/metodo', view: al.method },
  { path: '/contenido', view: al.content },
  { path: '/grabar', view: al.recording },
  { path: '/ajustes', view: al.settingsView },
];

let current = { cleanup: null, path: null }, turnos = 0;

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [pathPart, query = ''] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const base = `/${parts[0] || ''}`;
  return { base: base === '/' ? '/' : base, params: parts.slice(1).map(safeDecode), query: Object.fromEntries(new URLSearchParams(query)) };
}

async function route() {
  const { base, params, query } = parseHash();
  const r = ROUTES.find((x) => x.path === base) || NAV[0];
  const prevPath = current.path;
  try { current.cleanup?.(); } catch (e) { console.error(e); }
  const main = document.getElementById('main'), turno = ++turnos;
  main.innerHTML = '';
  renderNav(base);
  try {
    let view = r.view;
    if (typeof view === 'function') {
      const wait = setTimeout(() => { if (turno === turnos) main.innerHTML = '<p class="muted" role="status">Abriendo…</p>'; }, 300);
      try { view = await view(); } catch (e) { console.error(e); view = null; }
      clearTimeout(wait);
      if (turno !== turnos) return;                     // ya se pidió otra pantalla
      main.innerHTML = '';
      if (!view) {                                      // solo en la primera visita: después abre con la copia guardada
        main.innerHTML = `<div class="notice warn">${icon('alert')}<div><b>Esta pantalla no se pudo descargar.</b><p>Revisa tu conexión a internet e inténtalo de nuevo.</p><button type="button" class="btn btn-sm" data-retry>Reintentar</button></div></div>`;
        main.querySelector('[data-retry]').onclick = () => location.reload();
        return;
      }
    }
    current = { cleanup: (await view.render(main, { params, query })) || null, path: base };
  } catch (e) {
    console.error(e);
    main.innerHTML = `<div class="notice danger">${icon('alert')}<div><b>Error al mostrar esta vista.</b><p>${esc(e.message)}</p></div></div>`;
  }
  if (prevPath !== base) window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

function renderNav(base) {
  const nav = document.getElementById('mainnav');
  const bId = app.brandId;
  const pendingIdeas = bId ? reviewCount(bId) : 0;
  const link = (n) => `<a href="#${n.path}" title="${n.label}" class="${n.path === base ? 'active' : ''}" ${n.path === base ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span>${n.path === '/ideas' && pendingIdeas ? `<em>${pendingIdeas}</em>` : ''}</a>`;
  nav.innerHTML = NAV.map(link).join('');
  document.getElementById('side-foot').innerHTML = SIDE_FOOT.map(link).join('');
  const moreActive = MORE.some((m) => m.path === base);
  const pick = (paths) => NAV.filter((n) => paths.includes(n.path)).map(link).join('');
  document.getElementById('bottomnav').innerHTML = pick(BOTTOM_L)
    + `<button type="button" class="bn-create" data-create aria-label="Nueva idea"><i>${icon('plus')}</i><span>Crear</span></button>`
    + pick(BOTTOM_R)
    + `<button type="button" class="${moreActive ? 'active' : ''}" data-more aria-haspopup="true" aria-expanded="false">${icon('list')}<span>Más</span></button>
    <div class="more-sheet" hidden role="menu">${MORE.map((m) => `<a href="#${m.path}" role="menuitem" class="${m.path === base ? 'active' : ''}">${icon(m.icon)}${m.label}</a>`).join('')}</div>`;
  renderBrandSwitch();
}

function renderNavBadge() {
  const n = app.brandId ? reviewCount(app.brandId) : 0;
  document.querySelectorAll('#mainnav a[href="#/ideas"], #bottomnav > a[href="#/ideas"]').forEach((a) => {
    let em = a.querySelector('em');
    if (!n) { em?.remove(); return; }
    if (!em) { em = document.createElement('em'); a.append(em); }
    em.textContent = n;
  });
}

// Selector de marca: una píldora por marca con su color (siempre hay una elegida). Se desliza en celular.
function renderBrandSwitch() {
  const host = document.getElementById('brand-switch');
  const cur = app.brandId;
  const brands = app.activeBrands();
  const pill = (b) => `<button type="button" class="bpill ${cur === b.id ? 'active' : ''}" data-b="${b.id}" style="--bc:${esc(b.color || '#6366f1')}" aria-pressed="${cur === b.id}" aria-label="${esc(b.name)}" title="${esc(b.name)}">
    <span class="bav">${esc((b.name || '?').trim().charAt(0).toUpperCase())}</span><span class="truncate">${esc(b.name)}</span></button>`;
  host.innerHTML = `<div class="brail">${brands.map(pill).join('')}
    <a class="bpill add" href="#/marcas?new=1" title="Nueva marca" aria-label="Nueva marca">${icon('plus', 'ic-sm')}</a></div>`;
  host.querySelector('.bpill.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const sideNew = document.querySelector('.side-new');
  if (sideNew) sideNew.innerHTML = `${icon('plus')}${brands.length ? 'Nueva idea' : 'Crear marca'}`;
}

function renderSyncPill() {
  const el = document.getElementById('sync-pill');
  const pending = store.pendingCount();
  const s = syncState.status;
  const labels = {
    unconfigured: 'Solo local', offline: 'Sin conexión', syncing: 'Sincronizando…', error: 'Error de sync', ok: 'Sincronizado', idle: isConfigured() ? 'Conectado' : 'Solo local',
  };
  const cls = s === 'unconfigured' || (!isConfigured() && s !== 'offline') ? '' : s;
  const changed = el.className !== `sync-pill ${cls}`;
  el.className = `sync-pill ${cls}`;
  el.innerHTML = `<span class="dot"></span>${labels[s] || 'Local'}${pending && isConfigured() ? ` · ${pending}` : ''}${syncState.conflicts ? ` · ⚠ ${syncState.conflicts}` : ''}`;
  // El letrero de falla encoge la fila de marcas: deja a la vista la marca activa.
  if (changed) document.querySelector('.bpill.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  el.title = [
    isConfigured() ? `Última sincronización: ${fmtRelative(syncState.lastSync)}` : 'Los datos se guardan solo en este navegador. Configura Google Sheets en Ajustes.',
    pending ? `${pending} cambios pendientes de subir` : '',
    syncState.lastError ? `Error: ${syncState.lastError}` : '',
    syncState.conflicts ? `${syncState.conflicts} conflictos por resolver` : '',
  ].filter(Boolean).join('\n');
}

// Celular: las tablas se muestran como tarjetas. Cada celda recibe el nombre de su columna (data-label).
function labelTables(root) {
  root.querySelectorAll('table.tbl').forEach((t) => {
    const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    if (!heads.length) return;
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (!td.hasAttribute('data-label')) td.setAttribute('data-label', heads[i] ?? ''); }));
  });
}
let labelQueued = false;
const tableObserver = new MutationObserver(() => {
  if (labelQueued) return; labelQueued = true;
  requestAnimationFrame(() => {
    labelQueued = false; labelTables(document.getElementById('main')); labelTables(document.getElementById('modal-root'));
    // Pestañas en pantallas estrechas: deja visible la pestaña activa.
    document.querySelectorAll('#main .tabs').forEach((nav) => {
      const act = nav.querySelector('.tab.active');
      if (!act || nav.dataset.scrolledTo === act.dataset.tab || nav.scrollWidth <= nav.clientWidth) return;
      nav.dataset.scrolledTo = act.dataset.tab || '1';
      nav.scrollLeft = act.offsetLeft - (nav.clientWidth - act.offsetWidth) / 2;
    });
  });
});

function updateOnline() {
  document.getElementById('offline-banner').hidden = navigator.onLine;
  renderSyncPill();
}

async function boot() {
  applyTheme();
  // Si el dispositivo se llena, se avisa aunque la pantalla que guardaba no lo atrape.
  window.addEventListener('unhandledrejection', (e) => { if (/^No se guardó/.test(e.reason?.message || '')) toast(e.reason.message, 'error'); });
  try { await initStore(); } catch (e) {
    document.getElementById('main').innerHTML = `<div class="notice danger">${icon('alert')}<div><b>No se pudo abrir la base de datos local.</b><p>${esc(e.message)}. Si estás en modo privado o abriste el archivo con file://, consulta el README (ejecución local).</p></div></div>`;
    return;
  }
  requestPersistence();
  // Estados antiguos (p. ej. "En edición") → equivalentes actuales. También tras recibir cambios remotos.
  await migrateLegacyStatuses().catch((e) => console.warn('Migración de estados', e));
  on('change', (p) => { if (p?.remote || p?.import) migrateLegacyStatuses().catch(() => {}); });
  delegate(document.getElementById('brand-switch'), 'click', '[data-b]', (e, el) => { if (el.dataset.b !== app.brandId) { app.setBrand(el.dataset.b); route(); } });
  // "Nueva idea" (barra lateral y botón central del celular).
  delegate(document.body, 'click', '[data-create]', () => { if (!app.activeBrands().length) { go('/marcas?new=1'); return; } openIdeaModal({ onSaved: () => go('/ideas') }); });
  // Menú "Más" del celular.
  const bnav = document.getElementById('bottomnav');
  const closeMore = () => { const sh = bnav.querySelector('.more-sheet'); if (sh) sh.hidden = true; bnav.querySelector('[data-more]')?.setAttribute('aria-expanded', 'false'); };
  bnav.addEventListener('click', (e) => {
    const b = e.target.closest('[data-more]');
    if (b) { const sh = bnav.querySelector('.more-sheet'); sh.hidden = !sh.hidden; b.setAttribute('aria-expanded', String(!sh.hidden)); return; }
    if (e.target.closest('.more-sheet a')) closeMore();
  });
  document.addEventListener('click', (e) => { if (!bnav.contains(e.target)) closeMore(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMore(); });
  document.getElementById('sync-pill').addEventListener('click', async () => {
    if (!isConfigured()) { go('/ajustes/conexion'); return; }
    if (syncState.conflicts) { go('/ajustes/conflictos'); return; }
    try { const r = await syncNow(); if (!r.skipped) toast(`Sincronizado: ${r.pushed} enviados, ${r.pulled} recibidos${r.conflicts ? `, ${r.conflicts} conflictos` : ''}`, r.conflicts ? 'info' : 'success'); } catch (e) { toast(e.message, 'error'); }
  });
  on('sync', renderSyncPill); on('outbox', renderSyncPill);
  on('toast', ({ msg, type, action, timeout }) => toast(msg, type, { action, ...(timeout ? { timeout } : {}) }));
  on('settings', () => applyTheme());
  window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline);
  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', (e) => { if (document.querySelector('.save-ind.dirty, .save-ind.saving')) { e.preventDefault(); e.returnValue = ''; } });
  // Cambios remotos (sincronización): refresca la vista si el usuario no está escribiendo.
  // Mantiene al día el número de ideas pendientes y las píldoras de marca en la barra superior.
  let navQueued = false;
  on('brand', () => { renderBrandSwitch(); renderNavBadge(); });
  on('change', (p) => {
    if (!p?.table || p.table === 'brands') renderBrandSwitch();
    if (navQueued || (p?.table && p.table !== 'ideas')) return;
    navQueued = true;
    requestAnimationFrame(() => { navQueued = false; renderNavBadge(); });
  });
  on('change', (p) => { if (p?.remote || p?.import || p?.wipe) { const a = document.activeElement; if (!a || !/INPUT|TEXTAREA|SELECT/.test(a.tagName)) route(); } });

  if (location.protocol === 'file:') toast('Abierto como archivo local: el modo sin conexión y algunos módulos no funcionan. Usa un servidor local (ver README).', 'error', { timeout: 12000 });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      const offer = (nw) => { if (navigator.serviceWorker.controller) toast('Hay una nueva versión de la app.', 'info', { timeout: 0, action: { label: 'Actualizar', fn: () => { nw.postMessage('skipWaiting'); } } }); };
      if (reg.waiting) offer(reg.waiting);                // se descargó otro día y sigue esperando
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => { if (nw.state === 'installed') offer(nw); });
      });
    }).catch((e) => console.warn('SW no registrado', e));
    // Recarga solo cuando una versión nueva reemplaza a otra (no en la primera instalación).
    let hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } hadController = true; });
  }
  tableObserver.observe(document.getElementById('main'), { childList: true, subtree: true });
  tableObserver.observe(document.getElementById('modal-root'), { childList: true, subtree: true });
  updateOnline();
  startAutoSync();
  await route();
}

boot();
