// Ventana de Inspiración: busca videos y tendencias en TikTok e Instagram Reels relacionados con la marca.
// Funciona de dos formas complementarias:
//  1) Búsqueda directa inmediata en TikTok e Instagram Reels (sin necesitar IA).
//  2) Búsqueda asistida por IA (con Google Search) para descubrir formatos, ganchos y adaptaciones a la marca.
import { store } from '../core/store.js';
import { app, go } from '../core/app.js';
import { icon, modal, toast, withBusy } from '../core/ui.js';
import { esc } from '../core/utils.js';
import { aiAvailable } from '../services/ai.js';
import { aiInspiration } from '../services/assistant.js';
import { LANES } from '../services/ideas.js';
import {
  INSPIRATION_PLATFORMS,
  brandTopics,
  buildSearchLinks,
  detectVideoPlatform,
  saveInspirationAsIdea,
} from '../services/inspiration.js';

const platLabel = (p) => (p === 'instagram' ? 'Instagram Reels' : p === 'tiktok' ? 'TikTok' : 'TikTok / Reels');

export function openInspirationModal({ onSaved } = {}) {
  const brandId = app.brandId;
  if (!brandId) { toast('Primero crea una marca.', 'error'); go('/marcas?new=1'); return; }
  const brand = store.get('brands', brandId);
  const topics = brandTopics(brandId);
  const ai = aiAvailable();

  let platform = 'both';
  let query = topics[0] || brand?.sector || brand?.name || '';
  let destLane = 'review';
  let aiRes = null;
  const savedIdx = new Set();

  const body = document.createElement('div');
  body.className = 'insp-wrap';
  body.innerHTML = `
    <p class="small muted" style="margin:0 0 12px">Explora videos en <b>TikTok</b> e <b>Instagram Reels</b> relacionados con <b>${esc(brand?.name || 'tu marca')}</b> y guarda los mejores directamente como ideas.</p>
    <div class="insp-controls">
      <div class="seg" role="radiogroup" aria-label="Plataforma" data-plats>
        ${INSPIRATION_PLATFORMS.map((p) => `<button type="button" role="radio" class="seg-b ${p.id === platform ? 'on' : ''}" aria-checked="${p.id === platform}" data-plat="${p.id}">${esc(p.short)}</button>`).join('')}
      </div>
      <div class="insp-search-row">
        <label class="searchbox" style="flex:1">${icon('search', 'ic-sm')}<input class="input" type="search" data-q value="${esc(query)}" placeholder="Ej.: mantenimiento de transmisión, errores comunes, antes y después…" autofocus></label>
        <button type="button" class="btn btn-ai" data-ai-search>Buscar con IA</button>
      </div>
      ${topics.length ? `<div class="insp-topics"><span class="xs muted">Temas de la marca:</span>${topics.map((t) => `<button type="button" class="insp-chip" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
    </div>

    <div class="insp-direct" data-direct></div>
    <div class="insp-results" data-results></div>

    <section class="insp-quick">
      <div class="insp-quick-h">
        <span class="eyebrow">${icon('link', 'ic-sm')}¿Encontraste un video en TikTok o Reels?</span>
        <label class="xs muted insp-dest-lbl">Guardar en
          <select class="input input-sm" data-dest>${LANES.map((l) => `<option value="${l.id}" ${l.id === destLane ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
        </label>
      </div>
      <div class="insp-quick-row">
        <input class="input input-sm" type="url" data-quick-url placeholder="Pega el enlace de TikTok o Instagram Reel (opcional)">
        <input class="input input-sm" type="text" data-quick-title placeholder="Idea adaptada a tu marca…">
        <button type="button" class="btn btn-primary btn-sm" data-quick-save>${icon('plus', 'ic-sm')}Guardar idea</button>
      </div>
    </section>`;

  const qInput = body.querySelector('[data-q]');
  const directBox = body.querySelector('[data-direct]');
  const resultsBox = body.querySelector('[data-results]');
  const destSel = body.querySelector('[data-dest]');
  const aiBtn = body.querySelector('[data-ai-search]');
  const quickUrl = body.querySelector('[data-quick-url]');
  const quickTitle = body.querySelector('[data-quick-title]');

  const drawDirect = () => {
    const q = qInput.value.trim();
    const links = buildSearchLinks(q, platform);
    if (!links.length) {
      directBox.innerHTML = '<p class="xs muted" style="margin:0">Escribe un tema o elige uno de la marca para abrir la búsqueda en TikTok e Instagram Reels.</p>';
      return;
    }
    directBox.innerHTML = `<div class="insp-direct-h"><span class="xs muted">Abrir búsqueda directa en:</span></div>
      <div class="insp-link-row">${links.map((l) => `<a class="btn btn-sm insp-ext insp-ext-${l.platform}" href="${esc(l.url)}" target="_blank" rel="noopener">${icon('external', 'ic-sm')}${esc(l.label)}</a>`).join('')}</div>`;
  };

  const drawResults = () => {
    if (!aiRes) {
      resultsBox.innerHTML = ai.ok
        ? ''
        : !navigator.onLine ? `<div class="notice info" style="margin-top:4px">${icon('info', 'ic-sm')}<div>Sin conexión: las búsquedas y la IA necesitan Internet. Sí puedes guardar una idea abajo.</div></div>`
        : `<div class="notice info" style="margin-top:4px">${icon('info', 'ic-sm')}<div>Puedes abrir búsquedas directas en TikTok e Instagram Reels arriba. Para que la IA busque formatos y proponga adaptaciones automáticamente, <a href="#/ajustes/ia" data-go-ai>configura la IA en Ajustes</a>.</div></div>`;
      return;
    }
    const { videos = [], searchQueries = [], sources = [] } = aiRes;
    const queriesHtml = searchQueries.length
      ? `<div class="insp-sec">
          <div class="divider-label">Búsquedas sugeridas para tu marca</div>
          <div class="insp-q-list">${searchQueries.map((sq) => {
            const openUrl = buildSearchLinks(sq.query, sq.platform === 'both' ? platform : sq.platform)[0]?.url || '#';
            return `<div class="insp-q-item">
              <button type="button" class="insp-q-use" data-use-q="${esc(sq.query)}" title="Usar esta búsqueda">${icon('search', 'ic-sm')}<span>${esc(sq.query)}</span>${sq.hashtag ? `<em class="mono-meta">#${esc(sq.hashtag)}</em>` : ''}</button>
              <a class="icon-btn sm" href="${esc(openUrl)}" target="_blank" rel="noopener" title="Abrir en ${esc(platLabel(sq.platform))}" aria-label="Abrir en ${esc(platLabel(sq.platform))}">${icon('external', 'ic-sm')}</a>
            </div>`;
          }).join('')}</div>
        </div>`
      : '';

    const videosHtml = videos.length
      ? `<div class="insp-sec">
          <div class="divider-label">Videos e ideas de inspiración (${videos.length})</div>
          <div class="insp-cards">${videos.map((v, i) => {
            const isSaved = savedIdx.has(i);
            return `<article class="insp-card">
              <div class="insp-card-top">
                <span class="insp-plat insp-plat-${v.platform}">${esc(platLabel(v.platform))}</span>
                ${v.creator ? `<span class="xs muted mono-meta">${esc(v.creator)}</span>` : ''}
                <a class="btn btn-sm btn-ghost insp-open" href="${esc(v.url)}" target="_blank" rel="noopener">${icon('external', 'ic-sm')}${v.isDirectUrl ? 'Ver video' : 'Buscar similar'}</a>
              </div>
              <p class="insp-card-t">${esc(v.title)}</p>
              ${v.unverifiedUrl ? `<p class="xs muted" style="margin:0"><a href="${esc(v.unverifiedUrl)}" target="_blank" rel="noopener">Enlace que sugirió la IA</a> · sin verificar, puede no existir</p>` : ''}
              ${v.whyItWorks ? `<p class="insp-card-why"><b>Por qué funciona:</b> ${esc(v.whyItWorks)}</p>` : ''}
              ${v.adaptationIdea ? `<div class="insp-adapt"><span class="xs"><b>Idea para ${esc(brand?.name || 'tu marca')}:</b> ${esc(v.adaptationIdea)}</span></div>` : ''}
              <div class="insp-card-f">
                <button type="button" class="btn btn-sm ${isSaved ? 'btn-ghost' : 'btn-primary'}" data-save-v="${i}" ${isSaved ? 'disabled' : ''}>
                  ${icon(isSaved ? 'check' : 'plus', 'ic-sm')}${isSaved ? 'Guardada en Ideas' : 'Guardar como idea'}
                </button>
              </div>
            </article>`;
          }).join('')}</div>
        </div>`
      : '<p class="small muted" style="margin:8px 0 0">No se encontraron resultados específicos. Prueba con otra búsqueda o usa los enlaces directos arriba.</p>';

    const videoSources = sources.filter((s) => s.platform === 'tiktok' || s.platform === 'instagram');
    const sourcesHtml = videoSources.length
      ? `<div class="insp-sec"><div class="divider-label">Enlaces encontrados en búsqueda web</div>
          <div class="insp-link-row">${videoSources.slice(0, 8).map((s) => `<a class="tag" href="${esc(s.uri)}" target="_blank" rel="noopener">${icon('external', 'ic-sm')}${esc(s.title || s.uri)}</a>`).join('')}</div></div>`
      : '';

    resultsBox.innerHTML = `${videosHtml}${queriesHtml}${sourcesHtml}`;
  };

  const runAiSearch = async () => {
    const a = aiAvailable();
    if (!a.ok) { toast(a.reason, 'error', { action: { label: 'Ajustes', fn: () => { m.close(); go('/ajustes/ia'); } } }); return; }
    const q = qInput.value.trim();
    savedIdx.clear();
    await withBusy(aiBtn, async () => {
      try {
        aiRes = await aiInspiration(brandId, { query: q, platform });
        drawResults();
      } catch (e) {
        toast(e.message, 'error');
      }
    }, 'Buscando…');
  };

  body.querySelector('[data-plats]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-plat]'); if (!b) return;
    platform = b.dataset.plat;
    body.querySelectorAll('[data-plat]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    drawDirect();
  });

  qInput.addEventListener('input', () => { query = qInput.value; drawDirect(); });
  qInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runAiSearch(); } });
  aiBtn.addEventListener('click', runAiSearch);
  destSel.addEventListener('change', () => { destLane = destSel.value; });

  body.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-topic]');
    if (chip) {
      qInput.value = chip.dataset.topic;
      query = chip.dataset.topic;
      drawDirect();
      qInput.focus();
      return;
    }
    const useQ = e.target.closest('[data-use-q]');
    if (useQ) {
      qInput.value = useQ.dataset.useQ;
      query = useQ.dataset.useQ;
      drawDirect();
      qInput.focus();
      return;
    }
    const goAi = e.target.closest('[data-go-ai]');
    if (goAi) { e.preventDefault(); m.close(); go('/ajustes/ia'); return; }

    const sv = e.target.closest('[data-save-v]');
    if (sv && aiRes) {
      const idx = Number(sv.dataset.saveV);
      const v = aiRes.videos[idx];
      if (!v || savedIdx.has(idx)) return;
      const title = v.adaptationIdea || v.title;
      const notes = [v.adaptationIdea && `Referencia: ${v.title}`, v.creator && `Cuenta: ${v.creator}`, v.whyItWorks && `Por qué funciona: ${v.whyItWorks}`].filter(Boolean).join('\n');
      await saveInspirationAsIdea(brandId, { title, notes, url: v.url, platform: v.platform, lane: destLane });
      savedIdx.add(idx);
      toast('Idea guardada desde Inspiración', 'success');
      drawResults();
      onSaved?.();
      return;
    }
  });

  body.querySelector('[data-quick-save]').addEventListener('click', async () => {
    const title = quickTitle.value.trim();
    const url = quickUrl.value.trim();
    if (!title) { toast('Escribe la idea para guardarla', 'error'); quickTitle.focus(); return; }
    const plat = detectVideoPlatform(url) || (platform === 'both' ? '' : platform);
    try {
      await saveInspirationAsIdea(brandId, { title, url, platform: plat, lane: destLane });
      quickUrl.value = '';
      quickTitle.value = '';
      toast('Idea guardada con su referencia', 'success');
      onSaved?.();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  drawDirect();
  drawResults();

  const m = modal({
    title: 'Inspiración · TikTok e Instagram Reels',
    body,
    size: 'lg',
    actions: [{ label: 'Cerrar' }],
  });
  return m;
}
