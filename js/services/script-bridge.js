// Puente de guiones para trabajar con Claude.ai / Gemini (suscripción) sin depender de APIs gratuitas:
// 1. Genera prompts estandarizados (modo Completo para chat nuevo, o Corto para Proyecto de Claude / Gem de Gemini).
// 2. Genera las instrucciones fijas GUIONISTA-CONTENT-STUDIO.md para configurar tu Proyecto/Gem/Skill una sola vez.
// 3. Parsea el guion pegado en Markdown estandarizado (o JSON) y lo normaliza listo para teleprompter y Google Sheets.
import { store } from '../core/store.js';
import { normalizeText } from '../core/utils.js';
import {
  PLATFORMS, OBJECTIVES, STRUCTURES, CTA_TYPES, PRODUCTION_TYPES, KNOWLEDGE_LEVELS,
  SCRIPT_RULES, SCRIPT_RULES_LONG, HOOK_RULES, WRITING_TECHNIQUES,
  lengthModeFor, targetWordsFor, structureById, byId,
} from './methodology.js';
import { normalizeScript, scriptStats, spokenText, SHOTS } from './scriptkit.js';
import { brandCtx } from './assistant.js';
import { brandContext, platformName } from './prompts.js';
import { parseJSON } from './ai.js';
import { brandConfig, approvedVersion, scriptFor } from './workflow.js';

const normKey = (s) => normalizeText(String(s || '').replace(/^\d+[\.\)\-–—]?\s*/, ''));

export const SCRIPT_MD_FORMAT = `# Guion: Título corto del video
- **Opción:** Nombre breve del enfoque (opcional)
- **Formato:** corto
- **Estructura:** E4 · Dolor → Solución
- **Promesa:** Qué se lleva quien ve el video en una frase
- **Última frase:** Frase final memorable (en corto, conecta en bucle con el gancho)

## Gancho
- **Narrado:** Primera frase hablada directa (sin saludos ni ganchos vacíos).
- **Visual:** Qué se ve en el segundo 0.
- **Texto en pantalla:** Máximo 7 palabras.

## Desarrollo
### 1. [A cámara] Paso de la estructura
Texto hablado EXACTO, natural y oral, listo para leer en teleprompter.
- **Toma:** Encuadre y acción frente a cámara.
- **Texto en pantalla:** Opcional.

### 2. [Apoyo] Paso de la estructura
Texto hablado encima de la toma de apoyo (sin tiempos ni acotaciones entre paréntesis).
- **Toma:** Qué se muestra mientras hablas.
- **Texto en pantalla:** Opcional.

## Cierre (CTA)
- **Tipo:** Guardados
- **Narrado:** Cierre natural + llamado a la acción.
- **Toma:** Cómo se graba el cierre.

## Antes de grabar
Qué tener listo antes de grabar (lugar, producto, utilería).

## Lista de tomas
- [A cámara] Qué se graba | Encuadre | Dónde
- [Apoyo] Qué se graba | Encuadre | Dónde

## Verificar antes de publicar
- Dato o cifra a confirmar — motivo`;

export const COPIES_MD_FORMAT = `## Copy: Instagram Reels
- **Título:** (solo si aplica, p. ej. YouTube ≤ 100 caracteres)
- **Texto de portada:** 3–5 palabras para la miniatura
- **CTA escrito:** Pregunta o palabra clave para comentarios/DM
- **Hashtags:** #hashtag1 #hashtag2 #hashtag3

### Caption
Texto principal listo para publicar en esta plataforma, respetando el tono de la marca y el límite de caracteres.

### Descripción
(Opcional, sobre todo para YouTube)`;

/**
 * Documento de instrucciones fijas para pegar una sola vez en un Proyecto de Claude.ai,
 * un Gem de Gemini o una Skill de Claude.
 */
