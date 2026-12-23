// Pestaña Guion: el guion final, listo para grabar. Si la IA dio varias opciones, se elige una y se aprueba.
// Se puede corregir cualquier texto a mano (se guarda solo). Sin tiempos por bloque: solo lo que se dice y cómo se graba.
import { store } from '../core/store.js';
import { icon, toast, modal, withBusy, confirmDialog, setSaving } from '../core/ui.js';
import { esc, clone, deepSet, debounce, copyText, download } from '../core/utils.js';
import { PLATFORMS, byId } from '../services/methodology.js';
import { scriptStats, normalizeScript, spokenText, localEvaluate, SHOTS, SHOT_LABELS } from '../services/scriptkit.js';
import { addVersion, saveVersionData, approveVersion, unlockScript, scriptFor, versionsFor, brandConfig } from '../services/workflow.js';
import { aiRewrite } from '../services/assistant.js';
import { buildScriptPrompt, parsePastedScripts, guionistaInstructions } from '../services/script-bridge.js';
import { ideaRefs } from '../services/ideas.js';
import { aiGuard } from './shared.js';
import { modeOf, targetDuration } from './content-idea.js';

const fmtDur = (sec) => { const s = Math.max(0, Math.round(Number(sec) || 0)); if (s < 90) return `${s} s`; const m = Math.floor(s / 60); const r = s % 60; return r ? `${m} min ${r} s` : `${m} min`; };
const shotBadge = (shot) => (shot ? `<span class="shot shot-${shot}">${esc(SHOT_LABELS[shot] || shot)}</span>` : '');

// El guion que está en pantalla: «Deshacer» actúa sobre él aunque la pantalla se haya vuelto a dibujar.
let onScreen = null;

// Bloques y tomas quitados hace poco, en el orden en que se quitaron.
let removed = [];
// En qué lugar va lo que regresa, contando lo que se quitó después y sigue fuera: así vuelven en su orden sin importar cuál se deshaga primero.
function placeOf(r) {
  let at = r.i;
  for (const x of removed.slice(removed.indexOf(r) + 1)) if (x.versionId === r.versionId && x.list === r.list) { if (x.i < at) at -= 1; else x.i += 1; }
  removed = removed.filter((x) => x !== r);
  return at;
}

// Regresa un bloque o una toma a la versión de la que salió, esté o no en pantalla.
async function restore(ideaId, r) {
  if (!removed.includes(r)) return;                        // ya regresó: fue un segundo toque en «Deshacer»
  const { versionId, list } = r, shot = list === 'shotList';
  const view = onScreen?.host.isConnected && onScreen.ideaId === ideaId ? onScreen : null;
  if (view && view.versionId() !== versionId) { toast(`${shot ? 'Esa toma' : 'Ese bloque'} es de otra versión del guion`, 'info'); return; }
  const s = scriptFor(ideaId);
  if (s?.locked && s.approvedVersionId === versionId) { toast('No se regresó: el guion ya está aprobado. Toca «Editar» para cambiarlo.', 'info', { timeout: 6000 }); return; }
  if (view) { view.putBack(list, placeOf(r), r.piece); return; }
  const v = store.get('scriptVersions', versionId); if (!v) return;
  const data = normalizeScript(clone(v.data)); data[list].splice(placeOf(r), 0, r.piece);
  try { await saveVersionData(versionId, data); toast(shot ? 'La toma volvió al guion' : 'El bloque volvió al guion', 'success'); } catch (e) { toast(e.message, 'error'); }
}

