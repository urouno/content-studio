// Constructores de prompts (funciones puras; reciben el contexto ya filtrado por marca).
import {
  methodologyBrief, methodologyShort, methodologyForIdeas, methodologyForScript,
  KNOWLEDGE_LEVELS, STRUCTURES, HOOK_PATTERNS, CTA_TYPES, CTA_FOR_OBJECTIVE,
  PLATFORMS, EVAL_CRITERIA, PRODUCTION_TYPES, GRAPHICS_PRESETS, HOOK_4P,
  PRE_RECORD_CHECKLIST, CONTENT_TYPES,
  resourcesFor, structureById, lengthModeFor, targetWordsFor, byId, LENGTH_MODES,
} from './methodology.js';

const TRUTH_RULES = `REGLAS DE VERACIDAD (obligatorias):
- No inventes datos técnicos, cifras, especificaciones, precios, resultados de clientes, estudios ni beneficios de productos.
- Usa solo la información de la marca, de sus documentos de referencia y de la idea. Si una afirmación necesita comprobación, inclúyela en "verify" con el motivo.
- Los DOCUMENTOS DE REFERENCIA son contexto fijo y fuente de verdad: respeta sus temas, identidad, voz, discurso comercial y foco actual. Si se contradicen, prevalece "Reglas, límites y temas sensibles" y después "Productos, servicios y oferta".
- Nunca menciones productos, precios, promociones ni casos que no aparezcan en la marca o en sus documentos.
- Si falta información para una afirmación, escribe un marcador entre corchetes, p. ej. [DATO A CONFIRMAR: tiempo de curación].
- Distingue recomendaciones de hechos. No prometas viralidad ni resultados garantizados.`;

export function brandContext(ctx, { compact = false } = {}) {
  const { brand, config = {}, platforms = [], pillars = [], hooks = [], ctas = [], examples = [], learnings = [], docs = '', filled = new Set(), references = [] } = ctx;
  const v = config.voice || {}; const vis = config.visual || {};
  const lvl = byId(KNOWLEDGE_LEVELS, Number(v.knowledgeLevel)) || KNOWLEDGE_LEVELS[1];
  // En modo compacto (tareas cortas) se envían menos ejemplos y referencias.
  const n = compact ? { ex: 1200, refNotes: 600, hk: 6, hkAvoid: 5, ct: 6, ctAvoid: 4, refs: 5 } : { ex: 2500, refNotes: 1500, hk: 12, hkAvoid: 10, ct: 10, ctAvoid: 8, refs: 10 };
  const lines = [
    `MARCA: ${brand.name}`,
    brand.description && `Descripción: ${brand.description}`,
    brand.sector && `Sector: ${brand.sector}`,
    brand.valueProp && `Propuesta de valor: ${brand.valueProp}`,
    // Si el documento equivalente tiene contenido, el resumen de la ficha no se repite.
    brand.products && !filled.has('oferta') && `Productos/servicios (fuente de verdad, no añadas otros): ${brand.products}`,
    brand.businessGoals && !filled.has('foco') && `Objetivos comerciales: ${brand.businessGoals}`,
    brand.audience && !filled.has('buyer') && `Público objetivo: ${brand.audience}`,
    brand.painPoints && !filled.has('dolores') && `Problemas frecuentes de sus clientes: ${brand.painPoints}`,
    'IDENTIDAD COMUNICATIVA:',
    v.personality && `- Personalidad: ${v.personality}`,
    v.tone && `- Tono de voz: ${v.tone}`,
    `- Formalidad (1 muy informal – 5 muy formal): ${v.formality ?? 2}. Trato: ${v.person || 'tú'}`,
    v.vocabulary && `- Vocabulario recomendado: ${v.vocabulary}`,
    v.avoid && `- PROHIBIDO usar: ${v.avoid}`,
    `- Nivel de conocimiento habitual de la audiencia: ${lvl.name} (${lvl.rules})`,
    v.narrationStyle && `- Estilo de narración: ${v.narrationStyle}`,
    v.approvedExamples && `- Ejemplos de guiones aprobados (imita el estilo, no copies):\n${String(v.approvedExamples).slice(0, n.ex)}`,
    'IDENTIDAD VISUAL:',
    vis.colors?.length && `- Colores: ${vis.colors.map((c) => `${c.name} ${c.hex}`).join(', ')}`,
    vis.fonts?.length && `- Tipografías: ${vis.fonts.filter((f) => f.family).map((f) => `${f.role}: ${f.family}`).join(', ')}`,
    vis.subtitleStyle && `- Subtítulos: ${vis.subtitleStyle}`,
    vis.editingStyle && `- Estilo de edición: ${vis.editingStyle}`,
    vis.pace && `- Ritmo: ${vis.pace}`,
    platforms.length && 'REDES:',
    ...platforms.filter((p) => p.active !== false).map((p) => `- ${platformName(p.platform)}: objetivo ${p.goal || '—'}, duración ${p.durationTarget || '—'} s, ${p.frequencyPerWeek || '—'}/semana, formatos ${(p.formats || []).join(', ') || '—'}, CTA preferidos ${(p.ctas || []).join(', ') || '—'}`),
    pillars.length && `PILARES: ${pillars.map((p) => `${p.name}${p.objective ? ` (${p.objective})` : ''}`).join('; ')}`,
    hooks.filter((h) => h.status === 'aprobado').length && `HOOKS APROBADOS (referencia de estilo): ${hooks.filter((h) => h.status === 'aprobado').slice(0, n.hk).map((h) => `"${h.text}"`).join(' | ')}`,
    hooks.filter((h) => h.status === 'evitar').length && `HOOKS A EVITAR: ${hooks.filter((h) => h.status === 'evitar').slice(0, n.hkAvoid).map((h) => `"${h.text}"`).join(' | ')}`,
    ctas.filter((c) => c.status === 'aprobado').length && `CTA APROBADOS: ${ctas.filter((c) => c.status === 'aprobado').slice(0, n.ct).map((c) => `[${c.type}] "${c.text}"`).join(' | ')}`,
    ctas.filter((c) => c.status === 'evitar').length && `CTA A EVITAR: ${ctas.filter((c) => c.status === 'evitar').slice(0, n.ctAvoid).map((c) => `"${c.text}"`).join(' | ')}`,
    examples.length && `GUIONES APROBADOS DE ESTA MARCA (resumen): ${examples.map((e) => `"${e.hook}" → ${e.structure}`).join(' | ')}`,
    learnings.length && `APRENDIZAJES DE RESULTADOS (hipótesis, no reglas): ${learnings.join(' | ')}`,
    vis.references && `REFERENCIAS GENERALES DE LA MARCA: ${String(vis.references).slice(0, n.refNotes)}`,
    references.filter((r) => r.title || r.url).length && `REFERENCIAS GUARDADAS (inspiración de estilo, no copiar): ${references.filter((r) => r.title || r.url).slice(0, n.refs).map((r) => `[${r.kind}] ${r.title || r.url}${r.metrics ? ` (${r.metrics})` : ''}${r.notes ? ` — ${r.notes}` : ''}`).join(' | ')}`,
    docs && `\n=== DOCUMENTOS DE REFERENCIA DE ${String(brand.name).toUpperCase()} (contexto fijo: síguelos siempre) ===\n${docs}\n=== FIN DE LOS DOCUMENTOS ===`,
  ];
  return lines.filter(Boolean).join('\n');
}

