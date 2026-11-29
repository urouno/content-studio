// Panel de la marca activa: cinco totales, acciones pendientes (priorizadas) y próximas publicaciones.
import { store } from '../core/store.js';
import { app } from '../core/app.js';
import { on } from '../core/events.js';
import { statusIndex, statusInfo } from '../core/schema.js';
import { icon, emptyState, toast } from '../core/ui.js';
import { esc, fmtDate, todayISO, toDateKey, addDays, parseDateKey, daysBetween } from '../core/utils.js';
import { pageHeader, platformLabel } from './shared.js';
import { loadDemo } from '../services/demo.js';
import { isConfigured } from '../services/api.js';
import { laneOf, reviewCount } from '../services/ideas.js';
import { openIdeaNote } from './idea-note.js';

const pct = (n, t) => (t ? `${Math.round((n / t) * 100)} %` : '0 %');
// Fecha en que la pieza llegó a su estado actual (para saber cuánto lleva detenida).
const since = (i) => [...(i.statusHistory || [])].reverse().find((h) => h.to === i.status)?.at || i.updatedAt || i.createdAt;
const ago = (iso) => Math.max(0, daysBetween(iso, new Date()));
const dayWord = (d) => (d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`);
const STAGE_TODO = { aprobada: 'escribir el guion', guion: 'aprobar el guion', guion_aprobado: 'grabar', por_grabar: 'grabar', grabado: 'editar' };

export function render(mainEl) {
  const main = document.createElement('div'); mainEl.append(main);
  const draw = () => {
    const bId = app.brandId;
    if (!bId) {
      main.innerHTML = `${pageHeader({ title: 'Bienvenido a Content Studio', sub: 'Tu centro de contenido por marca.' })}
        <div class="card">${emptyState('Empieza creando tu primera marca', 'Cada marca es un espacio independiente con su identidad, ideas, calendario y resultados. También puedes cargar datos de demostración para explorar la app.',
        `<div class="row" style="justify-content:center"><a class="btn btn-primary" href="#/marcas?new=1">${icon('plus')}Crear marca</a><button class="btn" data-demo>${icon('sparkle')}Cargar demostración</button></div>`, 'brand')}</div>`;
      main.querySelector('[data-demo]').onclick = async () => { await loadDemo(); toast('Datos de demostración cargados', 'success'); draw(); };
      return;
    }
    const ideas = store.all('ideas', { brandId: bId }).filter((i) => i.status !== 'descartada');
    const cal = store.all('calendar', { brandId: bId });
    const pubs = store.all('publications', { brandId: bId }).filter((p) => store.get('ideas', p.ideaId));
    const today = todayISO();
    const now = new Date();
    const has = (...st) => ideas.filter((i) => st.includes(i.status));

    // ---------- Totales ----------
    const kIdeas = ideas.filter((i) => laneOf(i));
    const kScripts = has('guion', 'guion_aprobado');
    const kProcess = has('por_grabar', 'grabado', 'listo');
    const kSched = has('calendarizado');
    const kPub = has('publicado', 'analizado');
    const total = ideas.length;
    const nextSched = cal.filter((c) => c.status !== 'publicado' && c.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
    const pubMonth = pubs.filter((p) => String(p.publishedAt).startsWith(today.slice(0, 7))).length;
    const kpi = (href, color, ic, n, label, sub) => `<a class="card kpi" href="${href}" style="--kc:${color}"><div class="kpi-top"><span class="kpi-ic">${icon(ic)}</span><span class="kpi-pct">${pct(n, total)}</span></div><div class="v">${n}</div><div class="l">${label}</div><div class="kpi-sub">${sub}</div></a>`;

    // ---------- Acciones pendientes (ordenadas por urgencia) ----------
    const acts = [];
    const add = (sev, score, title, detail, href, cta) => acts.push({ sev, score, title, detail, href, cta });
    const SEVN = { danger: 3, warn: 2, info: 1 };
    const scheduled = new Set(cal.map((c) => c.ideaId));
    cal.filter((c) => c.status !== 'publicado').forEach((c) => {
      const i = store.get('ideas', c.ideaId); if (!i || statusIndex(i.status) >= statusIndex('publicado')) return;
      const d = daysBetween(parseDateKey(today), parseDateKey(c.date));
      if (d < 0) add('danger', 100 - d, i.title, `Se pasó la fecha de publicación (${fmtDate(c.date)}, ${platformLabel(c.platform)}). Publícalo o reprograma.`, `#/contenido/${i.id}/publicacion`, 'Resolver');
      else if (d <= 2 && statusIndex(i.status) < statusIndex('listo')) add('danger', 90 - d, i.title, `Se publica ${dayWord(d)} y falta ${STAGE_TODO[i.status] || 'terminarlo'}.`, `#/contenido/${i.id}`, 'Abrir');
      else if (d <= 7 && statusIndex(i.status) < statusIndex('grabado')) add('warn', 70 - d, i.title, `Se publica ${dayWord(d)} y aún falta ${STAGE_TODO[i.status] || 'grabar'}.`, `#/contenido/${i.id}`, 'Abrir');
    });
    has('listo').filter((i) => !scheduled.has(i.id)).forEach((i) => add('warn', 60 + ago(since(i)), i.title, `Está editado y sin fecha: prográmalo para no perderlo.`, `#/contenido/${i.id}/publicacion`, 'Programar'));
    has('grabado').filter((i) => ago(since(i)) >= 3).forEach((i) => add('warn', 50 + ago(since(i)), i.title, `Grabado hace ${ago(since(i))} días y sin editar.`, `#/contenido/${i.id}/edicion`, 'Editar'));
    has('guion_aprobado', 'por_grabar').filter((i) => ago(since(i)) >= 5).forEach((i) => add('info', 40 + ago(since(i)), i.title, `Guion aprobado hace ${ago(since(i))} días: toca grabarlo.`, `#/grabar/${i.id}`, 'Grabar'));
    has('guion').filter((i) => ago(since(i)) >= 7).forEach((i) => add('info', 30 + ago(since(i)), i.title, `El guion lleva ${ago(since(i))} días en desarrollo sin aprobarse.`, `#/contenido/${i.id}/guion`, 'Revisar'));
    has('aprobada').filter((i) => ago(since(i)) >= 7).sort((a, b) => since(a).localeCompare(since(b))).slice(0, 3)
      .forEach((i) => add('info', 20 + ago(since(i)), i.title, `Aprobada hace ${ago(since(i))} días y sin desarrollar.`, `#/contenido/${i.id}`, 'Desarrollar'));
    pubs.filter((p) => daysBetween(p.publishedAt, now) >= 7 && !store.find('results', (r) => r.publicationId === p.id)).slice(0, 3).forEach((p) => {
      const i = store.get('ideas', p.ideaId); if (i) add('info', 15, i.title, `Lleva ${daysBetween(p.publishedAt, now)} días publicado en ${platformLabel(p.platform)}: registra sus resultados.`, `#/contenido/${i.id}/resultados`, 'Registrar');
    });
    const next7 = cal.filter((c) => c.status !== 'publicado' && c.date >= today && c.date <= toDateKey(addDays(now, 7))).length;
    const pipeline = has('guion_aprobado', 'por_grabar', 'grabado', 'listo').length;
    if (!next7 && (pipeline || kIdeas.length)) add('warn', 55, 'Semana sin publicaciones', pipeline ? `No hay nada programado en los próximos 7 días y tienes ${pipeline} piezas en proceso.` : 'No hay nada programado en los próximos 7 días.', '#/calendario', 'Calendario');
    const toReview = reviewCount(bId);
    if (toReview >= 8) add('info', 10 + toReview, `${toReview} ideas por valorar`, 'Decide cuáles se hacen: apruébalas o pásalas a «Algún día».', '#/ideas', 'Valorar');
    acts.sort((a, b) => SEVN[b.sev] - SEVN[a.sev] || b.score - a.score);
    const urgent = acts.filter((a) => a.sev === 'danger').length;
    const SHOW = 6;
    const actRow = (a, hidden) => `<li class="act act-${a.sev}" ${hidden ? 'hidden data-more-act' : ''}><span class="act-dot" aria-hidden="true"></span><div class="act-main"><a href="${a.href}" class="act-t">${esc(a.title)}</a><span class="act-d">${esc(a.detail)}</span></div><a class="btn btn-sm" href="${a.href}">${esc(a.cta)}</a></li>`;

    // ---------- Próximas publicaciones (14 días), por día ----------
    const upcoming = cal.filter((c) => c.status !== 'publicado' && c.date >= today && c.date <= toDateKey(addDays(now, 14))).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const days = [...new Set(upcoming.map((c) => c.date))];
    const dayLabel = (k) => { const d = daysBetween(parseDateKey(today), parseDateKey(k)); return d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'short' }).format(parseDateKey(k)); };
    const ready = (i) => (statusIndex(i.status) >= statusIndex('listo') ? '<span class="rdy ok">Listo</span>' : `<span class="rdy ${daysBetween(parseDateKey(today), parseDateKey(store.find('calendar', (c) => c.ideaId === i.id)?.date || today)) <= 2 ? 'bad' : 'warn'}">Falta ${esc(STAGE_TODO[i.status] || 'terminar')}</span>`);

    const connectHint = !isConfigured() ? `<div class="notice slim">${icon('cloud')}<div>Tus datos están solo en este navegador. Para tener copia en Google Sheets y usar la IA, abre <a href="#/ajustes/conexion">Ajustes → Conexión</a>.</div></div>` : '';
    main.innerHTML = `${pageHeader({ title: app.brand()?.name || 'Panel', sub: new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(now),
      actions: `<button class="btn btn-primary" data-new>${icon('plus')}Nueva idea</button>` })}
      ${connectHint}
      <div class="kpis5">
        ${kpi('#/ideas', '#f59e0b', 'bulb', kIdeas.length, 'Ideas', `${kIdeas.filter((i) => laneOf(i) === 'review').length} por valorar · ${kIdeas.filter((i) => laneOf(i) === 'approved').length} aprobadas`)}
        ${kpi('#/contenidos?g=guion', '#6366f1', 'edit', kScripts.length, 'Guiones', `${has('guion').length} en desarrollo · ${has('guion_aprobado').length} aprobados`)}
        ${kpi('#/contenidos', '#06b6d4', 'film', kProcess.length, 'En proceso', `${has('por_grabar').length} por grabar · ${has('grabado').length} por editar · ${has('listo').length} editados`)}
        ${kpi('#/calendario', '#8b5cf6', 'calendar', kSched.length, 'Programados', nextSched ? `Próximo: ${fmtDate(nextSched.date)}` : 'Nada en agenda')}
        ${kpi('#/resultados', '#10b981', 'send', kPub.length, 'Publicados', `${pubMonth} este mes`)}
      </div>
      <div class="dash">
        <section class="card" id="alertas"><div class="card-h"><h3>Acciones pendientes</h3>${urgent ? `<span class="pill-count danger">${urgent} urgentes</span>` : `<span class="pill-count">${acts.length}</span>`}</div>
          ${acts.length ? `<ul class="acts">${acts.map((a, n) => actRow(a, n >= SHOW)).join('')}</ul>${acts.length > SHOW ? `<button type="button" class="card-more" data-more>Ver ${acts.length - SHOW} más</button>` : ''}`
            : `<div class="card-b"><p class="muted small" style="margin:0">${icon('check', 'ic-sm')} Todo al día. Nada urgente por ahora.</p></div>`}</section>
        <section class="card"><div class="card-h"><h3>Próximas publicaciones</h3><a class="small" href="#/calendario">Calendario</a></div>
          ${upcoming.length ? `<div class="agenda">${days.map((k) => `<div class="ag-day"><div class="ag-h">${esc(dayLabel(k))}</div>${upcoming.filter((c) => c.date === k).map((c) => { const i = store.get('ideas', c.ideaId); return i ? `<a class="ag-item" href="#/contenido/${i.id}"><span class="ag-time">${esc(c.time || '—')}</span><span class="ag-body"><span class="ag-t">${esc(i.title)}</span><span class="ag-m">${esc(platformLabel(c.platform))} · <span style="color:${statusInfo(i.status).color}">${esc(statusInfo(i.status).name)}</span></span></span>${ready(i)}</a>` : ''; }).join('')}</div>`).join('')}</div>`
            : `<div class="card-b"><p class="muted small" style="margin:0 0 10px">Nada programado en los próximos 14 días.</p>${has('listo').length ? `<a class="btn btn-sm" href="#/calendario">Programar ${has('listo').length} editados</a>` : ''}</div>`}</section>
      </div>`;
    main.querySelector('[data-new]').onclick = () => openIdeaNote({ onSaved: draw });
    main.querySelector('[data-more]')?.addEventListener('click', (e) => { main.querySelectorAll('[data-more-act]').forEach((x) => { x.hidden = false; }); e.currentTarget.remove(); });
  };
  draw();
  const off = on('change', (p) => { if (!p?.remote) draw(); });
  return off;
}