export function render(host, b, ctx) {
  const { idea } = b;
  const cfg = brandConfig(idea.brandId);
  const wpm = cfg.strategy?.wpm || 160;
  let script = scriptFor(idea.id);
  let versions = script ? versionsFor(script.id) : [];
  if (!versions.length) {
    host.innerHTML = `<div class="script-v2"><section class="card md-bridge-card">
      <div class="card-h">
        <h3>Guion con Claude o Gemini</h3>
        <span class="tag mono-meta">.md · Auto-parse</span>
      </div>
      <div class="card-b stack" style="gap:12px">
        <p class="small muted" style="margin:0">1. Copia el prompt con el contexto de la marca. 2. Pega el guion de vuelta en Markdown para armar los bloques automáticamente.</p>
        <div class="row" style="flex-wrap:wrap;gap:8px">
          <button type="button" class="btn btn-primary" data-prompt>${icon('copy', 'ic-sm')}Copiar prompt (Claude / Gemini)</button>
        </div>
        <div class="field">
          <label class="row-between"><span>Pega aquí tu guion en Markdown</span><span class="xs muted mono-meta">Auto-parse</span></label>
          <textarea class="input mono" rows="6" data-inline-md placeholder="## Gancho&#10;Lo primero que dices…&#10;&#10;## Desarrollo&#10;Bloques de tu guion…&#10;&#10;## Cierre / CTA&#10;Llamado a la acción…" style="font-size:12.5px;line-height:1.5"></textarea>
        </div>
        <div class="row-between" style="flex-wrap:wrap;gap:8px">
          <button type="button" class="btn btn-ghost btn-sm" data-paste>${icon('upload', 'ic-sm')}Abrir pegado avanzado</button>
          <button type="button" class="btn btn-primary" data-inline-import>${icon('check', 'ic-sm')}Importar guion</button>
        </div>
      </div>
    </section></div>`;
    host.querySelector('[data-prompt]').onclick = () => openPromptModal(store.get('ideas', idea.id));
    host.querySelector('[data-paste]').onclick = () => openPasteScriptModal(store.get('ideas', idea.id), { onSaved: () => ctx.refresh() });
    host.querySelector('[data-inline-import]').onclick = async () => {
      const raw = host.querySelector('[data-inline-md]').value.trim();
      if (!raw) { toast('Pega primero el guion de Claude o Gemini', 'error'); host.querySelector('[data-inline-md]').focus(); return; }
      const fresh = store.get('ideas', idea.id);
      const parsed = parsePastedScripts(raw, fresh);
      if (!parsed.scripts.length) { toast(parsed.warnings[0] || 'No se pudo reconocer el formato. Prueba con «Abrir pegado avanzado».', 'error'); return; }
      try {
        for (const s of parsed.scripts) await addVersion(fresh, s.data, { origin: 'manual', label: s.label });
        toast(parsed.scripts.length > 1 ? `${parsed.scripts.length} opciones de guion importadas` : 'Guion importado', 'success');
        ctx.refresh();
      } catch (err) { toast(err.message, 'error'); }
    };
    return null;
  }
  let current = store.get('scriptVersions', script.currentVersionId) || versions[0];
  let draft = normalizeScript(clone(current.data));
  let dirty = false, removedAt = 0;
  const locked = () => !!(script.locked && script.approvedVersionId === current.id);
  const save = debounce(async () => {
    if (!dirty || locked()) return;
    dirty = false;
    try { setSaving('saving'); await saveVersionData(current.id, draft); current = store.get('scriptVersions', current.id); setSaving('saved'); } catch (e) { setSaving('error'); toast(e.message, 'error'); }
  }, 700);

  const ta = (path, value, { cls = '', ph = '', rows = 1, name = ph } = {}) => `<textarea class="sc-in ${cls}" data-p="${path}" aria-label="${esc(name)}" rows="${rows}" placeholder="${esc(ph)}" ${locked() ? 'readonly' : ''}>${esc(value || '')}</textarea>`;
  const line = (label, path, value, ph) => (locked() && !value ? '' : `<div class="sc-line"><span class="sc-k">${label}</span>${ta(path, value, { ph, rows: 1, name: label })}</div>`);
  const shotSel = (path, val) => (locked() ? shotBadge(val) : `<select class="shot-sel shot-${val || 'none'}" data-p="${path}" aria-label="Tipo de toma"><option value="">Toma…</option>${SHOTS.map((s) => `<option value="${s}" ${s === val ? 'selected' : ''}>${esc(SHOT_LABELS[s])}</option>`).join('')}</select>`);

  const draw = () => {
    script = scriptFor(idea.id); versions = versionsFor(script.id);
    const lk = locked();
    const st = scriptStats(draft, wpm);
    const plat = byId(PLATFORMS, (idea.platforms || [])[0])?.name || '';
    // Opciones a elegir: las versiones sin aprobar, de la más antigua a la más nueva (máx. 6).
    const options = [...versions].sort((a, c) => a.versionNo - c.versionNo).slice(-6);
    const aroll = draft.shotList.filter((t) => t.type === 'acamara');
    const broll = draft.shotList.filter((t) => t.type !== 'acamara');
    const shotItem = (t) => `<li><b>${esc(t.what)}</b>${t.angle || t.where ? `<span>${esc([t.angle, t.where].filter(Boolean).join(' · '))}</span>` : ''}</li>`;
    const hasVoice = !!(draft.hook.narrado.trim() || draft.sections.some((x) => x.voice.trim()));
    const problems = !lk && hasVoice
      ? localEvaluate(draft, { avoid: cfg.voice?.avoid || '', keyword: idea.keyword || '', wpm }).filter((f) => f.severity === 'problema' && f.criterion !== 'promesa')
      : [];
    const prepSection = lk
      ? (draft.prep || draft.shotList.length ? `<section class="card prep-card"><div class="card-h"><h3>${icon('camera')}Antes de grabar</h3></div><div class="card-b">
          ${draft.prep ? `<p class="prep-t">${esc(draft.prep)}</p>` : ''}
          ${draft.shotList.length ? `<div class="shotlist">${aroll.length ? `<div><h4>${shotBadge('acamara')} Tomas a cámara</h4><ol>${aroll.map(shotItem).join('')}</ol></div>` : ''}${broll.length ? `<div><h4>${shotBadge('apoyo')} Tomas de apoyo (B-roll)</h4><ol>${broll.map(shotItem).join('')}</ol></div>` : ''}</div>` : ''}
        </div></section>` : '')
      : `<details class="card prep-card" ${draft.prep || draft.shotList.length ? 'open' : ''}><summary class="card-h"><h3>${icon('camera')}Antes de grabar y lista de tomas</h3><span class="xs muted">${draft.shotList.length} toma${draft.shotList.length === 1 ? '' : 's'}</span></summary><div class="card-b stack">
          ${line('Qué preparar', 'prep', draft.prep, 'Lugar, producto, herramientas o vestuario…')}
          ${draft.shotList.length ? `<div class="stack" style="gap:6px">${draft.shotList.map((t, i) => `<div class="row" style="gap:6px;align-items:center">
            <select class="shot-sel shot-${t.type}" data-p="shotList.${i}.type" aria-label="Tipo"><option value="acamara" ${t.type === 'acamara' ? 'selected' : ''}>A cámara</option><option value="apoyo" ${t.type !== 'acamara' ? 'selected' : ''}>Apoyo</option></select>
            <input class="input input-sm" data-p="shotList.${i}.what" value="${esc(t.what)}" placeholder="Qué se graba" style="flex:2">
            <input class="input input-sm" data-p="shotList.${i}.angle" value="${esc(t.angle || '')}" placeholder="Encuadre" style="flex:1">
            <input class="input input-sm" data-p="shotList.${i}.where" value="${esc(t.where || '')}" placeholder="Dónde" style="flex:1">
            <button type="button" class="icon-btn sm" data-delshot="${i}" title="Quitar toma">${icon('x', 'ic-sm')}</button>
          </div>`).join('')}</div>` : ''}
          <div><button type="button" class="btn btn-sm" data-addshot>${icon('plus', 'ic-sm')}Añadir toma</button></div>
        </div></details>`;
    host.innerHTML = `<div class="script-v2">
      <div class="sc-bar">
        ${lk ? `<span class="badge" style="--bc:var(--ok)">${icon('lock', 'ic-sm')}Guion aprobado</span>`
          : options.length > 1 ? `<div class="sc-opts" role="tablist" aria-label="Opciones de guion"><span class="xs muted">Elige una opción:</span>${options.map((v) => `<button type="button" role="tab" class="seg-b ${v.id === current.id ? 'on' : ''}" data-ver="${v.id}" aria-selected="${v.id === current.id}">${esc(v.label || `v${v.versionNo}`)}</button>`).join('')}</div>` : '<span></span>'}
        <div class="row" style="flex-wrap:wrap">${lk
          ? `<button class="btn btn-ghost" data-unlock>${icon('edit', 'ic-sm')}Editar</button><button class="btn btn-primary" data-torec>${icon('camera', 'ic-sm')}Ir a grabación</button>`
          : `<button class="btn" data-prompt title="Copia un prompt para ajustar o reescribir este guion en Claude.ai o Gemini">${icon('copy', 'ic-sm')}Prompt</button><button class="btn" data-paste title="Pega un guion nuevo o revisado desde Claude.ai o Gemini">${icon('upload', 'ic-sm')}Pegar guion</button><button class="btn btn-primary" data-approve>${icon('check', 'ic-sm')}Aprobar guion</button>`}</div>
      </div>
      <p class="sc-meta mono-meta">${draft.lengthMode === 'largo' ? 'Video largo' : 'Video corto'}${plat ? ` · ${esc(plat)}` : ''} · ≈ ${fmtDur(st.seconds)} hablando · ${st.words} palabras${lk ? '' : ' · <span class="sc-meta-hint">Puedes corregir cualquier texto: se guarda solo.</span>'}</p>

      ${problems.length ? `<div class="notice warn">${icon('alert')}<div><b>Revisa antes de aprobar</b><ul class="small" style="margin:6px 0 0;padding-left:18px">${problems.slice(0, 4).map((f) => `<li>${esc(f.text)}${f.fix ? ` <span class="muted">— ${esc(f.fix)}</span>` : ''}</li>`).join('')}</ul></div></div>` : ''}

      ${prepSection}

      <div class="sc-blocks">
        <section class="card sc-block sc-hook">
          <div class="sc-h"><span class="sc-role sc-role-hook">Gancho</span><span class="xs muted">lo primero que se ve y se escucha</span></div>
          ${ta('hook.narrado', draft.hook.narrado, { cls: 'sc-voice', ph: 'Lo que dices al empezar…' })}
          ${line('Toma', 'hook.visual', draft.hook.visual, 'Cómo se graba el primer cuadro')}
          ${line('Texto en pantalla', 'hook.textual', draft.hook.textual, 'Texto corto del primer cuadro')}
        </section>
        ${draft.sections.map((x, i) => `<section class="card sc-block sc-dev" data-sec="${i}">
          <div class="sc-h"><span class="sc-n mono-meta">${i + 1}</span><span class="sc-role sc-role-dev">${esc(x.beat || 'Desarrollo')}</span>${shotSel(`sections.${i}.shot`, x.shot)}
            ${lk ? '' : `<span class="sc-tools"><button type="button" class="icon-btn sm" data-up="${i}" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-btn sm" data-down="${i}" title="Bajar" ${i === draft.sections.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="icon-btn sm" data-del="${i}" title="Quitar bloque">${icon('x', 'ic-sm')}</button></span>`}</div>
          ${ta(`sections.${i}.voice`, x.voice, { cls: 'sc-voice', ph: x.shot === 'apoyo' ? 'Lo que dices (voz encima de la toma)…' : 'Lo que dices…' })}
          ${line('Toma', `sections.${i}.visual`, x.visual, 'Encuadre y qué se ve')}
          ${line('Texto en pantalla', `sections.${i}.onScreenText`, x.onScreenText, 'Opcional')}
        </section>`).join('')}
        ${lk ? '' : `<button type="button" class="sc-add" data-add>${icon('plus', 'ic-sm')}Añadir bloque</button>`}
        <section class="card sc-block sc-end">
          <div class="sc-h"><span class="sc-role sc-role-end">Cierre / CTA</span><span class="xs muted">llamado a la acción final</span></div>
          ${ta('cta.text', draft.cta.text, { cls: 'sc-voice', ph: 'Lo que dices al final (llamado a la acción)…' })}
          ${line('Toma', 'cta.visual', draft.cta.visual, 'Cómo se graba el cierre')}
        </section>
      </div>
      ${draft.verify.length ? `<div class="notice warn">${icon('alert')}<div><b>Confirma estos datos antes de publicar</b><ul class="small" style="margin:6px 0 0;padding-left:18px">${draft.verify.map((v) => `<li>${esc(v.claim)}${v.reason ? ` <span class="muted">— ${esc(v.reason)}</span>` : ''}</li>`).join('')}</ul></div></div>` : ''}
      <div class="stage-confirm-bar">
        ${lk
          ? `<button type="button" class="btn btn-primary btn-lg stage-confirm-btn" data-torec>${icon('camera', 'ic-sm')}Ir a Grabación${icon('right', 'ic-sm')}</button>`
          : `<button type="button" class="btn btn-primary btn-lg stage-confirm-btn" data-approve>${icon('check', 'ic-sm')}Aprobar guion</button>`}
      </div>
    </div>`;
    host.querySelectorAll('textarea.sc-in').forEach(autoGrow);
    bindButtons();
  };

  const autoGrow = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
  const markSave = () => { dirty = true; setSaving('dirty'); save(); };

  const bindButtons = () => {
    host.querySelectorAll('[data-ver]').forEach((bt) => (bt.onclick = async () => {
      await save.flush();
      current = store.get('scriptVersions', bt.dataset.ver); draft = normalizeScript(clone(current.data));
      await store.update('scripts', script.id, { currentVersionId: current.id }, { silent: true });
      draw();
    }));
    host.querySelectorAll('[data-approve]').forEach((btn) => btn.addEventListener('click', async () => {
      await save.flush();
      if (!draft.hook.narrado.trim() || !draft.sections.some((x) => x.voice.trim())) { toast('El guion está vacío: escribe el gancho y al menos un bloque.', 'error'); return; }
      if (!(await confirmDialog({ title: 'Aprobar guion', message: 'Quedará como el guion final para grabar. Si luego quieres cambiarlo, pulsa «Editar».', confirm: 'Aprobar' }))) return;
      await approveVersion(idea.id, current.id);
      toast('Guion aprobado. Sigue la grabación.', 'success');
      ctx.setTab('grabacion');
    }));
    host.querySelector('[data-unlock]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Editar el guion', message: 'El guion vuelve a «por aprobar» para que lo cambies. Tendrás que aprobarlo de nuevo.', confirm: 'Editar' }))) return;
      await unlockScript(idea.id); ctx.refresh();
    });
    host.querySelector('[data-prompt]')?.addEventListener('click', async () => {
      await save.flush();
      openPromptModal(store.get('ideas', idea.id), { existingDraft: draft });
    });
    host.querySelector('[data-paste]')?.addEventListener('click', async () => {
      await save.flush();
      openPasteScriptModal(store.get('ideas', idea.id), {
        onSaved: (v) => { current = v; draft = normalizeScript(clone(v.data)); draw(); },
      });
    });
    host.querySelector('[data-adjust]')?.addEventListener('click', (e) => adjust(e.currentTarget));
    host.querySelectorAll('[data-torec]').forEach((b) => b.addEventListener('click', () => ctx.setTab('grabacion')));
  };

  async function adjust(btn) {
    if (!aiGuard()) return;
    await save.flush();
    const instruction = await askInstruction(); if (!instruction) return;
    const fresh = store.get('ideas', idea.id);
    const mode = modeOf(fresh);
    const platform = (fresh.platforms || [])[0] || (mode === 'largo' ? 'youtube_long' : 'tiktok');
    await withBusy(btn, async () => {
      try {
        const res = await aiRewrite(fresh, draft, { mode: 'free', instruction, platform, durationSec: Number(fresh.pitch?.durationSec) || targetDuration(fresh, platform, mode) });
        const v = await addVersion(fresh, res, { origin: 'rewrite', label: `${current.label || `v${current.versionNo}`} ajustada` });
        current = v; draft = normalizeScript(clone(v.data)); draw();
        toast('Listo: nueva opción con tu ajuste (la anterior se conserva).', 'success');
      } catch (e) { toast(e.message, 'error'); }
    }, 'Ajustando…');
  }

  host.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.dataset.p || locked()) return;
    deepSet(draft, el.dataset.p, el.value);
    if (el.tagName === 'TEXTAREA') autoGrow(el);
    if (el.tagName === 'SELECT') el.className = `shot-sel shot-${el.value || 'none'}`;
    markSave();
  });
  host.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t || locked()) return;
    const ds = t.dataset;
    if (ds.add != null) { draft.sections.push({ act: 'nudo', beat: '', function: 'explicacion', voice: '', shot: 'acamara', onScreenText: '', visual: '', edit: '', peak: 0, resource: { type: '', what: '', anchor: '' } }); markSave(); draw(); }
    if (ds.del != null || ds.delshot != null) {
      if (Date.now() - removedAt < 400) return;            // un segundo toque caería en lo que subió a ese lugar
      removedAt = Date.now();
      const list = ds.del != null ? 'sections' : 'shotList', i = Number(ds.del ?? ds.delshot);
      const r = { versionId: current.id, list, i, piece: draft[list].splice(i, 1)[0] }; removed = [...removed.slice(-20), r]; markSave(); draw();
      toast(`Se quitó ${list === 'sections' ? 'el bloque' : 'la toma'} ${i + 1}`, 'info', { timeout: 6000, action: { label: 'Deshacer', fn: () => restore(idea.id, r) } });
    }
    if (ds.up != null) { const i = Number(ds.up); if (i > 0) { [draft.sections[i - 1], draft.sections[i]] = [draft.sections[i], draft.sections[i - 1]]; markSave(); draw(); } }
    if (ds.down != null) { const i = Number(ds.down); if (i < draft.sections.length - 1) { [draft.sections[i + 1], draft.sections[i]] = [draft.sections[i], draft.sections[i + 1]]; markSave(); draw(); } }
    if (ds.addshot != null) { draft.shotList.push({ type: 'apoyo', what: '', angle: '', where: '' }); markSave(); draw(); }
  });

  onScreen = { host, ideaId: idea.id, versionId: () => current.id, putBack: (list, i, piece) => { draft[list].splice(i, 0, piece); markSave(); draw(); } };
  draw();
  return () => save.flush();
}

