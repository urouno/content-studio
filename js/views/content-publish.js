// Copies, calendarización/publicación y registro de resultados de un contenido.
import { store } from '../core/store.js';
import { settings } from '../core/settings.js';
import { icon, toast, confirmDialog, withBusy, emptyState, modal, renderFields, readFields, validateFields, setSaving } from '../core/ui.js';
import { esc, fmtDate, todayISO, copyText, debounce, fmtNum, fmtPct, daysBetween, download } from '../core/utils.js';
import { PLATFORMS, byId } from '../services/methodology.js';
import { METRICS, DERIVED } from '../core/schema.js';
import { approvedVersion, schedule, removeSchedule, markPublished, addResult, scriptFor } from '../services/workflow.js';
import { aiCopies } from '../services/assistant.js';
import { buildCopiesPrompt, parsePastedCopies, formatCopyForClipboard, guionistaInstructions } from '../services/script-bridge.js';
import { derive } from '../services/analytics.js';
import { aiGuard, platformLabel, platformShort } from './shared.js';

const PLATFORM_STUDIO_URL = {
  tiktok: 'https://www.tiktok.com/tiktokstudio/upload',
  instagram: 'https://www.instagram.com/',
  facebook: 'https://business.facebook.com/latest/composer',
  youtube: 'https://studio.youtube.com/',
  youtube_long: 'https://studio.youtube.com/',
  linkedin: 'https://www.linkedin.com/feed/',
};

const PLATFORM_PUB_GUIDE = {
  instagram: 'Portada 9:16 + audio en tendencia + ubicación/etiquetas',
  tiktok: 'Copy corto + 3 hashtags de nicho + primer comentario',
  youtube: 'Título SEO < 60 caracteres + descripción con enlace',
  youtube_long: 'Miniatura de alto contraste + capítulos + tarjeta final',
  facebook: 'Copy conversacional + primer comentario con enlace',
  linkedin: 'Gancho en las primeras 2 líneas + sin enlaces en el cuerpo',
};

const PUB_CHECK_ITEMS = [
  { id: 'video', label: 'Video exportado y revisado', hint: 'Audio limpio, subtítulos sin tapar la interfaz' },
  { id: 'cover', label: 'Portada / miniatura lista', hint: 'Texto legible y encuadre centrado' },
  { id: 'copy', label: 'Copy y hashtags revisados', hint: 'Con créditos obligatorios si aplica' },
  { id: 'dm', label: 'Primer comentario o palabra clave de DM', hint: 'Listo para fijar al publicar' },
];

function getPubChecklist(ideaId) {
  try { return JSON.parse(localStorage.getItem(`cs.pubcheck.${ideaId}`) || '{}'); } catch { return {}; }
}
function setPubChecklist(ideaId, state) {
  try { localStorage.setItem(`cs.pubcheck.${ideaId}`, JSON.stringify(state)); } catch { /* */ }
}
function getMeasureReminder(ideaId) {
  try { const v = localStorage.getItem(`cs.remind.${ideaId}`); return v == null ? true : v === '1'; } catch { return true; }
}
function setMeasureReminder(ideaId, on) {
  try { localStorage.setItem(`cs.remind.${ideaId}`, on ? '1' : '0'); } catch { /* */ }
}

/** Devuelve avisos de medición pendiente (hitos de 2, 7 y 30 días tras publicar). */
function pendingMeasurements(pubs) {
  const milestones = [2, 7, 30];
  const due = [];
  for (const p of pubs) {
    const days = daysBetween(p.publishedAt, todayISO());
    if (!Number.isFinite(days) || days < 2) continue;
    const res = store.filter('results', (r) => r.publicationId === p.id);
    const maxMeasured = res.reduce((m, r) => Math.max(m, Number(r.daysSincePublish) || 0), -1);
    const target = [...milestones].reverse().find((d) => days >= d);
    if (target && maxMeasured < target - 1) {
      due.push({ pub: p, days, target });
    }
  }
  return due;
}

