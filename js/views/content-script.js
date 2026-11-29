// Pestaña Guion: el guion final, listo para grabar. Si la IA dio varias opciones, se elige una y se aprueba.
// Se puede corregir cualquier texto a mano (se guarda solo). Sin tiempos por bloque: solo lo que se dice y cómo se graba.
import { store } from '../core/store.js';
import { icon, toast, modal, withBusy, confirmDialog, emptyState, setSaving } from '../core/ui.js';
import { esc, clone, deepSet, debounce } from '../core/utils.js';
import { PLATFORMS, byId } from '../services/methodology.js';
import { scriptStats, normalizeScript, spokenText, SHOTS, SHOT_LABELS } from '../services/scriptkit.js';
import { addVersion, saveVersionData, approveVersion, unlockScript, scriptFor, versionsFor, brandConfig } from '../services/workflow.js';
import { aiRewrite } from '../services/assistant.js';
import { aiGuard } from './shared.js';
import { modeOf, targetDuration } from './content-idea.js';

const fmtDur = (sec) => { const s = Math.max(0, Math.round(Number(sec) || 0)); if (s < 90) return `${s} s`; const m = Math.floor(s / 60); const r = s % 60; return r ? `${m} min ${r} s` : `${m} min`; };
const shotBadge = (shot) => (shot ? `<span class="shot shot-${shot}">${esc(SHOT_LABELS[shot] || shot)}</span>` : '');