export function platformName(id) { return byId(PLATFORMS, id)?.name || id; }

export function systemPrompt(ctx, role = 'guionista', { compact = false, task = '', lengthMode = 'corto', structureId = '', patternId = '' } = {}) {
  const isLong = lengthMode === 'largo';
  const formatDesc = isLong ? 'video largo (YouTube 5–20 min)' : 'video vertical corto (TikTok, Reels, Shorts; 15–90 s)';
  let methodBlock;
  if (task === 'ideas') methodBlock = methodologyForIdeas({ lengthMode });
  else if (task === 'guion') methodBlock = methodologyForScript({ lengthMode, structureId, patternId });
  else if (compact) methodBlock = methodologyShort();
  else methodBlock = methodologyBrief();

  return `Eres un ${role} experto en contenido orgánico para ${formatDesc} que trabaja para UNA sola marca.
Escribe siempre en español, con el tono de la marca. Usa EXCLUSIVAMENTE el contexto de esta marca y sigue estrictamente el método base provisto abajo.

${methodBlock}

${TRUTH_RULES}

${brandContext(ctx, { compact })}`;
}

function scriptSchemaFor(lengthMode = 'corto') {
  const isLong = lengthMode === 'largo';
  const hookObj = isLong
    ? `{"patternId": "id de patrón", "narrado": "gancho 0:00-0:15 (promesa + resultado + por qué verlo completo)", "visual": "qué se ve en el segundo 0", "textual": "texto en pantalla ≤ 7 palabras", "auditivo": "sonido inicial o vacío"}`
    : `{"patternId": "id de patrón", "narrado": "≤ 12 palabras, directo (sin ganchos vacíos)", "visual": "el primer cuadro: qué se ve en el segundo 0 (máx. 3 elementos, resultado ya enseñado)", "textual": "texto del primer cuadro ≤ 7 palabras", "auditivo": "sonido inicial o vacío", "p4": {"promesa": "qué gana quien lo ve", "prueba": "qué resultado real se enseña primero", "plan": "cómo, apenas un adelanto", "persona": "a quién le habla"}}`;
  const secRes = isLong
    ? ''
    : `, "resource": {"type": "id del catálogo de recursos o vacío", "what": "qué aparece, con las palabras de la voz (los renglones de la lista, la cifra dicha, el lugar)", "anchor": "1-4 palabras EXACTAS de la voz de esta sección donde entra"}`;
  return `{
 "title": "título interno corto",
 "lengthMode": "${lengthMode}",
 "objective": "alcance|retencion|interaccion|confianza|comunidad|conversion",
 "audience": "público concreto", "problem": "problema o duda del espectador con sus palabras",
 "promise": "qué obtiene el espectador al terminar (una frase)",
 "lens": "lente propia: qué postura, dato o ángulo propio aporta la marca (T7)",
 "finalLine": "última frase memorable / último gancho (T6: final primero)",
 "knowledgeLevel": 0-3, "structureId": "id de estructura", "contentType": "venta|familiaridad|memorable",
 "hook": ${hookObj},
 "hookAlternatives": [ {"patternId": "", "narrado": "", "visual": "", "textual": "", "auditivo": ""} ],
 "sections": [ {"act": "inicio|nudo|desenlace", "beat": "nombre del paso o capítulo de la estructura", "function": "contexto|problema|dato|explicacion|ejemplo|conflicto|prueba|giro|resultado|transicion|cta", "voice": "texto hablado exacto, listo para decir (sin tiempos ni acotaciones dentro)", "shot": "acamara|apoyo|pantalla", "visual": "CÓMO SE GRABA esta toma: encuadre o ángulo + qué se ve/qué haces (ej.: «Plano detalle cenital: tus manos destapando el depósito»)", "onScreenText": "texto en pantalla (corto) o vacío", "edit": "indicación breve de edición o vacío", "peak": 0-3${secRes} } ],
 "cta": {"type": "comentarios|guardados|compartidos|seguidores|dm|web|info|venta", "text": "texto hablado", "visual": "cómo se muestra"},
 "verify": [ {"claim": "afirmación", "reason": "por qué verificar"} ],
 "prep": "qué necesitas tener listo antes de grabar (lugar, producto, herramientas, vestuario), en 1-3 frases",
 "shotList": [ {"type": "acamara|apoyo", "what": "la toma concreta a grabar", "angle": "encuadre/ángulo (plano medio, detalle, cenital, contrapicado, cámara en mano, trípode…)", "where": "dónde se graba"} ],
 "visualNotes": "indicaciones visuales generales", "editingNotes": "indicaciones de edición generales"
}`;
}