// ---------- Copies ----------
export function renderCopies(host, b, ctx) {
  const { idea } = b;
  const ver = approvedVersion(idea.id);
  const credits = () => scriptFor(idea.id)?.credits || '';
  const draw = () => {
    const copies = store.filter('copies', (c) => c.ideaId === idea.id).sort((a, c) => a.platform.localeCompare(c.platform) || (a.variant || 0) - (c.variant || 0));
    const platforms = idea.platforms?.length ? idea.platforms : ['tiktok', 'instagram'];
    const cred = credits();
    host.innerHTML = `${ver ? '' : `<div class="notice warn" style="margin-bottom:12px">${icon('alert')}<div><b>Sin guion aprobado.</b><p>Los copies salen mejor a partir del guion aprobado, pero puedes copiar el prompt o escribirlos a mano igualmente.</p></div></div>`}
      ${cred ? `<div class="notice warn" style="margin-bottom:12px">${icon('alert')}<div><b>Créditos obligatorios en la publicación</b><p>El video usa material de terceros con licencia de atribución. Al copiar cualquier copy se incluye automáticamente: <b>Créditos: ${esc(cred)}</b>.</p></div></div>` : ''}
      <div class="card" style="margin-bottom:16px"><div class="card-b stack" style="gap:10px">
        <div class="row" style="flex-wrap:wrap"><span class="small muted">Plataformas:</span>${PLATFORMS.map((p) => `<label class="chip-opt"><input type="checkbox" data-pl="${p.id}" ${platforms.includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div>
        <div class="row" style="flex-wrap:wrap;gap:8px">
          <button class="btn btn-sm btn-primary" data-cprompt>${icon('copy', 'ic-sm')}Copiar prompt (Claude / Gemini)</button>
          <button class="btn btn-sm" data-cpaste>${icon('upload', 'ic-sm')}Pegar copies</button>
          <button class="btn btn-sm btn-ghost" data-manual>${icon('plus', 'ic-sm')}Copy manual</button>
          <button class="btn btn-sm btn-ghost" data-gen ${ver ? '' : 'disabled'}>${icon('sparkle', 'ic-sm')}O generar por API</button>
        </div></div></div>
      ${copies.length ? `<div class="grid g-2">${copies.map((c) => copyCard(c)).join('')}</div>` : `<div class="card">${emptyState('Sin copies', 'Copia el prompt para Claude.ai o Gemini y pega los copies de vuelta, o crea uno manual.', '', 'text')}</div>`}`;
  };
  draw();
  // Cola de cambios por copy: varios campos o copies editados antes del guardado no se pierden.
  const pending = new Map();
  const saveCopy = debounce(async () => {
    for (const [id, patch] of [...pending]) {
      pending.delete(id);
      try { setSaving('saving'); await store.update('copies', id, patch); setSaving('saved'); } catch (e) { toast(e.message, 'error'); }
    }
  }, 600);
  host.addEventListener('input', (e) => {
    const card = e.target.closest('[data-copy]'); const f = e.target.dataset.f; if (!card || !f) return;
    const val = f === 'hashtags' ? e.target.value.split(/[\s,]+/).filter(Boolean).map((h) => (h.startsWith('#') ? h : `#${h}`)) : e.target.value;
    setSaving('dirty'); pending.set(card.dataset.copy, { ...(pending.get(card.dataset.copy) || {}), [f]: val }); saveCopy();
    if (f === 'caption') { const cnt = card.querySelector('[data-count]'); const max = byId(PLATFORMS, store.get('copies', card.dataset.copy)?.platform)?.maxCaption || 2200; cnt.textContent = `${e.target.value.length}/${max}`; cnt.classList.toggle('over', e.target.value.length > max); }
  });
  host.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const card = t.closest('[data-copy]'); const cid = card?.dataset.copy;
    const selectedPlats = () => [...host.querySelectorAll('[data-pl]:checked')].map((x) => x.dataset.pl);
    if (t.dataset.approve != null) { await saveCopy.flush?.(); const c = store.get('copies', cid); await store.update('copies', cid, { status: c.status === 'aprobado' ? 'borrador' : 'aprobado' }); draw(); }
    if (t.dataset.copyall != null) { await saveCopy.flush?.(); const c = store.get('copies', cid); await copyText(formatCopyForClipboard(c, credits())); toast('Copy listo para publicar copiado al portapapeles', 'success'); }
    if (t.dataset.del != null) { if (await confirmDialog({ title: 'Eliminar copy', message: 'Irá a la papelera.', confirm: 'Eliminar' })) { await store.remove('copies', cid); draw(); ctx.refresh(); } }
    if (t.dataset.manual != null) { const pl = selectedPlats()[0] || 'instagram'; await store.create('copies', { brandId: idea.brandId, ideaId: idea.id, platform: pl, title: '', caption: '', description: '', ctaText: '', hashtags: [], coverText: '', variant: 1, status: 'borrador' }); draw(); }
    if (t.dataset.cprompt != null) {
      const pls = selectedPlats();
      if (!pls.length) { toast('Elige al menos una plataforma', 'error'); return; }
      openCopiesPromptModal(store.get('ideas', idea.id), pls);
    }
    if (t.dataset.cpaste != null) {
      openPasteCopiesModal(store.get('ideas', idea.id), selectedPlats(), { onSaved: () => { draw(); ctx.refresh(); } });
    }
    if (t.dataset.gen != null) {
      if (!aiGuard()) return;
      const pls = selectedPlats();
      if (!pls.length) { toast('Elige al menos una plataforma', 'error'); return; }
      await withBusy(t, async () => {
        try {
          const list = await aiCopies(store.get('ideas', idea.id), pls);
          for (const c of list) await store.create('copies', { brandId: idea.brandId, ideaId: idea.id, platform: c.platform, variant: c.variant || 1, title: c.title || '', caption: c.caption || '', description: c.description || '', ctaText: c.ctaText || '', hashtags: c.hashtags || [], coverText: c.coverText || '', status: 'borrador' });
          toast(`${list.length} copies generados`, 'success'); draw(); ctx.refresh();
        } catch (err) { toast(err.message, 'error'); }
      }, 'Escribiendo…');
    }
  });
  return () => saveCopy.flush?.();
}