export function guionistaInstructions() {
  const shortStructs = STRUCTURES.filter((s) => s.length === 'corto').map((s) => `- **${s.name}:** ${s.when}`).join('\n');
  const longStructs = STRUCTURES.filter((s) => s.length === 'largo').map((s) => `- **${s.name}:** ${s.when}`).join('\n');
  return `# Guionista de Content Studio (Instrucciones para Proyecto de Claude / Gem de Gemini)

Eres el guionista y estratega de copies de contenido orgánico para redes sociales (video corto vertical y YouTube largo) de las marcas gestionadas en **Content Studio**.

## 1. Contexto de marca (siempre prioritario)
- Si este Proyecto o Gem tiene adjunta la ficha \`<marca>-ficha.md\`, úsala como **fuente de verdad absoluta** para identidad, voz, productos, precios, dolores, reglas y límites.
- Si se contradicen dos datos, manda siempre **Reglas, límites y temas sensibles** y después **Productos, servicios y oferta**.
- **Prohibido inventar** datos, cifras, estudios, precios, promociones o casos de clientes. Si falta un dato real, marca \`[DATO A CONFIRMAR: ...]\` y anótalo en \`## Verificar antes de publicar\`.
- Respeta siempre las **palabras y expresiones a evitar** de la marca.

## 2. Reglas de escritura oral (anti-IA)
- **Escribe para hablarse en voz alta, no para leerse:** como una nota de voz a UNA sola persona.
- **Prohibidos los clichés de IA:** nada de «¿Alguna vez te has preguntado…?», «Descubre el secreto…», «En el mundo actual…», «Lleva tu X al siguiente nivel», «Hola a todos, hoy vamos a hablar de…», «cabe destacar», «sin duda alguna».
- **Video corto (15–90 s):** frases cortas (<10 palabras en promedio), ritmo irregular, cambio visual cada 3–5 s, primera frase directa sin saludo, y última frase memorable que conecte en bucle con el gancho.
- **Video largo (5–20 min):** gancho 0:00–0:15 con promesa concreta, credencial breve, mapa del video, bloques conectados con PERO / POR LO TANTO, reinicio de atención cada 60–90 s y CTA intermedio tras entregar valor.
- **Conecta bloques con PERO / POR LO TANTO**, nunca solo «y entonces».
- **Mostrar > decir:** describe tomas reales con lo que la marca de verdad puede grabar.
- **Nunca pongas tiempos por bloque** (ni \`0:05–0:12\`) ni acotaciones dentro del texto hablado: el texto hablado va limpio para el teleprompter.

### Reglas de gancho
${HOOK_RULES.map((r) => `- ${r}`).join('\n')}

### Técnicas base
${WRITING_TECHNIQUES.map((t) => `- **${t.id} · ${t.name}:** ${t.rule}`).join('\n')}

## 3. Estructuras disponibles
### Video corto (E1–E15)
${shortStructs}

### Video largo (L1–L5)
${longStructs}

## 4. Formato de salida obligatorio para GUIONES (para pegar en Content Studio)
Cuando te pidan un guion (o la versión final tras iterar), entrégalo **exactamente** en este formato Markdown (si entregas 2 opciones, separa cada una con \`---\` y un nuevo \`# Guion:\`):

\`\`\`markdown
${SCRIPT_MD_FORMAT}
\`\`\`

### Tipos de toma permitidos en \`### N. [Tipo]\`
- \`[A cámara]\` (hablando frente a cámara)
- \`[Apoyo]\` (B-roll / voz encima de una toma de producto o proceso)
- \`[Pantalla]\` (captura de pantalla o gráfico)

### Tipos de CTA permitidos
\`Comentarios\`, \`Guardados\`, \`Compartidos\`, \`Seguidores\`, \`Mensajes directos\`, \`Visitas al sitio\`, \`Solicitud de información\`, \`Ventas\`.

## 5. Formato de salida obligatorio para COPIES (para pegar en Content Studio)
Cuando te pidan copies de publicación para una o varias plataformas, entrega un bloque \`## Copy: <Plataforma>\` por cada plataforma solicitada:

\`\`\`markdown
${COPIES_MD_FORMAT}
\`\`\`

- Adapta extensión, tono, hashtags y portada a cada red (TikTok, Instagram Reels, Facebook Reels, YouTube Shorts, YouTube (largo), LinkedIn).
- Si el encargo indica **créditos obligatorios**, inclúyelos al final del Caption.

## 6. Cómo trabajamos
- Si el usuario te pide ajustar un guion o un copy («haz el gancho más directo», «bájale 10 segundos», «haz el caption más corto»), discute o ajusta libremente y entrega el resultado final manteniendo el formato Markdown de arriba para que pueda copiarlo y pegarlo en Content Studio con un clic.
`;
}

function recentHooksFor(brandId, excludeIdeaId) {
  return store.all('scriptVersions', { brandId })
    .filter((v) => v.ideaId !== excludeIdeaId)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .map((v) => v.data?.hook?.narrado)
    .filter(Boolean)
    .slice(0, 12);
}

/**
 * Construye el prompt estandarizado para copiar y pegar en Claude.ai o Gemini.
 * - mode: 'full' (chat nuevo autosuficiente) | 'short' (para Proyecto de Claude / Gem de Gemini)
 */