export function ideaSummary(idea, pillar) {
  return [
    `Título: ${idea.title}`, idea.topic && `Tema: ${idea.topic}`, pillar && `Pilar: ${pillar.name}`,
    idea.audience && `Público: ${idea.audience}`, idea.problem && `Problema del espectador: ${idea.problem}`,
    idea.keyword && `Palabra clave del público: ${idea.keyword}`, idea.objective && `Objetivo: ${idea.objective}`,
    idea.funnel && `Etapa del embudo: ${idea.funnel}`, idea.contentType && `Tipo: ${idea.contentType}`,
    idea.format && `Estructura sugerida: ${structureById(idea.format)?.name || idea.format}`,
    idea.references && `Referencias/conocimiento disponible: ${idea.references}`,
    idea.notes && `Notas: ${idea.notes}`,
    idea.productionType && `Tipo de producción: ${byId(PRODUCTION_TYPES, idea.productionType)?.name || idea.productionType}`,
    ...pitchLines(idea.pitch),
  ].filter(Boolean).join('\n');
}

/** El empaque de la idea (formato, lente propia, final primero, primer cuadro, gancho de las 4 P…), para que el guion lo respete. */
function pitchLines(p) {
  if (!p || typeof p !== 'object') return [];
  const p4 = p.p4 || {};
  return [
    p.lengthMode && `Formato: ${p.lengthMode === 'largo' ? 'Video largo (5–20 min)' : 'Video corto (15–90 s)'}`,
    p.lens && `Lente propia (T7): ${p.lens}`,
    p.finalLine && `Última frase / final primero (T6): ${p.finalLine}`,
    p.firstFrameText && `Texto del primer cuadro: ${p.firstFrameText}`,
    p.firstFrameVisual && `Qué se ve en el primer cuadro: ${p.firstFrameVisual}`,
    p.variants && `Variantes del primer cuadro: ${String(p.variants).split('\n').filter(Boolean).join(' | ')}`,
    Object.values(p4).some(Boolean) && `Gancho 4 P: ${HOOK_4P.map((x) => p4[x.id] && `${x.name}: ${p4[x.id]}`).filter(Boolean).join(' · ')}`,
    p.basedOn && `Variante de lo que funcionó: ${p.basedOn}${p.keepChange ? ` (${p.keepChange})` : ''}`,
    p.risk && `Riesgo a cuidar: ${p.risk}`,
  ].filter(Boolean);
}

