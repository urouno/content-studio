// Utilidades de guion: normalización, métricas de texto y evaluador local (heurístico, sin IA).
import { wordCount, estimateSeconds, tokens } from '../core/utils.js';
import {
  WRITTEN_PHRASES, EMPTY_HOOK_PHRASES, AI_CLICHE_PHRASES, STRUCTURES, RESOURCE_TYPES, GRAPHICS_PRESETS,
  structureById, lengthModeFor, byId,
} from './methodology.js';

export function emptyScript(idea = {}) {
  const mode = lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: (idea.platforms || [])[0], structureId: idea.format });
  return normalizeScript({
    title: idea.title || '', lengthMode: mode, objective: idea.objective || '', audience: idea.audience || '', problem: idea.problem || '',
    promise: '', lens: idea.pitch?.lens || '', finalLine: idea.pitch?.finalLine || '',
    knowledgeLevel: idea.knowledgeLevel ?? 1, structureId: idea.format || '', contentType: idea.contentType || '',
    productionType: idea.productionType || 'cabeza', graphics: 'equilibrado',
    hook: { patternId: '', narrado: '', visual: idea.pitch?.firstFrameVisual || '', textual: idea.pitch?.firstFrameText || '', auditivo: '', p4: { ...(idea.pitch?.p4 || {}) } }, hookAlternatives: [],
    sections: [
      { act: 'inicio', beat: 'Contexto + problema', function: 'problema', voice: '', onScreenText: '', visual: '', edit: '', peak: 0 },
      { act: 'nudo', beat: 'Desarrollo (PERO / POR LO TANTO)', function: 'explicacion', voice: '', onScreenText: '', visual: '', edit: '', peak: 1 },
      { act: 'desenlace', beat: 'Resolución / final memorable', function: 'resultado', voice: '', onScreenText: '', visual: '', edit: '', peak: 2 },
    ],
    cta: { type: '', text: '', visual: '' }, verify: [], visualNotes: '', editingNotes: '',
  });
}

/** Crea un guion guiado con los pasos (beats) de una estructura base de methodology.js. */
export function scriptFromStructure(idea = {}, structureId = '') {
  const st = structureById(structureId || idea.format);
  if (!st) return emptyScript(idea);
  const base = emptyScript({ ...idea, format: st.id, pitch: { ...(idea.pitch || {}), lengthMode: st.length } });
  const beats = st.beats.filter((b) => !/^cta\b/i.test(b.trim()));
  const bodyBeats = beats.length > 1 ? beats.slice(1) : beats;
  base.structureId = st.id;
  base.lengthMode = st.length || 'corto';
  base.sections = bodyBeats.map((beat, i) => ({
    act: i === 0 ? 'inicio' : i === bodyBeats.length - 1 ? 'desenlace' : 'nudo',
    beat,
    function: i === 0 ? 'problema' : i === bodyBeats.length - 1 ? 'resultado' : 'explicacion',
    voice: '', onScreenText: '', visual: '', edit: '',
    peak: Math.min(3, i + 1),
    resource: { type: '', what: '', anchor: '' },
  }));
  return normalizeScript(base);
}

const RES = { type: '', what: '', anchor: '' };
// Tipo de toma de cada bloque: a cámara (A-roll), de apoyo (B-roll) o pantalla (captura/gráfico).
export const SHOTS = ['acamara', 'apoyo', 'pantalla'];
export const SHOT_LABELS = { acamara: 'A cámara', apoyo: 'Toma de apoyo', pantalla: 'Pantalla' };
export const normalizeResource = (r) => (r && typeof r === 'object' ? { ...RES, ...r } : { ...RES });

