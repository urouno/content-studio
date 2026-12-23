// Ventanas de la etapa de ideas: la idea como post-it (texto + referencias) y la generación con IA.
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { icon, modal, toast, withBusy, confirmDialog } from '../core/ui.js';
import { on } from '../core/events.js';
import { esc } from '../core/utils.js';
import { aiAvailable } from '../services/ai.js';
import { aiIdeas, aiAnalyzeIdea, MAX_AI_IDEAS } from '../services/assistant.js';
import { findSimilarIdeas, setStatus } from '../services/workflow.js';
import { OBJECTIVES, LENGTH_MODES, PLATFORMS } from '../services/methodology.js';
import { LANES, laneOf, laneInfo, laneFields, moveToLane, ideaRefs, refImage, addRef, addImageRef, removeRef, refsForAi } from '../services/ideas.js';

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const isImgUrl = (u) => /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(u);

function aiOk() {
  const a = aiAvailable();
  if (!a.ok) { toast(a.reason, 'error', { action: { label: 'Ajustes', fn: () => go('/ajustes/ia') } }); return false; }
  return true;
}

/** Selector de columna (Algún día / En valoración / Aprobada). */
const laneSeg = (cur) => `<div class="seg" role="radiogroup" aria-label="Columna">${LANES.map((l) => `<button type="button" role="radio" class="seg-b ${l.id === cur ? 'on' : ''}" aria-checked="${l.id === cur}" data-lane="${l.id}" style="--lc:${l.color}"><i></i>${esc(l.id === 'approved' ? 'Aprobada' : l.name)}</button>`).join('')}</div>`;

/** Lista de referencias (enlace, nota, imagen) en una ficha de post-it. */
function refItem(r, i) {
  const img = r.kind === 'imagen' ? (r.preview || refImage(r)) : '';
  if (r.kind === 'imagen') return `<div class="ref ref-img" data-i="${i}">${img ? `<img src="${esc(img)}" alt="">` : `<span class="ref-ic">${icon('image', 'ic-sm')}</span>`}<button type="button" class="ref-x" data-del="${i}" aria-label="Quitar imagen">${icon('x', 'ic-sm')}</button></div>`;
  if (r.kind === 'nota') return `<div class="ref ref-note" data-i="${i}"><span class="ref-ic">${icon('text', 'ic-sm')}</span><span class="ref-t">${esc(r.notes)}</span><button type="button" class="ref-x" data-del="${i}" aria-label="Quitar nota">${icon('x', 'ic-sm')}</button></div>`;
  return `<div class="ref ref-link" data-i="${i}"><span class="ref-ic">${icon('link', 'ic-sm')}</span><a class="ref-t" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(host(r.url))}</a><button type="button" class="ref-x" data-del="${i}" aria-label="Quitar enlace">${icon('x', 'ic-sm')}</button></div>`;
}

// Idea a medias, una por marca: vuelve al abrir «Nueva idea» si se cerró la ventana o la app sin guardar.
// Las imágenes subidas solo vuelven mientras la app siga abierta; si faltan, el aviso lo dice.
const DRAFT = 'cs.ideaDraft.';
const drafts = {};
function readDraft(brandId) {
  if (drafts[brandId]) return drafts[brandId];
  try { return JSON.parse(localStorage.getItem(DRAFT + brandId)); } catch { return null; }
}
function keepDraft(brandId, d) {
  if (d) drafts[brandId] = d; else delete drafts[brandId];
  try {
    if (d) localStorage.setItem(DRAFT + brandId, JSON.stringify({ ...d, refs: d.refs.filter((r) => !r.file), noImg: d.refs.some((r) => r.file) }));
    else localStorage.removeItem(DRAFT + brandId);
  } catch { /* sin almacenamiento: queda en memoria */ }
}
// «Borrar datos locales» también las borra.
on('change', (p) => { if (p?.wipe) Object.keys(localStorage).filter((k) => k.startsWith(DRAFT)).forEach((k) => keepDraft(k.slice(DRAFT.length), null)); });

/**
 * Crear o editar una idea como post-it. Solo pide la idea; las referencias son opcionales.
 * lane: columna donde se crea (someday | review | approved).
 * lockLane: si true al crear desde una columna específica, no vuelve a preguntar la columna.
 */