/** Reglas de los recursos visuales (las mismas que aplica la skill de edición al montar el video corto). */
export function resourcesBrief(production = 'cabeza', graphics = 'equilibrado', library = []) {
  const pt = byId(PRODUCTION_TYPES, production) || PRODUCTION_TYPES[0];
  const pr = byId(GRAPHICS_PRESETS, graphics) || GRAPHICS_PRESETS[2];
  const cat = resourcesFor(production).filter((r) => pr.id !== 'sin' || ['escena', 'camara', 'broll'].includes(r.kind));
  return `RECURSOS VISUALES (los monta después la skill de edición; usa solo estos ids):
${cat.map((r) => `- ${r.id} [${r.kind}]: ${r.when}`).join('\n')}
Reglas:
- Tipo de producción: ${pt.name}. ${pt.desc}
- ${pr.id === 'sin' ? 'Este video va SIN gráficos: solo escenas, B-roll o cámara si hacen falta.' : `Topes: como mucho ${pr.flotantes} recursos [flotante] y ${pr.pantalla} [pantalla] en todo el video.`}
- ${production === 'animado' ? 'Video animado: CADA sección lleva una escena (tipo escena-*), una cada 3-5 s, sin repetir el mismo tipo dos veces seguidas.' : 'Como mucho un recurso por sección y solo si una frase lo pide. Mejor pocos y fieles que muchos de relleno.'}
- Un recurso ILUSTRA lo que dice la voz en ese momento, con sus palabras. Nada de datos, adjetivos o comparaciones que la voz no dice.
- NINGUNA cifra en pantalla que no se pronuncie. Una lista solo si la voz enumera; un mapa solo si se nombra el lugar (hoy solo México y sus estados).
- "anchor" son palabras exactas de la voz de esa sección: ahí aparece el recurso.${library.length ? `
ESCENAS YA HECHAS EN LA BIBLIOTECA DE LA MARCA (reutilízalas cuando una frase pida eso mismo: mismo estilo y menos trabajo):
${library.slice(0, 25).map((e) => `- ${e.id} [${e.resource || e.tipo}]${e.para ? `: ${e.para}` : ''}${e.texto ? ` (texto: «${e.texto}»)` : ''}`).join('\n')}
Para reutilizar una: "type" = su tipo de recurso y "what" = «biblioteca: <id> · <texto nuevo con las palabras de la voz>».` : ''}`;
}

// Lineamientos para que el guion salga LISTO PARA GRABAR (incluye consejos de grabación de creadores:
// hablar natural, alternar tomas a cámara y de apoyo, enseñar el proceso real y planear las tomas).
export const RECORDING_GUIDE = `GUION LISTO PARA GRABAR (obligatorio):
- Escribe el texto EXACTO que se dice, como se habla con un amigo (natural, sin sonar leído ni a anuncio). Importa más CÓMO se dice que de qué se habla: con intención y energía.
- Nada de relleno: cada frase se gana su lugar. El error más común es hablar de más; si una frase se puede quitar y se entiende igual, quítala.
- NO pongas tiempos, minutos ni segundos dentro del guion ni en los textos ("en el segundo 5 dices…" está prohibido). Solo lo que se dice y cómo se graba.
- Cada bloque es UNA toma clara: "shot" = acamara (A-roll: hablando a cámara), apoyo (B-roll: haciendo cosas sin hablar a cámara, la voz va encima) o pantalla (captura, gráfico o texto). Alterna a cámara y apoyo para que haya cambio visual.
- Las tomas de apoyo enseñan el proceso REAL y el detrás de cámaras (manos trabajando, el producto en uso, el taller, el error y cómo se resuelve): la gente conecta con el proceso, no solo con el resultado final.
- En "visual" indica cómo se graba: encuadre o ángulo (plano medio, detalle, cenital, contrapicado, cámara fija en un lugar estratégico, en mano) y qué se ve. Varía los ángulos.
- Si ayuda a la historia, provoca una acción o momento real frente a la cámara (probar, comparar, abrir, desarmar) en vez de solo explicarlo.
- Detalles visuales concretos y reconocibles del lugar o del producto generan conexión: inclúyelos.
- "shotList" = lista de tomas a grabar en orden práctico (primero a cámara, luego las de apoyo), tomas de apoyo cortas (3-6 s cada una) para que editar sea fácil. Solo tomas que la marca puede grabar de verdad con lo que tiene.
- "prep" = lo que hay que tener listo antes de grabar.`;