export function normalizeScript(s = {}) {
  const hook = { patternId: '', narrado: '', visual: '', textual: '', auditivo: '', ...(s.hook || {}) };
  hook.p4 = { promesa: '', prueba: '', plan: '', persona: '', ...(hook.p4 || {}) };
  const lengthMode = lengthModeFor({ lengthMode: s.lengthMode, structureId: s.structureId });
  return {
    title: s.title || '', lengthMode, objective: s.objective || '', audience: s.audience || '', problem: s.problem || '', promise: s.promise || '',
    lens: s.lens || '', finalLine: s.finalLine || '',
    knowledgeLevel: Number.isFinite(Number(s.knowledgeLevel)) ? Number(s.knowledgeLevel) : 1,
    structureId: s.structureId || '', contentType: s.contentType || '', hook,
    productionType: s.productionType || 'cabeza', graphics: s.graphics || 'equilibrado',
    hookAlternatives: (s.hookAlternatives || []).map((h) => ({ patternId: '', narrado: '', visual: '', textual: '', auditivo: '', ...h })),
    sections: (s.sections || []).map((x) => ({ act: 'nudo', beat: '', function: '', voice: '', shot: '', onScreenText: '', visual: '', edit: '', peak: 0, ...x, shot: SHOTS.includes(x.shot) ? x.shot : '', peak: Number(x.peak) || 0, resource: normalizeResource(x.resource) })),
    cta: { type: '', text: '', visual: '', ...(s.cta || {}) },
    verify: (s.verify || []).map((v) => (typeof v === 'string' ? { claim: v, reason: '' } : v)),
    visualNotes: s.visualNotes || '', editingNotes: s.editingNotes || '',
    // Listo para grabar: qué preparar y la lista de tomas (a cámara / de apoyo).
    prep: s.prep || '',
    shotList: (Array.isArray(s.shotList) ? s.shotList : []).map((t) => (typeof t === 'string' ? { type: 'apoyo', what: t, angle: '', where: '' } : { type: t?.type === 'acamara' ? 'acamara' : 'apoyo', what: t?.what || '', angle: t?.angle || '', where: t?.where || '' })).filter((t) => t.what),
  };
}

export function spokenText(s) {
  return [s.hook?.narrado, ...(s.sections || []).map((x) => x.voice), s.cta?.text].filter(Boolean).join(' ');
}
export function scriptStats(s, wpm = 160) {
  const words = wordCount(spokenText(s));
  return { words, seconds: estimateSeconds(words, wpm) };
}

export function scriptToText(s, { brandName = '' } = {}) {
  const st = structureById(s.structureId);
  const isLong = s.lengthMode === 'largo';
  const lines = [
    `# ${s.title}${brandName ? ` — ${brandName}` : ''}`,
    `Formato: ${isLong ? 'Largo (5–20 min)' : 'Corto (15–90 s)'} · Objetivo: ${s.objective} · Estructura: ${st?.name || s.structureId} · Nivel: ${s.knowledgeLevel}`,
    `Problema: ${s.problem}`, `Promesa: ${s.promise}`,
    s.lens && `Lente propia (T7): ${s.lens}`,
    s.finalLine && `Última frase (T6): ${s.finalLine}`, '',
    `HOOK — Narrado: ${s.hook.narrado}`, `  Visual (seg. 0): ${s.hook.visual}`, `  Texto: ${s.hook.textual}`, `  Audio: ${s.hook.auditivo}`, '',
    ...s.sections.flatMap((x, i) => [`[${i + 1}] ${x.act.toUpperCase()} · ${x.beat}`, `  VOZ: ${x.voice}`, x.onScreenText && `  TEXTO: ${x.onScreenText}`, x.visual && `  VISUAL: ${x.visual}`, x.edit && `  EDICIÓN: ${x.edit}`,
      !isLong && x.resource?.type && `  RECURSO: ${byId(RESOURCE_TYPES, x.resource.type)?.name || x.resource.type} — ${x.resource.what}${x.resource.anchor ? ` (entra en «${x.resource.anchor}»)` : ''}`].filter(Boolean)),
    '', `CTA (${s.cta.type}): ${s.cta.text}`,
    s.verify.length ? `\n⚠ VERIFICAR:\n${s.verify.map((v) => `- ${v.claim} (${v.reason})`).join('\n')}` : '',
  ].filter((x) => x !== false && x !== undefined);
  return lines.join('\n');
}

const sentenceSplit = (t) => String(t || '').split(/(?<=[.!?¿¡…])\s+/).map((x) => x.trim()).filter(Boolean);
const CAUSAL_CONTRAST = /\b(pero|por lo tanto|sin embargo|por eso|así que|asi que|aunque|en cambio|a pesar de|entonces)\b/i;

