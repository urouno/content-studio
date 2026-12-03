// Pestaña «Idea» de un contenido: muestra el formato y las redes heredados desde Ideas,
// permite ajustar lo mínimo indispensable para que el prompt de guion salga con calidad
// (duración, objetivo, cómo se graba e indicaciones opcionales) y lanza el Puente de Guion.
import { store } from '../core/store.js';
import { icon, toast, withBusy, renderFields, bindAutosave } from '../core/ui.js';
import { esc } from '../core/utils.js';
import { OBJECTIVES, PRODUCTION_TYPES, PLATFORMS, lengthModeFor, structureById, byId } from '../services/methodology.js';
import { aiScripts, aiDevelopIdea } from '../services/assistant.js';
import { addVersion, scriptFor, brandConfig } from '../services/workflow.js';
import { laneOf, approveIdea, ideaRefs, refImage, refsForAi } from '../services/ideas.js';
import { aiGuard, platformLabel } from './shared.js';
import { openPromptModal, openPasteScriptModal } from './content-script.js';

export const modeOf = (idea) => lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: (idea.platforms || [])[0], structureId: idea.format });
export function targetDuration(idea, platform, lengthMode) {
  const mode = lengthMode || modeOf(idea);
  const pid = mode === 'largo' ? 'youtube_long' : platform;
  const p = store.find('platforms', (x) => x.brandId === idea.brandId && x.platform === pid);
  return Number(p?.durationTarget) || byId(PLATFORMS, pid)?.defaultDuration || (mode === 'largo' ? 480 : 45);
}
/** Cantidad de gráficos sugerida según la duración. */
export const presetForDuration = (sec) => (sec <= 25 ? 'pocos' : sec <= 60 ? 'equilibrado' : 'muchos');
const mainPlatformOf = (idea, mode) => (idea.platforms || []).find((p) => byId(PLATFORMS, p)?.length === mode) || (mode === 'largo' ? 'youtube_long' : 'tiktok');

// Campos mínimos de alto impacto para el prompt de guion (formato y red social ya vienen de la idea).
const FIELDS = (mode) => [
  { name: 'pitch.durationSec', label: 'Duración (segundos)', type: 'number', hint: mode === 'largo' ? 'Largo: 300–1200 s' : 'Corto: 15–90 s' },
  { name: 'objective', label: 'Objetivo del video', type: 'select', options: OBJECTIVES.map((o) => ({ value: o.id, label: o.name })), empty: 'Según la idea' },
  { name: 'productionType', label: 'Cómo se graba', type: 'select', options: PRODUCTION_TYPES.filter((p) => mode !== 'largo' || p.id === 'cabeza').map((o) => ({ value: o.id, label: o.name })), empty: false },
  { name: 'notes', label: 'Indicaciones o contexto clave (opcional)', type: 'textarea', rows: 3, span: 3, placeholder: 'Ej.: ángulo propio, qué puedes mostrar en cámara, datos reales a incluir o CTA deseado…', hint: 'Se incluye directo en el prompt para Claude / Gemini.' },
];

