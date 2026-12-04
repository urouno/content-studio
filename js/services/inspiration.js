// Inspiración: búsqueda de videos en TikTok e Instagram Reels relacionados con la marca.
// Combina enlaces directos a búsquedas en TikTok / Instagram Reels (siempre disponibles, sin API)
// con búsqueda asistida por IA (con Google Search grounding cuando hay IA configurada).
import { store } from '../core/store.js';
import { setStatus } from './workflow.js';
import { laneFields, addRef } from './ideas.js';

export const INSPIRATION_PLATFORMS = [
  { id: 'both', name: 'TikTok e IG Reels', short: 'Ambas' },
  { id: 'tiktok', name: 'TikTok', short: 'TikTok' },
  { id: 'instagram', name: 'Instagram Reels', short: 'IG Reels' },
];

/** Convierte un texto libre en etiqueta válida para hashtags de TikTok / Instagram (sin espacios ni acentos). */
export function toHashtag(text) {
  return String(text || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 32);
}

/** Extrae temas sugeridos de la marca (pilares, sector, productos, dolores) para buscar rápido. */
export function brandTopics(brandId) {
  const brand = store.get('brands', brandId);
  if (!brand) return [];
  const pillars = store.all('pillars', { brandId });
  const raw = [];
  for (const p of pillars) {
    if (p.name) raw.push(p.name.trim());
  }
  const splitList = (s) => String(s || '').split(/[\n,;•·|]+/).map((x) => x.trim()).filter((x) => x.length >= 3 && x.length <= 48);
  if (brand.sector) raw.push(...splitList(brand.sector).slice(0, 2));
  if (brand.products) raw.push(...splitList(brand.products).slice(0, 3));
  if (brand.painPoints) raw.push(...splitList(brand.painPoints).slice(0, 3));
  if (!raw.length && brand.name) raw.push(brand.name.trim());

  const seen = new Set();
  const out = [];
  for (const t of raw) {
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= 8) break;
  }
  return out;
}

/**
 * Construye enlaces directos de búsqueda en TikTok y/o Instagram Reels.
 * Siempre funciona en el navegador, con o sin IA configurada.
 */
export function buildSearchLinks(query, platform = 'both') {
  const q = String(query || '').trim();
  if (!q) return [];
  const enc = encodeURIComponent(q);
  const tag = toHashtag(q);
  const links = [];
  if (platform === 'both' || platform === 'tiktok') {
    links.push({
      platform: 'tiktok',
      kind: 'search',
      label: 'Buscar videos en TikTok',
      url: `https://www.tiktok.com/search/video?q=${enc}`,
    });
    if (tag) {
      links.push({
        platform: 'tiktok',
        kind: 'tag',
        label: `#${tag} en TikTok`,
        url: `https://www.tiktok.com/tag/${encodeURIComponent(tag)}`,
      });
    }
  }
  if (platform === 'both' || platform === 'instagram') {
    links.push({
      platform: 'instagram',
      kind: 'search',
      label: 'Buscar Instagram Reels',
      url: `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com/reel ${q}`)}`,
    });
    if (tag) {
      links.push({
        platform: 'instagram',
        kind: 'tag',
        label: `#${tag} en Instagram`,
        url: `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`,
      });
    }
  }
  return links;
}

/** Detecta si una URL pertenece a TikTok o Instagram. */
export function detectVideoPlatform(url) {
  const u = String(url || '').toLowerCase();
  if (u.includes('tiktok.com')) return 'tiktok';
  if (u.includes('instagram.com')) return 'instagram';
  return '';
}

