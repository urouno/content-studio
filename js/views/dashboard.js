// Panel de la marca activa: avance semanal, tira de calendario, acciones prioritarias y últimos resultados.
import { store } from '../core/store.js';
import { app } from '../core/app.js';
import { on } from '../core/events.js';
import { statusIndex, statusInfo } from '../core/schema.js';
import { icon, emptyState, toast } from '../core/ui.js';
import { esc, fmtDate, fmtNum, todayISO, toDateKey, addDays, parseDateKey, daysBetween } from '../core/utils.js';
import { pageHeader, platformLabel, platformShort } from './shared.js';
import { loadDemo } from '../services/demo.js';
import { isConfigured } from '../services/api.js';
import { laneOf, reviewCount } from '../services/ideas.js';
import { progressOf } from '../services/workflow.js';
import { derive } from '../services/analytics.js';

const pct = (n, t) => (t ? `${Math.round((n / t) * 100)} %` : '0 %');
// Fecha en que la pieza llegó a su estado actual (para saber cuánto lleva detenida).
const since = (i) => [...(i.statusHistory || [])].reverse().find((h) => h.to === i.status)?.at || i.updatedAt || i.createdAt;
const ago = (iso) => Math.max(0, daysBetween(iso, new Date()));
const dayWord = (d) => (d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`);
const STAGE_TODO = { aprobada: 'escribir el guion', guion: 'aprobar el guion', guion_aprobado: 'grabar', por_grabar: 'grabar', grabado: 'editar' };

const PLAT_COLOR = {
  instagram: '#3355e0',
  tiktok: '#0f8a5f',
  youtube: '#b45d09',
  youtube_long: '#b45d09',
  facebook: '#0e7490',
  linkedin: '#6d28d9',
};

function ringSvg(val, size = 64) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(100, val)) / 100);
  const color = val === 100 ? 'var(--ok)' : 'var(--accent)';
  return `<div class="ring-wrap" style="--rs:${size}px" aria-label="${val} % de avance">
    <svg viewBox="0 0 56 56"><circle class="ring-bg" cx="28" cy="28" r="${r}"/><circle class="ring-fg" cx="28" cy="28" r="${r}" style="stroke:${color};stroke-dasharray:${c.toFixed(1)};stroke-dashoffset:${off.toFixed(1)}"/></svg>
    <span class="mono-meta">${val}%</span>
  </div>`;
}

function stageChipFor(idea, fallbackLabel) {
  if (!idea) return fallbackLabel ? `<span class="act-chip chip-info mono-meta">${esc(fallbackLabel)}</span>` : '';
  const p = progressOf(idea);
  const label = p.next ? p.next.label : 'Publicado';
  const tone = p.pct >= 75 ? 'chip-ok' : p.pct >= 50 ? 'chip-accent' : 'chip-warn';
  return `<span class="act-chip ${tone} mono-meta">${p.pct}% ${esc(label)}</span>`;
}

export function render(mainEl) {
  const main = document.createElement('div'); mainEl.append(main);
  const draw = () => {
    const bId = app.brandId;
    if (!bId) {
      main.innerHTML = `${pageHeader({ title: 'Bienvenido a Content Studio', sub: 'Tu centro de contenido por marca.' })}
        <div class="card">${emptyState('Empieza creando tu primera marca', 'Cada marca es un espacio independiente con su identidad, ideas, calendario y resultados. También puedes cargar datos de demostración para explorar la app.',
        `<div class="row" style="justify-content:center"><a class="btn btn-primary" href="#/marcas?new=1">${icon('plus')}Crear marca</a><button class="btn" data-demo>${icon('sparkle')}Cargar demostración</button></div>`, 'brand')}</div>`;
      main.querySelector('[data-demo]').onclick = async () => {
        const res = await loadDemo();
        if (res?.defaultBrandId) app.setBrand(res.defaultBrandId);
        toast('Datos de demostración cargados', 'success');
        draw();
      };
      return;
    }
    const ideas = store.all('ideas', { brandId: bId }).filter((i) => i.status !== 'descartada');
    const cal = store.all('calendar', { brandId: bId });
    const pubs = store.all('publications', { brandId: bId }).filter((p) => store.get('ideas', p.ideaId));
    const today = todayISO();
    const now = new Date();
    const has = (...st) => ideas.filter((i) => st.includes(i.status));

    // ---------- Totales ----------
    const kIdeas = has('idea');
    const kScripts = has('aprobada', 'guion', 'guion_aprobado');
    const kProcess = has('por_grabar', 'grabado', 'listo');
    const pendingCalIds = new Set(cal.filter((c) => c.status !== 'publicado' && store.get('ideas', c.ideaId)).map((c) => c.ideaId));
    const kSchedCount = pendingCalIds.size;
    const kPub = has('publicado', 'analizado');
    const total = ideas.length;
    const activeApproved = ideas.filter((i) => statusIndex(i.status) >= statusIndex('aprobada') && statusIndex(i.status) < statusIndex('publicado'));
    const readyToPub = has('listo', 'calendarizado');
    const allApproved = ideas.filter((i) => statusIndex(i.status) >= statusIndex('aprobada'));
    const avgProgress = allApproved.length ? Math.round(allApproved.reduce((s, i) => s + progressOf(i).pct, 0) / allApproved.length) : 0;
    const nextSched = cal.filter((c) => c.status !== 'publicado' && c.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
    const pubMonth = pubs.filter((p) => String(p.publishedAt).startsWith(today.slice(0, 7))).length;
    const kpi = (href, color, ic, n, label, sub) => `<a class="card kpi" href="${href}" style="--kc:${color}"><div class="kpi-top"><span class="kpi-ic">${icon(ic)}</span><span class="kpi-pct mono-meta">${pct(n, total)}</span></div><div class="v">${n}</div><div class="l">${label}</div><div class="kpi-sub">${sub}</div></a>`;

    // ---------- Tira semanal (7 días: Lunes a Domingo de la semana actual) ----------
    const dow = (now.getDay() + 6) % 7; // 0 = lunes
    const weekStart = addDays(parseDateKey(today), -dow);
    const weekDays = Array.from({ length: 7 }, (_, idx) => {
      const dt = addDays(weekStart, idx);
      const key = toDateKey(dt);
      const items = cal.filter((c) => c.date === key);
      const plats = [...new Set(items.map((c) => c.platform))];
      return {
        key,
        dow: new Intl.DateTimeFormat('es', { weekday: 'short' }).format(dt).replace('.', ''),
        num: dt.getDate(),
        isToday: key === today,
        items,
        plats,
      };
    });
    const todayItems = cal.filter((c) => c.date === today);
    const todayTitles = todayItems.map((c) => store.get('ideas', c.ideaId)?.title).filter(Boolean);

    // ---------- Acciones pendientes (ordenadas por urgencia) ----------
    const acts = [];
    const add = (sev, score, title, detail, href, cta, idea = null, badge = '') => acts.push({ sev, score, title, detail, href, cta, idea, badge });
    const SEVN = { danger: 3, warn: 2, info: 1 };
    const scheduled = new Set(cal.map((c) => c.ideaId));
    cal.filter((c) => c.status !== 'publicado').forEach((c) => {
      const i = store.get('ideas', c.ideaId); if (!i || statusIndex(i.status) >= statusIndex('publicado')) return;
      const d = daysBetween(parseDateKey(today), parseDateKey(c.date));
      if (d < 0) add('danger', 100 - d, i.title, `Se pasó la fecha (${fmtDate(c.date)}, ${platformLabel(c.platform)}). Publícalo o reprograma.`, `#/contenido/${i.id}/publicacion`, 'Resolver', i);
      else if (d <= 2 && statusIndex(i.status) < statusIndex('listo')) add('danger', 90 - d, i.title, `Se publica ${dayWord(d)} y falta ${STAGE_TODO[i.status] || 'terminarlo'}.`, `#/contenido/${i.id}`, 'Abrir', i);
      else if (d <= 7 && statusIndex(i.status) < statusIndex('grabado')) add('warn', 70 - d, i.title, `Se publica ${dayWord(d)} y aún falta ${STAGE_TODO[i.status] || 'grabar'}.`, `#/contenido/${i.id}`, 'Abrir', i);
    });
    has('listo').filter((i) => !scheduled.has(i.id)).forEach((i) => add('warn', 60 + ago(since(i)), i.title, `Está editado y sin fecha: prográmalo para no perderlo.`, `#/contenido/${i.id}/publicacion`, 'Programar', i));
    has('grabado').filter((i) => ago(since(i)) >= 3).forEach((i) => add('warn', 50 + ago(since(i)), i.title, `Grabado hace ${ago(since(i))} días y sin editar.`, `#/contenido/${i.id}/edicion`, 'Editar', i));
    has('guion_aprobado', 'por_grabar').filter((i) => ago(since(i)) >= 5).forEach((i) => add('info', 40 + ago(since(i)), i.title, `Guion aprobado hace ${ago(since(i))} días: toca grabarlo.`, `#/contenido/${i.id}/grabacion`, 'Grabar', i));
    has('guion').filter((i) => ago(since(i)) >= 7).forEach((i) => add('info', 30 + ago(since(i)), i.title, `El guion lleva ${ago(since(i))} días sin aprobarse.`, `#/contenido/${i.id}/guion`, 'Revisar', i));
    has('aprobada').filter((i) => ago(since(i)) >= 7).sort((a, b) => since(a).localeCompare(since(b))).slice(0, 3)
      .forEach((i) => add('info', 20 + ago(since(i)), i.title, `Aprobada hace ${ago(since(i))} días y sin desarrollar.`, `#/contenido/${i.id}`, 'Desarrollar', i));
    pubs.filter((p) => daysBetween(p.publishedAt, now) >= 2 && !store.find('results', (r) => r.publicationId === p.id)).slice(0, 3).forEach((p) => {
      const i = store.get('ideas', p.ideaId);
      const d = daysBetween(p.publishedAt, now);
      if (i) add('info', 15 + (d >= 7 ? 5 : 0), i.title, `Lleva ${d} días publicado en ${platformLabel(p.platform)}: registra sus resultados.`, `#/contenido/${i.id}/resultados`, 'Medir', i, '+48h medir');
    });
    const next7 = cal.filter((c) => c.status !== 'publicado' && c.date >= today && c.date <= toDateKey(addDays(now, 7))).length;
    const pipeline = has('guion_aprobado', 'por_grabar', 'grabado', 'listo').length;
    if (!next7 && (pipeline || kIdeas.length)) add('warn', 55, 'Semana sin publicaciones', pipeline ? `No hay nada programado en los próximos 7 días y tienes ${pipeline} piezas en proceso.` : 'No hay nada programado en los próximos 7 días.', '#/calendario', 'Calendario', null, 'Agenda');
    const toReview = reviewCount(bId);
    if (toReview >= 8) add('info', 10 + toReview, `${toReview} ideas por valorar`, 'Decide cuáles se hacen: apruébalas o pásalas a «Algún día».', '#/ideas', 'Valorar', null, 'Ideas');
    acts.sort((a, b) => SEVN[b.sev] - SEVN[a.sev] || b.score - a.score);
    const urgent = acts.filter((a) => a.sev === 'danger').length;
    const SHOW = 6;
    const actRow = (a, hidden) => {
      const platMeta = a.idea?.platforms?.length ? `<span class="mono-meta xs muted">${a.idea.platforms.map(platformShort).join(' · ')}</span>` : '';
      return `<li class="act act-${a.sev}" ${hidden ? 'hidden data-more-act' : ''}><span class="act-dot" aria-hidden="true"></span><div class="act-main">
        <div class="act-meta">${stageChipFor(a.idea, a.badge)}${platMeta}</div>
        <a href="${a.href}" class="act-t">${esc(a.title)}</a>
        <span class="act-d">${esc(a.detail)}</span>
      </div><a class="act-go" href="${a.href}" title="${esc(a.cta)}" aria-label="${esc(a.cta)}"><span>${esc(a.cta)}</span>${icon('right', 'ic-sm')}</a></li>`;
    };

    // ---------- Últimos resultados (+48h medir) ----------
    const recentPub = [...pubs].sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)))[0];
    let latestResultsCard = '';
    if (recentPub) {
      const pubIdea = store.get('ideas', recentPub.ideaId);
      const resList = store.filter('results', (r) => r.publicationId === recentPub.id).sort((a, b) => String(b.measuredAt).localeCompare(String(a.measuredAt)));
      const latestRes = resList[0];
      const daysPub = Math.max(0, daysBetween(recentPub.publishedAt, now));
      const needsMeasure = daysPub >= 2 && (!latestRes || (daysPub >= 7 && (latestRes.daysSincePublish || 0) < 6));
      const d = latestRes ? derive(latestRes.metrics || {}) : null;
      const reachVal = latestRes?.metrics?.reach ?? latestRes?.metrics?.views ?? d?.views;
      const savesVal = latestRes?.metrics?.saves ?? latestRes?.metrics?.shares;
      latestResultsCard = `<section class="card dash-res">
        <div class="card-h">
          <h3>${icon('trend', 'ic-sm')}Últimos resultados</h3>
          ${needsMeasure ? `<a class="chip-remind mono-meta" href="#/contenido/${recentPub.ideaId}/resultados">${icon('clock', 'ic-sm')}+48h medir</a>` : `<a class="small" href="#/resultados">Ver todo</a>`}
        </div>
        <div class="card-b stack">
          <a class="res-pub-box" href="#/contenido/${recentPub.ideaId}/resultados">
            <span class="xs muted">Publicado ${daysPub === 0 ? 'hoy' : `hace ${daysPub} día${daysPub === 1 ? '' : 's'}`} · ${esc(platformLabel(recentPub.platform))}</span>
            <b>${esc(pubIdea?.title || 'Publicación reciente')}</b>
          </a>
          ${latestRes ? `<div class="res-mini-grid">
            <div class="res-mini"><span class="xs muted">${latestRes.metrics?.reach != null ? 'Alcance' : 'Vistas'}</span><b class="mono-meta">${fmtNum(reachVal)}</b></div>
            <div class="res-mini"><span class="xs muted">${latestRes.metrics?.saves != null ? 'Guardados' : 'Compartidos'}</span><b class="mono-meta">${fmtNum(savesVal)}</b></div>
          </div>` : `<div class="row-between"><span class="xs muted">Aún sin métricas registradas.</span><a class="btn btn-sm btn-primary" href="#/contenido/${recentPub.ideaId}/resultados">Registrar</a></div>`}
        </div>
      </section>`;
    }

    // ---------- Próximas publicaciones (14 días), por día ----------
    const upcoming = cal.filter((c) => c.status !== 'publicado' && c.date >= today && c.date <= toDateKey(addDays(now, 14))).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const days = [...new Set(upcoming.map((c) => c.date))];
    const dayLabel = (k) => { const d = daysBetween(parseDateKey(today), parseDateKey(k)); return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'short' }).format(parseDateKey(k)); };
    const ready = (i, date) => (statusIndex(i.status) >= statusIndex('listo') ? '<span class="rdy ok">Listo</span>' : `<span class="rdy ${daysBetween(parseDateKey(today), parseDateKey(date || today)) <= 2 ? 'bad' : 'warn'}">Falta ${esc(STAGE_TODO[i.status] || 'terminar')}</span>`);

    const connectHint = !isConfigured() ? `<div class="notice slim">${icon('cloud')}<div>Tus datos están solo en este navegador. Para tener copia en Google Sheets y usar la IA, abre <a href="#/ajustes/conexion">Ajustes → Conexión</a>.</div></div>` : '';
    main.innerHTML = `${pageHeader({ title: app.brand()?.name || 'Panel', sub: new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(now) })}
      ${connectHint}

      <section class="card dash-hero">
        <div class="dash-hero-top">
          <div>
            <div class="row" style="gap:8px;margin-bottom:6px"><span class="fmt-pill fmt-short mono-meta">${esc(app.brand()?.name || 'Marca')}</span><span class="xs muted">${pubMonth} publicado${pubMonth === 1 ? '' : 's'} este mes</span></div>
            <h2 class="dash-hero-t">${avgProgress}% avance del pipeline</h2>
            <p class="small muted" style="margin:4px 0 0">${activeApproved.length ? `Tienes ${activeApproved.length} pieza${activeApproved.length === 1 ? '' : 's'} en marcha y ${readyToPub.length} lista${readyToPub.length === 1 ? '' : 's'} para salir.` : 'Aprueba una idea para arrancar el ciclo de producción.'}</p>
          </div>
          ${ringSvg(avgProgress, 68)}
        </div>
        <div class="dash-hero-stats">
          <a class="hero-stat" href="#/contenidos"><span class="hs-ic">${icon('layers', 'ic-sm')}</span><div><b class="mono-meta">${activeApproved.length}</b><span>pieza${activeApproved.length === 1 ? '' : 's'} activa${activeApproved.length === 1 ? '' : 's'}</span></div></a>
          <a class="hero-stat is-ok" href="#/calendario"><span class="hs-ic">${icon('check', 'ic-sm')}</span><div><b class="mono-meta">${readyToPub.length}</b><span>lista${readyToPub.length === 1 ? '' : 's'} para publicar</span></div></a>
        </div>
      </section>

      <div class="kpis5">
        ${kpi('#/ideas', '#f59e0b', 'bulb', kIdeas.length, 'Ideas', `${kIdeas.filter((i) => laneOf(i) === 'review').length} por valorar · ${kIdeas.filter((i) => laneOf(i) === 'someday').length} algún día`)}
        ${kpi('#/contenidos?g=guion', '#6366f1', 'edit', kScripts.length, 'Guiones', `${has('aprobada').length} por escribir · ${has('guion').length} por aprobar`)}
        ${kpi('#/contenidos?g=proceso', '#06b6d4', 'film', kProcess.length, 'En proceso', `${has('por_grabar').length} grabar · ${has('grabado').length} editar · ${has('listo').length} listos`)}
        ${kpi('#/calendario', '#8b5cf6', 'calendar', kSchedCount, 'Programados', nextSched ? `Próximo: ${fmtDate(nextSched.date)}` : 'Nada en agenda')}
        ${kpi('#/resultados', '#10b981', 'send', kPub.length, 'Publicados', `${pubMonth} este mes`)}
      </div>

      <section class="card week-strip-card">
        <div class="card-h">
          <h3>Calendario editorial</h3>
          <div class="week-legend mono-meta">
            <span><i style="background:${PLAT_COLOR.instagram}"></i>IG</span>
            <span><i style="background:${PLAT_COLOR.tiktok}"></i>TT</span>
            <span><i style="background:${PLAT_COLOR.youtube}"></i>YT</span>
          </div>
        </div>
        <div class="card-b">
          <div class="wstrip">
            ${weekDays.map((d) => `<a class="wday ${d.isToday ? 'is-today' : ''}" href="#/calendario" title="${d.items.length} publicación(es)">
              <span class="wday-n">${esc(d.dow)}</span>
              <b class="wday-d mono-meta">${d.num}</b>
              <span class="wday-dots">${d.plats.slice(0, 3).map((p) => `<i style="background:${PLAT_COLOR[p] || 'var(--accent)'}"></i>`).join('')}</span>
            </a>`).join('')}
          </div>
          <div class="wstrip-foot">
            <span class="wstrip-today">${icon('calendar', 'ic-sm')}${todayTitles.length ? `Hoy: <b>${esc(todayTitles.slice(0, 2).join(' + '))}</b>${todayTitles.length > 2 ? ` (+${todayTitles.length - 2})` : ''}` : 'Hoy no hay publicaciones programadas.'}</span>
            <a class="small" href="#/calendario">Ver</a>
          </div>
        </div>
      </section>

      <div class="dash">
        <section class="card" id="alertas"><div class="card-h"><h3>Acciones prioritarias</h3>${urgent ? `<span class="pill-count danger mono-meta">${urgent} urgentes</span>` : `<span class="pill-count mono-meta">${acts.length} pendientes</span>`}</div>
          ${acts.length ? `<ul class="acts">${acts.map((a, n) => actRow(a, n >= SHOW)).join('')}</ul>${acts.length > SHOW ? `<button type="button" class="card-more" data-more>Ver ${acts.length - SHOW} más</button>` : ''}`
            : `<div class="card-b"><p class="muted small" style="margin:0">${icon('check', 'ic-sm')} Todo al día. Nada urgente por ahora.</p></div>`}</section>
        <div class="stack-lg">
          ${latestResultsCard}
          <section class="card"><div class="card-h"><h3>Próximas publicaciones</h3><a class="small" href="#/calendario">Calendario</a></div>
            ${upcoming.length ? `<div class="agenda">${days.map((k) => `<div class="ag-day"><div class="ag-h">${esc(dayLabel(k))}</div>${upcoming.filter((c) => c.date === k).map((c) => { const i = store.get('ideas', c.ideaId); return i ? `<a class="ag-item" href="#/contenido/${i.id}"><span class="ag-time mono-meta">${esc(c.time || '—')}</span><span class="ag-body"><span class="ag-t">${esc(i.title)}</span><span class="ag-m">${esc(platformLabel(c.platform))} · <span style="color:${statusInfo(i.status).color}">${esc(statusInfo(i.status).name)}</span></span></span>${ready(i, c.date)}</a>` : ''; }).join('')}</div>`).join('')}</div>`
              : `<div class="card-b"><p class="muted small" style="margin:0 0 10px">Nada programado en los próximos 14 días.</p>${has('listo').length ? `<a class="btn btn-sm" href="#/calendario">Programar ${has('listo').length} editados</a>` : ''}</div>`}</section>
        </div>
      </div>`;
    main.querySelector('[data-more]')?.addEventListener('click', (e) => { main.querySelectorAll('[data-more-act]').forEach((x) => { x.hidden = false; }); e.currentTarget.remove(); });
  };
  draw();
  const off = on('change', (p) => { if (!p?.remote) draw(); });
  return off;
}
