// Tareas de IA. Cada tarea reúne SOLO el contexto de la marca indicada (aislamiento multimarca).
import { store } from '../core/store.js';
import { generate } from './ai.js';
import * as P from './prompts.js';
import { brandConfig, approvedVersion, structureName } from './workflow.js';
import { learningsFor, topContents } from './analytics.js';
import { normalizeScript } from './scriptkit.js';
import { docsContext, docsFor, templateFor, templateMarkdown, cleanDoc } from './branddocs.js';
import { lengthModeFor } from './methodology.js';

// `task` decide qué documentos de referencia se incluyen (ver DOC_TASKS en branddocs.js).
export function brandCtx(brandId, task) {
  const brand = store.get('brands', brandId);
  if (!brand) throw new Error('Marca no encontrada.');
  const examples = store.all('scripts', { brandId }).filter((s) => s.approvedVersionId).slice(-3)
    .map((s) => store.get('scriptVersions', s.approvedVersionId)?.data).filter(Boolean)
    .map((d) => ({ hook: d.hook?.narrado, structure: structureName(d.structureId) }));
  return {
    brand, config: brandConfig(brandId),
    platforms: store.all('platforms', { brandId }), pillars: store.all('pillars', { brandId }),
    hooks: store.all('hooks', { brandId }), ctas: store.all('ctas', { brandId }),
    examples, learnings: learningsFor(brandId),
    ...docsCtx(brandId, task),
    references: store.all('references', { brandId }).filter((r) => !r.ideaId),
  };
}
function docsCtx(brandId, task, opts) {
  const d = docsContext(brandId, task, opts);
  return { docs: d.text, filled: new Set(d.used.map((u) => u.type)), docsUsed: d.used };
}

/** Escenas de la biblioteca de la marca en la carpeta conectada (nunca bloquea la generación). */
async function libraryFor(brandId) {
  try { const { sceneLibrary } = await import('./production.js'); return await sceneLibrary(brandId); } catch { return []; }
}

function recentHooks(brandId, excludeIdeaId) {
  return store.all('scriptVersions', { brandId }).filter((v) => v.ideaId !== excludeIdeaId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((v) => v.data?.hook?.narrado).filter(Boolean).slice(0, 25);
}

// Etapa de ideas: solo el texto de cada idea (post-it). `seed` = idea propia que se pule o de la que salen más.
// lengthMode: 'corto' | 'largo' | '' (la IA elige el formato de cada idea).
export const MAX_AI_IDEAS = 10;
export async function aiIdeas(brandId, { count = 6, lengthMode = '', objective = '', topic = '', seed = '' } = {}) {
  const safeCount = Math.max(1, Math.min(MAX_AI_IDEAS, Math.round(Number(count) || 6)));
  const ctx = brandCtx(brandId, 'ideas');
  const existing = store.all('ideas', { brandId }).filter((i) => i.status !== 'descartada').map((i) => i.title).filter((t) => t && t !== seed);
  const winners = topContents(brandId, 5);
  const r = await generate({
    task: 'ideas',
    system: P.systemPrompt(ctx, 'estratega de contenido', { task: 'ideas', lengthMode: lengthMode || 'corto', compact: true }),
    prompt: P.ideasPrompt({ count: safeCount, lengthMode, objective, topic, seed, existing, winners }),
    maxTokens: 3000, temperature: 0.9,
  });
  const list = r.json?.ideas || (Array.isArray(r.json) ? r.json : []);
  const modeOf = (i) => (['corto', 'largo'].includes(i?.lengthMode) ? i.lengthMode : lengthMode || '');
  return list.map((i) => ({ text: String(typeof i === 'string' ? i : i.idea || i.text || i.title || '').trim(), lengthMode: modeOf(i) })).filter((i) => i.text).slice(0, safeCount);
}

/** Normaliza el resultado del análisis de afinidad de una idea manual. */
export function normalizeIdeaAnalysis(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const afin = typeof d.afin === 'boolean' ? d.afin : /^s[ií]|true|af[ií]n/i.test(String(d.afin ?? ''));
  return {
    afin,
    razon: String(d.razon || d.reason || d.verdict || '').trim(),
    mejora: String(d.mejora || d.improved || d.suggestion || '').trim(),
    enfoque: String(d.enfoque || d.why || '').trim(),
  };
}

/** Analiza una idea escrita manualmente: indica si es afín con la marca y siempre propone una mejora. */
export async function aiAnalyzeIdea(brandId, { text, refs = [] } = {}) {
  const clean = String(text || '').trim();
  if (!clean) throw new Error('Escribe primero tu idea para analizarla.');
  const ctx = brandCtx(brandId, 'ideas');
  const r = await generate({
    task: 'ideas',
    system: P.systemPrompt(ctx, 'estratega de contenido', { task: 'ideas', lengthMode: 'corto', compact: true }),
    prompt: P.analyzeIdeaPrompt({ text: clean, refs }),
    maxTokens: 1500, temperature: 0.45,
  });
  return normalizeIdeaAnalysis(r.json);
}

// Etapa de desarrollo (idea aprobada): devuelve los campos de la ficha listos para guardar.
export async function aiDevelopIdea(idea, refs = []) {
  const ctx = brandCtx(idea.brandId, 'ideas');
  const lengthMode = lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: (idea.platforms || [])[0], structureId: idea.format });
  const existing = store.all('ideas', { brandId: idea.brandId }).filter((i) => i.id !== idea.id && i.status !== 'descartada').map((i) => i.title);
  const r = await generate({
    task: 'ideas',
    system: P.systemPrompt(ctx, 'estratega de contenido', { task: 'ideas', lengthMode }),
    prompt: P.developIdeaPrompt({ idea, refs, lengthMode, existing, winners: topContents(idea.brandId, 5) }),
    maxTokens: 5000,
  });
  const d = r.json?.ideas?.[0] || r.json || {};
  const mode = d.lengthMode === 'largo' || d.lengthMode === 'corto' ? d.lengthMode : lengthMode;
  return {
    title: d.title || idea.title, topic: d.topic || '', audience: d.audience || '', problem: d.problem || '', keyword: d.keyword || '',
    objective: d.objective || '', funnel: d.funnel || '', contentType: d.contentType || '', format: d.format || '', productionType: d.productionType || '',
    difficulty: d.difficulty || '', experimental: !!d.experimental, pitch: ideaPitch({ ...d, lengthMode: mode }),
    pillarId: ctx.pillars.find((p) => p.name.toLowerCase() === String(d.pillar || '').toLowerCase())?.id || idea.pillarId || '',
    cta: d.cta || '',
  };
}