function openCopiesPromptModal(idea, platforms) {
  let savedMode = 'short';
  try { savedMode = localStorage.getItem('cs.promptMode') || 'short'; } catch { /* */ }
  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `
    <div class="field"><label>Destino del prompt</label><select class="input input-sm" data-pmode>
      <option value="short" ${savedMode === 'short' ? 'selected' : ''}>Proyecto de Claude / Gem de Gemini (corto)</option>
      <option value="full" ${savedMode === 'full' ? 'selected' : ''}>Chat nuevo desde cero (completo con ficha)</option>
    </select></div>
    <div class="field">
      <label class="row-between"><span>Prompt de copies (${platforms.map(platformLabel).join(', ')})</span><span class="xs muted" data-pstats></span></label>
      <textarea class="input mono" rows="12" data-pout readonly style="font-size:12px;line-height:1.45"></textarea>
    </div>
    <div class="row-between" style="flex-wrap:wrap;gap:8px">
      <span class="xs muted">Tu mismo Proyecto de Claude / Gem de Gemini sirve para guiones y copies.</span>
      <button type="button" class="btn btn-sm" data-dl-guide>${icon('download', 'ic-sm')}Instrucciones Proyecto / Gem (.md)</button>
    </div>
  `;
  const modeEl = body.querySelector('[data-pmode]');
  const outEl = body.querySelector('[data-pout]');
  const statsEl = body.querySelector('[data-pstats]');
  const refresh = () => {
    const m = modeEl.value;
    try { localStorage.setItem('cs.promptMode', m); } catch { /* */ }
    const prompt = buildCopiesPrompt(idea, platforms, { mode: m });
    outEl.value = prompt;
    statsEl.textContent = `${prompt.length.toLocaleString('es')} caracteres · ≈ ${Math.round(prompt.length / 4).toLocaleString('es')} tokens`;
  };
  modeEl.addEventListener('change', refresh);
  body.querySelector('[data-dl-guide]').onclick = () => {
    download('GUIONISTA-CONTENT-STUDIO.md', guionistaInstructions(), 'text/markdown;charset=utf-8');
    toast('Instrucciones actualizadas descargadas (incluye formato de guiones y copies).', 'success');
  };
  refresh();
  modal({
    title: 'Prompt de copies para Claude / Gemini',
    body,
    size: 'lg',
    actions: [
      { label: 'Cerrar' },
      { label: `${icon('copy')}Copiar prompt`, kind: 'primary', onClick: async () => { await copyText(outEl.value); toast('Prompt copiado. Pégalo en Claude.ai o Gemini y luego usa «Pegar copies».', 'success'); return true; } },
    ],
  });
}

function openPasteCopiesModal(idea, platforms, { onSaved } = {}) {
  let parsed = { copies: [], warnings: [] };
  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `
    <p class="small muted" style="margin:0">Pega los copies que te entregó Claude.ai o Gemini en formato Markdown (<code>## Copy: Instagram Reels</code>, <code>### Caption</code>…). Se guardan en la app y se sincronizan con Google Sheets.</p>
    <textarea class="input mono" rows="12" data-in placeholder="Pega aquí los copies de Claude.ai o Gemini…" style="font-size:12px;line-height:1.45"></textarea>
    <div data-preview></div>
  `;
  const input = body.querySelector('[data-in]');
  const preview = body.querySelector('[data-preview]');
  const updatePreview = () => {
    const val = input.value;
    if (!val.trim()) { parsed = { copies: [], warnings: [] }; preview.innerHTML = ''; return; }
    parsed = parsePastedCopies(val, platforms);
    if (parsed.copies.length) {
      preview.innerHTML = `<div class="card"><div class="card-b stack small" style="gap:6px">
        <div class="row-between"><b>${parsed.copies.length} copy(s) detectado(s)</b><span class="badge" style="--bc:var(--ok)">Listo para guardar</span></div>
        ${parsed.copies.map((c) => `<div style="border-top:1px solid var(--line);padding-top:6px"><div class="row-between"><b>${esc(platformLabel(c.platform))}</b><span class="xs muted">${c.caption.length} car. · ${c.hashtags.length} hashtags${c.coverText ? ' · portada' : ''}</span></div>${c.caption ? `<p class="xs muted" style="margin:3px 0 0">${esc(c.caption.slice(0, 120))}${c.caption.length > 120 ? '…' : ''}</p>` : ''}</div>`).join('')}
      </div></div>`;
    } else {
      preview.innerHTML = `<div class="notice warn">${icon('alert')}<div><p style="margin:0">${esc(parsed.warnings[0] || 'No se reconoció el formato de copies.')}</p></div></div>`;
    }
  };
  input.addEventListener('input', updatePreview);
  modal({
    title: 'Pegar copies desde Claude / Gemini',
    body,
    size: 'lg',
    actions: [
      { label: 'Cancelar' },
      { label: `${icon('check')}Guardar copies`, kind: 'primary', onClick: async () => {
        updatePreview();
        if (!parsed.copies.length) { toast('Pega primero al menos un bloque ## Copy: Plataforma.', 'error'); return false; }
        const existing = store.filter('copies', (c) => c.ideaId === idea.id);
        for (const c of parsed.copies) {
          const samePlat = existing.filter((x) => x.platform === c.platform).length;
          await store.create('copies', {
            brandId: idea.brandId, ideaId: idea.id, platform: c.platform, variant: samePlat + 1,
            title: c.title, caption: c.caption, description: c.description, ctaText: c.ctaText,
            hashtags: c.hashtags, coverText: c.coverText, status: 'borrador',
          });
        }
        toast(`${parsed.copies.length} copy(s) guardados y sincronizados con Google Sheets`, 'success');
        onSaved?.();
        return true;
      } },
    ],
  });
}

