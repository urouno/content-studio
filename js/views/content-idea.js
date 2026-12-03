// Pestaña «Idea» de un contenido aprobado: lo que se definió antes y los datos que la IA necesita
// para escribir un buen guion. Desde aquí se pulsa «Generar guion».
//
// Qué necesita la IA para un guion bueno (además de la marca: voz, temas, límites, productos y el Manual):
//  1. Formato (corto o largo) y plataforma principal → estructura, ritmo y duración.
//  2. Duración objetivo → cuántas palabras.
//  3. Objetivo del video → estructura y llamado a la acción.
//  4. A quién le habla y qué le pasa (con sus palabras) → el gancho y el desarrollo.
//  5. Qué se lleva quien lo ve (promesa) → el cierre que cumple el gancho.
//  6. Ángulo propio de la marca (lente) → que no sea genérico.
//  7. Cómo se graba (a cámara, producto con voz, animado) → tipo de tomas.
//  8. Qué se puede mostrar y grabar de verdad (producto, taller, herramientas, lugar) → tomas de apoyo realistas.
//  9. Llamado a la acción y datos verificados (opcionales) → cierre y veracidad.
// Si faltan los esenciales (4 y 3), «Generar guion» los completa primero con IA.
import { store } from '../core/store.js';
import { icon, toast, withBusy, renderFields, bindAutosave } from '../core/ui.js';
import { esc } from '../core/utils.js';
import { OBJECTIVES, CONTENT_TYPES, PRODUCTION_TYPES, LENGTH_MODES, PLATFORMS, platformsFor, lengthModeFor, structureById, byId } from '../services/methodology.js';
import { aiScripts, aiDevelopIdea, aiResearch } from '../services/assistant.js';
import { addVersion, newBlankVersion, scriptFor, brandConfig } from '../services/workflow.js';
import { laneOf, approveIdea, ideaRefs, refImage, refsForAi } from '../services/ideas.js';
import { aiGuard } from './shared.js';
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

const FIELDS = (mode) => [
  { name: 'problem', label: 'A quién le habla y qué le pasa', type: 'textarea', rows: 2, span: 3, placeholder: 'Ej.: Dueños de autos con 100 mil km que creen que el aceite de transmisión no se cambia nunca', hint: 'Con las palabras del público. Es lo más importante para el gancho.' },
  { name: 'pitch.promise', label: 'Qué se lleva quien lo ve', type: 'textarea', rows: 2, span: 3, placeholder: 'Ej.: Saber cada cuánto cambiarlo y cómo darse cuenta de que ya toca' },
  { name: 'pitch.lens', label: 'Tu ángulo propio', type: 'textarea', rows: 2, span: 3, placeholder: 'Lo que sabes tú por experiencia y casi nadie dice', hint: 'Evita que el guion suene genérico.' },
  { name: 'objective', label: 'Objetivo del video', type: 'select', options: OBJECTIVES.map((o) => ({ value: o.id, label: o.name })), empty: 'Elegir…' },
  { name: 'contentType', label: 'Tipo de contenido', type: 'select', options: CONTENT_TYPES.map((o) => ({ value: o.id, label: o.name })), empty: 'Según la idea' },
  { name: 'productionType', label: 'Cómo se graba', type: 'select', options: PRODUCTION_TYPES.filter((p) => mode !== 'largo' || p.id === 'cabeza').map((o) => ({ value: o.id, label: o.name })), empty: false },
  { name: 'pitch.props', label: 'Qué puedes mostrar o grabar', type: 'textarea', rows: 2, span: 3, placeholder: 'Ej.: el kit en su caja, el taller, un auto en el elevador, aceite viejo vs. nuevo', hint: 'La IA solo propone tomas de apoyo con lo que de verdad tienes.' },
  { name: 'pitch.cta', label: 'Qué quieres que haga al final (opcional)', span: 3, placeholder: 'Ej.: que comente «KIT» para mandarle el enlace' },
  { name: 'references', label: 'Datos verificados (opcional)', type: 'textarea', rows: 2, span: 3, hint: 'Cifras, fichas técnicas o enlaces. La IA no inventa datos: solo usa estos.' },
];