export function openIdeaNote({ idea = null, lane = 'review', lockLane = false, onSaved } = {}) {
  const brandId = idea?.brandId || app.brandId;
  if (!brandId) { toast('Primero crea una marca.', 'error'); go('/marcas?new=1'); return; }
  const draft = idea ? null : readDraft(brandId);
  let curLane = idea ? (laneOf(idea) || 'review') : ((!lockLane && draft?.lane) || lane);
  const askLane = !!idea || !lockLane;
  const showAnalyze = !idea || idea.source !== 'ai';
  const refs = idea ? ideaRefs(idea.id).map((r) => ({ ...r })) : (draft?.refs || []).map((r) => (r.file ? { ...r, preview: URL.createObjectURL(r.file) } : { ...r }));
  const initPlats = Array.isArray(idea?.platforms) ? idea.platforms.filter(Boolean) : (draft?.plats || []);
  const removed = [];
  const body = document.createElement('div');
  body.className = 'note-form';
  body.innerHTML = `${draft ? '<div class="row-between small muted" data-back><span>Sigues donde te quedaste.' + (draft.noImg ? ' Sube otra vez la imagen: no se guardó.' : '') + '</span><button type="button" class="btn btn-sm btn-ghost" data-fresh>Empezar de cero</button></div>' : ''}
    <label class="sr-only" for="note-text">Idea</label>
    <textarea id="note-text" class="input note-text" rows="4" placeholder="Escribe la idea como te llegó: un dolor, un tema, algo que viste…" autofocus>${esc(idea?.title || draft?.text || '')}</textarea>
    ${showAnalyze ? `<div class="note-analyze-bar">
      <button type="button" class="btn btn-sm btn-ai" data-analyze>Analizar idea</button>
      <span class="xs muted">Opcional · revisa afinidad con la marca y propone mejoras</span>
    </div>
    <div class="analyze-box"></div>` : ''}
    <div class="note-plats">
      <span class="eyebrow">Red social <span class="muted" data-plat-req>${curLane === 'approved' ? '(obligatoria para aprobar)' : '(necesaria para aprobar)'}</span></span>
      <div class="chips" data-plats>${PLATFORMS.map((p) => `<label class="chip-opt"><input type="checkbox" value="${esc(p.id)}" ${initPlats.includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div>
    </div>
    ${askLane ? `<div class="note-row"><span class="eyebrow">Columna</span>${laneSeg(curLane)}</div>` : ''}
    <div class="note-refs"><div class="note-row"><span class="eyebrow">Referencias <span class="muted">(opcional)</span></span>
      <div class="row ref-add"><button type="button" class="btn btn-sm" data-add="link">${icon('link', 'ic-sm')}Enlace</button><button type="button" class="btn btn-sm" data-add="nota">${icon('text', 'ic-sm')}Nota</button><label class="btn btn-sm">${icon('image', 'ic-sm')}Imagen<input type="file" accept="image/*" data-file hidden></label></div></div>
      <div class="ref-input" hidden></div>
      <div class="ref-list"></div></div>
    <div class="dup-box"></div>`;
  const text = body.querySelector('.note-text');
  const list = body.querySelector('.ref-list');
  const input = body.querySelector('.ref-input');
  const analyzeBtn = body.querySelector('[data-analyze]');
  const analyzeBox = body.querySelector('.analyze-box');
  const platReq = body.querySelector('[data-plat-req]');
  const pickedPlatforms = () => [...body.querySelectorAll('[data-plats] input:checked')].map((c) => c.value);
  const drawRefs = () => { list.innerHTML = refs.map(refItem).join(''); list.hidden = !refs.length; };
  drawRefs();
  // Guarda la idea a medias con cada cambio (texto, red social, columna y referencias).
  const keep = () => {
    if (idea) return;
    const plats = pickedPlatforms();
    keepDraft(brandId, text.value.trim() || plats.length || refs.length ? { text: text.value, plats, lane: curLane, refs } : null);
  };

  if (analyzeBtn && analyzeBox) {
    analyzeBtn.addEventListener('click', async () => {
      const val = text.value.trim();
      if (!val) { toast('Escribe primero tu idea para analizarla', 'error'); text.focus(); return; }
      const avail = aiAvailable();
      if (!avail.ok) {
        analyzeBox.innerHTML = `<div class="notice warn">${icon('alert')}<div style="flex:1"><b>IA no configurada</b><p class="small" style="margin:2px 0 0">${esc(avail.reason)}</p></div><button type="button" class="btn btn-sm" data-go-ai>Ajustes</button></div>`;
        analyzeBox.querySelector('[data-go-ai]')?.addEventListener('click', () => { m.close(); go('/ajustes/ia'); });
        return;
      }
      const refLines = refs.map((r) => (r.kind === 'nota' ? `Nota: ${r.notes}` : r.kind === 'link' ? `Enlace: ${r.url}` : `Imagen: ${r.title || 'referencia'}`));
      await withBusy(analyzeBtn, async () => {
        try {
          const res = await aiAnalyzeIdea(brandId, { text: val, refs: refLines });
          analyzeBox.innerHTML = `<div class="analyze-card ${res.afin ? 'is-ok' : 'is-warn'}">
            <div class="analyze-top">
              <span class="analyze-badge ${res.afin ? 'ok' : 'warn'}">${icon(res.afin ? 'check' : 'alert', 'ic-sm')}${res.afin ? 'Sí es afín con la marca' : 'No es afín con la marca'}</span>
            </div>
            ${res.razon ? `<p class="analyze-reason">${esc(res.razon)}</p>` : ''}
            ${res.mejora ? `<div class="analyze-improve">
              <div class="analyze-improve-h"><span class="eyebrow">Propuesta de mejora</span><button type="button" class="btn btn-sm btn-primary" data-apply-improve>${icon('check', 'ic-sm')}Usar esta redacción</button></div>
              <p class="analyze-improve-t">${esc(res.mejora)}</p>
              ${res.enfoque ? `<small class="muted">${esc(res.enfoque)}</small>` : ''}
            </div>` : ''}
          </div>`;
          analyzeBox.querySelector('[data-apply-improve]')?.addEventListener('click', () => {
            text.value = res.mejora;
            text.dispatchEvent(new Event('input', { bubbles: true }));
            text.focus();
            toast('Redacción actualizada con la propuesta', 'success');
          });
        } catch (e) {
          toast(e.message, 'error');
        }
      }, 'Analizando…');
    });
  }

  body.querySelector('.seg')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lane]'); if (!b) return;
    curLane = b.dataset.lane;
    body.querySelectorAll('.seg-b').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    if (platReq) platReq.textContent = curLane === 'approved' ? '(obligatoria para aprobar)' : '(necesaria para aprobar)';
    keep();
  });
  body.querySelector('[data-plats]').addEventListener('change', keep);
  body.querySelector('.ref-add').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const kind = b.dataset.add;
    input.hidden = false;
    input.innerHTML = kind === 'link'
      ? `<input class="input" type="url" data-v placeholder="https://… (video, publicación, artículo o imagen)"><button type="button" class="btn btn-primary btn-sm" data-ok>Añadir</button>`
      : `<textarea class="input" rows="2" data-v placeholder="Una nota para recordar"></textarea><button type="button" class="btn btn-primary btn-sm" data-ok>Añadir</button>`;
    const v = input.querySelector('[data-v]'); v.focus();
    const ok = () => {
      const val = v.value.trim(); if (!val) { input.hidden = true; return; }
      if (kind === 'link') {
        const url = /^https?:\/\//i.test(val) ? val : `https://${val}`;
        refs.push(isImgUrl(url) ? { kind: 'imagen', url, isNew: true } : { kind: 'link', url, isNew: true });
      } else refs.push({ kind: 'nota', notes: val, isNew: true });
      input.hidden = true; input.innerHTML = ''; drawRefs(); keep();
    };
    input.querySelector('[data-ok]').onclick = ok;
    v.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (kind === 'link' || ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); ok(); } });
  });
  body.querySelector('[data-file]').addEventListener('change', (e) => {
    [...e.target.files].forEach((file) => refs.push({ kind: 'imagen', file, preview: URL.createObjectURL(file), isNew: true }));
    e.target.value = ''; drawRefs(); keep();
  });
  list.addEventListener('click', (e) => {
    const d = e.target.closest('[data-del]'); if (!d) return;
    const [r] = refs.splice(Number(d.dataset.del), 1);
    if (r && !r.isNew) removed.push(r);
    drawRefs(); keep();
  });
  // Ideas parecidas en la marca (solo aviso).
  const dup = body.querySelector('.dup-box');
  let t;
  text.addEventListener('input', () => {
    keep();
    clearTimeout(t);
    t = setTimeout(() => {
      const sim = text.value.trim().length < 15 ? [] : findSimilarIdeas(brandId, text.value, { excludeId: idea?.id });
      dup.innerHTML = sim.length ? `<div class="notice warn">${icon('alert')}<div><b>Se parece a otra idea</b><p>${sim.slice(0, 3).map((s) => esc(s.idea.title)).join('<br>')}</p></div></div>` : '';
    }, 400);
  });
  body.querySelector('[data-fresh]')?.addEventListener('click', () => {
    text.value = ''; refs.length = 0; drawRefs(); if (analyzeBox) analyzeBox.innerHTML = '';
    body.querySelectorAll('[data-plats] input').forEach((c) => { c.checked = false; });
    if (curLane !== lane) body.querySelector(`[data-lane="${lane}"]`)?.click();
    text.dispatchEvent(new Event('input', { bubbles: true })); body.querySelector('[data-back]').remove(); text.focus();
  });
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); m.el.querySelector('.modal-f .btn-primary')?.click(); } });

  const save = async () => {
    const title = text.value.trim();
    if (!title) { toast('Escribe la idea', 'error'); text.focus(); return null; }
    const plats = pickedPlatforms();
    if (curLane === 'approved' && !plats.length) {
      toast('Elige al menos una red social antes de aprobar la idea', 'error');
      return null;
    }
    let saved;
    if (idea) {
      const patch = {};
      if (title !== idea.title) patch.title = title;
      if (JSON.stringify(plats) !== JSON.stringify(initPlats)) patch.platforms = plats;
      if (Object.keys(patch).length) await store.update('ideas', idea.id, patch);
      saved = laneOf(store.get('ideas', idea.id)) !== curLane ? await moveToLane(idea.id, curLane) : store.get('ideas', idea.id);
    } else {
      const lf = laneFields(curLane);
      saved = await store.create('ideas', { brandId, title, status: 'idea', priority: lf.priority, platforms: plats, knowledgeLevel: 1, source: 'manual', statusHistory: [] });
      keepDraft(brandId, null);
      if (lf.status === 'aprobada') saved = await setStatus(saved.id, 'aprobada', 'Creada como aprobada');
    }
    for (const r of removed) await removeRef(r);
    for (const r of refs.filter((x) => x.isNew)) {
      if (r.file) await addImageRef(saved, r.file).catch((err) => toast(err.message, 'error'));
      else await addRef(saved, { kind: r.kind, url: r.url || '', notes: r.notes || '' });
    }
    refs.forEach((r) => r.preview && URL.revokeObjectURL(r.preview));
    return saved;
  };

  const actions = [];
  if (idea) {
    actions.push({ label: `${icon('trash', 'ic-sm')}Descartar`, kind: 'ghost danger-text', onClick: async () => {
      if (!(await confirmDialog({ title: 'Descartar idea', message: 'Se guarda en «Descartadas» y puedes recuperarla cuando quieras.', confirm: 'Descartar' }))) return false;
      await setStatus(idea.id, 'descartada'); toast('Idea descartada', 'success'); onSaved?.(); return true;
    } });
    if (laneOf(idea) === 'approved') actions.push({ label: `${icon('arrow', 'ic-sm')}Abrir en Contenidos`, onClick: async () => { const s = await save(); if (!s) return false; go(`/contenido/${idea.id}`); return true; } });
    else actions.push({ label: `Desarrollar con IA`, kind: 'ai', onClick: async () => { const s = await save(); if (!s) return false; setTimeout(() => openAiIdeas({ seed: s, onDone: onSaved }), 0); return true; } });
  } else actions.push({ label: 'Cancelar', onClick: () => { keepDraft(brandId, null); return true; } });
  actions.push({ label: idea ? 'Guardar' : 'Guardar idea', kind: 'primary', onClick: async () => {
    const s = await save(); if (!s) return false;
    toast(idea ? 'Idea guardada' : (curLane === 'approved' ? 'Idea aprobada · disponible en Contenidos' : 'Idea anotada'), 'success'); onSaved?.(s); return true;
  } });
  const modalTitle = idea ? 'Idea' : (lockLane ? `Nueva idea · ${laneInfo(curLane).name}` : 'Nueva idea');
  const m = modal({
    title: modalTitle, body, size: 'md', actions,
    onClose: () => refs.forEach((r) => { if (r.preview) { URL.revokeObjectURL(r.preview); r.preview = ''; } }),
  });
  m.el.querySelector('.modal').classList.add('modal-note');
  return m;
}

