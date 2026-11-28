// Pestaña Guion: generador, editor por secciones, versiones, comparación, evaluador y aprobación.
import { store } from '../core/store.js';
import { icon, toast, modal, renderFields, readFields, withBusy, confirmDialog, emptyState, setSaving } from '../core/ui.js';
import { esc, clone, deepSet, debounce, copyText, download, fmtDateTime, wordCount, estimateSeconds } from '../core/utils.js';
import {
  STRUCTURES, HOOK_PATTERNS, CTA_TYPES, KNOWLEDGE_LEVELS, PLATFORMS, OBJECTIVES, CONTENT_TYPES,
  EVAL_CRITERIA, PRODUCTION_TYPES, GRAPHICS_PRESETS, RESOURCE_TYPES, HOOK_4P, LENGTH_MODES,
  PRE_RECORD_CHECKLIST, resourcesFor, structuresFor, platformsFor, structureById, lengthModeFor, byId,
} from '../services/methodology.js';
import { scriptStats, localEvaluate, normalizeScript, scriptToText, spokenText } from '../services/scriptkit.js';
import { addVersion, newBlankVersion, saveVersionData, approveVersion, unlockScript, scriptFor, versionsFor, brandConfig } from '../services/workflow.js';
import { aiScripts, aiRewrite, aiEvaluate, aiHooks, aiCtas } from '../services/assistant.js';
import { aiGuard } from './shared.js';

const ACTS = [{ value: 'inicio', label: 'Inicio' }, { value: 'nudo', label: 'Nudo' }, { value: 'desenlace', label: 'Desenlace' }];
const FUNCTIONS = ['contexto', 'problema', 'dato', 'explicacion', 'ejemplo', 'conflicto', 'prueba', 'giro', 'resultado', 'transicion', 'cta'];

const fmtDur = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 120) return `${s} s`;
  const m = Math.floor(s / 60); const r = s % 60;
  return r ? `${m}m ${r}s` : `${m} min`;
};

function targetDuration(idea, platform, lengthMode) {
  const mode = lengthModeFor({ lengthMode: lengthMode || idea.pitch?.lengthMode, platform, structureId: idea.format });
  if (mode === 'largo') {
    const p = store.find('platforms', (x) => x.brandId === idea.brandId && x.platform === 'youtube_long');
    return Number(p?.durationTarget) || 480;
  }
  const p = store.find('platforms', (x) => x.brandId === idea.brandId && x.platform === platform);
  return Number(p?.durationTarget) || byId(PLATFORMS, platform)?.defaultDuration || 45;
}

const getMode = () => { try { return localStorage.getItem('cs.scriptMode') === 'detailed' ? 'detailed' : 'simple'; } catch { return 'simple'; } };
const setMode = (m) => { try { localStorage.setItem('cs.scriptMode', m); } catch { /* */ } };