export function scriptPrompt({
  idea, pillar, platform, durationSec, lengthMode, structureId, patternId = '',
  contentType = '', knowledgeLevel, versions = 1, recentHooks = [], extra = '',
  production, graphics = 'equilibrado', library = [], lens = '', finalLine = '', promise = '', props = '', cta = '',
}) {
  const mode = lengthModeFor({ lengthMode: lengthMode || idea.pitch?.lengthMode, platform, durationSec, structureId: structureId || idea.format });
  const isLong = mode === 'largo';
  const sec = Number(durationSec) || (isLong ? 480 : 45);
  const words = targetWordsFor(sec, mode);
  const st = structureId ? structureById(structureId) : null;
  const pat = patternId ? byId(HOOK_PATTERNS, patternId) : null;
  const lvl = byId(KNOWLEDGE_LEVELS, Number(knowledgeLevel)) || KNOWLEDGE_LEVELS[1];
  const ctaHint = (CTA_FOR_OBJECTIVE[idea.objective] || []).join(', ');
  const effLens = lens || idea.pitch?.lens || '';
  const effFinal = finalLine || idea.pitch?.finalLine || '';
  const effType = contentType || idea.contentType || '';

  const formatInstructions = isLong
    ? `- Video LARGO (${Math.round(sec / 60)} min ≈ ${words.range} palabras habladas en total; ~140–160 pal./min).
- Organiza "sections" como capítulos/bloques: Gancho (0:00–0:15) + Credencial breve (15–30 s) + Mapa de partes + Capítulos (cada uno con mini-gancho, ejemplo real, reinicio de atención cada 60–90 s y transición con PERO / POR LO TANTO) + CTA intermedio tras entregar valor + Clímax al final + Cierre (resumen 1–2 frases + CTA + pregunta abierta).
- La última frase ("finalLine") debe ser memorable y digna de compartir.`
    : `- Video CORTO (${sec} s ≈ ${words.approx} palabras habladas; referencia ${words.range} pal.).
- Gancho de las 4 P en los primeros 3 s (${HOOK_4P.map((p) => `${p.name}: ${p.desc}`).join(' · ')}). El primer cuadro (hook.visual + hook.textual) enseña el resultado en el segundo 0, no lo promete.
- Ritmo de corto: frases de <10 palabras (mezcladas con alguna media para borde derecho irregular) y cambio visual cada 3–5 s.
- Que la última frase ("finalLine") sea memorable y empalme en bucle con la primera frase del gancho (TikTok y Reels repiten el video solos).`;

  const schema = scriptSchemaFor(mode);

  return `Convierte esta idea en ${versions > 1 ? `${versions} versiones DISTINTAS de guion (cada una con estructura y patrón de hook diferentes)` : 'un guion'} para ${platformName(platform)} en formato ${mode.toUpperCase()}.

IDEA:
${ideaSummary(idea, pillar)}

PARÁMETROS DEL USUARIO:
${formatInstructions}
- Nivel de conocimiento: ${lvl.name} → ${lvl.rules}
- Estructura: ${st ? `${st.id} (${st.name}: ${st.beats.join(' > ')})` : `elige la más adecuada del catálogo de ${mode}`}.
${pat ? `- Patrón de hook elegido: ${pat.id} (${pat.name} — "${pat.template}").` : '- Elige el patrón de hook más efectivo del catálogo (prohibidos ganchos vacíos).'}
${effType ? `- Tipo de contenido: ${byId(CONTENT_TYPES, effType)?.name || effType}.` : ''}
${effLens ? `- Lente propia / postura del creador (T7): ${effLens}` : '- Aplica lente propia (T7): da un ángulo, dato o postura que nadie más diga.'}
${effFinal ? `- Final primero / última frase deseada (T6): "${effFinal}" (construye el guion hacia ese cierre).` : '- Aplica final primero (T6): define primero la última frase en "finalLine" y dirige todo el guion hacia ella.'}
- CTA recomendado para el objetivo: ${ctaHint || 'el más natural para el contenido'}.
- Conecta las secciones usando PERO / POR LO TANTO (T1: contexto ↔ conflicto), nunca solo "y entonces".
- Marca con "peak" (1-3) los momentos de mayor interés; deben ir de menor a mayor hasta el final (T2).

${isLong ? '' : resourcesBrief(production || idea.productionType || 'cabeza', graphics, library)}
${recentHooks.length ? `- NO repitas ni parafrasees estos hooks recientes de la marca: ${recentHooks.slice(0, 20).map((h) => `"${h}"`).join(' | ')}` : ''}
${promise ? `- Promesa: al terminar, el espectador se lleva esto: ${promise}` : ''}
${props ? `- Lo que la marca tiene para mostrar y grabar (usa SOLO esto en las tomas de apoyo): ${props}` : ''}
${cta ? `- Llamado a la acción deseado: ${cta}` : ''}
${extra ? `- Indicaciones adicionales del usuario: ${extra}` : ''}

${RECORDING_GUIDE}

Devuelve JSON: ${versions > 1 ? `{"versions": [ ${schema} ]}` : schema}`;
}