export function render(host, b, ctx) {
  const idea = b.idea;
  const mode = modeOf(idea);
  const plat = mainPlatformOf(idea, mode);
  const dur = Number(idea.pitch?.durationSec) || targetDuration(idea, plat, mode);
  const lane = laneOf(idea);
  const refs = ideaRefs(idea.id);
  const script = scriptFor(idea.id);
  const hasScript = !!script && store.filter('scriptVersions', (v) => v.scriptId === script.id).length > 0;
  const chips = [
    `<span class="chip-k">${mode === 'largo' ? 'Video largo' : 'Video corto'}</span>`,
    idea.source === 'ai' && `<span class="chip-k">${icon('sparkle', 'ic-sm')}Generada con IA</span>`,
    idea.source === 'inspiracion' && `<span class="chip-k">${icon('compass', 'ic-sm')}Desde inspiración</span>`,
    idea.contentType && `<span class="chip-k">${esc(byId(CONTENT_TYPES, idea.contentType)?.name || idea.contentType)}</span>`,
    idea.objective && `<span class="chip-k">Objetivo: ${esc(byId(OBJECTIVES, idea.objective)?.name || idea.objective)}</span>`,
    idea.format && structureById(idea.format) && `<span class="chip-k">${esc(structureById(idea.format).name)}</span>`,
  ].filter(Boolean).join('');
  const fields = FIELDS(mode);
  const data = { ...idea, pitch: { ...(idea.pitch || {}) }, productionType: mode === 'largo' ? 'cabeza' : (idea.productionType || 'cabeza') };
  const filledCount = [idea.problem, idea.pitch?.promise, idea.pitch?.lens, idea.objective, idea.contentType, idea.pitch?.props, idea.pitch?.cta, idea.references].filter((v) => v != null && String(v).trim() !== '').length;

  host.innerHTML = `${lane === 'someday' || lane === 'review' ? `<div class="notice warn" style="margin-bottom:16px">${icon('info')}<div><b>Esta idea aún no está aprobada.</b><p style="margin:4px 0 0">Apruébala para desarrollarla y generar su guion.</p><button class="btn btn-sm btn-ok" data-approve style="margin-top:8px">${icon('check', 'ic-sm')}Aprobar idea</button></div></div>` : ''}
    <div class="idea-grid">
      <div class="stack-lg">
        <section class="card"><div class="card-b">
          <div class="chips-k">${chips}</div>
          ${refs.length ? `<div class="seed-refs">${refs.map((r) => { const img = refImage(r); return r.kind === 'imagen' && img ? `<img src="${esc(img)}" alt="">` : r.kind === 'nota' ? `<span class="tag">${icon('text', 'ic-sm')}${esc(r.notes.slice(0, 80))}</span>` : `<a class="tag" href="${esc(r.url)}" target="_blank" rel="noopener">${icon('link', 'ic-sm')}${esc(String(r.url).replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}</a>`; }).join('')}</div>` : ''}
          ${idea.notes ? `<p class="small muted" style="margin:${refs.length ? '10px' : '8px'} 0 0;white-space:pre-line">${esc(idea.notes)}</p>` : ''}
        </div></section>
        <section class="card"><div class="card-h"><h3>Formato y plataforma</h3><button class="btn btn-sm btn-ghost" data-fill title="Llena con IA los campos opcionales vacíos">${icon('wand', 'ic-sm')}Completar detalles con IA</button></div>
          <div class="card-b"><form class="form-grid cols-3" data-form>
            <div class="field"><label>Formato</label><select class="input" data-mode>${LENGTH_MODES.map((m) => `<option value="${m.id}" ${m.id === mode ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
            <div class="field"><label>Plataforma principal</label><select class="input" data-plat>${platformsFor(mode).map((p) => `<option value="${p.id}" ${p.id === plat ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
            <div class="field"><label>Duración (segundos)</label><input class="input" type="number" min="10" max="1800" data-dur value="${dur}"><small class="hint">${mode === 'largo' ? 'Largo: 300–1200 s' : 'Corto: 15–90 s'}</small></div>
            <details class="more-fields span-3" ${filledCount ? 'open' : ''}>
              <summary>${icon('down', 'ic-sm')}Afinar indicaciones para la IA (opcional)${filledCount ? ` <span class="muted">· ${filledCount} con datos</span>` : ''}</summary>
              <div class="form-grid cols-3">${renderFields(fields, data)}</div>
            </details>
          </form></div></section>
        <details class="card research-box"><summary class="card-h"><h3>${icon('search')}Investigar el tema con IA <span class="xs muted">(opcional)</span></h3></summary>
          <div class="card-b stack"><div class="row"><input class="input input-sm" data-topic value="${esc(idea.topic || idea.title)}" style="flex:1"><button class="btn btn-sm btn-ai" data-research>${icon('sparkle', 'ic-sm')}Investigar</button></div><div data-research-out class="research small"></div></div></details>
      </div>
      <aside class="stack-lg sticky">
        <section class="card gen-card"><div class="card-b stack" style="gap:10px">
          <div class="row-between"><h3>${hasScript ? 'Guion' : 'Puente de Guion'}</h3><span class="tag mono-meta">.md</span></div>
          <p class="small muted" style="margin:0">${hasScript ? 'Ya tiene guion. Puedes abrirlo o sacar otra opción con Claude / Gemini.' : 'Copia el prompt para Claude o Gemini y pega el guion de vuelta para iniciar el avance.'}</p>
          ${hasScript ? `<button class="btn btn-primary btn-lg gen-btn" data-goscript>${icon('edit')}Ver guion</button>` : ''}
          <button class="btn ${hasScript ? '' : 'btn-primary btn-lg'} gen-btn" data-prompt ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('copy')}Copiar prompt (Claude / Gemini)</button>
          <button class="btn gen-btn" data-paste ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('upload')}Pegar guion</button>
          <div class="gen-alt-row">
            ${hasScript ? '' : `<button class="btn btn-ghost btn-sm" data-blank ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('edit', 'ic-sm')}A mano</button>`}
            <button class="btn btn-ghost btn-sm" data-gen ${lane === 'someday' || lane === 'review' ? 'disabled' : ''}>${icon('sparkle', 'ic-sm')}${hasScript ? 'Otra opción por API' : 'Generar por API'}</button>
          </div>
        </div></section>
      </aside>
    </div>`;

  const form = host.querySelector('[data-form]');
  const auto = bindAutosave(form, fields, () => store.get('ideas', idea.id), (d) => store.update('ideas', idea.id, d));
  const savePitch = async (patch) => { const cur = store.get('ideas', idea.id); await store.update('ideas', idea.id, { pitch: { ...(cur.pitch || {}), ...patch } }); };
  host.querySelector('[data-mode]').addEventListener('change', async (e) => {
    const m = e.target.value; const cur = store.get('ideas', idea.id);
    const p = mainPlatformOf(cur, m);
    const patch = { pitch: { ...(cur.pitch || {}), lengthMode: m, durationSec: targetDuration(cur, p, m) }, platforms: [p, ...(cur.platforms || []).filter((x) => x !== p)] };
    if (m === 'largo' && cur.productionType && cur.productionType !== 'cabeza') patch.productionType = 'cabeza';
    await store.update('ideas', idea.id, patch);
    ctx.refresh();
  });
  host.querySelector('[data-plat]').addEventListener('change', async (e) => {
    const p = e.target.value; const cur = store.get('ideas', idea.id);
    await store.update('ideas', idea.id, { platforms: [p, ...(cur.platforms || []).filter((x) => x !== p)] });
  });
  host.querySelector('[data-dur]').addEventListener('change', (e) => savePitch({ durationSec: Number(e.target.value) || dur }));
  host.querySelector('[data-approve]')?.addEventListener('click', async () => {
    const cur = store.get('ideas', idea.id);
    if (!cur?.platforms?.length) {
      const selPlat = host.querySelector('[data-plat]')?.value || plat;
      if (selPlat) await store.update('ideas', idea.id, { platforms: [selPlat] }, { silent: true });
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
  host.querySelector('[data-blank]')?.addEventListener('click', async () => {
    await auto.flush();
    try { await newBlankVersion(store.get('ideas', idea.id)); toast('Guion en blanco creado', 'success'); ctx.setTab('guion'); } catch (err) { toast(err.message, 'error'); }
  });

  /** Llena con IA solo los campos vacíos (no toca lo que ya escribiste). */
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
  host.querySelector('[data-fill]').addEventListener('click', async (e) => {
    if (!aiGuard()) return;
    await auto.flush();
    await withBusy(e.currentTarget, async () => {
      try { await fillEmpty(); toast('Campos vacíos completados. Revísalos y ajusta lo que quieras.', 'success'); ctx.refresh(); } catch (err) { toast(err.message, 'error'); }
    }, 'Completando…');
  });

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

  const out = host.querySelector('[data-research-out]');
  host.querySelector('[data-research]').addEventListener('click', async (e) => {
    if (!aiGuard()) return;
    const topic = host.querySelector('[data-topic]').value.trim(); if (!topic) return;
    await withBusy(e.currentTarget, async () => {
      try {
        const r = await aiResearch(idea.brandId, topic, idea);
        out.innerHTML = `<div class="md">${esc(r.text).replace(/\n/g, '<br>')}</div>${r.sources.length ? `<div class="divider-label">Fuentes</div><ul class="xs">${r.sources.map((s) => `<li><a href="${esc(s.uri)}" target="_blank" rel="noopener">${esc(s.title || s.uri)}</a></li>`).join('')}</ul>` : '<p class="xs muted">Sin fuentes web: trata los datos como no verificados.</p>'}
          <button class="btn btn-sm" data-save-ref>${icon('plus', 'ic-sm')}Añadir a datos verificados</button>`;
        out.querySelector('[data-save-ref]').onclick = async () => {
          const cur = store.get('ideas', idea.id);
          const add = `\n\n--- Investigación IA (${new Date().toLocaleDateString('es')}) · verificar antes de usar ---\n${r.text}\n${r.sources.map((s) => `- ${s.title}: ${s.uri}`).join('\n')}`;
          await store.update('ideas', idea.id, { references: `${cur.references || ''}${add}`.trim() });
          form.querySelector('[name="references"]').value = store.get('ideas', idea.id).references;
          toast('Añadido a datos verificados', 'success');
        };
      } catch (err) { toast(err.message, 'error'); }
    }, 'Investigando…');
  });
  return () => auto.destroy();
}