/** Evaluador local. Devuelve hallazgos con severidad. No predice rendimiento. */
export function localEvaluate(s, { durationTarget, avoid = '', keyword = '', wpm = 160 } = {}) {
  const f = [];
  const add = (criterion, severity, text, fix = '') => f.push({ criterion, severity, text, fix, source: 'local' });
  const isLong = s.lengthMode === 'largo';
  const hookWords = wordCount(s.hook.narrado);
  const hookLower = String(s.hook.narrado || '').toLowerCase();

  if (!s.hook.narrado) add('hook', 'problema', 'Falta el hook narrado.', 'Escribe una primera frase directa que nombre el problema o duda del espectador.');
  else if (!isLong && hookWords > 14) add('hook', 'problema', `El hook narrado tiene ${hookWords} palabras: difícil de decir en ~3 s.`, 'Recórtalo a ≤ 12 palabras.');
  else if (!isLong && hookWords > 11) add('hook', 'mejorable', `El hook narrado tiene ${hookWords} palabras.`, 'Intenta dejarlo en 7–10 palabras.');
  else if (isLong && hookWords > 50) add('hook', 'mejorable', `El gancho inicial tiene ${hookWords} palabras (>15 s).`, 'Condensa promesa + resultado + por qué verlo completo en 0:00–0:15.');

  const emptyHook = EMPTY_HOOK_PHRASES.find((p) => hookLower.includes(p));
  if (emptyHook) add('hook', 'problema', `Gancho vacío detectado («${emptyHook}»).`, 'Prohibido el gancho vacío: di directamente de qué va el video desde la primera frase.');

  if (!s.hook.visual) add('hook', 'mejorable', 'Sin gancho visual en el segundo 0.', 'Muestra una imagen potente (resultado, problema u objeto) que confirme lo que dices.');
  if (!s.hook.textual) add('hook', 'mejorable', 'Sin texto en pantalla inicial (mucha gente ve sin sonido).');
  else if (wordCount(s.hook.textual) > 8) add('hook', 'mejorable', 'El texto en pantalla del hook es largo (> 8 palabras).');
  if (!s.promise) add('promesa', 'problema', 'No hay promesa definida.', 'Escribe en una frase qué obtiene el espectador al terminar.');

  // Relación hook ↔ contenido: palabras clave del hook deben reaparecer en el desarrollo.
  const hookTok = new Set(tokens(`${s.hook.narrado} ${s.promise}`));
  const bodyTok = new Set(tokens(s.sections.map((x) => x.voice).join(' ')));
  const overlap = [...hookTok].filter((t) => bodyTok.has(t));
  if (hookTok.size >= 2 && bodyTok.size && overlap.length === 0) add('hook-contenido', 'problema', 'El desarrollo no retoma ninguna palabra clave del hook/promesa: riesgo de promesa incumplida.');
  const strip = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (keyword && !strip(`${s.hook.narrado} ${s.sections[0]?.voice || ''}`).includes(strip(keyword))) {
    add('hook', 'mejorable', `La palabra clave del público ("${keyword}") no aparece en el hook ni en la primera sección.`);
  }

  // Lenguaje y ritmo (T1, T4, T5)
  const allVoice = spokenText(s);
  const lower = allVoice.toLowerCase();
  const cliches = AI_CLICHE_PHRASES.filter((p) => lower.includes(p));
  if (cliches.length) add('lenguaje', 'problema', `Suena a guion genérico de IA («${cliches.join('», «')}»).`, 'Cámbialo por una frase directa y real, como si se lo explicaras a un amigo.');
  const written = WRITTEN_PHRASES.filter((p) => lower.includes(p));
  if (written.length) add('lenguaje', 'mejorable', `Expresiones poco orales: ${written.join(', ')}.`, 'Escribe como nota de voz a un amigo ("el primer paso es…").');
  const avoidList = String(avoid).split(/[,\n]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const avoided = avoidList.filter((p) => lower.includes(p));
  if (avoided.length) add('lenguaje', 'problema', `Usa palabras prohibidas por la marca: ${avoided.join(', ')}.`);
  const sentences = sentenceSplit(allVoice);
  const longS = sentences.filter((x) => wordCount(x) > 22);
  if (longS.length) add('lenguaje', 'mejorable', `${longS.length} frase(s) de más de 22 palabras. Ej.: "${longS[0].slice(0, 90)}…"`, 'Divide en frases cortas mezcladas con medias (borde derecho irregular).');

  // T1: PERO / POR LO TANTO entre bloques (cuando hay desarrollo con ≥ 3 secciones con texto)
  const bodyVoice = s.sections.map((x) => x.voice).filter(Boolean).join(' ');
  if (s.sections.filter((x) => wordCount(x.voice) >= 5).length >= 3 && !CAUSAL_CONTRAST.test(bodyVoice)) {
    add('ritmo', 'mejorable', 'No se detectan conectores de contraste o consecuencia (PERO / POR LO TANTO) entre bloques.', 'Aplica T1: conecta los puntos con PERO o POR LO TANTO para mantener bucles abiertos, nunca solo "y entonces".');
  }

  // T4: Variedad de ritmo (borde derecho irregular)
  const bodySentences = sentenceSplit(bodyVoice).map((x) => wordCount(x)).filter((n) => n >= 3);
  if (bodySentences.length >= 5) {
    const minL = Math.min(...bodySentences); const maxL = Math.max(...bodySentences);
    if (maxL - minL <= 2) add('ritmo', 'mejorable', 'Todas las frases tienen casi la misma longitud (ritmo plano).', 'Aplica T4: mezcla frases cortas, medias y largas para que el borde derecho sea irregular.');
  }

  // Densidad y desarrollo
  const maxSecWords = isLong ? 260 : 70;
  s.sections.forEach((x, i) => {
    const w = wordCount(x.voice);
    if (!w && x.function !== 'cta') add('desarrollo', 'mejorable', `La sección ${i + 1} (${x.beat || x.act}) no tiene texto hablado.`);
    if (w > maxSecWords) add('densidad', 'mejorable', `La sección ${i + 1} tiene ${w} palabras: mucha información sin cambio de ritmo.`, isLong ? 'Divide en sub-bloques o añade un reinicio de atención cada 60–90 s.' : 'Divide la sección o añade un cambio visual cada 3–5 s.');
  });
  const acts = new Set(s.sections.map((x) => x.act));
  if (!acts.has('inicio') || !acts.has('desenlace')) add('coherencia', 'mejorable', 'La estructura no tiene inicio y desenlace claros.');

  // Picos de atención (T2)
  const peaks = s.sections.map((x) => x.peak || 0);
  if (peaks.length && Math.max(...peaks) === 0) add('abandono', 'mejorable', 'No hay picos de interés marcados.', 'Aplica T2: identifica 2–3 momentos (mito roto, dato raro, resultado) y ordénalos de menor a mayor.');
  else if (peaks.length >= 3) {
    const third = Math.ceil(peaks.length / 3);
    const first = Math.max(...peaks.slice(0, third)); const last = Math.max(...peaks.slice(-third));
    if (first > last) add('abandono', 'mejorable', 'Los picos de interés decrecen: lo más interesante está al principio y el final se debilita.', 'Reordena de menor a mayor hasta el final, o sube el clímax al inicio (G5).');
  }
  const middle = s.sections.slice(1, -1);
  const flatThreshold = isLong ? 140 : 35;
  const flat = middle.filter((x) => !x.peak && wordCount(x.voice) > flatThreshold);
  flat.forEach((x) => add('abandono', 'mejorable', `Posible punto de abandono: "${x.beat || 'sección'}" es larga y sin pico de interés.`));

  // CTA
  if (!s.cta.text) add('cta', 'problema', 'Falta el CTA.');
  else if (!isLong && wordCount(s.cta.text) > 25) add('cta', 'mejorable', 'El CTA es largo; uno corto y específico suele sentirse más natural.');

  // Duración
  const { seconds } = scriptStats(s, wpm);
  if (durationTarget) {
    const diff = (seconds - durationTarget) / durationTarget;
    if (diff > 0.25) add('duracion', 'mejorable', `Duración estimada ${seconds} s vs. objetivo ${durationTarget} s (+${Math.round(diff * 100)} %).`, 'Usa "Reducir duración".');
    if (diff < -0.35) add('duracion', 'mejorable', `Duración estimada ${seconds} s, por debajo del objetivo ${durationTarget} s.`);
  }

  // Reglas exclusivas de video corto: 4 P, recursos visuales de Reels y bucle de cierre.
  if (!isLong) {
    const p4 = s.hook.p4 || {};
    if ((p4.promesa || p4.plan || p4.persona) && !p4.prueba) add('empaque', 'mejorable', 'El gancho no tiene «prueba»: enseñar el resultado en los primeros 3 s retiene más que prometerlo.', 'Describe en el hook visual qué resultado real se ve primero.');

    const preset = byId(GRAPHICS_PRESETS, s.graphics) || GRAPHICS_PRESETS[2];
    const res = s.sections.map((x, i) => ({ i, x, r: x.resource || {}, t: byId(RESOURCE_TYPES, x.resource?.type) })).filter((o) => o.r.type);
    const nKind = (k) => res.filter((o) => o.t?.kind === k).length;
    if (preset.id === 'sin' && res.some((o) => o.t && ['flotante', 'pantalla'].includes(o.t.kind))) add('recursos', 'mejorable', 'El video está marcado «sin gráficos» pero hay gráficos propuestos.');
    else {
      if (nKind('flotante') > preset.flotantes) add('recursos', 'problema', `${nKind('flotante')} gráficos flotantes para un tope de ${preset.flotantes} (${preset.name}).`, 'Quita los que no ilustren una frase clave o sube el tope.');
      if (nKind('pantalla') > preset.pantalla) add('recursos', 'problema', `${nKind('pantalla')} gráficos a pantalla completa para un tope de ${preset.pantalla} (${preset.name}).`, 'Más de 1-2 a pantalla completa cansa y tapa el video.');
    }
    const norm = (t) => strip(t).replace(/[^a-z0-9ñ% ]/g, ' ').replace(/\s+/g, ' ').trim();
    res.forEach(({ i, x, r, t }) => {
      const voiceN = norm(x.voice);
      if (r.anchor && voiceN && !voiceN.includes(norm(r.anchor))) add('recursos', 'problema', `El recurso de la sección ${i + 1} entra en «${r.anchor}», pero esa frase no está en lo que se dice.`, 'Usa como anclaje palabras exactas de la voz de esa sección.');
      if (!r.anchor && t?.kind !== 'camara') add('recursos', 'mejorable', `El recurso de la sección ${i + 1} no dice en qué frase entra.`);
      const nums = String(r.what || '').match(/\d+(?:[.,]\d+)?/g) || [];
      const missing = nums.filter((n) => !String(x.voice).includes(n) && !voiceN.includes(n));
      if (missing.length) add('recursos', 'problema', `El recurso de la sección ${i + 1} muestra ${missing.join(', ')}, pero la voz no lo dice.`, 'Un número solo aparece en pantalla si se pronuncia. Quítalo o dilo en la voz.');
    });
    const ENUM = /\b(dos|tres|cuatro|cinco|seis|siete|[2-7])\s+(razones|pasos|errores|cosas|formas|claves|tips|consejos|motivos|señales|ideas|maneras|trucos|beneficios|mitos)\b/i;
    s.sections.forEach((x, i) => {
      if (ENUM.test(x.voice) && preset.id !== 'sin' && !['lista', 'pasos', 'escena-iconos'].includes(x.resource?.type)) add('recursos', 'mejorable', `La sección ${i + 1} enumera («${x.voice.match(ENUM)[0]}»): una lista en pantalla ayuda a seguirla.`, 'Añade un recurso «Lista», «Pasos» o «Escena: lista con íconos».');
    });
    if (s.productionType === 'animado') {
      const sinEscena = s.sections.filter((x) => byId(RESOURCE_TYPES, x.resource?.type)?.kind !== 'escena' && wordCount(x.voice) > 6).length;
      if (sinEscena) add('recursos', 'problema', `${sinEscena} sección(es) sin escena en un video animado: cada idea necesita su escena (una cada 3-5 s).`);
    } else if (preset.id !== 'sin') {
      let run = 0;
      s.sections.forEach((x) => { if (x.resource?.type) run = 0; else { run += wordCount(x.voice); if (run > 75) { add('recursos', 'mejorable', 'Hay un tramo de más de ~25 s sin ningún recurso visual.', 'Un cambio visual cada 3–5 s sostiene la atención: añade un gráfico, una escena o un movimiento de cámara.'); run = -1e9; } } });
    }
    if (s.productionType !== 'cabeza' && res.some((o) => o.r.type === 'detras')) add('recursos', 'problema', 'La «palabra detrás de la cabeza» solo funciona con cabeza parlante.');

    // Bucle (T6): en video corto la última frase conecta con la primera.
    const lastTok = new Set(tokens(`${s.sections.at(-1)?.voice || ''} ${s.finalLine || ''} ${s.cta.text}`));
    const hookOnly = [...new Set(tokens(s.hook.narrado))];
    if (hookOnly.length >= 2 && lastTok.size && !hookOnly.some((t) => lastTok.has(t))) add('bucle', 'mejorable', 'El final no retoma nada del principio.', 'Aplica T6: si la última frase conecta en bucle con el gancho, el video se ve otra vez al repetirse.');
  }

  // Afirmaciones con cifras sin marcar para verificar
  const numeric = sentences.filter((x) => /\d|por ciento|%/.test(x));
  const verified = s.verify.map((v) => String(v.claim || '').toLowerCase()).join(' ');
  const unmarked = numeric.filter((x) => !verified.includes(x.slice(0, 25).toLowerCase()));
  if (unmarked.length) add('veracidad', 'mejorable', `${unmarked.length} frase(s) con cifras sin marcar para verificar.`, 'Confirma la fuente o añádelas a "Verificar".');

  return f;
}