function askInstruction() {
  return new Promise((resolve) => {
    let v = '';
    modal({ title: 'Ajustar con IA', size: 'sm', body: '<label class="field"><span>¿Qué quieres cambiar?</span><textarea class="input" rows="4" data-v placeholder="Ej.: hazlo más corto, cambia el gancho por una pregunta, agrega una toma del producto en uso"></textarea></label>',
      actions: [{ label: 'Cancelar' }, { label: 'Ajustar', kind: 'primary', onClick: (w) => { v = w.querySelector('[data-v]').value.trim(); return true; } }], onClose: () => resolve(v) });
  });
}

export function openPromptModal(idea, { existingDraft = null } = {}) {
  let savedMode = 'short';
  try { savedMode = localStorage.getItem('cs.promptMode') || 'short'; } catch { /* */ }
  const mode = modeOf(idea);
  const plat = (idea.platforms || [])[0] || (mode === 'largo' ? 'youtube_long' : 'tiktok');
  const dur = Number(idea.pitch?.durationSec) || targetDuration(idea, plat, mode);
  const refs = ideaRefs(idea.id);

  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `
    <div class="form-grid cols-3" style="align-items:end">
      <div class="field span-2"><label>Destino del prompt</label><select class="input input-sm" data-pmode>
        <option value="short" ${savedMode === 'short' ? 'selected' : ''}>Proyecto de Claude / Gem de Gemini (corto)</option>
        <option value="full" ${savedMode === 'full' ? 'selected' : ''}>Chat nuevo desde cero (completo con ficha y reglas)</option>
      </select></div>
      ${existingDraft ? '' : `<div class="field"><label>Opciones</label><select class="input input-sm" data-pcount><option value="2" selected>2 opciones</option><option value="1">1 guion</option></select></div>`}
    </div>
    ${existingDraft ? `<div class="field"><label>¿Qué cambio quieres pedirle a Claude / Gemini? (opcional)</label><input class="input input-sm" data-pinstr placeholder="Ej.: haz el gancho más directo, bájale 10 segundos, quítale lo formal…"></div>` : ''}
    <div class="field">
      <label class="row-between"><span>Prompt listo para pegar</span><span class="xs muted" data-pstats></span></label>
      <textarea class="input mono" rows="12" data-pout readonly style="font-size:12px;line-height:1.45"></textarea>
    </div>
    <div class="row-between" style="flex-wrap:wrap;gap:8px">
      <span class="xs muted">Si usas Proyecto de Claude o Gem de Gemini, sube una vez las instrucciones + la ficha <code>.md</code> de tu marca.</span>
      <button type="button" class="btn btn-sm" data-dl-guide>${icon('download', 'ic-sm')}Instrucciones Proyecto / Gem (.md)</button>
    </div>
  `;

  const modeEl = body.querySelector('[data-pmode]');
  const countEl = body.querySelector('[data-pcount]');
  const instrEl = body.querySelector('[data-pinstr]');
  const outEl = body.querySelector('[data-pout]');
  const statsEl = body.querySelector('[data-pstats]');

  const refreshPrompt = () => {
    const m = modeEl.value;
    try { localStorage.setItem('cs.promptMode', m); } catch { /* */ }
    const prompt = buildScriptPrompt(idea, {
      mode: m,
      count: countEl ? Number(countEl.value) : 1,
      platform: plat,
      durationSec: dur,
      refs,
      existingDraft,
      instruction: instrEl?.value?.trim() || '',
    });
    outEl.value = prompt;
    statsEl.textContent = `${prompt.length.toLocaleString('es-MX')} caracteres · ≈ ${Math.round(prompt.length / 4).toLocaleString('es-MX')} tokens`;
  };

  modeEl.addEventListener('change', refreshPrompt);
  countEl?.addEventListener('change', refreshPrompt);
  instrEl?.addEventListener('input', refreshPrompt);
  body.querySelector('[data-dl-guide]').onclick = () => {
    download('GUIONISTA-CONTENT-STUDIO.md', guionistaInstructions(), 'text/markdown;charset=utf-8');
    toast('Instrucciones descargadas: súbelas a tu Proyecto de Claude o Gem de Gemini.', 'success');
  };
  refreshPrompt();

  modal({
    title: existingDraft ? 'Prompt para ajustar en Claude / Gemini' : 'Prompt estandarizado para Claude / Gemini',
    body,
    size: 'lg',
    actions: [
      { label: 'Cerrar' },
      {
        label: `${icon('copy')}Copiar prompt`,
        kind: 'primary',
        onClick: async () => {
          await copyText(outEl.value);
          toast('Prompt copiado. Pégalo en Claude.ai o Gemini y luego usa «Pegar guion».', 'success');
          return true;
        },
      },
    ],
  });
}