export function render(host, b, ctx) {
  const idea = b.idea;
  const mode = modeOf(idea);
  const plat = mainPlatformOf(idea, mode);
  const plats = (idea.platforms || []).filter(Boolean);
  const dur = Number(idea.pitch?.durationSec) || targetDuration(idea, plat, mode);
  const lane = laneOf(idea);
  const refs = ideaRefs(idea.id);
  const script = scriptFor(idea.id);
  const hasScript = !!script && store.filter('scriptVersions', (v) => v.scriptId === script.id).length > 0;
  const platChips = (plats.length ? plats : [plat]).map((p) => `<span class="plat-pill plat-${esc(p)}">${esc(platformLabel(p))}</span>`);
  const chips = [
    `<span class="chip-k">${mode === 'largo' ? 'Video largo' : 'Video corto'}</span>`,
    ...platChips,
    idea.source === 'ai' && `<span class="chip-k">${icon('sparkle', 'ic-sm')}Generada con IA</span>`,
    idea.source === 'inspiracion' && `<span class="chip-k">${icon('compass', 'ic-sm')}Desde inspiración</span>`,
    idea.format && structureById(idea.format) && `<span class="chip-k">${esc(structureById(idea.format).name)}</span>`,
  ].filter(Boolean).join('');
  const fields = FIELDS(mode);
  const data = {
    ...idea,
    pitch: { ...(idea.pitch || {}), durationSec: dur },
    productionType: mode === 'largo' ? 'cabeza' : (idea.productionType || 'cabeza'),
  };

  host.innerHTML = `${lane === 'someday' || lane === 'review' ? `<div class="notice warn" style="margin-bottom:16px">${icon('info')}<div><b>Esta idea aún no está aprobada.</b><p style="margin:4px 0 0">Apruébala para desarrollarla y generar su guion.</p><button class="btn btn-sm btn-ok" data-approve style="margin-top:8px">${icon('check', 'ic-sm')}Aprobar idea</button></div></div>` : ''}
    <div class="idea-grid">
      <div class="stack-lg">
        <section class="card"><div class="card-b">
          <div class="chips-k">${chips}</div>
          ${refs.length ? `<div class="seed-refs">${refs.map((r) => { const img = refImage(r); return r.kind === 'imagen' && img ? `<img src="${esc(img)}" alt="">` : r.kind === 'nota' ? `<span class="tag">${icon('text', 'ic-sm')}${esc(r.notes.slice(0, 80))}</span>` : `<a class="tag" href="${esc(r.url)}" target="_blank" rel="noopener">${icon('link', 'ic-sm')}${esc(String(r.url).replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}</a>`; }).join('')}</div>` : ''}
        </div></section>
        <section class="card"><div class="card-h"><h3>Parámetros del guion</h3></div>
          <div class="card-b"><form class="form-grid cols-3" data-form>${renderFields(fields, data)}</form></div></section>
      </div>
      <aside class="stack-lg sticky">
        <section class="card gen-card"><div class="card-b stack" style="gap:10px">
          <div class="row-between"><h3>${hasScript ? 'Guion' : 'Puente de Guion'}</h3><span class="tag mono-meta">.md</span></div>
          <p class="small muted" style="margin:0">${hasScript ? 'Ya tiene guion. Puedes abrirlo o sacar otra opción con Claude / Gemini.' : 'Copia el prompt para Claude o Gemini y pega el guion de vuelta para iniciar el avance.'}</p>
          ${hasScript ? `<button class="btn btn-primary btn-lg gen-btn" data-goscript>${icon('edit')}Ver guion</button>` : ''}
          <button class="btn ${hasScript ? '' : 'btn-primary btn-lg'} gen-btn" data-prompt ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('copy')}Copiar prompt (Claude / Gemini)</button>
          <button class="btn gen-btn" data-paste ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('upload')}Pegar guion</button>
          <div class="gen-alt-row">
            <button class="btn btn-ghost btn-sm" data-gen ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('sparkle', 'ic-sm')}${hasScript ? 'Otra opción por API' : 'Generar por API'}</button>
          </div>
        </div></section>
      </aside>
    </div>`;

  const form = host.querySelector('[data-form]');
  const durInput = form.querySelector('[name="pitch.durationSec"]');
  if (durInput) { durInput.min = '10'; durInput.max = '1800'; }
  const auto = bindAutosave(form, fields, () => store.get('ideas', idea.id), (d) => store.update('ideas', idea.id, d));

  host.querySelector('[data-approve]')?.addEventListener('click', async () => {
    const cur = store.get('ideas', idea.id);
    if (!cur?.platforms?.length && plat) {
      await store.update('ideas', idea.id, { platforms: [plat] }, { silent: true });
    }
    try { await approveIdea(idea.id); toast('Idea aprobada · disponible en Contenidos', 'success'); ctx.refresh(); }
    catch (err) { toast(err.message, 'error'); }
  });
  host.querySelector('[data-goscript]')?.addEventListener('click', () => ctx.setTab('guion'));
  host.querySelector('[data-prompt]')?.addEventListener('click', async () => {
    await auto.flush();
    openPromptModal(store.get('ideas', idea.id));
  });
  host.querySelector('[data-paste]')?.addEventListener('click', async () => {
    await auto.flush();
    openPasteScriptModal(store.get('ideas', idea.id), { onSaved: () => ctx.setTab('guion') });
  });

  /** Completa en segundo plano los campos estratégicos vacíos si se genera por API. */
  const fillEmpty = async () => {
    const cur = store.get('ideas', idea.id);
    const d = await aiDevelopIdea(cur, refsForAi(idea.id));
    const keep = (v, nv) => (v != null && v !== '' ? v : nv);
    const pitch = { ...(d.pitch || {}), ...Object.fromEntries(Object.entries(cur.pitch || {}).filter(([, v]) => v !== '' && v != null)) };
    pitch.promise = keep(cur.pitch?.promise, d.pitch?.p4?.promesa || '');
    pitch.cta = keep(cur.pitch?.cta, d.cta || '');
    await store.update('ideas', idea.id, {
      problem: keep(cur.problem, d.problem), audience: keep(cur.audience, d.audience), keyword: keep(cur.keyword, d.keyword),
      objective: keep(cur.objective, d.objective), contentType: keep(cur.contentType, d.contentType), funnel: keep(cur.funnel, d.funnel),
      format: keep(cur.format, d.format), productionType: keep(cur.productionType, d.productionType), pillarId: keep(cur.pillarId, d.pillarId), pitch,
    });
  };

  host.querySelector('[data-gen]').addEventListener('click', async (e) => {
    if (!aiGuard()) return;
    await auto.flush();
    const s0 = scriptFor(idea.id);
    if (s0?.locked) { toast('El guion ya está aprobado. Desbloquéalo en la pestaña Guion para generar opciones nuevas.', 'error'); return; }
    const btn = e.currentTarget;
    let ok = false;
    await withBusy(btn, async () => {
      try {
        let cur = store.get('ideas', idea.id);
        if (!cur.problem || !cur.objective) {
          btn.lastChild.textContent = 'Preparando la idea…';
          await fillEmpty();
          cur = store.get('ideas', idea.id);
          btn.lastChild.textContent = 'Escribiendo guion…';
        }
        const m = modeOf(cur);
        const platform = mainPlatformOf(cur, m);
        const durationSec = Number(cur.pitch?.durationSec) || targetDuration(cur, platform, m);
        const list = await aiScripts(cur, {
          lengthMode: m, platform, durationSec, versions: 2,
          production: m === 'largo' ? 'cabeza' : (cur.productionType || 'cabeza'), graphics: presetForDuration(durationSec),
          contentType: cur.contentType || '', knowledgeLevel: cur.knowledgeLevel ?? brandConfig(cur.brandId).voice?.knowledgeLevel ?? 1,
          lens: cur.pitch?.lens || '', finalLine: cur.pitch?.finalLine || '', promise: cur.pitch?.promise || '', props: cur.pitch?.props || '', cta: cur.pitch?.cta || '',
        });
        const prev = s0 ? store.filter('scriptVersions', (v) => v.scriptId === s0.id).length : 0;
        for (const [i, sc] of list.entries()) await addVersion(store.get('ideas', idea.id), sc, { origin: 'ai', label: `Opción ${String.fromCharCode(65 + ((prev + i) % 26))}` });
        toast(list.length > 1 ? `${list.length} opciones de guion listas: elige una` : 'Guion listo', 'success');
        ok = true;
      } catch (err) { toast(err.message, 'error'); }
    }, 'Escribiendo guion…');
    if (ok) ctx.setTab('guion');
  });

  return () => auto.destroy();
}

