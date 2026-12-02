// Pestaña «Grabación»: tarjeta oscura de teleprompter, lista de tomas marcable con contador y guía toma por toma.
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

export function render(host, b, ctx) {
  const idea = store.get('ideas', b.idea.id);
  const ver = approvedVersion(idea.id);
  if (!ver) {
    host.innerHTML = `<div class="card">${emptyState('Primero aprueba el guion', 'La grabación usa el guion aprobado: lo que dices y cómo se graba cada toma.', `<button class="btn btn-primary" data-go>${icon('edit')}Ir al guion</button>`, 'camera')}</div>`;
    host.querySelector('[data-go]').onclick = () => ctx.setTab('guion');
    return null;
  }
  const s = normalizeScript(ver.data);
  const ps = productionState(idea);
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
  const previewText = s.hook.narrado || blocks[0]?.voice || 'Abre el teleprompter para leer el guion a pantalla completa.';

  host.innerHTML = `<div class="rec-v2">
    <section class="card step-card ${ps.recorded ? 'is-done' : ''}"><div class="card-b">
      <div class="step-main">
        <div><h3>${ps.recorded ? `${icon('check')}Ya está grabado` : animated ? 'Este video es animado' : 'Graba con el guion aprobado'}</h3>
          <p class="small muted">${ps.recorded ? 'Sigue la edición con Claude Code.' : animated ? 'No lleva grabación a cámara: solo la voz. Cuando la tengas, confirma y pasa a edición.' : 'Abre el teleprompter en el celular y marca tus tomas abajo. Cuando termines, confirma.'}</p></div>
        <div class="step-acts">
          ${ps.recorded
            ? `<button class="btn btn-primary" data-next>Ir a edición${icon('right', 'ic-sm')}</button>${ps.locked ? '' : '<button class="btn btn-ghost btn-sm" data-undo>Desmarcar</button>'}`
            : `<button class="btn btn-primary" data-done>${icon('check')}Ya está grabado</button>`}
        </div>
      </div></div></section>

    ${!animated ? `<section class="tp-card" aria-label="Vista previa del teleprompter">
      <div class="tp-top">
        <span class="tp-status mono-meta"><i aria-hidden="true"></i>TELEPROMPTER · LISTO</span>
        <a class="tp-mini-btn mono-meta" href="#/grabar/${idea.id}/teleprompter">Probar ↗</a>
      </div>
      <div class="tp-preview">«${esc(previewText.slice(0, 180))}${previewText.length > 180 ? '…' : ''}»</div>
      <a class="btn tp-launch" href="#/grabar/${idea.id}/teleprompter">${icon('camera', 'ic-sm')}Abrir Teleprompter</a>
    </section>` : ''}

    ${s.prep || s.shotList.length ? `<section class="card"><div class="card-h"><h3>${icon('list')}Lista de tomas</h3><span class="xs muted mono-meta" data-shot-count>${doneShots()}/${allShotKeys.length} tomas</span></div><div class="card-b">
      ${s.prep ? `<p class="prep-t"><b>Ten listo:</b> ${esc(s.prep)}</p>` : ''}
      <div class="shotlist">${aroll.length ? `<div><h4>${shotBadge('acamara')} A cámara</h4><ol class="chk-list shot-rows">${aroll.map((t, k) => shotItem(t, `a${k}`)).join('')}</ol></div>` : ''}${broll.length ? `<div><h4>${shotBadge('apoyo')} Tomas de apoyo (B-roll)</h4><ol class="chk-list shot-rows">${broll.map((t, k) => shotItem(t, `b${k}`)).join('')}</ol></div>` : ''}</div>
    </div></section>` : ''}

    <section class="card"><div class="card-h"><h3>${icon('film')}Toma por toma</h3><span class="xs muted mono-meta">${blocks.length} bloques</span></div>
      <ol class="takes">${blocks.map((x) => `<li>
        <span class="tk-n mono-meta">${x.n}</span>
        <div class="tk-b"><div class="tk-h">${x.label ? `<b>${esc(x.label)}</b>` : ''}${shotBadge(x.shot)}</div>
          ${x.visual ? `<p class="tk-shot">${icon('camera', 'ic-sm')}${esc(x.visual)}</p>` : ''}
          ${x.voice ? `<p class="tk-voice">«${esc(x.voice)}»</p>` : ''}
          ${x.screen ? `<p class="tk-screen">${icon('text', 'ic-sm')}${esc(x.screen)}</p>` : ''}</div></li>`).join('')}</ol></section>

    ${basics.length ? `<details class="card"><summary class="card-h"><h3>${icon('check')}Para que salga bien</h3><span class="xs muted mono-meta">${basics.length} consejos</span></summary><div class="card-b stack">
      ${basics.map((p) => `<label class="check"><input type="checkbox" data-chk="${esc(p.id)}" ${checks[p.id] ? 'checked' : ''}><span>${esc(p.text)}</span></label>`).join('')}</div></details>` : ''}
  </div>`;

  host.querySelectorAll('[data-chk]').forEach((cb) => cb.addEventListener('change', () => {
    const c = readChecks(idea.id);
    c[cb.dataset.chk] = cb.checked;
    writeChecks(idea.id, c);
    cb.closest('.shot-row')?.classList.toggle('is-checked', cb.checked);
    const cnt = host.querySelector('[data-shot-count]');
    if (cnt) cnt.textContent = `${doneShots()}/${allShotKeys.length} tomas`;
  }));
  host.querySelector('[data-done]')?.addEventListener('click', async () => { await setRecorded(idea.id, true); toast('Grabación confirmada. Sigue la edición.', 'success'); ctx.setTab('edicion'); });
  host.querySelector('[data-undo]')?.addEventListener('click', async () => {
    if (ps.edited && !(await confirmDialog({ title: 'Desmarcar grabación', message: 'Este video ya está marcado como editado. Al desmarcar la grabación también volverá a «Por grabar».', confirm: 'Desmarcar' }))) return;
    await setRecorded(idea.id, false); toast('Grabación desmarcada', 'success'); ctx.refresh();
  });
  host.querySelector('[data-next]')?.addEventListener('click', () => ctx.setTab('edicion'));
  return null;
}