function copyCard(c) {
  const p = byId(PLATFORMS, c.platform);
  const max = p?.maxCaption || 2200;
  const cap = String(c.caption || '');
  return `<section class="card copy-card ${c.status === 'aprobado' ? 'approved' : ''}" data-copy="${c.id}">
    <div class="card-h"><h3>${esc(p?.name || c.platform)} <span class="xs muted">variante ${c.variant || 1}</span></h3>
      <div class="row">${c.status === 'aprobado' ? `<span class="badge" style="--bc:var(--ok)">Aprobado</span>` : '<span class="badge">Borrador</span>'}
      <button class="btn btn-sm" data-approve>${c.status === 'aprobado' ? 'Reabrir' : `${icon('check', 'ic-sm')}Aprobar`}</button><button class="icon-btn sm" data-copyall title="Copiar todo listo para publicar">${icon('copy', 'ic-sm')}</button><button class="icon-btn sm" data-del title="Eliminar">${icon('trash', 'ic-sm')}</button></div></div>
    <div class="card-b stack">
      ${c.platform === 'youtube' || c.platform === 'youtube_long' || c.title ? `<label class="field"><span>Título${p?.titleMax ? ` (≤ ${p.titleMax})` : ''}</span><input class="input" data-f="title" value="${esc(c.title)}" ${p?.titleMax ? `maxlength="${p.titleMax}"` : ''}></label>` : ''}
      <label class="field"><span class="row-between">Caption <span class="xs muted ${cap.length > max ? 'over' : ''}" data-count>${cap.length}/${max}</span></span><textarea class="input" rows="6" data-f="caption">${esc(cap)}</textarea></label>
      ${c.description || c.platform === 'youtube' || c.platform === 'youtube_long' ? `<label class="field"><span>Descripción</span><textarea class="input" rows="3" data-f="description">${esc(c.description)}</textarea></label>` : ''}
      <div class="form-grid"><label class="field"><span>CTA escrito</span><input class="input" data-f="ctaText" value="${esc(c.ctaText)}"></label>
      <label class="field"><span>Texto de portada</span><input class="input" data-f="coverText" value="${esc(c.coverText)}"></label></div>
      <label class="field"><span>Hashtags <span class="xs muted">(recomendado ${p?.hashtags?.join('–') || '3–5'})</span></span><input class="input" data-f="hashtags" value="${esc((c.hashtags || []).join(' '))}"></label>
    </div></section>`;
}