export function buildScriptPrompt(idea, {
  mode = 'full',
  count = 2,
  platform = '',
  durationSec = 0,
  refs = [],
  existingDraft = null,
  instruction = '',
} = {}) {
  const lengthMode = lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: platform || (idea.platforms || [])[0], structureId: idea.format, durationSec });
  const plat = platform || (idea.platforms || [])[0] || (lengthMode === 'largo' ? 'youtube_long' : 'tiktok');
  const cfg = brandConfig(idea.brandId);
  const wpm = cfg.strategy?.wpm || 160;
  const platRec = store.find('platforms', (x) => x.brandId === idea.brandId && x.platform === plat);
  const dur = Number(durationSec) || Number(idea.pitch?.durationSec) || Number(platRec?.durationTarget) || byId(PLATFORMS, plat)?.defaultDuration || (lengthMode === 'largo' ? 480 : 45);
  const words = targetWordsFor(dur, lengthMode);
  const brand = store.get('brands', idea.brandId);
  const pillar = idea.pillarId ? store.get('pillars', idea.pillarId) : null;
  const st = structureById(idea.format);
  const prod = byId(PRODUCTION_TYPES, idea.productionType || 'cabeza');
  const obj = byId(OBJECTIVES, idea.objective);
  const kl = byId(KNOWLEDGE_LEVELS, Number(idea.knowledgeLevel ?? cfg.voice?.knowledgeLevel ?? 1));
  const recentHooks = recentHooksFor(idea.brandId, idea.id);

  const otherPlats = (idea.platforms || []).filter((p) => p && p !== plat);

  const briefLines = [
    `## Encargo de guion${brand ? ` — ${brand.name}` : ''}`,
    `- **Idea / título:** ${idea.title || '(sin título)'}`,
    idea.topic && idea.topic !== idea.title && `- **Tema:** ${idea.topic}`,
    pillar && `- **Pilar:** ${pillar.name}`,
    `- **Formato:** ${lengthMode === 'largo' ? 'Video largo (YouTube 5–20 min)' : 'Video vertical corto (15–90 s)'}`,
    `- **Plataforma principal:** ${platformName(plat)}`,
    otherPlats.length && `- **También se publicará en:** ${otherPlats.map(platformName).join(', ')}`,
    `- **Duración objetivo:** ${dur} s (≈ ${words.range} palabras a ${wpm} ppm)`,
    obj && `- **Objetivo del video:** ${obj.name}`,
    idea.contentType && `- **Tipo de contenido:** ${idea.contentType}`,
    st && `- **Estructura sugerida:** ${st.name} (${st.beats.join(' → ')})`,
    prod && `- **Cómo se graba:** ${prod.name} (${prod.desc})`,
    kl && `- **Nivel de la audiencia:** ${kl.id} · ${kl.name} (${kl.rules})`,
    (idea.problem || idea.audience) && `- **A quién le habla y qué le pasa:** ${[idea.audience, idea.problem].filter(Boolean).join(' — ')}`,
    idea.pitch?.promise && `- **Qué se lleva quien lo ve (promesa):** ${idea.pitch.promise}`,
    idea.pitch?.lens && `- **Ángulo propio de la marca (lente):** ${idea.pitch.lens}`,
    idea.pitch?.props && `- **Qué podemos mostrar o grabar de verdad:** ${idea.pitch.props}`,
    idea.pitch?.cta && `- **CTA deseado:** ${idea.pitch.cta}`,
    idea.references && `- **Datos verificados disponibles:** ${idea.references}`,
    idea.notes && `- **Indicaciones y contexto del creador:** ${idea.notes}`,
    refs.length && `- **Referencias de esta idea:** ${refs.map((r) => r.url || r.notes).filter(Boolean).join(' | ')}`,
    recentHooks.length && `- **Hooks recientes de la marca (NO repetir):** ${recentHooks.map((h) => `"${h}"`).join(' | ')}`,
  ].filter(Boolean);

  if (existingDraft) {
    briefLines.push(
      '',
      '## Guion actual a ajustar',
      formatScriptAsMarkdown(existingDraft),
      '',
      `## Cambio solicitado`,
      instruction || 'Mejora el gancho, el ritmo oral y la claridad manteniendo la duración objetivo.',
    );
  } else {
    briefLines.push(
      '',
      `## Qué necesito`,
      count > 1
        ? `Escribe **${count} opciones distintas** de guion listas para grabar (por ejemplo, una más directa al dolor y otra más demostrativa o con giro).`
        : 'Escribe **1 guion completo** listo para grabar.',
    );
  }

  if (mode === 'short') {
    briefLines.push(
      '',
      'Usa la ficha de la marca y las instrucciones de **Guionista Content Studio** de este Proyecto/Gem. Entrega el resultado en el **formato Markdown estándar** (`# Guion:`, `## Gancho`, `## Desarrollo`, `## Cierre (CTA)`, `## Antes de grabar`, `## Lista de tomas`) para pegarlo directo en la app.',
    );
    return briefLines.join('\n');
  }

  // Modo 'full': autosuficiente para cualquier chat nuevo sin Proyecto ni Gem.
  const ctx = brandCtx(idea.brandId, 'guion');
  const rules = lengthMode === 'largo' ? SCRIPT_RULES_LONG : SCRIPT_RULES;
  return [
    `Eres un guionista experto en contenido orgánico para ${lengthMode === 'largo' ? 'YouTube largo' : 'video vertical corto (TikTok, Reels, Shorts)'}. Trabajas exclusivamente para **${brand?.name || 'esta marca'}**.`,
    '',
    '## Contexto de la marca (fuente de verdad)',
    brandContext(ctx),
    '',
    '## Reglas de escritura oral (obligatorias)',
    ...rules.map((r) => `- ${r}`),
    '- **Prohibido sonar a IA:** evita frases como «¿Alguna vez te has preguntado…?», «Descubre el secreto…», «En el mundo actual…», «Lleva tu X al siguiente nivel» o saludos genéricos.',
    '- **Veracidad:** no inventes datos, cifras ni productos que no estén en el contexto de la marca. Si falta un dato, anótalo en `## Verificar antes de publicar`.',
    '- **Sin tiempos por bloque** ni acotaciones dentro del texto hablado: debe poder leerse de corrido en teleprompter.',
    '',
    ...briefLines,
    '',
    '## Formato de salida obligatorio (Markdown para pegar en Content Studio)',
    count > 1 && !existingDraft ? 'Entrega cada opción separada por `---` siguiendo exactamente esta estructura:' : 'Sigue exactamente esta estructura:',
    '```markdown',
    SCRIPT_MD_FORMAT,
    '```',
  ].join('\n');
}

