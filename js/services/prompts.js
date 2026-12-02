// Constructores de prompts (funciones puras; reciben el contexto ya filtrado por marca).
import {
  methodologyBrief, methodologyShort, methodologyForIdeas, methodologyForScript,
  KNOWLEDGE_LEVELS, HOOK_PATTERNS, CTA_FOR_OBJECTIVE,
  PLATFORMS, PRODUCTION_TYPES, GRAPHICS_PRESETS, HOOK_4P,
  CONTENT_TYPES,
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
    ? `{"patternId": "id de patrón", "narrado": "gancho 0:00-0:15 (promesa concreta + resultado + por qué verlo completo)", "visual": "qué se ve en el segundo 0", "textual": "texto en pantalla ≤ 7 palabras"}`
    : `{"patternId": "id de patrón", "narrado": "primera frase directa que deje claro de qué va el video (sin ganchos vacíos ni saludos)", "visual": "qué se ve en el segundo 0 (imagen potente que confirma lo que dices)", "textual": "texto en pantalla ≤ 7 palabras que refuerce el gancho"}`;
  const secRes = isLong
    ? ''
    : `, "resource": {"type": "id del catálogo de recursos o vacío", "what": "qué aparece, con las palabras exactas de la voz", "anchor": "1-4 palabras EXACTAS de la voz de esta sección donde entra"}`;
  return `{
 "title": "título interno corto",
 "lengthMode": "${lengthMode}",
 "structureId": "id de estructura",
 "contentType": "venta|familiaridad|memorable",
 "promise": "qué se lleva el espectador al terminar (una frase)",
 "finalLine": "última frase memorable (T6: final primero)",
 "hook": ${hookObj},
 "sections": [ {"act": "inicio|nudo|desenlace", "beat": "nombre del paso de la estructura", "voice": "texto hablado EXACTO, natural y continuo (1-3 frases que fluyan al leerse en voz alta, sin tiempos ni acotaciones)", "shot": "acamara|apoyo|pantalla", "visual": "CÓMO SE GRABA esta toma: encuadre + acción concreta frente a cámara", "onScreenText": "texto corto en pantalla o vacío", "peak": 0-3${secRes} } ],
 "cta": {"type": "comentarios|guardados|compartidos|seguidores|dm|web|info|venta", "text": "cierre natural con identidad breve de la marca + llamado a la acción o pregunta abierta", "visual": "cómo se graba el cierre"},
 "verify": [ {"claim": "afirmación con cifra o dato a confirmar", "reason": "por qué verificar"} ],
 "prep": "qué tener listo antes de grabar (1-2 frases)",
 "shotList": [ {"type": "acamara|apoyo", "what": "toma concreta a grabar", "angle": "encuadre/ángulo", "where": "dónde se graba"} ]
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

// Referencias de ritmo y estilo oral real (Resuelve Estudio): NO copiar tema ni marca, SÍ imitar naturalidad, ritmo, concreción y estructura.
export const SHORT_SCRIPT_EXAMPLES = `ESTILO Y NIVEL DE CALIDAD OBLIGATORIO (imita ESTE ritmo oral, claridad y concreción; NUNCA copies el tema ni la marca de estos ejemplos):

Ejemplo A (Dolor → Solución / Diagnóstico):
- Gancho: «¿Te gustaría saber por qué tienes un vídeo así y otro así? Probablemente es porque no estás aplicando la regla del 80/20.»
- Desarrollo: «Cuando planifiques el mes, divídelo así: un 80% de contenido seguro y un 20% experimental. Puede que ahora estés cometiendo uno de estos dos errores. Primero: diseñas un calendario donde todos los vídeos vistos juntos tienen sentido. El problema es que nadie los ve juntos: cada persona ve un vídeo suelto y no entiende nada. El segundo error es justo lo contrario: improvisar el mismo día, y así nunca sabes por qué algo funciona. Entonces, ¿qué deberías hacer? Entra a tu perfil, mira qué vídeos han funcionado mejor y haz la mayoría parecidos a ese. Pero ¿y el 20%? Mitad promoción y mitad formatos nuevos.»
- Cierre: «Si tus vídeos pasan este filtro, funcionan. Somos [Marca] y si quieres ver ejemplos reales, los tienes en el perfil.»

Ejemplo B (Lo que no haría / Lista con concreción, sin relleno):
- Gancho: «Cinco cosas que no volvería a hacer si empezara desde cero después de subir más de 4.000 vídeos.»
- Desarrollo: «Evitar salir en cámara. Si te da vergüenza, empieza con voz en off y planos por encima. Pero si sales en cámara consigues más autoridad y te reconocen antes. Segundo: esperar a tener el material perfecto. Lo único imprescindible es una ventana; no necesitas ni cámara cara ni mil focos. Tercero: grabar 50 veces la misma frase. Nadie nota la diferencia y casi siempre la primera es la mejor. Y como punto extra: pensar que todo el mundo ya vio lo que dijiste hace 6 meses. Repetirlo está bien, casi nadie se acuerda.»
- Cierre: «Soy [Nombre] de [Marca], y hace 3 años empecé a hacer esto para empresas. ¿Cuál de estos errores cometías tú?»

Ejemplo C (Prueba / Mostrar > decir / Directo al grano):
- Gancho: «Si te pasa esto, tu café está quemado.» (Visual: café saliendo oscuro y burbujeando en la cafetera italiana)
- Desarrollo: «Puede que lo hayas prensado con una cuchara pensando que así sale más fuerte. Pero lo único que consigues es que el agua tarde el doble en subir y queme el grano. Por lo tanto, el truco es justo al revés: llena el filtro al ras sin apretar, pon agua ya caliente en la base y retíralo del fuego en cuanto empiece a salir.»
- Cierre: «Prueba esto mañana y dime si no cambia por completo. Somos [Marca], tostadores de café de especialidad.»`;

export const ANTI_AI_RULES = `PROHIBIDO SONAR A IA O A ANUNCIO (si aparece algo de esto, el guion NO sirve):
- PROHIBIDO empezar con: «¿Alguna vez te has preguntado…?», «¿Cansado de…?», «En el mundo actual…», «¿Quieres llevar tu X al siguiente nivel?», «Descubre el secreto…», «Hola a todos», «Bienvenidos», «En el video de hoy…», «Espera a ver esto», «No vas a creer…».
- PROHIBIDO usar frases de anuncio cursi o relleno vacío: «¡No esperes más!», «¡Transforma tu vida!», «Y eso no es todo…», «Es fundamental recordar que…», «Cabe destacar…».
- PROHIBIDO escribir como lista robótica de frases telegráficas sin conexión. Las secciones deben leerse de corrido como una persona real explicándole algo útil a un amigo, usando conectores orales reales («El problema es que…», «Pero ¿por qué pasa esto?», «Entonces, ¿qué haces?», «Por eso…», «Fíjate en esto:»).
- PROHIBIDO dar consejos obvios o genéricos que diría cualquiera que no conoce el oficio. Da el detalle real, el error concreto o la prueba visible en cámara (mostrar > decir).`;

// Lineamientos para que el guion salga LISTO PARA GRABAR (incluye consejos de grabación de creadores:
// hablar natural, alternar tomas a cámara y de apoyo, enseñar el proceso real y planear las tomas).
export const RECORDING_GUIDE = `GUION LISTO PARA GRABAR (obligatorio):
- Escribe el texto EXACTO que se dice en voz alta: como nota de voz a un amigo (prueba de los 11 años: claro, directo, sin tecnicismos innecesarios ni tono de anuncio).
- Cada video se entiende solo: en 1 frase orgánica (tras el gancho o en el cierre) queda claro quién eres y qué haces, aunque sea la primera vez que te ven.
- Nada de relleno: si una frase se puede quitar y se entiende igual, quítala (T3).
- NO pongas tiempos, minutos ni segundos dentro del guion ni en los textos ("en el segundo 5 dices…" está prohibido). Solo lo que se dice y cómo se graba.
- Cada bloque es UNA toma clara: "shot" = acamara (A-roll: hablando a cámara), apoyo (B-roll: mostrando el proceso real mientras la voz va encima) o pantalla (captura, gráfico o texto). Alterna a cámara y apoyo para sostener la atención.
- En "visual" indica una acción concreta frente a cámara (abrir, comparar, señalar el fallo, mostrar el antes/después) + encuadre (plano medio, detalle, cenital, cámara en mano). Nada de descripciones vagas como «persona sonriendo con energía».
- "shotList" = lista práctica de tomas a grabar (primero a cámara, luego apoyo de 3-6 s), solo con cosas que la marca puede grabar de verdad.
- "prep" = qué tener listo antes de grabar.`;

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
- Organiza "sections" como capítulos/bloques: Gancho (promesa + resultado + por qué verlo completo) + Credencial breve + Mapa de partes + Capítulos (cada uno con mini-gancho, ejemplo real, reinicio de atención y transición con PERO / POR LO TANTO) + CTA intermedio tras entregar valor + Clímax al final + Cierre (resumen 1–2 frases + CTA + pregunta abierta).
- La última frase ("finalLine") debe ser memorable y digna de compartir.`
    : `- Video CORTO (${sec} s ≈ ${words.approx} palabras habladas en total; rango ${words.range} palabras). No escribas un guion enano de 40 palabras si el objetivo son 45–60 s, ni uno eterno de 250.
- Gancho (primeros 3 s): primera frase directa que nombra el problema, duda o prueba; sin saludos ni ganchos vacíos. El primer cuadro ("hook.visual") muestra el resultado o el problema en acción, no solo una cara hablando.
- Ritmo irregular (T4): mezcla frases cortas de impacto (5–8 palabras) con frases naturales explicativas (12–18 palabras). Nunca escribas como telegrama ni como redacción escolar.
- Cierre ("finalLine" + "cta"): remata con una frase clara que resuma la lección o abra conversación + identidad breve de la marca + un solo CTA natural (si es venta, medible: «Comenta [PALABRA] y te mando…»; si no, pregunta abierta o seguir).`;

  const schema = scriptSchemaFor(mode);

  return `Convierte esta idea en ${versions > 1 ? `${versions} versiones REALMENTE DISTINTAS de guion (distinta estructura, distinto gancho y distinto ángulo — no la misma redacción cambiada de palabras)` : 'un guion'} para ${platformName(platform)} en formato ${mode.toUpperCase()}.

IDEA:
${ideaSummary(idea, pillar)}

PARÁMETROS DEL USUARIO:
${formatInstructions}
- Nivel de conocimiento: ${lvl.name} → ${lvl.rules}
- Estructura: ${st ? `${st.id} (${st.name}: ${st.beats.join(' > ')})` : `elige la más adecuada del catálogo de ${mode}`}.
${pat ? `- Patrón de hook elegido: ${pat.id} (${pat.name} — "${pat.template}").` : '- Elige el patrón de hook más efectivo del catálogo (prohibidos ganchos vacíos).'}
${effType ? `- Tipo de contenido: ${byId(CONTENT_TYPES, effType)?.name || effType}.` : ''}
${effLens ? `- Lente propia / postura del creador (T7): ${effLens}` : '- Aplica lente propia (T7): di algo concreto que la experiencia de la marca sabe y casi nadie dice.'}
${effFinal ? `- Final primero / última frase deseada (T6): "${effFinal}" (construye el guion hacia ese cierre).` : '- Aplica final primero (T6): define primero la última frase en "finalLine" y dirige todo el guion hacia ella.'}
- CTA recomendado para el objetivo: ${ctaHint || 'el más natural para el contenido'}.
- Conecta las secciones usando PERO / POR LO TANTO (T1: contexto ↔ conflicto), abriendo preguntas que responde el siguiente bloque, nunca solo "y entonces".
- Marca con "peak" (1-3) los momentos de mayor interés; ordénalos de menor a mayor hasta el final (T2).

${isLong ? '' : SHORT_SCRIPT_EXAMPLES}

${ANTI_AI_RULES}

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
  const keep = 'Mantén intacto todo lo que no se pide cambiar. Conserva la conexión PERO / POR LO TANTO, el ritmo irregular y el tono de nota de voz a un amigo (PROHIBIDO sonar a IA o a anuncio). Devuelve el guion COMPLETO con el mismo esquema JSON.';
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

// Análisis auxiliar opcional de una idea manual: evalúa afinidad con la marca y propone siempre una mejora.
export function analyzeIdeaPrompt({ text, refs = [] } = {}) {
  return `Evalúa qué tan afín es esta idea de video con la marca, su público, sus pilares y sus lineamientos.
IDEA PROPUESTA:
${text}
${refs.length ? `\nREFERENCIAS INCLUIDAS:\n${refs.map((r) => `- ${r}`).join('\n')}` : ''}

Instrucciones:
- Responde con claridad si SÍ es afín ("afin": true) o NO es afín ("afin": false) con la marca.
- Explica en 1-2 frases directas por qué sí o por qué no encaja ("razon").
- SIEMPRE propón una opción concreta de cómo mejorar la redacción o el enfoque de la idea ("mejora", 1-2 frases listas como post-it; si no era afín, reenfócala para que sí conecte con la marca y su público).
- Explica brevemente qué mejora esa propuesta ("enfoque").
Devuelve JSON: {"afin": true, "razon": "por qué sí o no es afín con la marca", "mejora": "versión mejorada de la idea como post-it", "enfoque": "qué cambia o mejora respecto a la original"}`;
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

export function researchPrompt({ topic, idea }) {
  return `Investiga el tema "${topic}" para preparar un video de la marca${idea ? ` (idea: ${idea.title})` : ''}.
Entrega en Markdown breve:
1. Preguntas frecuentes reales del público sobre el tema.
2. Mitos o errores comunes (indica la fuente si la tienes).
3. Datos verificables útiles, cada uno con su fuente. Si no tienes fuente, márcalo como "sin verificar".
4. Ángulos de video posibles (lente propia) con el patrón de hook sugerido.
5. Qué NO afirmar sin comprobar.`;
}

export function inspirationPrompt({ query = '', platform = 'both', brandName = '', sector = '', pillars = [] } = {}) {
  const platText = platform === 'tiktok' ? 'TikTok'
    : platform === 'instagram' ? 'Instagram Reels'
    : 'TikTok e Instagram Reels';
  return `Busca videos, formatos y temáticas reales en ${platText} que estén funcionando bien y sean relevantes para la marca "${brandName}"${sector ? ` (sector: ${sector})` : ''}.
${query ? `Búsqueda / tema específico: "${query}".` : 'Enfócate en los temas, dolores del público y pilares de la marca.'}
${pillars.length ? `Pilares de contenido de la marca: ${pillars.join(', ')}.` : ''}
Reglas:
- Busca videos concretos en ${platText} (site:tiktok.com y/o site:instagram.com/reel) con ganchos fuertes, buen formato visual o alta interacción.
- NUNCA inventes URLs: incluye "url" SOLO si aparece verificada en los resultados de búsqueda; si no tienes URL exacta, déjala como "" y escribe una buena "searchQuery" para encontrar ese tipo de video en la plataforma.
- Para cada referencia explica en 1 frase por qué funciona ("whyItWorks") y propone 1 idea concreta adaptada a la marca ("adaptationIdea", lista como post-it sin copiar).
- Propón también 4-6 búsquedas específicas ("searchQueries") con su hashtag sugerido para que el equipo explore directamente en ${platText}.
Devuelve JSON: {"videos": [{"title": "tema o gancho del video", "platform": "tiktok|instagram", "creator": "@cuenta o vacío", "url": "URL real o vacío", "searchQuery": "búsqueda concreta en la plataforma", "whyItWorks": "por qué engancha o funciona", "adaptationIdea": "idea concreta adaptada a la marca"}], "searchQueries": [{"query": "frase de búsqueda", "platform": "tiktok|instagram|both", "hashtag": "etiquetaSinNumeral"}]}`;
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