export function openPasteScriptModal(idea, { onSaved } = {}) {
  const cfg = brandConfig(idea.brandId);
  const wpm = cfg.strategy?.wpm || 160;
  let lastParsed = { scripts: [], warnings: [] };

  const body = document.createElement('div');
  body.className = 'stack';
  body.innerHTML = `
    <p class="small muted" style="margin:0">Pega el guion que te entregó Claude.ai o Gemini en el formato Markdown estándar (<code># Guion:</code>, <code>## Gancho</code>, <code>## Desarrollo</code>, <code>## Cierre</code>). Puedes pegar 1 o varias opciones; se guardan automáticamente y se sincronizan con Google Sheets.</p>
    <textarea class="input mono" rows="12" data-in placeholder="Pega aquí el guion de Claude.ai o Gemini…" style="font-size:12px;line-height:1.45"></textarea>
    <div data-preview></div>
  `;

  const input = body.querySelector('[data-in]');
  const preview = body.querySelector('[data-preview]');

  const updatePreview = () => {
    const val = input.value;
    if (!val.trim()) { lastParsed = { scripts: [], warnings: [] }; preview.innerHTML = ''; return; }
    lastParsed = parsePastedScripts(val, idea, wpm);
    if (lastParsed.scripts.length) {
      preview.innerHTML = `<div class="card"><div class="card-b stack small" style="gap:8px">
        <div class="row-between"><b>${lastParsed.scripts.length === 1 ? '1 guion detectado' : `${lastParsed.scripts.length} opciones detectadas`}</b><span class="badge" style="--bc:var(--ok)">Listo para guardar</span></div>
        ${lastParsed.scripts.map((s) => `<div style="border-top:1px solid var(--line);padding-top:8px">
          <div class="row-between"><b>${esc(s.label)}</b><span class="xs muted">≈ ${fmtDur(s.stats.seconds)} · ${s.stats.words} palabras · ${s.data.sections.length} bloques · ${s.data.shotList.length} tomas</span></div>
          ${s.data.hook.narrado ? `<p class="xs muted" style="margin:4px 0 0"><b>Gancho:</b> ${esc(s.data.hook.narrado.slice(0, 140))}${s.data.hook.narrado.length > 140 ? '…' : ''}</p>` : ''}
        </div>`).join('')}
      </div></div>`;
    } else {
      preview.innerHTML = `<div class="notice warn">${icon('alert')}<div><p style="margin:0">${esc(lastParsed.warnings[0] || 'No se pudo reconocer el formato del guion.')}</p></div></div>`;
    }
  };

  input.addEventListener('input', updatePreview);

  modal({
    title: 'Pegar guion desde Claude / Gemini',
    body,
    size: 'lg',
    actions: [
      { label: 'Cancelar' },
      {
        label: `${icon('check')}Guardar guion`,
        kind: 'primary',
        onClick: async () => {
          updatePreview();
          if (!lastParsed.scripts.length) {
            toast('Pega primero un guion con el formato estándar (# Guion, ## Gancho, ## Desarrollo).', 'error');
            return false;
          }
          const fresh = store.get('ideas', idea.id);
          let lastVer = null;
          for (const s of lastParsed.scripts) {
            lastVer = await addVersion(fresh, s.data, { origin: 'manual', label: s.label });
          }
          toast(
            lastParsed.scripts.length > 1
              ? `${lastParsed.scripts.length} opciones guardadas (sincronizadas con Google Sheets)`
              : 'Guion guardado y listo para revisar o grabar',
            'success',
          );
          onSaved?.(lastVer);
          return true;
        },
      },
    ],
  });
}

export { spokenText };