function safeUrl(u) {
  const s = String(u || '').trim();
  if (!/^https?:\/\//i.test(s)) return '';
  try { return new URL(s).href; } catch { return ''; }
}

/**
 * Normaliza la respuesta de IA + fuentes de búsqueda web en tarjetas listas para mostrar.
 * Si un video no trae URL verificada, genera un enlace directo de búsqueda en su plataforma.
 */
export function normalizeInspirationResults(raw, { query = '', platform = 'both', sources = [] } = {}) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(data.videos) ? data.videos : Array.isArray(data.results) ? data.results : [];
  const defaultPlat = platform === 'instagram' ? 'instagram' : 'tiktok';

  // Solo cuenta como enlace real el que vino de la búsqueda web; la IA a veces inventa enlaces de videos.
  const verified = new Set((sources || []).map((s) => safeUrl(s?.uri || s?.url)).filter(Boolean));
  const videos = list.map((v) => {
    const title = String(v?.title || v?.topic || v?.hook || '').trim();
    if (!title) return null;
    const rawPlat = String(v?.platform || '').toLowerCase();
    const plat = rawPlat.includes('insta') || rawPlat.includes('reel') ? 'instagram'
      : rawPlat.includes('tiktok') || rawPlat === 'tt' ? 'tiktok'
      : detectVideoPlatform(v?.url) || defaultPlat;
    const aiUrl = safeUrl(v?.url);
    const directUrl = verified.has(aiUrl) ? aiUrl : '';
    const searchQ = String(v?.searchQuery || title || query).trim();
    const fallbackUrl = plat === 'instagram'
      ? `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com/reel ${searchQ}`)}`
      : `https://www.tiktok.com/search/video?q=${encodeURIComponent(searchQ)}`;
    return {
      title,
      platform: plat,
      creator: String(v?.creator || v?.account || '').trim(),
      url: directUrl || fallbackUrl,
      isDirectUrl: !!directUrl,
      // Enlace que propuso la IA sin poder comprobarlo (se muestra aparte, con aviso).
      unverifiedUrl: !directUrl && aiUrl ? aiUrl : '',
      whyItWorks: String(v?.whyItWorks || v?.why || v?.angle || '').trim(),
      adaptationIdea: String(v?.adaptationIdea || v?.idea || '').trim(),
    };
  }).filter(Boolean);

  const rawQueries = Array.isArray(data.searchQueries) ? data.searchQueries : [];
  const searchQueries = rawQueries.map((s) => {
    const q = String(typeof s === 'string' ? s : s?.query || '').trim();
    if (!q) return null;
    const rawPlat = String(typeof s === 'object' ? s?.platform || '' : '').toLowerCase();
    const plat = rawPlat.includes('insta') ? 'instagram' : rawPlat.includes('tiktok') ? 'tiktok' : platform;
    const hashtag = String(typeof s === 'object' ? s?.hashtag || '' : '').replace(/^#/, '').trim();
    return { query: q, platform: plat, hashtag };
  }).filter(Boolean).slice(0, 8);

  const cleanSources = (sources || [])
    .map((s) => ({ title: String(s?.title || '').trim(), uri: safeUrl(s?.uri || s?.url) }))
    .filter((s) => s.uri)
    .map((s) => ({ ...s, platform: detectVideoPlatform(s.uri) }));

  return { videos, searchQueries, sources: cleanSources };
}

/** Guarda un resultado o video encontrado en Inspiración como idea en el tablero, adjuntando el enlace. */
export async function saveInspirationAsIdea(brandId, { title, notes = '', url = '', platform = '', lane = 'review' } = {}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new Error('Escribe el título o concepto de la idea.');
  const lf = laneFields(lane);
  const plats = platform === 'tiktok' || platform === 'instagram' ? [platform] : [];
  if (lf.status === 'aprobada' && !plats.length) throw new Error('Elige una red social (TikTok o Instagram Reels) antes de guardar en «Aprobadas».');
  let saved = await store.create('ideas', {
    brandId,
    title: cleanTitle,
    status: 'idea',
    priority: lf.priority,
    platforms: plats,
    knowledgeLevel: 1,
    source: 'inspiracion',
    notes: String(notes || '').trim(),
    statusHistory: [],
  });
  if (lf.status === 'aprobada') saved = await setStatus(saved.id, 'aprobada', 'Creada como aprobada desde Inspiración');
  const cleanUrl = safeUrl(url);
  if (cleanUrl) {
    await addRef(saved, { kind: 'link', url: cleanUrl, title: platform === 'instagram' ? 'Instagram Reel de referencia' : platform === 'tiktok' ? 'Video de TikTok de referencia' : 'Video de inspiración', notes: '' });
  }
  return saved;
}