// ---------- Publicación ----------
export function renderPublishing(host, b, ctx) {
  const { idea } = b;
  const draw = () => {
    const cal = store.filter('calendar', (c) => c.ideaId === idea.id).sort((a, c) => a.date.localeCompare(c.date));
    const pubs = store.filter('publications', (p) => p.ideaId === idea.id);
    const allCopies = store.filter('copies', (c) => c.ideaId === idea.id).sort((a, c) => (c.status === 'aprobado') - (a.status === 'aprobado') || a.platform.localeCompare(c.platform));
    const approvedCopies = allCopies.filter((c) => c.status === 'aprobado');
    const kitCopies = approvedCopies.length ? approvedCopies : allCopies;
    const ready = ['listo', 'calendarizado', 'publicado', 'analizado'].includes(idea.status);
    const published = pubs.length > 0;
    const pending = cal.filter((c) => c.status !== 'publicado');
    const dueMetrics = getMeasureReminder(idea.id) ? pendingMeasurements(pubs) : [];
    const checkState = getPubChecklist(idea.id);
    const remindOn = getMeasureReminder(idea.id);
    const credits = scriptFor(idea.id)?.credits || '';
    const targetPlats = (idea.platforms?.length ? idea.platforms : [...new Set([...cal.map((c) => c.platform), ...allCopies.map((c) => c.platform)])]);
    const platCheckList = targetPlats.length ? targetPlats : ['instagram', 'tiktok'];
    const platDoneCount = platCheckList.filter((pid) => checkState[`plat:${pid}`]).length;

    const topBanner = published
      ? `<section class="card step-card is-done" style="margin-bottom:16px"><div class="card-b"><div class="step-main">
          <div><h3>${icon('check')}${pending.length ? `Publicado (${pending.length} pendiente${pending.length > 1 ? 's' : ''})` : 'Publicado (100%)'}</h3>
            <p class="small muted">${pending.length ? 'Ya salió en al menos una red; todavía tienes fechas pendientes abajo.' : 'Listo. Registra sus resultados a los 2, 7 y 30 días para medir qué funciona mejor.'}</p></div>
          <div class="step-acts"><button class="btn" data-now>${icon('send', 'ic-sm')}Otra red</button><button class="btn btn-primary" data-tores>Registrar resultados${icon('right', 'ic-sm')}</button></div>
        </div></div></section>`
      : (!ready ? `<div class="notice info" style="margin-bottom:16px">${icon('info')}<div><b>Aún sin marcar como editado</b><p class="small" style="margin:2px 0 0">Puedes preparar copies y reservar fecha en el calendario desde ahora.</p></div></div>` : '');

    host.innerHTML = `${topBanner}
      ${dueMetrics.length ? `<div class="notice warn" style="margin-bottom:16px">${icon('chart')}<div style="flex:1"><b>Toca registrar resultados</b><p class="small" style="margin:4px 0 0">${dueMetrics.map((d) => `${esc(platformLabel(d.pub.platform))} lleva ${d.days} días (hito ${d.target} d)`).join(' · ')}</p></div><button class="btn btn-sm btn-primary" data-tores>Registrar ahora</button></div>` : ''}
      <div class="split"><div class="stack-lg">
        <section class="card">
          <div class="card-h">
            <div><h3>${icon('sparkle', 'ic-sm')}Puente de Copies</h3><span class="xs muted">Claude / Gemini · Captions y hashtags</span></div>
            <span class="tag mono-meta">.md · ${approvedCopies.length}/${allCopies.length}</span>
          </div>
          <div class="card-b stack" style="gap:10px">
            ${credits ? `<p class="xs muted" style="margin:0">Créditos obligatorios incluidos al copiar: <b>${esc(credits)}</b></p>` : ''}
            <div class="row" style="gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-primary" data-qcprompt style="flex:1;justify-content:center">${icon('copy', 'ic-sm')}Copiar prompt de copies</button>
              <button type="button" class="btn" data-gocopies style="flex:1;justify-content:center">${icon('text', 'ic-sm')}${allCopies.length ? `Ver / editar copies (${allCopies.length})` : 'Pegar o escribir copies'}</button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-h"><h3>${icon('checklist')}Kit y Checklist de Publicación</h3><span class="tp-shot-pill mono-meta ${platDoneCount === platCheckList.length && platCheckList.length ? 'is-ok' : ''}">${platDoneCount}/${platCheckList.length} listos</span></div>
          <div class="card-b stack" style="gap:8px">
            <div class="pub-check-list">
              ${platCheckList.map((pid) => {
                const key = `plat:${pid}`;
                const checked = !!checkState[key];
                const matchCopy = kitCopies.find((c) => c.platform === pid);
                return `<div class="pub-check-row ${checked ? 'is-checked' : ''}">
                  <label class="pub-check-main">
                    <input type="checkbox" data-pcheck="${esc(key)}" ${checked ? 'checked' : ''}>
                    <span class="plat-pill plat-${esc(pid)}">${esc(platformShort(pid))}</span>
                    <span class="pub-check-body"><b>${esc(platformLabel(pid))}</b><small>${esc(PLATFORM_PUB_GUIDE[pid] || 'Revisa portada, copy y hashtags')}</small></span>
                  </label>
                  <div class="pub-check-acts">
                    ${matchCopy ? `<button type="button" class="btn btn-sm" data-copyc="${matchCopy.id}" title="Copiar copy listo">${icon('copy', 'ic-sm')}Copy</button>` : ''}
                    ${PLATFORM_STUDIO_URL[pid] ? `<a class="icon-btn sm" href="${esc(PLATFORM_STUDIO_URL[pid])}" target="_blank" rel="noopener" title="Abrir ${esc(platformLabel(pid))}" aria-label="Abrir ${esc(platformLabel(pid))}">${icon('external', 'ic-sm')}</a>` : ''}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <details class="more-fields" style="margin-top:4px">
              <summary>${icon('down', 'ic-sm')}Checklist general antes de subir <span class="mono-meta xs muted">(${PUB_CHECK_ITEMS.filter((i) => checkState[i.id]).length}/${PUB_CHECK_ITEMS.length})</span></summary>
              <div class="pub-check-list" style="margin-top:8px">
                ${PUB_CHECK_ITEMS.map((item) => `<label class="pub-check-row ${checkState[item.id] ? 'is-checked' : ''}">
                  <input type="checkbox" data-pcheck="${item.id}" ${checkState[item.id] ? 'checked' : ''}>
                  <span class="pub-check-body"><b>${esc(item.label)}</b><small>${esc(item.hint)}</small></span>
                </label>`).join('')}
              </div>
            </details>
          </div>
        </section>
      </div>
      <aside class="stack-lg sticky">
        <section class="card"><div class="card-h"><h3>${icon('calendar')}Calendario y Medición</h3><button class="btn btn-sm" data-add>${icon('plus', 'ic-sm')}Programar</button></div>
          <div class="card-b stack" style="gap:10px">
            ${cal.length ? `<div class="stack" style="gap:8px">${cal.map((c) => {
              const pub = pubs.find((p) => p.calendarId === c.id);
              return `<div class="pub-cal-item" data-cal="${c.id}">
                <div class="row-between">
                  <span class="row" style="gap:6px"><span class="plat-pill plat-${esc(c.platform)}">${esc(platformShort(c.platform))}</span><b>${esc(platformLabel(c.platform))}</b></span>
                  ${c.status === 'publicado' ? `<span class="badge" style="--bc:var(--ok)">Publicado ${fmtDate(pub?.publishedAt)}</span>` : c.date < todayISO() ? '<span class="badge" style="--bc:var(--danger)">Retrasado</span>' : '<span class="badge" style="--bc:var(--info)">Programado</span>'}
                </div>
                <div class="row" style="gap:6px">
                  <input type="date" class="input input-sm" data-cf="date" value="${esc(c.date)}" style="flex:1">
                  <input type="time" class="input input-sm" data-cf="time" value="${esc(c.time || '')}" style="width:96px">
                </div>
                <div class="row-between">
                  <input class="input input-sm" data-cf="owner" value="${esc(c.owner || '')}" placeholder="Responsable" style="flex:1;margin-right:6px">
                  ${c.status === 'publicado' ? (pub?.url ? `<a class="btn btn-sm" href="${esc(pub.url)}" target="_blank" rel="noopener">${icon('link', 'ic-sm')}Ver</a>` : '') : `<button class="btn btn-sm btn-primary" data-pub="${c.id}">${icon('check', 'ic-sm')}Publicar</button>`}
                  <button class="icon-btn sm" data-delcal="${c.id}" title="Quitar">${icon('x', 'ic-sm')}</button>
                </div>
              </div>`;
            }).join('')}</div>` : `<p class="small muted" style="margin:0">Sin fecha programada. Puedes reservar fecha o publicar ahora.</p>`}
            <label class="toggle-row">
              <span class="toggle-ic">${icon('clock', 'ic-sm')}</span>
              <span class="toggle-body"><b>Recordatorio de medición (+48h / 7d / 30d)</b><small>Avisa para registrar alcance y guardados</small></span>
              <span class="switch"><input type="checkbox" data-remind ${remindOn ? 'checked' : ''}><i></i></span>
            </label>
          </div>
        </section>
      </aside></div>
      ${!published ? `<div class="stage-confirm-bar">
        <button type="button" class="btn btn-primary btn-lg stage-confirm-btn" data-now>${icon('send', 'ic-sm')}Marcar como Publicado (100%)</button>
      </div>` : ''}`;
  };
  draw();
  host.addEventListener('change', async (e) => {
    if (e.target.dataset.remind != null) {
      setMeasureReminder(idea.id, e.target.checked);
      toast(e.target.checked ? 'Recordatorio de medición activado' : 'Recordatorio silenciado para esta pieza', 'info');
      draw();
      return;
    }
    if (e.target.dataset.pcheck) {
      const st = getPubChecklist(idea.id);
      st[e.target.dataset.pcheck] = e.target.checked;
      setPubChecklist(idea.id, st);
      draw();
      return;
    }
    const row = e.target.closest('[data-cal]'); const f = e.target.dataset.cf; if (!row || !f) return;
    if (f === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { toast('La fecha es obligatoria (para quitarla, usa el botón ×).', 'error'); draw(); return; }
    await store.update('calendar', row.dataset.cal, { [f]: e.target.value });
    toast(f === 'date' ? 'Fecha actualizada' : 'Actualizado', 'success'); draw();
  });
  host.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.add != null) openSchedule(idea, () => { draw(); ctx.refresh(); });
    if (t.dataset.tores != null) ctx.setTab('resultados');
    if (t.dataset.gocopies != null) ctx.setTab('copies');
    if (t.dataset.qcprompt != null) {
      const fresh = store.get('ideas', idea.id);
      const pls = fresh?.platforms?.length ? fresh.platforms : ['tiktok', 'instagram'];
      openCopiesPromptModal(fresh, pls);
    }
    if (t.dataset.now != null) {
      const fresh = store.get('ideas', idea.id);
      const isReady = ['listo', 'calendarizado', 'publicado', 'analizado'].includes(fresh?.status);
      if (!isReady && !(await confirmDialog({ title: '¿Marcar como publicado?', message: 'Este contenido aún tiene etapas previas sin confirmar (guion, grabación o edición). ¿Seguro que ya está publicado?', confirm: 'Sí, registrar publicación' }))) return;
      publishNow(fresh || idea, () => { draw(); ctx.refresh(); });
    }
    if (t.dataset.delcal) { if (await confirmDialog({ title: 'Quitar del calendario', message: 'La entrada irá a la papelera.', confirm: 'Quitar' })) { await removeSchedule(t.dataset.delcal); draw(); ctx.refresh(); } }
    if (t.dataset.copyc) { const c = store.get('copies', t.dataset.copyc); await copyText(formatCopyForClipboard(c, scriptFor(idea.id)?.credits || '')); toast('Copy listo para publicar copiado', 'success'); }
    if (t.dataset.copycov) { const c = store.get('copies', t.dataset.copycov); await copyText(c?.coverText || ''); toast('Texto de portada copiado', 'success'); }
    if (t.dataset.pub) {
      const c = store.get('calendar', t.dataset.pub);
      const fields = [{ name: 'publishedAt', label: 'Fecha de publicación', type: 'date', required: true }, { name: 'url', label: 'URL de la publicación (opcional)', type: 'url' }];
      const body = document.createElement('form'); body.className = 'form-grid'; body.innerHTML = renderFields(fields, { publishedAt: c.date <= todayISO() ? c.date : todayISO() });
      modal({ title: `Publicado en ${platformLabel(c.platform)}`, body, size: 'sm', actions: [{ label: 'Cancelar' }, { label: 'Confirmar', kind: 'primary', onClick: async () => {
        if (!validateFields(body, fields)) return false;
        const o = readFields(body, fields); await markPublished(c.id, o); toast('Publicación registrada. Registra resultados en unos días.', 'success'); draw(); ctx.refresh(); return true;
      } }] });
    }
  });
}

/** «Publicar ahora»: registra la publicación de hoy en las plataformas elegidas (con su enlace, si lo tienes). */
export function publishNow(idea, after) {
  const plats = idea.platforms?.length ? idea.platforms : ['tiktok'];
  const body = document.createElement('form'); body.className = 'stack';
  body.innerHTML = `<p class="small muted" style="margin:0">Publícalo en la red y confirma aquí. Queda con fecha de hoy.</p>
    <div class="field"><label>Dónde lo publicaste</label><div class="chips">${PLATFORMS.map((p) => `<label class="chip-opt"><input type="checkbox" value="${p.id}" ${plats.includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div></div>
    <div class="field"><label>Enlace de la publicación (opcional)</label><input class="input" type="url" data-url placeholder="https://…"></div>`;
  modal({ title: 'Publicar ahora', body, size: 'sm', actions: [{ label: 'Cancelar' }, { label: 'Confirmar publicado', kind: 'primary', onClick: async () => {
    const list = [...body.querySelectorAll('.chips input:checked')].map((i) => i.value);
    if (!list.length) { toast('Elige al menos una plataforma', 'error'); return false; }
    const url = body.querySelector('[data-url]').value.trim();
    const now = new Date(); const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    for (const platform of list) {
      const open = store.find('calendar', (c) => c.ideaId === idea.id && c.platform === platform && c.status !== 'publicado');
      const c = open || await schedule(idea.id, { platform, date: todayISO(), time });
      await markPublished(c.id, { url, publishedAt: todayISO() });
    }
    toast('¡Publicado! En unos días registra sus resultados.', 'success'); after?.(); return true;
  } }] });
}

export function openSchedule(idea, after, preset = {}) {
  const fields = [
    { name: 'platform', label: 'Plataforma', type: 'select', required: true, options: PLATFORMS.map((p) => ({ value: p.id, label: p.name })), empty: false },
    { name: 'date', label: 'Fecha', type: 'date', required: true }, { name: 'time', label: 'Hora', type: 'time' }, { name: 'owner', label: 'Responsable' },
  ];
  const body = document.createElement('form'); body.className = 'form-grid';
  body.innerHTML = renderFields(fields, { platform: (idea.platforms || [])[0] || 'tiktok', date: todayISO(), owner: settings.get('userName') || '', ...preset });
  const plats = idea.platforms?.length > 1 ? `<label class="check span-2"><input type="checkbox" data-all checked>Programar en todas sus plataformas (${idea.platforms.map(platformLabel).join(', ')})</label>` : '';
  body.insertAdjacentHTML('beforeend', plats);
  modal({ title: `Programar: ${idea.title}`, body, size: 'sm', actions: [{ label: 'Cancelar' }, { label: 'Programar', kind: 'primary', onClick: async () => {
    if (!validateFields(body, fields)) return false;
    const o = readFields(body, fields);
    const list = body.querySelector('[data-all]')?.checked ? idea.platforms : [o.platform];
    for (const p of list) await schedule(idea.id, { ...o, platform: p });
    toast('Programado', 'success'); after?.(); return true;
  } }] });
}

// ---------- Resultados ----------
export function renderResults(host, b, ctx) {
  const { idea } = b;
  const draw = () => {
    const pubs = store.filter('publications', (p) => p.ideaId === idea.id);
    if (!pubs.length) { host.innerHTML = `<div class="card">${emptyState('Aún no está publicado', 'Marca la publicación en la pestaña Publicación para registrar resultados por plataforma.', '<button class="btn" data-go>Ir a Publicación</button>', 'chart')}</div>`; host.querySelector('[data-go]').onclick = () => ctx.setTab('publicacion'); return; }
    const dueMap = new Map(pendingMeasurements(pubs).map((d) => [d.pub.id, d]));
    host.innerHTML = `<div class="stack-lg">${pubs.map((p) => {
      const res = store.filter('results', (r) => r.publicationId === p.id).sort((a, c) => String(c.measuredAt).localeCompare(String(a.measuredAt)));
      const due = dueMap.get(p.id);
      return `<section class="card"><div class="card-h"><h3>${esc(platformLabel(p.platform))} <span class="xs muted">publicado ${fmtDate(p.publishedAt)}</span>${due ? ` <span class="badge" style="--bc:var(--warn)">Medición ${due.target} d pendiente</span>` : ''}</h3><button class="btn btn-sm btn-primary" data-addres="${p.id}">${icon('plus', 'ic-sm')}Registrar medición</button></div>
        ${res.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Medido</th><th class="num">Días</th><th class="num">Vistas</th><th class="num">% visto</th><th class="num">Me gusta/alc.</th><th class="num">Coment./alc.</th><th class="num">Compart./alc.</th><th class="num">Guard./alc.</th><th class="num">Seg./1k</th><th class="num">Consultas/1k</th><th></th></tr></thead><tbody>
        ${res.map((r) => { const d = derive(r.metrics); return `<tr><td class="small">${fmtDate(r.measuredAt)}</td><td class="num">${r.daysSincePublish ?? '—'}</td><td class="num">${fmtNum(d.views)}</td><td class="num">${fmtPct(d.avgPct)}</td><td class="num">${fmtPct(d.likeRate, 2)}</td><td class="num">${fmtPct(d.commentRate, 2)}</td><td class="num">${fmtPct(d.sendRate, 2)}</td><td class="num">${fmtPct(d.saveRate, 2)}</td><td class="num">${fmtNum(d.followsPer1k, 1)}</td><td class="num">${fmtNum(d.inquiriesPer1k, 2)}</td><td class="nowrap"><button class="icon-btn sm" data-editres="${r.id}" title="Editar">${icon('edit', 'ic-sm')}</button></td></tr>`; }).join('')}
        </tbody></table></div><div class="card-f xs muted">Tasas calculadas por alcance (o vistas si no hay alcance). Compara mediciones con un número de días similar desde la publicación.</div>` : '<div class="card-b small muted">Sin mediciones. Recomendado: a los 2, 7 y 30 días (la distribución puede reactivarse semanas después).</div>'}</section>`;
    }).join('')}</div>`;
  };
  draw();
  host.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.addres) { const pub = store.get('publications', t.dataset.addres); if (pub) openResultForm(pub, null, draw); }
    if (t.dataset.editres) {
      const r = store.get('results', t.dataset.editres);
      const pub = r && store.get('publications', r.publicationId);
      if (!pub) { toast('La publicación asociada ya no existe.', 'error'); return; }
      openResultForm(pub, r, draw);
    }
  });
}

export function openResultForm(pub, existing, after) {
  if (!pub) return;
  const available = METRICS.filter((m) => !m.platforms || m.platforms.includes(pub.platform));
  const ver = approvedVersion(pub.ideaId);
  const fields = [
    { name: 'measuredAt', label: 'Fecha de medición', type: 'date', required: true },
    ...available.map((m) => ({ name: `metrics.${m.id}`, label: m.name, type: 'number', min: 0, step: m.type === 'int' ? 1 : 'any' })),
    { name: 'notes', label: 'Notas (contexto: tendencia, promoción pagada, colaboración…)', type: 'textarea', rows: 2, span: 3 },
  ];
  const est = ver ? Math.round((ver.data?.sections || []).reduce((n, s) => n + String(s.voice || '').split(/\s+/).filter(Boolean).length, 0) / 2.7) : null;
  const data = existing || { measuredAt: todayISO(), metrics: { durationSec: est || '' } };
  const body = document.createElement('div');
  body.innerHTML = `<p class="small muted">Registra solo lo que la plataforma muestra; deja vacío lo que no esté disponible. "% medio visualizado" se calcula si das tiempo medio y duración.</p><form class="form-grid cols-3">${renderFields(fields, data)}</form><div data-preview class="small" style="margin-top:12px"></div>`;
  const form = body.querySelector('form');
  const preview = () => {
    const o = readFields(form, fields, {}); const d = derive(o.metrics || {});
    body.querySelector('[data-preview]').innerHTML = `<div class="divider-label">Indicadores calculados</div><div class="row">${DERIVED.filter((x) => d[x.id] != null).map((x) => `<span class="tag">${esc(x.name)}: <b>${x.fmt === 'pct' ? fmtPct(d[x.id], 2) : fmtNum(d[x.id], 2)}</b></span>`).join('') || '<span class="muted">Completa vistas o alcance.</span>'}</div>`;
  };
  form.addEventListener('input', preview); preview();
  modal({ title: `${existing ? 'Editar' : 'Registrar'} resultados · ${platformLabel(pub.platform)}`, body, size: 'lg', actions: [{ label: 'Cancelar' }, { label: 'Guardar', kind: 'primary', onClick: async () => {
    if (!validateFields(form, fields)) return false;
    const o = readFields(form, fields, {});
    Object.keys(o.metrics || {}).forEach((k) => { if (o.metrics[k] == null || Number.isNaN(o.metrics[k])) delete o.metrics[k]; });
    const diff = daysBetween(pub.publishedAt, o.measuredAt);
    const days = Number.isFinite(diff) ? Math.max(0, diff) : null;
    if (existing) await store.update('results', existing.id, { measuredAt: o.measuredAt, metrics: o.metrics, notes: o.notes, daysSincePublish: days });
    else await addResult(pub, o);
    toast('Resultados guardados', 'success'); after?.(); return true;
  } }] });
}