/**
 * Generar ideas con IA para la marca activa. Con `seed` (una idea propia) la IA la pule y saca más a partir de ella.
 * Solo devuelve el texto de cada idea: nada se desarrolla hasta que la idea se aprueba.
 */
export function openAiIdeas({ seed = null, onDone } = {}) {
  if (!aiOk()) return;
  const brandId = seed?.brandId || app.brandId;
  if (!brandId) { toast('Primero crea una marca.', 'error'); return; }
  const brand = store.get('brands', brandId);
  const body = document.createElement('div');
  body.innerHTML = `${seed ? `<div class="seed-note"><span class="eyebrow">Tu idea (dolor, tema o contenido principal)</span><p>${esc(seed.title)}</p>${ideaRefs(seed.id).length ? `<span class="xs muted">${ideaRefs(seed.id).length} referencias incluidas</span>` : ''}</div>` : `<p class="small muted" style="margin:0 0 14px">Ideas para <b>${esc(brand?.name || '')}</b>, según el método y los lineamientos de la marca. Solo la idea: lo demás se desarrolla al aprobarla.</p>`}
    <form class="form-grid cols-3 ai-form">
      <div class="field"><label>Formato</label><select class="input" name="lengthMode"><option value="">El que mejor le quede</option>${LENGTH_MODES.map((f) => `<option value="${f.id}" ${seed?.pitch?.lengthMode === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Cantidad</label><input class="input" type="number" name="count" min="1" max="${MAX_AI_IDEAS}" value="${seed ? 3 : 6}"><small class="hint">Máximo ${MAX_AI_IDEAS} ideas</small></div>
      <div class="field"><label>Objetivo</label><select class="input" name="objective"><option value="">Cualquiera</option>${OBJECTIVES.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></div>
      ${seed ? '' : '<div class="field span-3"><label>Tema o punto de partida <span class="muted">(opcional)</span></label><textarea class="input" name="topic" rows="2" placeholder="Ej.: dudas al cambiar el aceite de la transmisión"></textarea></div>'}
    </form>
    <div class="ai-out"></div>`;
  const form = body.querySelector('form'); const out = body.querySelector('.ai-out');
  const countInput = form.querySelector('input[name="count"]');
  countInput.addEventListener('input', () => {
    const n = Number(countInput.value);
    if (Number.isFinite(n) && n > MAX_AI_IDEAS) countInput.value = String(MAX_AI_IDEAS);
  });
  countInput.addEventListener('change', () => {
    const n = Math.round(Number(countInput.value) || 1);
    countInput.value = String(Math.max(1, Math.min(MAX_AI_IDEAS, n)));
  });
  let results = [];
  const m = modal({
    title: seed ? 'Desarrollar idea con IA' : 'Generar ideas con IA', body, size: 'lg',
    actions: [
      { label: 'Cerrar' },
      { label: `Generar`, kind: 'ai', onClick: async (w) => {
        const fd = Object.fromEntries(new FormData(form));
        const count = Math.max(1, Math.min(MAX_AI_IDEAS, Math.round(Number(fd.count) || 3)));
        countInput.value = String(count);
        await withBusy(w.querySelector('.btn-ai'), async () => {
          try {
            const seedText = seed ? [seed.title, ...refsForAi(seed.id)].join('\n') : '';
            results = await aiIdeas(brandId, { count, lengthMode: fd.lengthMode, objective: fd.objective, topic: fd.topic || '', seed: seedText });
            if (!results.length) { out.innerHTML = '<p class="muted small">La IA no devolvió ideas. Intenta de nuevo.</p>'; return; }
            drawResults();
          } catch (e) { toast(e.message, 'error'); }
        }, 'Pensando…');
        return false;
      } },
    ],
  });
  const fmtName = (f) => (f === 'largo' ? 'Largo' : f === 'corto' ? 'Corto' : '');
  function drawResults() {
    out.innerHTML = `<div class="divider-label">Propuestas · elige las que quieras guardar</div>
      <div class="ai-results">${results.map((r, i) => {
        const sim = findSimilarIdeas(brandId, r.text, { excludeId: seed?.id });
        return `<div class="ai-res ${r.used ? 'used' : ''}"><label class="check"><input type="checkbox" data-i="${i}" ${sim.length || r.used ? '' : 'checked'} ${r.used ? 'disabled' : ''}><span>${esc(r.text)}</span></label>
          <div class="ai-res-f">${fmtName(r.lengthMode) ? `<span class="tag">${fmtName(r.lengthMode)}</span>` : ''}${sim.length ? `<span class="xs warn-text">${icon('alert', 'ic-sm')}Parecida a «${esc(sim[0].idea.title.slice(0, 60))}»</span>` : ''}
          ${seed && !r.used ? `<button type="button" class="btn btn-sm btn-ghost" data-use="${i}">Pulir mi idea con esta</button>` : ''}${r.used ? '<span class="xs ok-text">Usada en tu idea</span>' : ''}</div></div>`;
      }).join('')}</div>
      <div class="ai-save">
        <label class="small">Red social <select class="input input-sm" data-ai-plat><option value="">Sin asignar</option>${PLATFORMS.map((p) => `<option value="${p.id}" ${(seed?.platforms || [])[0] === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label class="small">Guardar en <select class="input input-sm" data-dest>${LANES.map((l) => `<option value="${l.id}" ${l.id === (seed ? laneOf(seed) : 'review') ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <button type="button" class="btn btn-primary" data-add>${icon('plus')}Guardar seleccionadas</button></div>`;
    out.querySelector('[data-add]').onclick = async () => {
      const picked = [...out.querySelectorAll('[data-i]:checked')].map((c) => results[Number(c.dataset.i)]);
      if (!picked.length) { toast('Elige al menos una idea', 'error'); return; }
      const dest = out.querySelector('[data-dest]').value;
      const plat = out.querySelector('[data-ai-plat]').value;
      if (dest === 'approved' && !plat) { toast('Elige una red social antes de guardar en «Aprobadas»', 'error'); return; }
      const lf = laneFields(dest);
      for (const r of picked) {
        let n = await store.create('ideas', { brandId, title: r.text, status: 'idea', priority: lf.priority, platforms: plat ? [plat] : [], knowledgeLevel: 1, source: 'ai', statusHistory: [], notes: seed ? `Sale de la idea: ${seed.title}` : '', ...(r.lengthMode ? { pitch: { lengthMode: r.lengthMode } } : {}) });
        if (lf.status === 'aprobada') n = await setStatus(n.id, 'aprobada', 'Creada como aprobada');
      }
      toast(`${picked.length} ${picked.length === 1 ? 'idea guardada' : 'ideas guardadas'}`, 'success'); m.close(); onDone?.();
    };
    out.querySelectorAll('[data-use]').forEach((b) => b.addEventListener('click', async () => {
      const r = results[Number(b.dataset.use)];
      const cur = store.get('ideas', seed.id);
      await store.update('ideas', seed.id, { title: r.text, ...(r.lengthMode ? { pitch: { ...(cur.pitch || {}), lengthMode: r.lengthMode } } : {}), notes: `${cur.notes ? `${cur.notes}\n` : ''}Idea original: ${cur.title}`.trim() });
      results.forEach((x) => { x.used = false; }); r.used = true; seed.title = r.text;
      toast('Tu idea quedó pulida', 'success'); drawResults();
    }));
  }
}