export function rewritePrompt({ script, mode, target, instruction, platform, durationSec, structureId, knowledgeLevel }) {
  const base = `GUION ACTUAL (JSON):\n${JSON.stringify(script)}\n\n`;
  const keep = 'Mantén intacto todo lo que no se pide cambiar. Conserva la conexión PERO / POR LO TANTO y el tono conversacional. Devuelve el guion COMPLETO con el mismo esquema JSON.';
  switch (mode) {
    case 'section': return `${base}Reescribe SOLO la sección con índice ${target} (0 = primera). ${instruction ? `Indicación: ${instruction}.` : 'Hazla más oral, con ritmo irregular y conexión PERO / POR LO TANTO.'} Asegura que encaje con la anterior y la siguiente. ${keep}`;
    case 'hook': return `${base}Mejora SOLO el hook principal (las 4 capas) y propone 3 nuevos hookAlternatives con patrones distintos. Reglas: primera frase directa, CERO ganchos vacíos ("espera a ver esto", "no vas a creer"), nombra el problema del público, imagen potente en el segundo 0, y la promesa debe cumplirse con el desarrollo existente. ${instruction || ''} ${keep}`;
    case 'shorter': return `${base}Reduce la duración a ~${durationSec} s eliminando toda frase sin objetivo (T3: si se puede quitar y se entiende igual, sobra). No elimines el hook, la resolución de la promesa, el final memorable ni el CTA. ${keep}`;
    case 'longer': return `${base}Amplía la duración a ~${durationSec} s añadiendo ejemplos cotidianos, pruebas visibles o pasos útiles, nunca relleno ni datos inventados. ${keep}`;
    case 'simplify': return `${base}Simplifica el lenguaje para nivel de conocimiento ${knowledgeLevel ?? 0} (prueba de los 11 años + tono de nota de voz a un amigo): palabras cotidianas, frases cortas mezcladas con medias, analogías concretas, sin perder precisión. Si una simplificación pierde un matiz importante, añádelo en "verify". ${keep}`;
    case 'structure': { const st = structureById(structureId); return `${base}Reestructura el guion con la estructura "${st?.name}" (${st?.beats.join(' > ')}). Conserva la información, la lente propia y la promesa. Devuelve el guion completo con structureId="${st?.id || structureId}".`; }
    case 'platform': return `${base}Adapta el guion a ${platformName(platform)} (duración ~${durationSec} s, convenciones y CTA adecuados a esa plataforma). ${keep}`;
    default: return `${base}${instruction}. ${keep}`;
  }
}

export function evaluatePrompt({ script, durationTarget, localFindings }) {
  return `Evalúa este guion como editor de contenido aplicando el Manual de guiones. NO des puntuaciones ni predicciones de viralidad o retención: da observaciones explicadas y mejoras concretas (reescrituras exactas).

GUION:\n${JSON.stringify(script)}
Duración objetivo: ${durationTarget} s (${script.lengthMode === 'largo' ? 'video largo' : 'video corto'}).
Hallazgos automáticos ya detectados (no los repitas, compleméntalos): ${localFindings.map((f) => f.text).join(' | ') || 'ninguno'}

CHECKLIST DE REFERENCIA:
${PRE_RECORD_CHECKLIST.map((c) => `- ${c}`).join('\n')}

Criterios: ${EVAL_CRITERIA.map((c) => `${c.id} (${c.name})`).join(', ')}.

Devuelve JSON:
{"criteria": [{"id": "id del criterio", "status": "ok|mejorable|problema", "observation": "qué ves y por qué importa", "suggestion": "cambio concreto o reescritura"}],
 "dropOffRisks": [{"section": índice de sección o -1 para el hook, "reason": "", "fix": ""}],
 "unverifiedClaims": [{"claim": "", "reason": ""}],
 "summary": "2-3 frases con lo más importante a mejorar"}`;
}

// Etapa de ideas (antes de aprobar): solo la idea en sí, como un post-it. Nada de título, gancho, pilar ni «por qué».
// lengthMode: 'corto' | 'largo' | '' (que la IA elija el que mejor le quede a cada idea).
export function ideasPrompt({ count, lengthMode = '', objective, topic, seed, existing = [], winners = [] }) {
  const fmt = lengthMode ? byId(LENGTH_MODES, lengthMode) : null;
  return `${seed ? `Parte de ESTA idea que anotó el equipo. Es el dolor, tema o contenido principal: respétalo.
IDEA DE PARTIDA: ${seed}
${count > 1 ? `Púlela y saca ${count} versiones distintas a partir de ella (la primera, la versión pulida de la original).` : 'Devuelve solo la versión pulida de la idea.'}` : `Propón ${count} ideas de video DISTINTAS entre sí para la marca.`}
Sigue los lineamientos de cómo crear contenido (método / manual de guiones) y los lineamientos de la marca (voz, temas, límites, productos reales).
${fmt ? `Formato: ${fmt.name} — ${fmt.desc} Cada idea tiene que dar para ese formato.` : `Formato: elige para cada idea el que mejor le quede: ${LENGTH_MODES.map((m) => m.name).join(' o ')}.`}
${objective ? `Objetivo: ${objective}.` : ''}
${topic ? `Tema o punto de partida: ${topic}` : ''}
${winners.length ? `Lo que ya funcionó en esta marca (para inspirarte, no para copiar): ${winners.join(' | ')}` : ''}
Parte de problemas o deseos reales del público, con sus palabras, no de lo que la marca quiere decir. Nada genérico.
${existing.length ? `NO repitas ni reformules estas ideas existentes: ${existing.slice(0, 40).map((t) => `"${t}"`).join(' | ')}` : ''}
ES SOLO LA IDEA, como un post-it: una o dos frases que digan de qué trata el video. NO escribas título, gancho, problema del espectador, pilar, objetivo, estructura, guion ni por qué funcionaría: eso se desarrolla después, cuando la idea se apruebe.
Devuelve JSON: {"ideas": [{"idea": "una o dos frases", "lengthMode": "corto|largo"}]}`;
}