export async function aiResearch(brandId, topic, idea) {
  const r = await generate({ task: 'investigacion', system: P.systemPrompt(brandCtx(brandId, 'investigacion'), 'investigador de contenido', { compact: true }), prompt: P.researchPrompt({ topic, idea }), json: false, grounding: true, temperature: 0.4 });
  return { text: r.text, sources: r.sources };
}

export async function aiInspiration(brandId, { query = '', platform = 'both' } = {}) {
  const ctx = brandCtx(brandId, 'ideas');
  const { normalizeInspirationResults } = await import('./inspiration.js');
  const r = await generate({
    task: 'investigacion',
    system: P.systemPrompt(ctx, 'investigador de tendencias en video corto', { task: 'ideas', lengthMode: 'corto', compact: true }),
    prompt: P.inspirationPrompt({
      query, platform,
      brandName: ctx.brand.name,
      sector: ctx.brand.sector || '',
      pillars: ctx.pillars.map((p) => p.name).filter(Boolean),
    }),
    grounding: true,
    temperature: 0.5,
    maxTokens: 4000,
  });
  return { ...normalizeInspirationResults(r.json, { query, platform, sources: r.sources }), provider: r.provider };
}

export async function aiScripts(idea, opts = {}) {
  const ctx = brandCtx(idea.brandId, 'guion');
  const pillar = idea.pillarId ? store.get('pillars', idea.pillarId) : null;
  const lengthMode = lengthModeFor({
    lengthMode: opts.lengthMode || idea.pitch?.lengthMode,
    platform: opts.platform || (idea.platforms || [])[0],
    durationSec: opts.durationSec,
    structureId: opts.structureId || idea.format,
  });
  const isLong = lengthMode === 'largo';
  const maxTokens = isLong
    ? ((opts.versions || 1) > 1 ? 16000 : 12000)
    : ((opts.versions || 1) > 1 ? 12000 : 7000);
  const r = await generate({
    task: 'guion',
    system: P.systemPrompt(ctx, 'guionista', { task: 'guion', lengthMode, structureId: opts.structureId || '', patternId: opts.patternId || '' }),
    temperature: 0.72,
    maxTokens,
    prompt: P.scriptPrompt({
      idea, pillar, ...opts, lengthMode,
      recentHooks: recentHooks(idea.brandId, idea.id),
      library: isLong ? [] : await libraryFor(idea.brandId),
    }),
  });
  const arr = r.json?.versions || (Array.isArray(r.json) ? r.json : [r.json]);
  const production = opts.production || idea.productionType || 'cabeza';
  return arr.filter(Boolean).map((s) => normalizeScript({ ...s, lengthMode, productionType: production, graphics: opts.graphics || 'equilibrado' }));
}