export function render(host, b, ctx) {
  const { idea } = b;
  const cfg = brandConfig(idea.brandId);
  const wpm = cfg.strategy?.wpm || 160;
  const ideaMode = lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: (idea.platforms || [])[0], structureId: idea.format });
  const mainPlatform = (idea.platforms || [])[0] || (ideaMode === 'largo' ? 'youtube_long' : 'tiktok');
  let script = scriptFor(idea.id);
  let versions = script ? versionsFor(script.id) : [];
  let current = script && (store.get('scriptVersions', script.currentVersionId) || versions[0]);
  let draft = current ? normalizeScript(clone(current.data)) : null;
  let durationTarget = targetDuration(idea, mainPlatform, draft?.lengthMode || ideaMode);
  let mode = getMode();

  if (!current) {
    const featured = [...structuresFor(ideaMode).slice(0, 6), ...structuresFor(ideaMode === 'largo' ? 'corto' : 'largo').slice(0, 2)];
    host.innerHTML = `<div class="stack-lg">
      <div class="card card-b row-between" style="gap:12px;flex-wrap:wrap">
        <div><h3 style="margin:0 0 4px">Empieza tu guion</h3><p class="small muted" style="margin:0">Genéralo con IA usando el Manual de guiones (corto E1–E15 o largo L1–L5) o elige una estructura base.</p></div>
        <div class="row"><button class="btn btn-ai" data-gen>${icon('sparkle')}Generar con IA</button><button class="btn" data-blank>${icon('edit')}En blanco</button></div>
      </div>
      <section class="card"><div class="card-h"><h3>${icon('layers')}Crear desde una estructura base</h3><button class="btn btn-sm btn-ghost" data-all-st>Ver todas (${STRUCTURES.length})</button></div>
        <div class="card-b"><div class="struct-grid">${featured.map((s) => `<button type="button" class="struct-card ${s.id === idea.format ? 'rec' : ''}" data-pick-st="${s.id}">
          <div class="row-between"><b>${esc(s.name)}</b>${s.id === idea.format ? '<span class="badge" style="--bc:var(--accent)">Sugerida</span>' : `<span class="tag">${s.length === 'largo' ? 'Largo' : 'Corto'}</span>`}</div>
          <p class="xs muted">${esc(s.when)}</p>
          <ol class="xs struct-beats">${s.beats.slice(0, 4).map((bt) => `<li>${esc(bt)}</li>`).join('')}</ol></button>`).join('')}</div></div></section>
    </div>`;
    host.querySelector('[data-gen]').onclick = () => openGenerate(idea, ctx);
    host.querySelector('[data-blank]').onclick = async () => { await newBlankVersion(store.get('ideas', idea.id)); ctx.refresh(); };
    host.querySelector('[data-all-st]').onclick = () => openStructurePicker(idea, ctx);
    host.querySelectorAll('[data-pick-st]').forEach((btn) => btn.addEventListener('click', async () => {
      await newBlankVersion(store.get('ideas', idea.id), btn.dataset.pickSt);
      ctx.refresh();
    }));
    return null;
  }

  const markSave = () => { dirty = true; save(); };
  const locked = () => !!(script.locked && script.approvedVersionId === current.id);
  let dirty = false;
  const save = debounce(async () => {
    if (!dirty || locked()) return;
    dirty = false;
    try { setSaving('saving'); await saveVersionData(current.id, draft); current = store.get('scriptVersions', current.id); setSaving('saved'); } catch (e) { setSaving('error'); toast(e.message, 'error'); }
  }, 700);

  const draw = () => {
    script = scriptFor(idea.id); versions = versionsFor(script.id);
    const lk = locked();
    const simple = mode === 'simple';
    const isLong = draft.lengthMode === 'largo';
    const st = scriptStats(draft, wpm);
    const dis = lk ? 'disabled' : '';
    const approved = script.approvedVersionId;
    const structInfo = structureById(draft.structureId);
    const availStructs = structuresFor(draft.lengthMode || 'corto');
    const toolbar = `<div class="card"><div class="card-b row-between script-toolbar">
      <div class="row">
        <select class="input input-sm" data-ver aria-label="Versión" style="width:auto">${versions.map((v) => `<option value="${v.id}" ${v.id === current.id ? 'selected' : ''}>v${v.versionNo} · ${esc(v.label)}${v.id === approved ? ' ✓' : ''}</option>`).join('')}</select>
        <span class="tag">${isLong ? 'Largo' : 'Corto'}</span>
        <span class="tag">${st.words} pal.</span><span class="tag ${Math.abs(st.seconds - durationTarget) / durationTarget > 0.25 ? 'warn-tag' : ''}">≈ ${fmtDur(st.seconds)} / ${fmtDur(durationTarget)}</span>
        ${!simple && !isLong ? `<span class="tag" data-rescount title="Recursos visuales propuestos frente al tope del video">${resourceCount(draft)}</span>` : ''}
        ${lk ? `<span class="badge" style="--bc:var(--ok)">${icon('lock', 'ic-sm')}Aprobada</span>` : ''}
      </div>
      <div class="row">
        <div class="btn-group" role="group" aria-label="Modo de edición">
          <button type="button" class="btn btn-sm ${simple ? 'active' : ''}" data-smode="simple">Simple</button>
          <button type="button" class="btn btn-sm ${!simple ? 'active' : ''}" data-smode="detailed">Detallado</button>
        </div>
        ${lk ? '' : `<button class="btn btn-sm" data-pick-struct title="Nueva versión con estructura base">${icon('layers', 'ic-sm')}Estructura</button>`}
        <button class="btn btn-sm btn-ai" data-gen>${icon('sparkle', 'ic-sm')}IA</button>
        ${!simple ? `<button class="btn btn-sm" data-dup>${icon('copy', 'ic-sm')}Duplicar</button><button class="btn btn-sm" data-compare ${versions.length < 2 ? 'disabled' : ''}>${icon('compare', 'ic-sm')}Comparar</button>` : ''}
        <button class="btn btn-sm" data-export title="Ver o copiar texto">${icon('download', 'ic-sm')}Texto</button>
        ${lk ? `<a class="btn btn-sm btn-primary" href="#/grabar/${idea.id}">${icon('camera', 'ic-sm')}Grabar</a><button class="btn btn-sm" data-unlock>${icon('unlock', 'ic-sm')}Desbloquear</button>` : `<button class="btn btn-sm btn-primary" data-approve>${icon('lock', 'ic-sm')}Aprobar</button>`}
      </div></div></div>`;

    const hookSection = `<section class="card hook-card"><div class="card-h"><h3>${icon('target')}Gancho (${isLong ? '0:00–0:15' : '0–3 s'})</h3>
      <div class="row">${lk ? '' : `<button class="btn btn-sm" data-hook-tpl>${icon('book', 'ic-sm')}Plantillas</button><button class="btn btn-sm" data-ai="hook">${icon('wand', 'ic-sm')}Mejorar</button>${!simple ? `<button class="btn btn-sm" data-ai="hooks-more">${icon('sparkle', 'ic-sm')}Alternativas</button>` : ''}`}</div></div>
      <div class="card-b"><div class="form-grid">
        <div class="field span-2"><label>Lo que dices <span class="xs muted">(${isLong ? 'promesa + resultado + por qué verlo completo' : '≤ 12 palabras, directo, sin ganchos vacíos'})</span></label><textarea class="input voice" rows="2" data-p="hook.narrado" placeholder="${esc(structInfo?.beats?.[0] || 'Primera frase directa al problema del espectador…')}" ${dis}>${esc(draft.hook.narrado)}</textarea></div>
        <div class="field ${simple ? 'span-2' : ''}"><label>Texto en pantalla</label><input class="input" data-p="hook.textual" value="${esc(draft.hook.textual)}" placeholder="≤ 7 palabras en el primer cuadro" ${dis}></div>
        ${!simple ? `
          <div class="field"><label>Visual (segundo 0)</label><textarea class="input" rows="2" data-p="hook.visual" ${dis}>${esc(draft.hook.visual)}</textarea></div>
          <div class="field"><label>Auditivo</label><input class="input" data-p="hook.auditivo" value="${esc(draft.hook.auditivo)}" ${dis}></div>
          <div class="field"><label>Patrón</label><select class="input" data-p="hook.patternId" ${dis}><option value="">—</option>${HOOK_PATTERNS.map((h) => `<option value="${h.id}" ${h.id === draft.hook.patternId ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></div>` : ''}
      </div>
      ${!simple && !isLong ? `<details class="more-fields" ${Object.values(draft.hook.p4 || {}).some(Boolean) ? 'open' : ''}><summary>${icon('down', 'ic-sm')}Las 4 P del gancho (primeros 3 s)</summary><div class="form-grid">
        ${HOOK_4P.map((p) => `<div class="field"><label>${esc(p.name)} <span class="xs muted">· ${esc(p.desc)}</span></label><input class="input input-sm" data-p="hook.p4.${p.id}" value="${esc(draft.hook.p4?.[p.id] || '')}" ${dis}></div>`).join('')}
      </div></details>` : ''}
      ${draft.hookAlternatives.length ? `<div class="divider-label">Ganchos alternativos</div><div class="alts">${draft.hookAlternatives.map((h, i) => `<div class="alt"><div><b>${esc(h.narrado)}</b><div class="xs muted">${esc(byId(HOOK_PATTERNS, h.patternId)?.name || h.patternId || '')}${h.textual ? ` · Texto: ${esc(h.textual)}` : ''}</div></div>${lk ? '' : `<div class="row"><button class="btn btn-sm" data-swap="${i}" title="Usar como principal">Usar</button><button class="icon-btn sm" data-delalt="${i}" title="Quitar">${icon('x', 'ic-sm')}</button></div>`}</div>`).join('')}</div>` : ''}
      ${!simple && !lk ? `<button class="btn btn-sm btn-ghost" data-save-hook>${icon('plus', 'ic-sm')}Guardar hook en la biblioteca de la marca</button>` : ''}
      </div></section>`;

    const devSection = `<section class="card"><div class="card-h"><h3>${icon('list')}Desarrollo${structInfo ? ` <span class="xs muted">· ${esc(structInfo.name)}</span>` : ''}</h3>
      ${lk ? '' : `<button class="btn btn-sm" data-addsec>${icon('plus', 'ic-sm')}Bloque</button>`}</div>
      <div class="card-b sections">${sectionTimes(draft, wpm).map((t, i) => sectionCard(draft.sections[i], i, draft.sections.length, lk, draft.productionType, t, simple, isLong)).join('')}
      ${lk ? '' : `<button class="btn btn-sm" data-addsec>${icon('plus', 'ic-sm')}Añadir bloque</button>`}</div></section>`;

    const ctaSection = `<section class="card"><div class="card-h"><h3>${icon('send')}Cierre / CTA</h3>${lk ? '' : `<button class="btn btn-sm" data-ai="ctas">${icon('sparkle', 'ic-sm')}Proponer CTA</button>`}</div><div class="card-b"><div class="form-grid cols-3">
      <div class="field span-3"><label>Última frase memorable <span class="xs muted">(T6 · final primero${isLong ? '' : '; conecta en bucle con el gancho'})</span></label><input class="input voice" data-p="finalLine" value="${esc(draft.finalLine || '')}" placeholder="El mensaje final que se lleva el espectador…" ${dis}></div>
      <div class="field"><label>Tipo de CTA</label><select class="input" data-p="cta.type" ${dis}><option value="">—</option>${CTA_TYPES.map((c) => `<option value="${c.id}" ${c.id === draft.cta.type ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field span-2"><label>Lo que dices al final (CTA)</label><input class="input voice" data-p="cta.text" value="${esc(draft.cta.text)}" placeholder="Ej.: Comenta GUÍA y te mando el enlace…" ${dis}></div>
      ${!simple ? `<div class="field span-3"><label>Cómo se muestra</label><input class="input" data-p="cta.visual" value="${esc(draft.cta.visual)}" ${dis}></div>` : ''}
      </div><div data-cta-out></div></div></section>`;

    if (simple) {
      host.innerHTML = `<div class="stack-lg simple-script">
        ${toolbar}
        ${hookSection}
        ${devSection}
        ${ctaSection}
        ${lk ? '' : `<section class="card"><div class="card-h"><h3>${icon('wand')}Ajustar guion con IA</h3><span class="xs muted">Crea una nueva versión; la actual se conserva</span></div><div class="card-b row" style="gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" data-ai="shorter">Más corto</button>
          <button class="btn btn-sm" data-ai="longer">Más largo</button>
          <button class="btn btn-sm" data-ai="simplify">Más natural / simple</button>
          <button class="btn btn-sm" data-ai="free">Instrucción libre…</button>
          <button class="btn btn-sm btn-ai" data-eval>${icon('sparkle', 'ic-sm')}Revisar con IA</button>
          ${versions.length > 1 ? `<button class="btn btn-sm btn-ghost" data-compare>${icon('compare', 'ic-sm')}Comparar versiones</button>` : ''}
        </div><div class="card-b" style="padding-top:0"><div data-aieval></div></div></section>`}
      </div>`;
    } else {
      host.innerHTML = `<div class="split script-split">
        <div class="stack-lg">
          ${toolbar}
          <section class="card"><div class="card-h"><h3>Planteamiento</h3></div><div class="card-b"><div class="form-grid cols-3" data-meta>
            ${renderFields([
              { name: 'title', label: 'Título interno', span: 2 },
              { name: 'lengthMode', label: 'Formato', type: 'select', options: LENGTH_MODES.map((m) => ({ value: m.id, label: m.name })), empty: false },
              { name: 'objective', label: 'Objetivo', type: 'select', options: OBJECTIVES.map((o) => ({ value: o.id, label: o.name })) },
              { name: 'contentType', label: 'Tipo', type: 'select', options: CONTENT_TYPES.map((o) => ({ value: o.id, label: o.name })) },
              { name: 'knowledgeLevel', label: 'Nivel de conocimiento', type: 'select', cast: 'number', options: KNOWLEDGE_LEVELS.map((l) => ({ value: l.id, label: `${l.id} · ${l.name}` })), empty: false },
              { name: 'audience', label: 'Público' },
              { name: 'structureId', label: 'Estructura narrativa', type: 'select', options: availStructs.map((o) => ({ value: o.id, label: o.name })), span: 2 },
              { name: 'problem', label: 'Problema o duda del espectador', type: 'textarea', rows: 2, span: 3 },
              { name: 'promise', label: 'Promesa de valor (qué obtiene al terminar)', type: 'textarea', rows: 2, span: 3 },
              { name: 'lens', label: 'Lente propia / postura (T7)', type: 'textarea', rows: 2, span: 3, placeholder: 'Qué ángulo, experiencia o dato poco conocido aporta la marca' },
              ...(!isLong ? [
                { name: 'productionType', label: 'Tipo de producción', type: 'select', options: PRODUCTION_TYPES.map((o) => ({ value: o.id, label: o.name })), empty: false },
                { name: 'graphics', label: 'Cantidad de gráficos de este video', type: 'select', options: GRAPHICS_PRESETS.map((o) => ({ value: o.id, label: o.name })), empty: false },
              ] : []),
            ], draft)}</div></div></section>
          ${hookSection}
          ${devSection}
          ${ctaSection}
          <section class="card"><div class="card-h"><h3>${icon('alert')}Afirmaciones a verificar</h3>${lk ? '' : `<button class="btn btn-sm" data-addver>${icon('plus', 'ic-sm')}Añadir</button>`}</div><div class="card-b">
            ${draft.verify.length ? draft.verify.map((v, i) => `<div class="row verify-row"><input class="input input-sm" data-p="verify.${i}.claim" value="${esc(v.claim)}" placeholder="Afirmación" ${dis} style="flex:2"><input class="input input-sm" data-p="verify.${i}.reason" value="${esc(v.reason)}" placeholder="Motivo / fuente" ${dis} style="flex:1">${lk ? '' : `<button class="icon-btn sm" data-delver="${i}" title="Quitar">${icon('x', 'ic-sm')}</button>`}</div>`).join('') : '<p class="small muted">Sin afirmaciones marcadas. Toda cifra, dato técnico o beneficio debe estar verificado.</p>'}
            </div></section>
          <section class="card"><div class="card-h"><h3>Indicaciones generales</h3></div><div class="card-b form-grid">
            <div class="field"><label>Visuales</label><textarea class="input" rows="3" data-p="visualNotes" ${dis}>${esc(draft.visualNotes)}</textarea></div>
            <div class="field"><label>Edición</label><textarea class="input" rows="3" data-p="editingNotes" ${dis}>${esc(draft.editingNotes)}</textarea></div>
          </div></section>
        </div>

        <aside class="stack-lg sticky eval-col">
          ${lk ? '' : `<section class="card"><div class="card-h"><h3>${icon('wand')}Reescribir con IA</h3></div><div class="card-b stack">
            <p class="xs muted">Cada acción crea una nueva versión; la actual se conserva.</p>
            <div class="grid g-2" style="gap:6px">
              <button class="btn btn-sm" data-ai="shorter">Reducir duración</button><button class="btn btn-sm" data-ai="longer">Ampliar duración</button>
              <button class="btn btn-sm" data-ai="simplify">Simplificar lenguaje</button><button class="btn btn-sm" data-ai="free">Instrucción libre…</button>
            </div>
            <div class="row"><select class="input input-sm" data-structure style="flex:1">${availStructs.map((s) => `<option value="${s.id}" ${s.id === draft.structureId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button class="btn btn-sm" data-ai="structure">Cambiar estructura</button></div>
            <div class="row"><select class="input input-sm" data-platform style="flex:1">${PLATFORMS.map((p) => `<option value="${p.id}" ${p.id === mainPlatform ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn btn-sm" data-ai="platform">Adaptar</button></div>
            <div class="row"><label class="small">Duración objetivo</label><input class="input input-sm" type="number" min="5" max="1800" data-dur value="${durationTarget}" style="width:86px"><span class="small muted">s (${fmtDur(durationTarget)})</span></div>
          </div></section>`}
          <section class="card"><div class="card-h"><h3>${icon('check')}Evaluación</h3><button class="btn btn-sm btn-ai" data-eval>${icon('sparkle', 'ic-sm')}Evaluar con IA</button></div>
            <div class="card-b"><p class="xs muted">Observaciones basadas en el Manual de guiones. No son predicciones de viralidad.</p><div data-local></div><div data-aieval></div>
              <details class="more-fields" style="margin-top:12px"><summary>${icon('down', 'ic-sm')}Checklist antes de grabar (${PRE_RECORD_CHECKLIST.length})</summary>
                <ul class="xs stack" style="margin:8px 0 0;padding-left:16px">${PRE_RECORD_CHECKLIST.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
              </details>
            </div></section>
        </aside></div>`;
    }
    drawLocal(); drawAiEval();
    bind();
  };

  const drawLocal = () => {
    const el = host.querySelector('[data-local]'); if (!el) return;
    const f = localEvaluate(draft, { durationTarget, avoid: cfg.voice?.avoid, keyword: idea.keyword, wpm });
    el.innerHTML = `<div class="divider-label">Revisión automática (${f.length})</div>${f.length ? f.map((x) => `<div class="finding"><span class="sev sev-${x.severity}"></span><div><div class="small">${esc(x.text)}</div>${x.fix ? `<div class="fix">${esc(x.fix)}</div>` : ''}<div class="xs muted">${esc(byId(EVAL_CRITERIA, x.criterion)?.name || x.criterion)}</div></div></div>`).join('') : '<p class="small" style="color:var(--ok)">Sin observaciones automáticas.</p>'}`;
  };
  const drawAiEval = () => {
    const el = host.querySelector('[data-aieval]'); if (!el) return;
    const ev = store.get('scriptVersions', current.id)?.evaluation;
    if (!ev) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="divider-label">Evaluación IA · ${fmtDateTime(ev.at)}</div>${ev.summary ? `<p class="small"><b>${esc(ev.summary)}</b></p>` : ''}
      ${(ev.criteria || []).map((c) => `<div class="finding"><span class="sev sev-${c.status === 'ok' ? 'ok' : c.status === 'problema' ? 'problema' : 'mejorable'}"></span><div><div class="small"><b>${esc(byId(EVAL_CRITERIA, c.id)?.name || c.id)}</b> — ${esc(c.observation)}</div>${c.suggestion ? `<div class="fix">→ ${esc(c.suggestion)}</div>` : ''}</div></div>`).join('')}
      ${(ev.dropOffRisks || []).length ? `<div class="divider-label">Posibles puntos de abandono</div>${ev.dropOffRisks.map((d) => `<div class="finding"><span class="sev sev-mejorable"></span><div class="small"><b>${d.section === -1 ? 'Hook' : `Sección ${Number(d.section) + 1}`}</b>: ${esc(d.reason)}<div class="fix">→ ${esc(d.fix)}</div></div></div>`).join('')}` : ''}
      ${(ev.unverifiedClaims || []).length ? `<div class="divider-label">Afirmaciones sin verificar</div><ul class="small">${ev.unverifiedClaims.map((u) => `<li>${esc(u.claim)} <span class="muted">— ${esc(u.reason)}</span></li>`).join('')}</ul>` : ''}`;
  };

  const bind = () => {
    host.querySelector('[data-ver]').onchange = async (e) => { await save.flush(); current = store.get('scriptVersions', e.target.value); draft = normalizeScript(clone(current.data)); await store.update('scripts', script.id, { currentVersionId: current.id }, { silent: true }); draw(); };
    host.querySelectorAll('[data-smode]').forEach((b) => (b.onclick = async () => { await save.flush(); mode = b.dataset.smode; setMode(mode); draw(); }));
    host.querySelector('[data-pick-struct]')?.addEventListener('click', () => openStructurePicker(store.get('ideas', idea.id), ctx));
    host.querySelector('[data-hook-tpl]')?.addEventListener('click', () => openHookPicker((pat) => {
      draft.hook.patternId = pat.id;
      draft.hook.narrado = pat.template;
      markSave(); draw();
    }));
    host.querySelector('[data-gen]').onclick = () => openGenerate(store.get('ideas', idea.id), ctx);
    host.querySelector('[data-dup]')?.addEventListener('click', async () => { await save.flush(); try { await addVersion(store.get('ideas', idea.id), clone(draft), { label: `Copia de v${current.versionNo}` }); ctx.refresh(); } catch (e) { toast(e.message, 'error'); } });
    host.querySelectorAll('[data-compare]').forEach((b) => (b.onclick = () => openCompare(versions, current.id)));
    host.querySelector('[data-export]').onclick = () => {
      const txt = scriptToText(draft, { brandName: store.get('brands', idea.brandId)?.name });
      modal({ title: 'Guion en texto', size: 'lg', body: `<pre class="small">${esc(txt)}</pre>`, actions: [
        { label: `${icon('download')}Descargar .txt`, onClick: () => { download(`${idea.id}-v${current.versionNo}.txt`, txt, 'text/plain'); return false; } },
        { label: `${icon('copy')}Copiar`, kind: 'primary', onClick: async () => { await copyText(txt); toast('Copiado', 'success'); return false; } }] });
    };
    host.querySelector('[data-approve]')?.addEventListener('click', async () => {
      await save.flush();
      const issues = localEvaluate(draft, { durationTarget, avoid: cfg.voice?.avoid, keyword: idea.keyword, wpm }).filter((x) => x.severity === 'problema');
      const msg = [issues.length ? `Hay ${issues.length} detalle(s) por revisar en el guion.` : '', 'Al aprobar se bloquea la versión y el contenido pasa a «Por grabar».'].filter(Boolean).join(' ');
      if (!(await confirmDialog({ title: `Aprobar v${current.versionNo}`, message: msg, confirm: 'Aprobar y bloquear' }))) return;
      await approveVersion(idea.id, current.id);
      toast('Guion aprobado. Listo para grabar.', 'success');
      ctx.refresh();
    });
    host.querySelector('[data-eval]')?.addEventListener('click', (e) => runEval(e.currentTarget));
    host.querySelector('[data-unlock]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Desbloquear guion', message: 'Podrás editar y crear versiones nuevamente.', confirm: 'Desbloquear' }))) return;
      await unlockScript(idea.id); ctx.refresh();
    });

    // Edición de campos con data-p (rutas dentro del borrador)
    const metaFields = ['title', 'lengthMode', 'objective', 'audience', 'knowledgeLevel', 'contentType', 'problem', 'promise', 'lens', 'structureId', 'productionType', 'graphics'];
    host.querySelector('[data-meta]')?.querySelectorAll('input,select,textarea').forEach((el) => { if (locked()) el.disabled = true; });
    if (host._bound) return;
    host._bound = true;
    host.addEventListener('input', onInput);
    host.addEventListener('change', onInput);
    function onInput(e) {
      const el = e.target;
      if (locked()) return;
      if (el.closest('[data-meta]') && metaFields.includes(el.name)) {
        draft[el.name] = el.name === 'knowledgeLevel' ? Number(el.value) : el.value;
        // Cambia el catálogo de recursos o estructuras al cambiar producción o formato.
        if (['productionType', 'lengthMode'].includes(el.name) && e.type === 'change') {
          if (el.name === 'lengthMode') durationTarget = targetDuration(idea, mainPlatform, draft.lengthMode);
          setSaving('dirty'); markSave(); draw(); return;
        }
      }
      else if (el.dataset.p) { deepSet(draft, el.dataset.p, el.type === 'range' ? Number(el.value) : el.value); if (el.type === 'range') { const o = el.parentElement.querySelector('output'); if (o) o.textContent = el.value; } }
      else if (el.dataset.dur) { durationTarget = Number(el.value) || durationTarget; }
      else return;
      setSaving('dirty'); markSave(); drawLocal();
      const rc = host.querySelector('[data-rescount]'); if (rc) rc.textContent = resourceCount(draft);
      const st = scriptStats(draft, wpm); const tags = host.querySelectorAll('.script-toolbar .tag');
      if (tags[1]) tags[1].textContent = `${st.words} pal.`;
      if (tags[2]) {
        tags[2].textContent = `≈ ${fmtDur(st.seconds)} / ${fmtDur(durationTarget)}`;
        tags[2].classList.toggle('warn-tag', Math.abs(st.seconds - durationTarget) / durationTarget > 0.25);
      }
    }
    host.addEventListener('click', async (e) => {
      const t = e.target.closest('button'); if (!t || locked()) return;
      const ds = t.dataset;
      if (ds.addsec != null) { draft.sections.push({ act: 'nudo', beat: '', function: 'explicacion', voice: '', onScreenText: '', visual: '', edit: '', peak: 0, resource: { type: '', what: '', anchor: '' } }); markSave(); draw(); }
      if (ds.delsec != null) { if (await confirmDialog({ title: 'Quitar sección', message: 'Puedes recuperarla desde el historial.', confirm: 'Quitar' })) { draft.sections.splice(Number(ds.delsec), 1); markSave(); draw(); } }
      if (ds.up != null) { const i = Number(ds.up); if (i > 0) { [draft.sections[i - 1], draft.sections[i]] = [draft.sections[i], draft.sections[i - 1]]; markSave(); draw(); } }
      if (ds.down != null) { const i = Number(ds.down); if (i < draft.sections.length - 1) { [draft.sections[i + 1], draft.sections[i]] = [draft.sections[i], draft.sections[i + 1]]; markSave(); draw(); } }
      if (ds.swap != null) {
        const i = Number(ds.swap);
        const { p4, ...oldRest } = draft.hook;
        draft.hook = { ...draft.hookAlternatives[i], p4: p4 || { promesa: '', prueba: '', plan: '', persona: '' } };
        draft.hookAlternatives[i] = oldRest;
        markSave(); draw();
      }
      if (ds.delalt != null) { draft.hookAlternatives.splice(Number(ds.delalt), 1); markSave(); draw(); }
      if (ds.addver != null) { draft.verify.push({ claim: '', reason: '' }); markSave(); draw(); }
      if (ds.delver != null) { draft.verify.splice(Number(ds.delver), 1); markSave(); draw(); }
      if (ds.saveHook != null) {
        await store.create('hooks', { brandId: idea.brandId, layer: 'narrado', patternId: draft.hook.patternId, text: draft.hook.narrado, objective: draft.objective, status: 'aprobado', notes: [draft.hook.visual && `Visual: ${draft.hook.visual}`, draft.hook.textual && `Texto: ${draft.hook.textual}`].filter(Boolean).join(' · '), sourceIdeaId: idea.id });
        toast('Hook guardado en la biblioteca de la marca', 'success');
      }
      if (ds.rewsec != null) runAi('section', t, { target: Number(ds.rewsec) });
      if (ds.ai) runAi(ds.ai, t);
    });
  };

  async function runAi(mode, btn, extra = {}) {
    if (!aiGuard()) return;
    await save.flush();
    const freshIdea = store.get('ideas', idea.id);
    if (mode === 'hooks-more') {
      await withBusy(btn, async () => { try { const hs = await aiHooks(freshIdea, draft); draft.hookAlternatives = [...draft.hookAlternatives, ...hs.map((h) => ({ patternId: h.patternId, narrado: h.narrado, visual: h.visual, textual: h.textual, auditivo: h.auditivo }))].slice(0, 10); markSave(); draw(); toast(`${hs.length} alternativas añadidas`, 'success'); } catch (e) { toast(e.message, 'error'); } }, 'Pensando…');
      return;
    }
    if (mode === 'ctas') {
      await withBusy(btn, async () => {
        try {
          const cs = await aiCtas(freshIdea, draft);
          const out = host.querySelector('[data-cta-out]');
          out.innerHTML = `<div class="divider-label">Propuestas</div>${cs.map((c, i) => `<div class="alt"><div><b>${esc(c.text)}</b><div class="xs muted">${esc(byId(CTA_TYPES, c.type)?.name || c.type)} · ${esc(c.why || '')}</div></div><button class="btn btn-sm" data-usecta="${i}">Usar</button></div>`).join('')}`;
          out.querySelectorAll('[data-usecta]').forEach((bb) => bb.addEventListener('click', () => { const c = cs[Number(bb.dataset.usecta)]; draft.cta.type = c.type; draft.cta.text = c.text; markSave(); draw(); }));
        } catch (e) { toast(e.message, 'error'); }
      }, 'Pensando…');
      return;
    }
    let instruction = '';
    if (mode === 'free') { instruction = await askInstruction(); if (!instruction) return; }
    const opts = {
      mode: mode === 'free' ? 'free' : mode, target: extra.target, instruction,
      durationSec: mode === 'shorter' ? Math.round(Math.min(durationTarget, scriptStats(draft, wpm).seconds * 0.75)) : mode === 'longer' ? Math.round(Math.max(durationTarget, scriptStats(draft, wpm).seconds * 1.3)) : durationTarget,
      structureId: host.querySelector('[data-structure]')?.value, platform: host.querySelector('[data-platform]')?.value, knowledgeLevel: Math.max(0, (draft.knowledgeLevel ?? 1) - 1),
    };
    if (mode === 'platform') opts.durationSec = targetDuration(idea, opts.platform);
    const labels = { section: `Reescritura sección ${(extra.target ?? 0) + 1}`, hook: 'Hook mejorado', shorter: 'Más corta', longer: 'Más larga', simplify: 'Lenguaje simplificado', structure: `Estructura: ${byId(STRUCTURES, opts.structureId)?.name}`, platform: `Adaptada a ${byId(PLATFORMS, opts.platform)?.name}`, free: 'Instrucción libre' };
    await withBusy(btn, async () => {
      try {
        const prevId = current.id;
        const res = await aiRewrite(freshIdea, draft, opts);
        const v = await addVersion(freshIdea, res, { origin: 'rewrite', label: labels[mode] || 'Reescritura' });
        toast(`Nueva versión v${v.versionNo} creada (${labels[mode]})`, 'success', { action: { label: 'Comparar', fn: () => openCompare(versionsFor(script.id), v.id, prevId) } });
        current = v; draft = normalizeScript(clone(v.data)); draw();
      } catch (e) { toast(e.message, 'error'); }
    }, 'Reescribiendo…');
  }

  async function runEval(btn) {
    if (!aiGuard()) return;
    await save.flush();
    const localFindings = localEvaluate(draft, { durationTarget, avoid: cfg.voice?.avoid, keyword: idea.keyword, wpm });
    await withBusy(btn, async () => {
      try {
        const ev = await aiEvaluate(store.get('ideas', idea.id), draft, { durationTarget, localFindings });
        await store.update('scriptVersions', current.id, { evaluation: { ...ev, at: new Date().toISOString() } }, { silent: true });
        drawAiEval();
      } catch (e) { toast(e.message, 'error'); }
    }, 'Evaluando…');
  }

  draw();
  return () => save.flush();
}

/** «4 flotantes / 5 · 1 pantalla / 2 · 2 escenas»: lo propuesto frente al tope elegido para el video. */
function resourceCount(d) {
  const pr = byId(GRAPHICS_PRESETS, d.graphics) || GRAPHICS_PRESETS[2];
  const kinds = d.sections.map((s) => byId(RESOURCE_TYPES, s.resource?.type)?.kind).filter(Boolean);
  const n = (k) => kinds.filter((x) => x === k).length;
  const parts = [`${n('flotante')}/${pr.flotantes} flotantes`, `${n('pantalla')}/${pr.pantalla} pantalla`];
  if (n('escena')) parts.push(`${n('escena')} escenas`);
  if (n('broll')) parts.push(`${n('broll')} B-roll`);
  if (n('camara')) parts.push(`${n('camara')} cámara`);
  return `Recursos: ${parts.join(' · ')}`;
}

// Tiempo aproximado de cada sección (00:03–00:15), contando el hook narrado al inicio.
const mmss = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
function sectionTimes(draft, wpm) {
  let t = estimateSeconds(wordCount(draft.hook?.narrado), wpm);
  return draft.sections.map((x) => { const a = t; t += estimateSeconds(wordCount(x.voice), wpm); return { a, b: t }; });
}

function sectionCard(s, i, n, lk, production, time, simple = false, isLong = false) {
  const dis = lk ? 'disabled' : '';
  const actions = lk ? '' : `<span class="row" style="gap:0"><button class="icon-btn sm" data-up="${i}" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button><button class="icon-btn sm" data-down="${i}" title="Bajar" ${i === n - 1 ? 'disabled' : ''}>↓</button><button class="icon-btn sm" data-rewsec="${i}" title="Reescribir solo este bloque con IA">${icon('wand', 'ic-sm')}</button><button class="icon-btn sm" data-delsec="${i}" title="Quitar">${icon('x', 'ic-sm')}</button></span>`;
  if (simple) {
    return `<div class="sec sec-simple" data-sec="${i}">
      <div class="sec-h"><span class="sec-n">${i + 1}</span>${time ? `<span class="sec-time">${mmss(time.a)}–${mmss(time.b)}</span>` : ''}
        <input class="input input-sm" data-p="sections.${i}.beat" value="${esc(s.beat)}" placeholder="Nombre del paso…" ${dis} style="flex:1">
        ${actions}
      </div>
      <div class="stack" style="gap:8px">
        <textarea class="input voice" rows="3" data-p="sections.${i}.voice" placeholder="${esc(s.beat ? `Escribe lo que dices en: ${s.beat}` : 'Escribe lo que vas a decir a cámara…')}" ${dis}>${esc(s.voice)}</textarea>
        <input class="input input-sm" data-p="sections.${i}.visual" value="${esc(s.visual)}" placeholder="Nota visual / qué se ve (opcional)" ${dis}>
      </div></div>`;
  }
  const r = s.resource || {};
  const cat = resourcesFor(production);
  if (r.type && !cat.some((c) => c.id === r.type)) cat.push(byId(RESOURCE_TYPES, r.type) || { id: r.type, name: r.type, kind: '' });
  const kinds = [['flotante', 'Gráficos sobre el video'], ['pantalla', 'A pantalla completa'], ['escena', 'Escenas animadas'], ['broll', 'Tomas'], ['camara', 'Cámara'], ['', 'Otros']];
  return `<div class="sec" data-sec="${i}">
    <div class="sec-h"><span class="sec-n">${i + 1}</span>${time ? `<span class="sec-time" title="Tiempo aproximado al leerlo (se actualiza al guardar)">${mmss(time.a)} – ${mmss(time.b)}</span>` : ''}
      <select class="input input-sm" data-p="sections.${i}.act" ${dis} style="width:auto">${ACTS.map((a) => `<option value="${a.value}" ${a.value === s.act ? 'selected' : ''}>${a.label}</option>`).join('')}</select>
      <input class="input input-sm" data-p="sections.${i}.beat" value="${esc(s.beat)}" placeholder="Paso o capítulo de la estructura" ${dis} style="flex:1">
      <select class="input input-sm" data-p="sections.${i}.function" ${dis} style="width:auto" title="Función de la sección">${FUNCTIONS.map((f) => `<option ${f === s.function ? 'selected' : ''}>${f}</option>`).join('')}</select>
      <span class="range peak" title="Pico de interés"><span class="xs muted">Pico</span><input type="range" min="0" max="3" data-p="sections.${i}.peak" value="${s.peak || 0}" ${dis}><output>${s.peak || 0}</output></span>
      ${actions}
    </div>
    <div class="form-grid">
      <div class="field span-2"><label class="lbl-voice">${icon('mic', 'ic-sm')}Locución · lo que se dice</label><textarea class="input voice" rows="3" data-p="sections.${i}.voice" ${dis}>${esc(s.voice)}</textarea></div>
      <div class="field"><label class="lbl-txt">${icon('text', 'ic-sm')}Texto en pantalla</label><input class="input input-sm" data-p="sections.${i}.onScreenText" value="${esc(s.onScreenText)}" ${dis}></div>
      <div class="field"><label class="lbl-vis">${icon('camera', 'ic-sm')}${isLong ? 'Visual / reinicio de atención (60–90 s)' : 'Visual / plano / B-roll'}</label><input class="input input-sm" data-p="sections.${i}.visual" value="${esc(s.visual)}" ${dis}></div>
      <div class="field span-2"><label class="lbl-edit">${icon('scissors', 'ic-sm')}Edición</label><input class="input input-sm" data-p="sections.${i}.edit" value="${esc(s.edit)}" ${dis}></div>
    </div>
    ${isLong ? '' : `<div class="sec-res ${r.type ? 'on' : ''}">
      <label class="xs muted">${icon('layers', 'ic-sm')}Recurso visual</label>
      <select class="input input-sm" data-p="sections.${i}.resource.type" ${dis} title="${esc(byId(RESOURCE_TYPES, r.type)?.when || 'Lo que monta la skill de edición en esta sección')}"><option value="">Ninguno</option>${kinds.map(([k, label]) => { const opts = cat.filter((c) => (c.kind || '') === k); return opts.length ? `<optgroup label="${label}">${opts.map((c) => `<option value="${c.id}" ${c.id === r.type ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>
      <input class="input input-sm" data-p="sections.${i}.resource.what" value="${esc(r.what)}" placeholder="Qué aparece (con las palabras de la voz)" ${dis} style="flex:2">
      <input class="input input-sm" data-p="sections.${i}.resource.anchor" value="${esc(r.anchor)}" placeholder="Entra en la frase…" ${dis} style="flex:1">
    </div>`}</div>`;
}

function openStructurePicker(idea, ctx) {
  const card = (s) => `<button type="button" class="struct-card ${s.id === idea.format ? 'rec' : ''}" data-pick="${s.id}">
    <div class="row-between"><b>${esc(s.name)}</b>${s.id === idea.format ? '<span class="badge" style="--bc:var(--accent)">Sugerida</span>' : ''}</div>
    <p class="xs muted">${esc(s.when)}</p>
    <ol class="xs struct-beats">${s.beats.map((bt) => `<li>${esc(bt)}</li>`).join('')}</ol></button>`;
  const m = modal({
    title: 'Elegir estructura base (Manual de guiones)', size: 'lg',
    body: `<p class="small muted" style="margin-top:0">Se creará una nueva versión del guion con los pasos listos para rellenar (tu versión actual se conserva).</p>
      <div class="divider-label">Video corto (15–90 s) · E1–E15</div>
      <div class="struct-grid">${structuresFor('corto').map(card).join('')}</div>
      <div class="divider-label" style="margin-top:16px">Video largo (5–20 min) · L1–L5</div>
      <div class="struct-grid">${structuresFor('largo').map(card).join('')}</div>`,
    actions: [{ label: 'Cancelar' }],
  });
  m.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    try {
      await newBlankVersion(store.get('ideas', idea.id), b.dataset.pick);
      m.close(); toast('Guion creado con estructura base', 'success'); ctx.refresh();
    } catch (err) { toast(err.message, 'error'); }
  });
}

function openHookPicker(onPick) {
  const m = modal({
    title: 'Plantillas de gancho (G1–G21)', size: 'lg',
    body: `<p class="small muted" style="margin-top:0">Elige una plantilla y sustituye lo que está entre corchetes por tu tema. Prohibido el gancho vacío.</p>
      <div class="stack" style="gap:6px">${HOOK_PATTERNS.map((h) => `<button type="button" class="hook-tpl" data-hp="${h.id}">
        <div><b>${esc(h.template)}</b><div class="xs muted">${esc(h.name)} · ${esc(h.use)}</div></div></button>`).join('')}</div>`,
    actions: [{ label: 'Cerrar' }],
  });
  m.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hp]'); if (!b) return;
    const pat = byId(HOOK_PATTERNS, b.dataset.hp);
    if (pat) { onPick(pat); m.close(); }
  });
}

function askInstruction() {
  return new Promise((resolve) => {
    let v = '';
    modal({ title: 'Instrucción para la IA', size: 'sm', body: '<label class="field"><span>¿Qué quieres cambiar?</span><textarea class="input" rows="4" data-v placeholder="Ej.: añade un ejemplo con objetos de cocina en la sección 2"></textarea></label>',
      actions: [{ label: 'Cancelar' }, { label: 'Aplicar', kind: 'primary', onClick: (w) => { v = w.querySelector('[data-v]').value.trim(); return true; } }], onClose: () => resolve(v) });
  });
}

function openGenerate(idea, ctx) {
  if (!aiGuard()) return;
  const initMode = lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: (idea.platforms || [])[0], structureId: idea.format });
  const initPlatform = (idea.platforms || []).find((p) => byId(PLATFORMS, p)?.length === initMode) || (initMode === 'largo' ? 'youtube_long' : 'tiktok');
  const initDur = targetDuration(idea, initPlatform, initMode);
  const fields = [
    { name: 'lengthMode', label: 'Formato', type: 'select', options: LENGTH_MODES.map((m) => ({ value: m.id, label: m.name })), empty: false },
    { name: 'platform', label: 'Plataforma', type: 'select', options: platformsFor(initMode).map((p) => ({ value: p.id, label: p.name })), empty: false },
    { name: 'durationSec', label: 'Duración objetivo (s)', type: 'number', min: 10, max: 1800, hint: 'Corto: 15–90 s · Largo: 300–1200 s (5–20 min).' },
    { name: 'versions', label: 'Versiones', type: 'select', cast: 'number', options: [1, 2, 3].map((n) => ({ value: n, label: String(n) })), empty: false },
    { name: 'structureId', label: 'Estructura (Manual)', type: 'select', options: structuresFor(initMode).map((s) => ({ value: s.id, label: s.name })), empty: 'Que la IA elija según el objetivo' },
    { name: 'patternId', label: 'Patrón de gancho (opcional)', type: 'select', options: HOOK_PATTERNS.map((h) => ({ value: h.id, label: h.name })), empty: 'Que la IA elija el mejor' },
    { name: 'contentType', label: 'Tipo de contenido', type: 'select', options: CONTENT_TYPES.map((t) => ({ value: t.id, label: t.name })), empty: 'Según la idea' },
    { name: 'knowledgeLevel', label: 'Nivel de conocimiento', type: 'select', cast: 'number', options: KNOWLEDGE_LEVELS.map((l) => ({ value: l.id, label: `${l.id} · ${l.name} — ${l.desc}` })), empty: false },
    { name: 'production', label: 'Tipo de producción (corto)', type: 'select', options: PRODUCTION_TYPES.map((p) => ({ value: p.id, label: p.name })), empty: false },
    { name: 'graphics', label: 'Cantidad de gráficos (corto)', type: 'select', options: GRAPHICS_PRESETS.map((p) => ({ value: p.id, label: p.name })), empty: false, hint: 'Varía en cada video corto. La IA propone recursos sin pasarse del tope.' },
    { name: 'lens', label: 'Lente propia / postura (T7, opcional)', placeholder: 'Tu dato, experiencia o postura que nadie más dice…', span: 2 },
    { name: 'finalLine', label: 'Última frase deseada (T6 · final primero, opcional)', placeholder: 'El mensaje memorable con el que debe cerrar el guion…', span: 2 },
    { name: 'extra', label: 'Indicaciones adicionales (opcional)', type: 'textarea', rows: 2, span: 2 },
  ];
  const body = document.createElement('div');
  body.innerHTML = `<div class="notice" style="margin-bottom:12px">${icon('info')}<div><p>La IA aplica el <b>Manual de guiones</b> (solo las reglas del formato y estructura elegidos) + la identidad de <b>${esc(store.get('brands', idea.brandId)?.name)}</b> + los hooks recientes.</p></div></div>
    <form class="form-grid">${renderFields(fields, {
      lengthMode: initMode, platform: initPlatform, durationSec: initDur, versions: 1,
      structureId: structureById(idea.format)?.length === initMode ? structureById(idea.format).id : '',
      patternId: '', contentType: idea.contentType || '',
      knowledgeLevel: idea.knowledgeLevel ?? brandConfig(idea.brandId).voice.knowledgeLevel ?? 1,
      production: idea.productionType || 'cabeza', graphics: presetForDuration(initDur),
      lens: idea.pitch?.lens || '', finalLine: idea.pitch?.finalLine || '',
    })}</form>`;
  const form = body.querySelector('form');
  const syncModeUI = (modeVal) => {
    const isLong = modeVal === 'largo';
    const pls = platformsFor(modeVal);
    const plSel = form.querySelector('[name="platform"]');
    plSel.innerHTML = pls.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
    if (pls[0]) plSel.value = pls[0].id;
    const sts = structuresFor(modeVal);
    const stSel = form.querySelector('[name="structureId"]');
    stSel.innerHTML = `<option value="">Que la IA elija según el objetivo</option>${sts.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}`;
    form.querySelector('[name="durationSec"]').value = targetDuration(idea, plSel.value, modeVal);
    ['production', 'graphics'].forEach((n) => {
      const f = form.querySelector(`[name="${n}"]`)?.closest('.field');
      if (f) f.style.display = isLong ? 'none' : '';
    });
  };
  if (initMode === 'largo') {
    ['production', 'graphics'].forEach((n) => { const f = form.querySelector(`[name="${n}"]`)?.closest('.field'); if (f) f.style.display = 'none'; });
  }
  form.querySelector('[name="lengthMode"]').addEventListener('change', (e) => syncModeUI(e.target.value));
  form.querySelector('[name="platform"]').addEventListener('change', (e) => {
    const mVal = form.querySelector('[name="lengthMode"]').value;
    form.querySelector('[name="durationSec"]').value = targetDuration(idea, e.target.value, mVal);
  });
  modal({ title: 'Generar guion con IA', body, size: 'lg', actions: [
    { label: 'Cancelar' },
    { label: `${icon('sparkle')}Generar`, kind: 'ai', onClick: async (w) => {
      const o = readFields(form, fields);
      let ok = false;
      await withBusy(w.querySelector('.btn-ai'), async () => {
        try {
          const list = await aiScripts(idea, o);
          if (!idea.productionType && o.production && o.lengthMode !== 'largo') await store.update('ideas', idea.id, { productionType: o.production }, { silent: true });
          for (const [i, s] of list.entries()) await addVersion(store.get('ideas', idea.id), s, { origin: 'ai', label: `IA ${i + 1}/${list.length} · ${structureById(s.structureId)?.name || 'estructura libre'}` });
          toast(`${list.length} versión(es) generadas`, 'success'); ok = true;
        } catch (e) { toast(e.message, 'error'); }
      }, 'Escribiendo guion…');
      if (ok) { ctx.refresh(); return true; }
      return false;
    } }] });
}

/** Cantidad de gráficos sugerida según la duración (se puede cambiar en cada video). */
export const presetForDuration = (sec) => (sec <= 25 ? 'pocos' : sec <= 60 ? 'equilibrado' : 'muchos');

function openCompare(versions, aId, bId) {
  let a = aId; let b = bId || versions.find((v) => v.id !== aId)?.id;
  const body = document.createElement('div');
  const draw = () => {
    const va = versions.find((v) => v.id === a); const vb = versions.find((v) => v.id === b);
    const opt = (sel) => versions.map((v) => `<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>v${v.versionNo} · ${esc(v.label)}</option>`).join('');
    const col = (v, other) => {
      const d = normalizeScript(v.data); const o = normalizeScript(other.data);
      const diff = (x, y) => (x !== y ? 'diff' : '');
      const st = scriptStats(d);
      return `<div class="cmp-col"><div class="row small muted">${st.words} palabras · ≈ ${fmtDur(st.seconds)} · ${esc(structureById(d.structureId)?.name || '—')}</div>
        <div class="cmp-block ${diff(d.hook.narrado, o.hook.narrado)}"><b>Hook</b><p>${esc(d.hook.narrado)}</p><p class="xs muted">${esc(d.hook.visual)}</p></div>
        <div class="cmp-block ${diff(d.promise, o.promise)}"><b>Promesa</b><p>${esc(d.promise)}</p></div>
        ${d.sections.map((s, i) => `<div class="cmp-block ${diff(s.voice, o.sections[i]?.voice)}"><b>${i + 1}. ${esc(s.beat || s.act)}</b> <span class="xs muted">pico ${s.peak}</span><p>${esc(s.voice)}</p></div>`).join('')}
        <div class="cmp-block ${diff(d.cta.text, o.cta.text)}"><b>CTA</b><p>${esc(d.cta.text)}</p></div></div>`;
    };
    body.innerHTML = `<div class="grid g-2"><select class="input" data-a>${opt(a)}</select><select class="input" data-b>${opt(b)}</select></div>
      <p class="xs muted" style="margin:8px 0">Los bloques resaltados son diferentes entre versiones.</p>
      <div class="grid g-2 cmp">${va && vb ? col(va, vb) + col(vb, va) : ''}</div>`;
    body.querySelector('[data-a]').onchange = (e) => { a = e.target.value; draw(); };
    body.querySelector('[data-b]').onchange = (e) => { b = e.target.value; draw(); };
  };
  draw();
  modal({ title: 'Comparar versiones', body, size: 'xl', actions: [{ label: 'Cerrar' }] });
}

export { spokenText };