// Etapa de desarrollo (idea ya aprobada): de la idea-post-it a la ficha completa, con las reglas del manual.
export function developIdeaPrompt({ idea, refs = [], lengthMode = 'corto', existing = [], winners = [] }) {
  const isLong = lengthMode === 'largo';
  return `Esta idea ya está APROBADA. Desarróllala en una ficha completa de video ${isLong ? 'LARGO (5–20 min)' : 'CORTO (15–90 s)'} SIN cambiar de qué trata.
IDEA: ${idea.title}
${refs.length ? `REFERENCIAS QUE ANOTÓ EL EQUIPO:\n${refs.map((r) => `- ${r}`).join('\n')}` : ''}
${winners.length ? `LO QUE YA FUNCIONÓ EN ESTA MARCA (resultados medidos):\n${winners.map((w) => `- ${w}`).join('\n')}
Si la idea se parece a alguno, dilo en "basedOn" y explica qué conserva y qué cambia en "keepChange".` : ''}
${isLong ? 'En video largo, el empaque es el TÍTULO + MINIATURA (primer cuadro/concepto visual) y una promesa que justifique 5–20 min.' : 'En el feed no hay título: el empaque es el PRIMER CUADRO (qué se ve en el segundo 0) y su texto en pantalla.'}
Reglas clave del manual:
- Parte del problema o duda real del público (sus palabras), no de lo que la marca quiere decir.
- Cumple el triángulo obligatorio (se entiende a qué te dedicas + entretenido + profesional) y el filtro de 3 preguntas.
- Nada genérico: incluye su "lens" (lente propia: qué postura, dato o ángulo poco dicho aporta la marca) y su "finalLine" (última frase memorable).
${existing.length ? `No la confundas con estas otras ideas de la marca: ${existing.slice(0, 30).map((t) => `"${t}"`).join(' | ')}` : ''}
${isLong ? '' : `Gancho de las 4 P en 3 s: ${HOOK_4P.map((p) => `${p.name} (${p.desc})`).join('; ')}. La prueba tiene que ser algo que la marca de verdad tiene.
Tipo de producción: ${PRODUCTION_TYPES.map((p) => `${p.id} (${p.name})`).join(', ')}. Elige el que la idea necesite para enseñar lo que promete.`}
"risk" dice sin rodeos qué podría fallar.
Devuelve JSON: {"title": "título interno", "topic": "", "lengthMode": "${lengthMode}", "pillar": "nombre del pilar o vacío", "audience": "", "problem": "con las palabras del público", "keyword": "palabra que usaría el público", "objective": "alcance|retencion|interaccion|confianza|comunidad|conversion", "funnel": "tofu|mofu|bofu|loyal", "contentType": "venta|familiaridad|memorable", "format": "id de estructura del catálogo de ${lengthMode}", "productionType": "${isLong ? 'cabeza' : 'cabeza|producto|animado'}", "difficulty": "facil|media|dificil", "experimental": false,
 "lens": "lente propia de la marca sobre este tema", "finalLine": "última frase memorable",
 "firstFrameText": "texto del primer cuadro o miniatura, ≤ 7 palabras", "firstFrameVisual": "qué se ve en el segundo 0 o miniatura: máx. 3 elementos, resultado ya enseñado",
 "variants": [{"text": "otra versión del texto del primer cuadro/título", "why": "por qué se quedaría este público"}],
 ${isLong ? '' : '"p4": {"promesa": "", "prueba": "", "plan": "", "persona": ""},'}
 "basedOn": "título del contenido que funcionó en el que se basa, o vacío", "keepChange": "qué conserva de lo que funcionó y qué cambia",
 "why": "por qué debería funcionar (hipótesis)", "risk": "qué podría fallar", "cta": "si el objetivo es vender: Comenta X y te mando…; si no, vacío"}`;
}

export function anglesPrompt({ idea, similar }) {
  return `Esta idea es muy parecida a otras ya registradas. Propón 4 enfoques NUEVOS que la diferencien (otra lente propia, otro problema, otra audiencia, otra estructura u otro patrón de hook).
IDEA: ${ideaSummary(idea)}
SIMILARES: ${similar.map((s) => `"${s.title}"`).join(' | ')}
Devuelve JSON: {"angles": [{"title": "", "problem": "", "format": "id de estructura", "hookIdea": "", "difference": "qué la hace distinta"}]}`;
}

export function researchPrompt({ topic, idea }) {
  return `Investiga el tema "${topic}" para preparar un video de la marca${idea ? ` (idea: ${idea.title})` : ''}.
Entrega en Markdown breve:
1. Preguntas frecuentes reales del público sobre el tema.
2. Mitos o errores comunes (indica la fuente si la tienes).
3. Datos verificables útiles, cada uno con su fuente. Si no tienes fuente, márcalo como "sin verificar".
4. Ángulos de video posibles (lente propia) con el patrón de hook sugerido.
5. Qué NO afirmar sin comprobar.`;
}