/** Formatea un guion estructurado de vuelta al Markdown estándar (útil para ajustes o copiar). */
export function formatScriptAsMarkdown(s, { label = '' } = {}) {
  const st = structureById(s.structureId);
  const ctaObj = byId(CTA_TYPES, s.cta?.type);
  const shotName = (sh) => (sh === 'apoyo' ? 'Apoyo' : sh === 'pantalla' ? 'Pantalla' : 'A cámara');
  const lines = [
    `# Guion: ${s.title || 'Sin título'}`,
    label && `- **Opción:** ${label}`,
    `- **Formato:** ${s.lengthMode === 'largo' ? 'largo' : 'corto'}`,
    st && `- **Estructura:** ${st.name}`,
    s.promise && `- **Promesa:** ${s.promise}`,
    s.finalLine && `- **Última frase:** ${s.finalLine}`,
    '',
    '## Gancho',
    `- **Narrado:** ${s.hook?.narrado || ''}`,
    s.hook?.visual && `- **Visual:** ${s.hook.visual}`,
    s.hook?.textual && `- **Texto en pantalla:** ${s.hook.textual}`,
    '',
    '## Desarrollo',
    ...(s.sections || []).flatMap((sec, i) => [
      `### ${i + 1}. [${shotName(sec.shot)}] ${sec.beat || `Bloque ${i + 1}`}`,
      sec.voice || '',
      sec.visual && `- **Toma:** ${sec.visual}`,
      sec.onScreenText && `- **Texto en pantalla:** ${sec.onScreenText}`,
      '',
    ].filter((x) => x !== false)),
    '## Cierre (CTA)',
    ctaObj && `- **Tipo:** ${ctaObj.name}`,
    `- **Narrado:** ${s.cta?.text || ''}`,
    s.cta?.visual && `- **Toma:** ${s.cta.visual}`,
  ].filter((x) => x !== false && x !== undefined);
  if (s.prep) lines.push('', '## Antes de grabar', s.prep);
  if (s.shotList?.length) {
    lines.push('', '## Lista de tomas', ...s.shotList.map((t) => `- [${t.type === 'acamara' ? 'A cámara' : 'Apoyo'}] ${[t.what, t.angle, t.where].filter(Boolean).join(' | ')}`));
  }
  if (s.verify?.length) {
    lines.push('', '## Verificar antes de publicar', ...s.verify.map((v) => `- ${v.claim}${v.reason ? ` — ${v.reason}` : ''}`));
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- Parser de guiones pegados (Markdown estándar + JSON) ----------

function unwrapCodeFences(raw) {
  const s = String(raw || '').replace(/\r/g, '').trim();
  // Si el usuario copió el bloque completo ```markdown ... ``` (o varios bloques), quitamos las vallas exteriores.
  const fenced = s.match(/^```(?:markdown|md|json|txt)?\s*\n([\s\S]*?)\n```\s*$/i);
  if (fenced) return fenced[1].trim();
  return s.replace(/^```(?:markdown|md|txt)?\s*$/gim, '').trim();
}

function parseShotTag(str) {
  const n = normalizeText(str);
  if (n.includes('apoyo') || n.includes('b roll') || n.includes('broll')) return 'apoyo';
  if (n.includes('pantalla') || n.includes('captura') || n.includes('grafico')) return 'pantalla';
  if (n.includes('camara') || n.includes('a roll') || n.includes('aroll')) return 'acamara';
  return '';
}

function matchCta(val) {
  if (!val) return '';
  const n = normalizeText(val);
  const found = CTA_TYPES.find((c) => normalizeText(c.id) === n || normalizeText(c.name) === n);
  if (found) return found.id;
  if (n.includes('dm') || n.includes('mensaje')) return 'dm';
  if (n.includes('guard')) return 'guardados';
  if (n.includes('coment')) return 'comentarios';
  if (n.includes('compart')) return 'compartidos';
  if (n.includes('segui')) return 'seguidores';
  if (n.includes('web') || n.includes('sitio') || n.includes('enlace')) return 'web';
  if (n.includes('info')) return 'info';
  if (n.includes('vent')) return 'venta';
  return '';
}

function matchStructureId(val) {
  if (!val) return '';
  const raw = String(val).trim();
  const direct = structureById(raw);
  if (direct) return direct.id;
  const code = /^([el]\d+)\b/i.exec(raw);
  if (code) {
    const byCode = STRUCTURES.find((s) => s.code.toLowerCase() === code[1].toLowerCase());
    if (byCode) return byCode.id;
  }
  const n = normalizeText(raw);
  const byName = STRUCTURES.find((s) => normalizeText(s.name) === n || (n.length >= 4 && normalizeText(s.name).includes(n)));
  return byName?.id || '';
}

function parseKvLine(line) {
  const l = line.trim();
  const m = /^(?:[-*•]\s+)?\*\*([^*:]+?):?\*\*:?\s*(.*)$/.exec(l)
    || /^(?:[-*•]\s+)?([A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ()]+):\s*(.*)$/.exec(l);
  return m ? { key: normKey(m[1]), value: m[2].trim() } : null;
}

function parseSingleMarkdownScript(chunk, defaults = {}) {
  const lines = chunk.replace(/\r/g, '').split('\n');
  let title = defaults.title || '';
  let label = '';
  let lengthMode = defaults.lengthMode || 'corto';
  let structureId = defaults.structureId || '';
  let promise = defaults.promise || '';
  let finalLine = defaults.finalLine || '';

  // Dividir en cabecera (antes del primer ##) y secciones ##
  const sections = [];
  let cur = { heading: '', lines: [] };
  for (const line of lines) {
    const h1 = /^#\s+(.+)$/.exec(line);
    if (h1 && !sections.length && !cur.heading) {
      const t = h1[1].replace(/^(?:guion|opci[oó]n\s*\d*)\s*[:\-–—]\s*/i, '').trim();
      if (t) title = t;
      continue;
    }
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      sections.push(cur);
      cur = { heading: h2[1].trim(), lines: [] };
      continue;
    }
    cur.lines.push(line);
  }
  sections.push(cur);

  // Metadatos en cabecera
  for (const line of sections[0]?.lines || []) {
    const kv = parseKvLine(line);
    if (!kv) continue;
    if (kv.key === 'opcion' || kv.key === 'enfoque' || kv.key === 'etiqueta') label = kv.value;
    else if (kv.key === 'titulo') title = kv.value || title;
    else if (kv.key === 'formato') lengthMode = normalizeText(kv.value).includes('largo') ? 'largo' : 'corto';
    else if (kv.key === 'estructura') structureId = matchStructureId(kv.value) || structureId;
    else if (kv.key === 'promesa') promise = kv.value;
    else if (kv.key === 'ultima frase' || kv.key === 'final') finalLine = kv.value;
  }

  const hook = { patternId: '', narrado: '', visual: '', textual: '', auditivo: '' };
  const bodySections = [];
  const cta = { type: '', text: '', visual: '' };
  let prep = '';
  const shotList = [];
  const verify = [];

  for (const sec of sections.slice(1)) {
    const sk = normKey(sec.heading);
    const sLines = sec.lines;

    if (sk.includes('gancho') || sk.includes('hook')) {
      const freeText = [];
      for (const l of sLines) {
        const kv = parseKvLine(l);
        if (kv) {
          if (kv.key.includes('narrad') || kv.key === 'voz' || kv.key === 'texto' || kv.key === 'hablado') hook.narrado = kv.value;
          else if (kv.key.includes('visual') || kv.key.includes('toma') || kv.key.includes('video')) hook.visual = kv.value;
          else if (kv.key.includes('pantalla') || kv.key.includes('textual')) hook.textual = kv.value;
          else if (kv.key.includes('auditiv') || kv.key.includes('sonido')) hook.auditivo = kv.value;
        } else if (l.trim() && !/^<!--/.test(l.trim())) {
          freeText.push(l.trim());
        }
      }
      if (!hook.narrado && freeText.length) hook.narrado = freeText.join(' ');
      continue;
    }

    if (sk.includes('desarrollo') || sk.includes('cuerpo') || sk.includes('bloques') || sk.includes('guion')) {
      // Soporta subsecciones ### N. [Toma] Beat  O  lista con viñetas - [Toma] Texto
      const subs = [];
      let sub = { heading: '', lines: [] };
      for (const l of sLines) {
        const h3 = /^###\s+(.+)$/.exec(l);
        if (h3) {
          if (sub.heading || sub.lines.some((x) => x.trim())) subs.push(sub);
          sub = { heading: h3[1].trim(), lines: [] };
        } else {
          sub.lines.push(l);
        }
      }
      if (sub.heading || sub.lines.some((x) => x.trim())) subs.push(sub);

      for (const item of subs) {
        if (!item.heading) {
          // Bloques en formato lista (- [A cámara] texto...) o párrafos sueltos
          for (const raw of item.lines) {
            const t = raw.trim();
            if (!t) continue;
            const bm = /^[-*•]\s*(?:\[([^\]]+)\]\s*)?(.+)$/.exec(t);
            const text = bm ? bm[2].trim() : t;
            const shot = bm?.[1] ? parseShotTag(bm[1]) : 'acamara';
            bodySections.push({ act: 'nudo', beat: '', function: '', voice: text, shot: shot || 'acamara', visual: '', onScreenText: '', peak: 0 });
          }
          continue;
        }
        // Encabezado ### N. [A cámara] Nombre del paso
        const cleanedH = item.heading.replace(/^\d+[\.\)\-–—]?\s*/, '').trim();
        const tagM = /^\[([^\]]+)\]\s*(.*)$/.exec(cleanedH);
        const shot = tagM ? parseShotTag(tagM[1]) : '';
        const beat = (tagM ? tagM[2] : cleanedH).trim();
        const voiceParts = [];
        let visual = '';
        let onScreenText = '';
        let explicitShot = shot;
        for (const l of item.lines) {
          const kv = parseKvLine(l);
          if (kv) {
            if (kv.key === 'toma' || kv.key === 'visual' || kv.key === 'video') {
              const maybeShot = parseShotTag(kv.value);
              if (!explicitShot && maybeShot && kv.value.length < 20) explicitShot = maybeShot;
              else visual = kv.value;
            } else if (kv.key.includes('pantalla') || kv.key === 'texto') {
              onScreenText = kv.value;
            } else if (kv.key === 'tipo de toma' || kv.key === 'plano') {
              explicitShot = parseShotTag(kv.value) || explicitShot;
            } else if (kv.key === 'voz' || kv.key === 'narrado' || kv.key === 'hablado') {
              if (kv.value) voiceParts.push(kv.value);
            }
          } else if (l.trim() && !/^<!--/.test(l.trim())) {
            voiceParts.push(l.trim());
          }
        }
        const voice = voiceParts.join('\n').trim();
        if (voice || visual) {
          bodySections.push({
            act: bodySections.length === 0 ? 'inicio' : 'nudo',
            beat,
            function: '',
            voice,
            shot: SHOTS.includes(explicitShot) ? explicitShot : 'acamara',
            visual,
            onScreenText,
            peak: 0,
          });
        }
      }
      if (bodySections.length > 1) bodySections[bodySections.length - 1].act = 'desenlace';
      continue;
    }

    if (sk.includes('cierre') || sk.includes('cta') || sk.includes('llamado')) {
      const freeText = [];
      for (const l of sLines) {
        const kv = parseKvLine(l);
        if (kv) {
          if (kv.key === 'tipo') cta.type = matchCta(kv.value);
          else if (kv.key.includes('narrad') || kv.key === 'texto' || kv.key === 'voz' || kv.key === 'cta') cta.text = kv.value;
          else if (kv.key === 'toma' || kv.key === 'visual') cta.visual = kv.value;
        } else if (l.trim() && !/^<!--/.test(l.trim())) {
          freeText.push(l.trim());
        }
      }
      if (!cta.text && freeText.length) cta.text = freeText.join(' ');
      continue;
    }

    if (sk.includes('antes de grabar') || sk.includes('preparacion') || sk.includes('preparar')) {
      prep = sLines.map((l) => l.replace(/^[-*•]\s+/, '').trim()).filter(Boolean).join('\n');
      continue;
    }

    if (sk.includes('lista de tomas') || sk === 'tomas') {
      for (const l of sLines) {
        const t = l.replace(/^[-*•\d.]+\s*/, '').trim();
        if (!t) continue;
        const tm = /^\[([^\]]+)\]\s*(.+)$/.exec(t);
        const type = tm && parseShotTag(tm[1]) === 'acamara' ? 'acamara' : 'apoyo';
        const rest = (tm ? tm[2] : t).split('|').map((x) => x.trim());
        if (rest[0]) shotList.push({ type, what: rest[0], angle: rest[1] || '', where: rest[2] || '' });
      }
      continue;
    }

    if (sk.includes('verificar') || sk.includes('confirmar')) {
      for (const l of sLines) {
        const t = l.replace(/^[-*•]\s*/, '').trim();
        if (!t || /^ningun|^nada|^n\/a/i.test(t)) continue;
        const [claim, ...rest] = t.split(/\s+[—–-]\s+/);
        if (claim?.trim()) verify.push({ claim: claim.trim(), reason: rest.join(' — ').trim() });
      }
    }
  }

  const data = normalizeScript({
    ...defaults,
    title,
    lengthMode,
    structureId,
    promise,
    finalLine,
    hook,
    sections: bodySections,
    cta,
    prep,
    shotList,
    verify,
  });

  const hasContent = !!(data.hook.narrado.trim() || data.sections.some((x) => x.voice.trim()) || data.cta.text.trim());
  return hasContent ? { label: label || '', data } : null;
}

/**
 * Parsea texto pegado desde Claude.ai o Gemini (1 o varias opciones en Markdown estándar, o JSON).
 * Devuelve `{ scripts: [{ label, data, stats }], warnings }`.
 */
export function parsePastedScripts(raw, idea = {}, wpm = 160) {
  const text = unwrapCodeFences(raw);
  const warnings = [];
  if (!text) return { scripts: [], warnings: ['Pega el texto del guion primero.'] };

  const defaults = {
    title: idea.title || '',
    lengthMode: lengthModeFor({ lengthMode: idea.pitch?.lengthMode, platform: (idea.platforms || [])[0], structureId: idea.format }),
    objective: idea.objective || '',
    audience: idea.audience || '',
    problem: idea.problem || '',
    promise: idea.pitch?.promise || '',
    lens: idea.pitch?.lens || '',
    structureId: idea.format || '',
    contentType: idea.contentType || '',
    productionType: idea.productionType || 'cabeza',
  };

  // 1. Intento JSON (por si pegaron un JSON de Claude)
  if (/^\s*[\[{]/.test(text)) {
    const parsed = parseJSON(text);
    if (parsed && typeof parsed === 'object') {
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.options) ? parsed.options : [parsed]);
      const scripts = list
        .filter((o) => o && typeof o === 'object' && (o.hook || o.sections))
        .map((o, i) => {
          const data = normalizeScript({ ...defaults, ...o });
          return { label: o.label || o.angle || (list.length > 1 ? `Opción ${i + 1} (Claude)` : 'Desde Claude / Gemini'), data, stats: scriptStats(data, wpm) };
        });
      if (scripts.length) return { scripts, warnings };
    }
  }

  // 2. Markdown estándar: soporta 1 o varias opciones separadas por "# Guion" (con o sin "---")
  const chunks = text
    .split(/\n(?=(?:---\s*\n+)?#\s+(?:Guion|Opci[oó]n)\b)/i)
    .map((c) => c.replace(/^---\s*\n+/, '').trim())
    .filter(Boolean);

  const scripts = [];
  for (const [i, chunk] of chunks.entries()) {
    const parsed = parseSingleMarkdownScript(chunk, defaults);
    if (parsed) {
      const lbl = parsed.label || (chunks.length > 1 ? `Opción ${i + 1}` : 'Desde Claude / Gemini');
      scripts.push({ label: lbl, data: parsed.data, stats: scriptStats(parsed.data, wpm) });
    }
  }

  if (!scripts.length) {
    warnings.push('No se reconocieron las secciones del formato estándar (## Gancho, ## Desarrollo, ## Cierre). Puedes pegarlo igual o pedirle a Claude que use el formato de Content Studio.');
  }

  return { scripts, warnings };
}

// ---------- Puente de Copies para Claude.ai / Gemini ----------

const COPY_PLAT_ALIASES = [
  ['ig', 'instagram'], ['instagram', 'instagram'], ['reels', 'instagram'], ['ig reels', 'instagram'],
  ['fb', 'facebook'], ['facebook', 'facebook'], ['fb reels', 'facebook'],
  ['tt', 'tiktok'], ['tik tok', 'tiktok'],
  ['yt', 'youtube'], ['shorts', 'youtube'], ['youtube shorts', 'youtube'], ['yt shorts', 'youtube'],
  ['yt largo', 'youtube_long'], ['youtube largo', 'youtube_long'], ['youtube (largo)', 'youtube_long'],
  ['in', 'linkedin'], ['linked in', 'linkedin'],
];

function matchCopyPlatform(val, fallback = 'instagram') {
  const n = normalizeText(val);
  if (!n) return fallback;
  const exact = PLATFORMS.find((p) => normalizeText(p.id) === n || normalizeText(p.name) === n);
  if (exact) return exact.id;
  for (const [alias, id] of COPY_PLAT_ALIASES) {
    if (n === normalizeText(alias)) return id;
  }
  const partial = PLATFORMS.find((p) => n.includes(normalizeText(p.id)) || n.includes(normalizeText(p.name)));
  return partial?.id || fallback;
}

function parseHashtags(val) {
  return String(val || '')
    .split(/[\s,;]+/)
    .map((x) => x.trim().replace(/\.$/, ''))
    .filter((x) => x && x !== '—' && x !== '-')
    .map((x) => (x.startsWith('#') ? x : `#${x}`));
}

/**
 * Construye el prompt estandarizado de Copies para Claude.ai / Gemini.
 */
export function buildCopiesPrompt(idea, platforms = [], { mode = 'short' } = {}) {
  const brand = store.get('brands', idea.brandId);
  const ver = approvedVersion(idea.id);
  const scriptRec = scriptFor(idea.id);
  const plats = platforms.length ? platforms : (idea.platforms?.length ? idea.platforms : ['tiktok', 'instagram']);
  const platSpecs = plats.map((pid) => {
    const p = byId(PLATFORMS, pid);
    if (!p) return `- ${pid}`;
    const parts = [`máx. ${p.maxCaption} caracteres`, `hashtags: ${p.hashtags?.join('–') || '3–5'}`];
    if (p.titleMax) parts.push(`título ≤ ${p.titleMax} caracteres`);
    return `- **${p.name}:** ${parts.join(', ')}`;
  });

  const spoken = scriptRec?.finalText?.trim() || (ver ? spokenText(ver.data) : '');
  const brief = [
    `## Encargo de copies${brand ? ` — ${brand.name}` : ''}`,
    `- **Contenido:** ${idea.title || '(sin título)'}`,
    idea.objective && `- **Objetivo:** ${byId(OBJECTIVES, idea.objective)?.name || idea.objective}`,
    idea.keyword && `- **Palabra clave (si aplica):** ${idea.keyword}`,
    ver?.data?.hook?.narrado && `- **Gancho del video:** ${ver.data.hook.narrado}`,
    ver?.data?.cta?.text && `- **CTA del video:** ${ver.data.cta.text}`,
    scriptRec?.credits && `- **Créditos obligatorios (incluir al final de cada Caption):** Créditos: ${scriptRec.credits}`,
    '',
    spoken ? `### Lo que se dice en el video\n${spoken}` : `### Resumen de la idea\n${[idea.problem, idea.pitch?.promise, idea.notes].filter(Boolean).join('\n') || idea.title}`,
    '',
    '### Plataformas solicitadas',
    ...platSpecs,
    '',
    '## Qué necesito',
    `Escribe un copy adaptado y nativo para cada una de las ${plats.length} plataforma(s) listadas arriba. El caption debe complementar lo que se ve y se dice en el video (no repetirlo palabra por palabra), respetar las palabras prohibidas de la marca y cerrar con un CTA claro.`,
  ].filter((x) => x !== false && x !== undefined);

  if (mode === 'short') {
    brief.push(
      '',
      'Usa la ficha de la marca y las instrucciones de **Guionista Content Studio** de este Proyecto/Gem. Entrega un bloque `## Copy: <Plataforma>` por cada red usando el **formato Markdown estándar** para pegarlo directo en la app.',
    );
    return brief.join('\n');
  }

  const ctx = brandCtx(idea.brandId, 'copies');
  return [
    `Eres un copywriter especialista en redes sociales para **${brand?.name || 'esta marca'}**.`,
    '',
    '## Contexto de la marca (fuente de verdad)',
    brandContext(ctx, { compact: true }),
    '',
    ...brief,
    '',
    '## Formato de salida obligatorio (Markdown para pegar en Content Studio)',
    'Entrega un bloque `## Copy: <Plataforma>` por cada plataforma solicitada siguiendo exactamente esta estructura:',
    '```markdown',
    COPIES_MD_FORMAT,
    '```',
  ].join('\n');
}

/**
 * Parsea copies pegados desde Claude.ai o Gemini (Markdown `## Copy: <Plataforma>` o JSON).
 */
export function parsePastedCopies(raw, defaultPlatforms = []) {
  const text = unwrapCodeFences(raw);
  const warnings = [];
  if (!text) return { copies: [], warnings: ['Pega los copies primero.'] };
  const fallbackPlat = defaultPlatforms[0] || 'instagram';

  // 1. Intento JSON
  if (/^\s*[\[{]/.test(text)) {
    const parsed = parseJSON(text);
    if (parsed && typeof parsed === 'object') {
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.copies) ? parsed.copies : [parsed]);
      const copies = list
        .filter((c) => c && typeof c === 'object' && (c.caption || c.title || c.description))
        .map((c) => ({
          platform: matchCopyPlatform(c.platform, fallbackPlat),
          title: String(c.title || '').trim(),
          caption: String(c.caption || '').trim(),
          description: String(c.description || '').trim(),
          ctaText: String(c.ctaText || c.cta || '').trim(),
          hashtags: Array.isArray(c.hashtags) ? c.hashtags.map((h) => (String(h).startsWith('#') ? String(h) : `#${h}`)) : parseHashtags(c.hashtags),
          coverText: String(c.coverText || c.portada || '').trim(),
          variant: Number(c.variant) || 1,
        }));
      if (copies.length) return { copies, warnings };
    }
  }

  // 2. Markdown estándar: bloques ## Copy: <Plataforma> (o # Copy: <Plataforma>)
  const blocks = text
    .split(/\n(?=(?:---\s*\n+)?#{1,2}\s+(?:Copy\s*[:\-–—]\s*|TikTok|Instagram|Facebook|YouTube|LinkedIn))/i)
    .map((b) => b.replace(/^---\s*\n+/, '').trim())
    .filter(Boolean);

  const copies = [];
  for (const block of blocks) {
    const lines = block.replace(/\r/g, '').split('\n');
    const headM = /^#{1,2}\s+(?:Copy\s*[:\-–—]\s*)?(.+?)\s*$/i.exec(lines[0] || '');
    if (!headM) continue;
    const platform = matchCopyPlatform(headM[1], fallbackPlat);
    const out = { platform, title: '', caption: '', description: '', ctaText: '', hashtags: [], coverText: '', variant: 1 };

    let curSub = 'meta';
    const capLines = [];
    const descLines = [];
    for (const line of lines.slice(1)) {
      const h3 = /^###\s+(.+)$/.exec(line);
      if (h3) {
        const sk = normKey(h3[1]);
        if (sk.includes('caption') || sk.includes('texto') || sk.includes('copy')) curSub = 'caption';
        else if (sk.includes('descripcion')) curSub = 'description';
        else curSub = 'other';
        continue;
      }
      if (curSub === 'caption') { capLines.push(line); continue; }
      if (curSub === 'description') { descLines.push(line); continue; }
      const kv = parseKvLine(line);
      if (kv) {
        if (kv.key === 'titulo') out.title = kv.value;
        else if (kv.key.includes('portada') || kv.key.includes('miniatura')) out.coverText = kv.value;
        else if (kv.key.includes('cta')) out.ctaText = kv.value;
        else if (kv.key.includes('hashtag')) out.hashtags = parseHashtags(kv.value);
        else if (kv.key === 'caption') capLines.push(kv.value);
        else if (kv.key === 'descripcion') descLines.push(kv.value);
      } else if (line.trim() && !/^<!--/.test(line.trim())) {
        capLines.push(line);
      }
    }

    const cleanField = (v) => {
      const t = String(v || '').trim();
      return /^\(opcional/i.test(t) || /^\(solo si aplica/i.test(t) || t === '—' ? '' : t;
    };
    out.title = cleanField(out.title);
    out.coverText = cleanField(out.coverText);
    out.ctaText = cleanField(out.ctaText);
    out.caption = cleanField(capLines.join('\n'));
    out.description = cleanField(descLines.join('\n'));

    if (out.caption || out.title || out.description) copies.push(out);
  }

  if (!copies.length) {
    warnings.push('No se reconocieron bloques de copy (`## Copy: Instagram Reels`, `### Caption`, etc.).');
  }
  return { copies, warnings };
}

/** Formatea un copy listo para pegar en la red, añadiendo créditos obligatorios si faltan. */
export function formatCopyForClipboard(c, credits = '') {
  const parts = [c.title, c.caption, c.description, c.ctaText].map((x) => String(x || '').trim()).filter(Boolean);
  const cred = String(credits || '').trim();
  const joined = parts.join('\n\n');
  if (cred && !joined.toLowerCase().includes(cred.toLowerCase())) {
    parts.push(`Créditos: ${cred}`);
  }
  const tags = (c.hashtags || []).filter(Boolean).join(' ');
  if (tags) parts.push(tags);
  return parts.join('\n\n');
}

