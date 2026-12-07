// Pestaña «Grabación»: teleprompter interactivo en tarjeta oscura (Reproducir, velocidad, A-/A+ y pantalla completa),
// lista de tomas marcable con contador, guía toma por toma y confirmación de etapa (+25%).
import { store } from '../core/store.js';
import { icon, toast, emptyState, confirmDialog } from '../core/ui.js';
import { esc } from '../core/utils.js';
import { approvedVersion, productionState, setRecorded } from '../services/workflow.js';
import { normalizeScript, SHOT_LABELS } from '../services/scriptkit.js';
import { prepList } from './recording.js';

const LS = 'cs.prep.'; // casillas marcadas (solo en este dispositivo)
const readChecks = (id) => { try { return JSON.parse(localStorage.getItem(LS + id)) || {}; } catch { return {}; } };
const writeChecks = (id, v) => { try { localStorage.setItem(LS + id, JSON.stringify(v)); } catch { /* */ } };
const shotBadge = (shot) => (shot ? `<span class="shot shot-${shot}">${esc(SHOT_LABELS[shot] || shot)}</span>` : '');

const SPEEDS = [0.8, 1.0, 1.2, 1.5];

export function render(host, b, ctx) {
  const idea = store.get('ideas', b.idea.id);
  const ver = approvedVersion(idea.id);
  const ps = productionState(idea);
  if (!ver) {
    host.innerHTML = `<div class="rec-v2">
      ${ps.recorded ? `<section class="card step-card is-done"><div class="card-b"><div class="step-main">
        <div><h3>${icon('check')}Grabación confirmada</h3><p class="small muted">Listo para pasar el material a edición con Claude Code.</p></div>
        <div class="step-acts"><button class="btn btn-primary" data-next>Ir a Edición${icon('right', 'ic-sm')}</button>${ps.locked ? '' : '<button class="btn btn-ghost btn-sm" data-undo>Desmarcar</button>'}</div>
      </div></div></section>` : ''}
      <div class="notice info">${icon('camera')}<div style="flex:1"><b>Sin guion aprobado en la app</b><p class="small" style="margin:2px 0 0">Si quieres usar el teleprompter y la lista de tomas automática, pega y aprueba el guion primero. Si ya grabaste por tu cuenta, puedes confirmar la etapa abajo.</p></div><button type="button" class="btn btn-sm" data-go>${icon('edit', 'ic-sm')}Ir al guion</button></div>
      ${!ps.recorded ? `<div class="stage-confirm-bar">
        <button type="button" class="btn btn-primary btn-lg stage-confirm-btn" data-done>${icon('check', 'ic-sm')}Confirmar Grabación (+25%)</button>
      </div>` : ''}
    </div>`;
    host.querySelector('[data-go]')?.addEventListener('click', () => ctx.setTab('guion'));
    host.querySelector('[data-next]')?.addEventListener('click', () => ctx.setTab('edicion'));
    host.querySelector('[data-done]')?.addEventListener('click', async () => { await setRecorded(idea.id, true); toast('Grabación confirmada (+25%). Sigue la edición.', 'success'); ctx.setTab('edicion'); });
    host.querySelector('[data-undo]')?.addEventListener('click', async () => {
      if (ps.edited && !(await confirmDialog({ title: 'Desmarcar grabación', message: 'Este video ya está marcado como editado. Al desmarcar la grabación también volverá a «Por grabar».', confirm: 'Desmarcar' }))) return;
      await setRecorded(idea.id, false); toast('Grabación desmarcada', 'success'); ctx.refresh();
    });
    return null;
  }
  const s = normalizeScript(ver.data);
  const production = s.productionType || idea.productionType || 'cabeza';
  const animated = production === 'animado';
  const checks = readChecks(idea.id);
  // Tomas en el orden del guion.
  const blocks = [
    { n: '★', label: 'Gancho', shot: 'acamara', visual: s.hook.visual, voice: s.hook.narrado, screen: s.hook.textual },
    ...s.sections.map((x, i) => ({ n: i + 1, label: x.beat, shot: x.shot, visual: x.visual, voice: x.voice, screen: x.onScreenText })),
    s.cta.text && { n: '✓', label: 'Cierre', shot: 'acamara', visual: s.cta.visual, voice: s.cta.text },
  ].filter((x) => x && (x.voice || x.visual));

  const aroll = s.shotList.filter((t) => t.type === 'acamara');
  const broll = s.shotList.filter((t) => t.type !== 'acamara');
  const allShotKeys = [...aroll.map((_, k) => `shot-a${k}`), ...broll.map((_, k) => `shot-b${k}`)];
  const doneShots = () => {
    const cur = readChecks(idea.id);
    return allShotKeys.filter((k) => cur[k]).length;
  };
  const shotItem = (t, k) => `<li class="shot-row ${checks[`shot-${k}`] ? 'is-checked' : ''}"><label class="check"><input type="checkbox" data-chk="shot-${k}" ${checks[`shot-${k}`] ? 'checked' : ''}><span><b>${esc(t.what)}</b>${t.angle || t.where ? `<small>${esc([t.angle, t.where].filter(Boolean).join(' · '))}</small>` : ''}</span></label><span class="shot-st">${icon('check', 'ic-sm')}</span></li>`;
  const basics = prepList(s, production).filter((p) => p.group === 'Para grabar bien');
  const hookLine = s.hook.narrado || blocks[0]?.voice || '';
  const bodyLines = blocks.slice(s.hook.narrado ? 1 : 0).map((x) => x.voice).filter(Boolean);
  const initDone = doneShots();

  host.innerHTML = `<div class="rec-v2">
    ${ps.recorded ? `<section class="card step-card is-done"><div class="card-b"><div class="step-main">
      <div><h3>${icon('check')}Grabación confirmada</h3><p class="small muted">Listo para pasar el material a edición con Claude Code.</p></div>
      <div class="step-acts"><button class="btn btn-primary" data-next>Ir a Edición${icon('right', 'ic-sm')}</button>${ps.locked ? '' : '<button class="btn btn-ghost btn-sm" data-undo>Desmarcar</button>'}</div>
    </div></div></section>` : ''}

    ${animated ? `<div class="notice info">${icon('mic')}<div><b>Video animado: solo voz</b><p class="small" style="margin:2px 0 0">Este formato no lleva grabación a cámara. Graba la voz en off y confirma abajo para pasar a edición.</p></div></div>` : `<section class="tp-card" aria-label="Teleprompter en vivo">
      <div class="tp-top">
        <span class="tp-status mono-meta"><i aria-hidden="true"></i>TELEPROMPTER · GUION</span>
        <a class="tp-mini-btn mono-meta" href="#/grabar/${idea.id}/teleprompter">${icon('camera', 'ic-sm')}Pantalla completa</a>
      </div>
      <div class="tp-viewport" data-tp-view style="--tp-fs:18px">
        ${hookLine ? `<p class="tp-hook">${esc(hookLine)}</p>` : ''}
        ${bodyLines.map((line) => `<p class="tp-body">${esc(line)}</p>`).join('')}
        ${!hookLine && !bodyLines.length ? '<p class="tp-body">Abre el teleprompter para leer el guion a pantalla completa.</p>' : ''}
      </div>
      <div class="tp-controls">
        <button type="button" class="btn tp-play" data-tp-play>${icon('arrow', 'ic-sm')}<span>Reproducir</span></button>
        <button type="button" class="tp-ctrl-btn mono-meta" data-tp-speed title="Velocidad de lectura">1.0x</button>
        <div class="tp-font-grp">
          <button type="button" class="tp-ctrl-btn mono-meta" data-tp-smaller aria-label="Reducir texto">A-</button>
          <button type="button" class="tp-ctrl-btn mono-meta" data-tp-larger aria-label="Agrandar texto">A+</button>
        </div>
      </div>
    </section>`}

    ${s.prep || s.shotList.length ? `<section class="card"><div class="card-h"><h3>${icon('list')}Lista de tomas marcables</h3><span class="tp-shot-pill mono-meta ${initDone === allShotKeys.length && allShotKeys.length ? 'is-ok' : ''}" data-shot-count>${initDone}/${allShotKeys.length} completadas</span></div><div class="card-b">
      ${s.prep ? `<p class="prep-t"><b>Ten listo:</b> ${esc(s.prep)}</p>` : ''}
      <div class="shotlist">${aroll.length ? `<div><h4>${shotBadge('acamara')} A cámara</h4><ol class="chk-list shot-rows">${aroll.map((t, k) => shotItem(t, `a${k}`)).join('')}</ol></div>` : ''}${broll.length ? `<div><h4>${shotBadge('apoyo')} Tomas de apoyo (B-roll)</h4><ol class="chk-list shot-rows">${broll.map((t, k) => shotItem(t, `b${k}`)).join('')}</ol></div>` : ''}</div>
    </div></section>` : ''}

    <details class="card" ${s.shotList.length ? '' : 'open'}><summary class="card-h"><h3>${icon('film')}Guía toma por toma</h3><span class="xs muted mono-meta">${blocks.length} bloques</span></summary>
      <ol class="takes">${blocks.map((x) => `<li>
        <span class="tk-n mono-meta">${x.n}</span>
        <div class="tk-b"><div class="tk-h">${x.label ? `<b>${esc(x.label)}</b>` : ''}${shotBadge(x.shot)}</div>
          ${x.visual ? `<p class="tk-shot">${icon('camera', 'ic-sm')}${esc(x.visual)}</p>` : ''}
          ${x.voice ? `<p class="tk-voice">«${esc(x.voice)}»</p>` : ''}
          ${x.screen ? `<p class="tk-screen">${icon('text', 'ic-sm')}${esc(x.screen)}</p>` : ''}</div></li>`).join('')}</ol></details>

    ${basics.length ? `<details class="card"><summary class="card-h"><h3>${icon('check')}Para que salga bien</h3><span class="xs muted mono-meta">${basics.length} consejos</span></summary><div class="card-b stack">
      ${basics.map((p) => `<label class="check"><input type="checkbox" data-chk="${esc(p.id)}" ${checks[p.id] ? 'checked' : ''}><span>${esc(p.text)}</span></label>`).join('')}</div></details>` : ''}

    ${!ps.recorded ? `<div class="stage-confirm-bar">
      <button type="button" class="btn btn-primary btn-lg stage-confirm-btn" data-done>${icon('check', 'ic-sm')}Confirmar Grabación (+25%)</button>
    </div>` : ''}
  </div>`;

  // Controles interactivos del teleprompter en línea.
  let playing = false;
  let rafId = null;
  let lastTs = 0;
  let speedIdx = 1;
  let fontSize = 18;
  const vp = host.querySelector('[data-tp-view]');
  const playBtn = host.querySelector('[data-tp-play]');
  const speedBtn = host.querySelector('[data-tp-speed]');

  const stopPlay = () => {
    playing = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (playBtn) playBtn.innerHTML = `${icon('arrow', 'ic-sm')}<span>Reproducir</span>`;
  };
  const tick = (ts) => {
    if (!playing || !vp) return;
    if (lastTs) {
      const dt = Math.min(100, ts - lastTs) / 1000;
      vp.scrollTop += 34 * SPEEDS[speedIdx] * dt;
      if (vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 2) { stopPlay(); return; }
    }
    lastTs = ts;
    rafId = requestAnimationFrame(tick);
  };
  playBtn?.addEventListener('click', () => {
    if (playing) { stopPlay(); return; }
    if (vp && vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 4) vp.scrollTop = 0;
    playing = true; lastTs = 0;
    playBtn.innerHTML = `${icon('clock', 'ic-sm')}<span>Pausar</span>`;
    rafId = requestAnimationFrame(tick);
  });
  speedBtn?.addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    speedBtn.textContent = `${SPEEDS[speedIdx].toFixed(1)}x`;
  });
  host.querySelector('[data-tp-smaller]')?.addEventListener('click', () => {
    fontSize = Math.max(14, fontSize - 2);
    if (vp) vp.style.setProperty('--tp-fs', `${fontSize}px`);
  });
  host.querySelector('[data-tp-larger]')?.addEventListener('click', () => {
    fontSize = Math.min(28, fontSize + 2);
    if (vp) vp.style.setProperty('--tp-fs', `${fontSize}px`);
  });

  host.querySelectorAll('[data-chk]').forEach((cb) => cb.addEventListener('change', () => {
    const c = readChecks(idea.id);
    c[cb.dataset.chk] = cb.checked;
    writeChecks(idea.id, c);
    cb.closest('.shot-row')?.classList.toggle('is-checked', cb.checked);
    const cnt = host.querySelector('[data-shot-count]');
    if (cnt) {
      const d = doneShots();
      cnt.textContent = `${d}/${allShotKeys.length} completadas`;
      cnt.classList.toggle('is-ok', d === allShotKeys.length && allShotKeys.length > 0);
    }
  }));
  host.querySelector('[data-done]')?.addEventListener('click', async () => { stopPlay(); await setRecorded(idea.id, true); toast('Grabación confirmada (+25%). Sigue la edición.', 'success'); ctx.setTab('edicion'); });
  host.querySelector('[data-undo]')?.addEventListener('click', async () => {
    if (ps.edited && !(await confirmDialog({ title: 'Desmarcar grabación', message: 'Este video ya está marcado como editado. Al desmarcar la grabación también volverá a «Por grabar».', confirm: 'Desmarcar' }))) return;
    await setRecorded(idea.id, false); toast('Grabación desmarcada', 'success'); ctx.refresh();
  });
  host.querySelector('[data-next]')?.addEventListener('click', () => { stopPlay(); ctx.setTab('edicion'); });
  return () => stopPlay();
}