export function hooksPrompt({ idea, script, count = 6, layer }) {
  return `Genera ${count} hooks para este contenido con PATRONES DIFERENTES entre sí (${HOOK_PATTERNS.map((h) => h.id).join(', ')}).
${idea ? ideaSummary(idea) : ''}
${script ? `Promesa del guion: ${script.promise}\nDesarrollo resumido: ${(script.sections || []).map((s) => s.beat).join(' > ')}` : ''}
${layer ? `Enfócate en la capa ${layer}, pero incluye las otras.` : ''}
Reglas: primera frase directa, CERO ganchos vacíos ("espera a ver esto", "no vas a creer"), imagen potente en segundo 0, y cada hook debe poder cumplirse con el contenido. Para cada uno explica por qué funciona y qué riesgo tiene.
Devuelve JSON: {"hooks": [{"patternId": "", "narrado": "", "visual": "", "textual": "", "auditivo": "", "why": "", "risk": ""}]}`;
}

export function ctaPrompt({ idea, script, objective }) {
  const types = CTA_FOR_OBJECTIVE[objective] || CTA_TYPES.map((c) => c.id);
  return `Propón 5 CTA naturales para este video, conectados con lo que se acaba de ver, de tipos: ${types.join(', ')}.
${idea ? ideaSummary(idea) : ''}
${script ? `Cierre actual: ${script.sections?.at(-1)?.voice || ''}` : ''}
Si es venta/DM, prefiere CTA medible ("Comenta [PALABRA] y te mando el enlace").
Devuelve JSON: {"ctas": [{"type": "", "text": "", "why": ""}]}`;
}

export function copiesPrompt({ script, idea, platforms, spoken = '', credits = '' }) {
  const pl = platforms.map((p) => { const m = byId(PLATFORMS, p); return `${p} (${m?.name}; caption máx ${m?.maxCaption} caracteres; ${m?.hashtags?.join('–')} hashtags${m?.titleMax ? `; título ≤ ${m.titleMax}` : ''})`; }).join(', ');
  return `Escribe los textos de publicación para este video ya producido. Deben relacionarse con lo que se ve y se dice, conservar la voz de la marca y NO repetir literalmente el guion.
GUION FINAL: ${JSON.stringify({ title: script.title, hook: script.hook, promise: script.promise, sections: (script.sections || []).map((s) => s.voice), cta: script.cta })}
${spoken ? `LO QUE SE DIJO DE VERDAD EN EL VIDEO EDITADO (manda sobre el guion si no coinciden): ${String(spoken).slice(0, 3000)}` : ''}
${credits ? `CRÉDITOS OBLIGATORIOS (licencias de material de terceros): termina cada caption con una línea «Créditos: ${credits}». No la omitas ni la cambies.` : ''}
${idea?.keyword ? `Palabra clave para SEO interno de la plataforma: ${idea.keyword}` : ''}
Plataformas: ${pl}
Para cada plataforma da 2 variantes. Primera línea del caption = gancho escrito (no copia del hook hablado). Hashtags relevantes y específicos, no genéricos tipo #viral.
Devuelve JSON: {"copies": [{"platform": "id", "variant": 1, "title": "", "caption": "", "description": "", "ctaText": "", "hashtags": ["#..."], "coverText": "texto de portada ≤ 6 palabras"}]}`;
}

export function brandDocPrompt({ title, purpose, template, current }) {
  return `Redacta el documento de referencia "${title}" de la marca, en Markdown y en español.
Propósito del documento: ${purpose}

PLANTILLA (mantén exactamente estas cabeceras; las indicaciones entre <!-- --> explican qué va en cada sección y NO deben aparecer en tu respuesta):
${template}

${current ? `CONTENIDO ACTUAL DEL DOCUMENTO (consérvalo, ordénalo y compleméntalo; no borres información verificada):\n${current}\n` : ''}
Reglas:
- Usa SOLO la información de la marca y de sus otros documentos. No inventes datos, precios, casos ni testimonios.
- Donde falte información escribe un marcador concreto, p. ej. [COMPLETAR: precio del curso] o [VERIFICAR: años de experiencia].
- Frases concretas y accionables, listas cuando ayuden. Usa las palabras del cliente cuando las conozcas.
- Devuelve solo el documento en Markdown, empezando por "# ${title}". Sin explicaciones antes ni después.`;
}

export function insightsPrompt({ table, brandName }) {
  return `Analiza estos resultados agregados de ${brandName}. Son datos observacionales: NO confundas correlación con causalidad, considera el tamaño de muestra (n) y posibles factores de confusión (tema, plataforma, fecha, duración).
Recuerda: las vistas reales son quienes llegan al final; la retención a 3 s y al final definen el alcance.
DATOS (medianas por grupo):\n${table}
Devuelve JSON: {"observations": [{"pattern": "", "evidence": "", "confidence": "baja|media|alta", "confounders": ""}], "hypotheses": [{"hypothesis": "", "test": "cómo probarla variando una sola cosa"}], "nextIdeas": [{"title": "", "why": ""}], "caveats": ""}`;
}