export function render(host, b, ctx) {
  const { idea } = b;
  const wpm = brandConfig(idea.brandId).strategy?.wpm || 160;
  let script = scriptFor(idea.id);
  let versions = script ? versionsFor(script.id) : [];
  if (!versions.length) {
    host.innerHTML = `<div class="card">${emptyState('Aún no hay guion', 'Revisa los datos de la idea y pulsa «Generar guion». La IA escribe opciones listas para grabar.', `<button class="btn btn-ai" data-go>${icon('sparkle')}Ir a generar el guion</button>`, 'edit')}</div>`;
    host.querySelector('[data-go]').onclick = () => ctx.setTab('estrategia');
    return null;
  }
  let current = store.get('scriptVersions', script.currentVersionId) || versions[0];
  let draft = normalizeScript(clone(current.data));
  let dirty = false;
  const locked = () => !!(script.locked && script.approvedVersionId === current.id);
  const save = debounce(async () => {
    if (!dirty || locked()) return;
    dirty = false;
    try { setSaving('saving'); await saveVersionData(current.id, draft); current = store.get('scriptVersions', current.id); setSaving('saved'); } catch (e) { setSaving('error'); toast(e.message, 'error'); }
  }, 700);

  const ta = (path, value, { cls = '', ph = '', rows = 1 } = {}) => `<textarea class="sc-in ${cls}" data-p="${path}" rows="${rows}" placeholder="${esc(ph)}" ${locked() ? 'readonly' : ''}>${esc(value || '')}</textarea>`;
  const line = (label, path, value, ph) => (locked() && !value ? '' : `<div class="sc-line"><span class="sc-k">${label}</span>${ta(path, value, { ph, rows: 1 })}</div>`);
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
    host.innerHTML = `<div class="script-v2">
      <div class="sc-bar">
        ${lk ? `<span class="badge" style="--bc:var(--ok)">${icon('lock', 'ic-sm')}Guion aprobado</span>`
          : options.length > 1 ? `<div class="sc-opts" role="tablist" aria-label="Opciones de guion"><span class="xs muted">Elige una opción:</span>${options.map((v) => `<button type="button" role="tab" class="seg-b ${v.id === current.id ? 'on' : ''}" data-ver="${v.id}" aria-selected="${v.id === current.id}">${esc(v.label || `v${v.versionNo}`)}</button>`).join('')}</div>` : '<span></span>'}
        <div class="row">${lk
          ? `<button class="btn btn-ghost" data-unlock>${icon('edit', 'ic-sm')}Editar</button><button class="btn btn-primary" data-torec>${icon('camera', 'ic-sm')}Ir a grabación</button>`
          : `<button class="btn" data-adjust>${icon('wand', 'ic-sm')}Ajustar con IA</button><button class="btn btn-primary" data-approve>${icon('check', 'ic-sm')}Aprobar este guion</button>`}</div>
      </div>
      <p class="sc-meta">${draft.lengthMode === 'largo' ? 'Video largo' : 'Video corto'}${plat ? ` · ${esc(plat)}` : ''} · ≈ ${fmtDur(st.seconds)} hablando · ${st.words} palabras${lk ? '' : ' · <span>Puedes corregir cualquier texto: se guarda solo.</span>'}</p>

      ${draft.prep || draft.shotList.length ? `<section class="card prep-card"><div class="card-h"><h3>${icon('camera')}Antes de grabar</h3></div><div class="card-b">
        ${draft.prep ? `<p class="prep-t">${esc(draft.prep)}</p>` : ''}
        ${draft.shotList.length ? `<div class="shotlist">${aroll.length ? `<div><h4>${shotBadge('acamara')} Tomas a cámara</h4><ol>${aroll.map(shotItem).join('')}</ol></div>` : ''}${broll.length ? `<div><h4>${shotBadge('apoyo')} Tomas de apoyo (B-roll)</h4><ol>${broll.map(shotItem).join('')}</ol></div>` : ''}</div>` : ''}
      </div></section>` : ''}

      <section class="card sc-card">
        <div class="sc-block sc-hook">
          <div class="sc-h"><span class="sc-n">${icon('zap', 'ic-sm')}</span><b>Gancho</b><span class="xs muted">lo primero que se ve y se escucha</span></div>
          ${ta('hook.narrado', draft.hook.narrado, { cls: 'sc-voice', ph: 'Lo que dices al empezar…' })}
          ${line('Toma', 'hook.visual', draft.hook.visual, 'Cómo se graba el primer cuadro')}
          ${line('Texto en pantalla', 'hook.textual', draft.hook.textual, 'Texto corto del primer cuadro')}
        </div>
        ${draft.sections.map((x, i) => `<div class="sc-block" data-sec="${i}">
          <div class="sc-h"><span class="sc-n">${i + 1}</span>${x.beat ? `<span class="sc-beat">${esc(x.beat)}</span>` : ''}${shotSel(`sections.${i}.shot`, x.shot)}
            ${lk ? '' : `<span class="sc-tools"><button type="button" class="icon-btn sm" data-up="${i}" title="Subir" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="icon-btn sm" data-down="${i}" title="Bajar" ${i === draft.sections.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="icon-btn sm" data-del="${i}" title="Quitar bloque">${icon('x', 'ic-sm')}</button></span>`}</div>
          ${ta(`sections.${i}.voice`, x.voice, { cls: 'sc-voice', ph: x.shot === 'apoyo' ? 'Lo que dices (voz encima de la toma)…' : 'Lo que dices…' })}
          ${line('Toma', `sections.${i}.visual`, x.visual, 'Encuadre y qué se ve')}
          ${line('Texto en pantalla', `sections.${i}.onScreenText`, x.onScreenText, 'Opcional')}
        </div>`).join('')}
        ${lk ? '' : `<button type="button" class="sc-add" data-add>${icon('plus', 'ic-sm')}Añadir bloque</button>`}
        <div class="sc-block sc-end">
          <div class="sc-h"><span class="sc-n">${icon('send', 'ic-sm')}</span><b>Cierre</b></div>
          ${ta('cta.text', draft.cta.text, { cls: 'sc-voice', ph: 'Lo que dices al final (llamado a la acción)…' })}
          ${line('Toma', 'cta.visual', draft.cta.visual, 'Cómo se graba el cierre')}
        </div>
      </section>
      ${draft.verify.length ? `<div class="notice warn">${icon('alert')}<div><b>Confirma estos datos antes de publicar</b><ul class="small" style="margin:6px 0 0;padding-left:18px">${draft.verify.map((v) => `<li>${esc(v.claim)}${v.reason ? ` <span class="muted">— ${esc(v.reason)}</span>` : ''}</li>`).join('')}</ul></div></div>` : ''}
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
    host.querySelector('[data-approve]')?.addEventListener('click', async () => {
      await save.flush();
      if (!draft.hook.narrado.trim() || !draft.sections.some((x) => x.voice.trim())) { toast('El guion está vacío: escribe el gancho y al menos un bloque.', 'error'); return; }
      if (!(await confirmDialog({ title: 'Aprobar guion', message: 'Quedará como el guion final para grabar. Si luego quieres cambiarlo, pulsa «Editar».', confirm: 'Aprobar' }))) return;
      await approveVersion(idea.id, current.id);
      toast('Guion aprobado. Sigue la grabación.', 'success');
      ctx.setTab('grabacion');
    });
    host.querySelector('[data-unlock]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Editar el guion', message: 'El guion vuelve a «por aprobar» para que lo cambies. Tendrás que aprobarlo de nuevo.', confirm: 'Editar' }))) return;
      await unlockScript(idea.id); ctx.refresh();
    });
    host.querySelector('[data-adjust]')?.addEventListener('click', (e) => adjust(e.currentTarget));
    host.querySelector('[data-torec]')?.addEventListener('click', () => ctx.setTab('grabacion'));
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
    if (ds.del != null) { if (await confirmDialog({ title: 'Quitar bloque', message: 'Se quita este bloque del guion.', confirm: 'Quitar' })) { draft.sections.splice(Number(ds.del), 1); markSave(); draw(); } }
    if (ds.up != null) { const i = Number(ds.up); if (i > 0) { [draft.sections[i - 1], draft.sections[i]] = [draft.sections[i], draft.sections[i - 1]]; markSave(); draw(); } }
    if (ds.down != null) { const i = Number(ds.down); if (i < draft.sections.length - 1) { [draft.sections[i + 1], draft.sections[i]] = [draft.sections[i], draft.sections[i + 1]]; markSave(); draw(); } }
  });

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

export { spokenText };