export async function aiRewrite(idea, script, opts = {}) {
  const lengthMode = lengthModeFor({ lengthMode: script.lengthMode || idea.pitch?.lengthMode, platform: opts.platform, durationSec: opts.durationSec, structureId: opts.structureId || script.structureId });
  const isLong = lengthMode === 'largo';
  const r = await generate({
    task: 'guion',
    system: P.systemPrompt(brandCtx(idea.brandId, 'guion'), 'guionista', { task: 'guion', lengthMode, structureId: opts.structureId || script.structureId || '' }),
    prompt: `${P.rewritePrompt({ script, ...opts })}${isLong ? '' : `\n\n${P.resourcesBrief(script.productionType, script.graphics, await libraryFor(idea.brandId))}`}`,
    temperature: 0.7,
    maxTokens: isLong ? 12000 : 7000,
  });
  return normalizeScript({ ...(r.json?.versions?.[0] || r.json), lengthMode, productionType: script.productionType, graphics: script.graphics });
}

export async function aiCopies(idea, platforms) {
  const ver = approvedVersion(idea.id);
  if (!ver) throw new Error('Aprueba un guion antes de generar copies.');
  const r = await generate({ task: 'copies', system: P.systemPrompt(brandCtx(idea.brandId, 'copies'), 'copywriter de redes sociales', { compact: true }), prompt: P.copiesPrompt({ script: ver.data, idea, platforms, spoken: store.find('scripts', (s) => s.ideaId === idea.id)?.finalText || '', credits: store.find('scripts', (s) => s.ideaId === idea.id)?.credits || '' }), temperature: 0.85 });
  return r.json?.copies || [];
}

// Redacta (o completa) un documento de referencia a partir de la ficha y del resto de documentos.
export async function aiBrandDoc(doc) {
  const t = templateFor(doc.docType);
  // Contexto: la ficha y los demás documentos (todas las tareas), sin el documento que se redacta.
  const ctx = { ...brandCtx(doc.brandId, null), ...docsCtx(doc.brandId, null, { docs: docsFor(doc.brandId).filter((d) => d.id !== doc.id) }) };
  const current = cleanDoc(doc.content);
  const r = await generate({ task: 'documento',
    system: P.systemPrompt(ctx, 'estratega de marca y comunicación'), json: false, temperature: 0.4, maxTokens: 8000,
    prompt: P.brandDocPrompt({ title: doc.title, purpose: t?.purpose || 'Documento de referencia de la marca.', template: t ? templateMarkdown(t.type) : doc.content, current }),
  });
  return String(r.text || '').replace(/^```(?:markdown|md)?\s*/i, '').replace(/```\s*$/, '').trim();
}
export async function aiInsights(brandId, table) {
  const ctx = brandCtx(brandId, 'analisis');
  const r = await generate({ task: 'analisis', system: P.systemPrompt(ctx, 'analista de contenido', { compact: true }), prompt: P.insightsPrompt({ table, brandName: ctx.brand.name }), temperature: 0.3 });
  return r.json;
}

/** Empaque de una idea propuesta por la IA, con la forma que guarda la ficha (`pitch`). */
export function ideaPitch(r = {}) {
  const variants = (Array.isArray(r.variants) ? r.variants : []).map((v) => (typeof v === 'string' ? v : v?.text)).filter(Boolean);
  const p4 = r.p4 && typeof r.p4 === 'object' ? r.p4 : {};
  return {
    lengthMode: r.lengthMode === 'largo' ? 'largo' : 'corto',
    lens: r.lens || '',
    finalLine: r.finalLine || '',
    firstFrameText: r.firstFrameText || '', firstFrameVisual: r.firstFrameVisual || '', variants: variants.join('\n'),
    p4: { promesa: p4.promesa || '', prueba: p4.prueba || '', plan: p4.plan || '', persona: p4.persona || '' },
    basedOn: r.basedOn || '', keepChange: r.keepChange || '', why: r.why || '', risk: r.risk || '',
  };
}
