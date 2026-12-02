// Importación y exportación de la ficha completa de una marca en formato Markdown (.md).
// Permite llenar la ficha fuera de la app (a mano o con IA), subir el .md para poblar todos los campos,
// editar en la app y volver a descargar el .md con los cambios (round-trip fiel).
import { store } from '../core/store.js';
import { defaultBrandConfig } from '../core/schema.js';
import { clone, normalizeText } from '../core/utils.js';
import {
  PLATFORMS, OBJECTIVES, STRUCTURES, CTA_TYPES, HOOK_LAYERS, HOOK_PATTERNS, KNOWLEDGE_LEVELS,
} from './methodology.js';
import {
  DOC_TEMPLATES, DOC_TASKS, templateFor, templateMarkdown, docsFor, ensureBrandDocs, createCustomDoc, docTasks, cleanDoc,
} from './branddocs.js';
import { createBrand, brandConfig, ensureBrandConfig } from './workflow.js';

const MAX_DOC_CHARS = 45000;
const REF_KINDS = ['video', 'competencia', 'cuenta', 'articulo', 'dato', 'otro'];
const PERSONS = ['tú', 'usted', 'vosotros', 'ustedes'];

// ---------- Helpers de formato y normalización ----------

const normKey = (s) => normalizeText(String(s || '').replace(/^\d+[\.\)\-–—]?\s*/, ''));

function escCell(v) {
  return String(v ?? '').replace(/\r/g, '').replace(/\|/g, '\\|').replace(/\n/g, '<br>').trim();
}

function unescCell(v) {
  return String(v ?? '').trim().replace(/<br\s*\/?>/gi, '\n').replace(/\\\|/g, '|').trim();
}

function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') { cur += '\\|'; i++; }
    else if (s[i] === '|') { cells.push(unescCell(cur)); cur = ''; }
    else cur += s[i];
  }
  cells.push(unescCell(cur));
  return cells;
}

function isSeparatorRow(line) {
  const t = line.trim();
  if (!t.includes('|')) return false;
  const cells = splitTableRow(t);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()) || c.trim() === '');
}

function isPlaceholder(v) {
  const t = String(v ?? '').trim();
  return !t || t === '—' || t === '-' || t === 'N/A' || t === 'n/a';
}

function parseBool(v, fallback = null) {
  const n = normalizeText(v);
  if (['si', 'yes', 'true', '1', 'x', 'activo', 'activa', 'ok'].includes(n)) return true;
  if (['no', 'false', '0', 'inactivo', 'inactiva'].includes(n)) return false;
  return fallback;
}

function parseNum(v) {
  const s = String(v ?? '').replace(/%/g, '').replace(',', '.').trim();
  const m = /-?\d+(?:\.\d+)?/.exec(s);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

function matchFromList(val, list, extraMatchers = []) {
  if (isPlaceholder(val)) return null;
  const raw = String(val).trim();
  const n = normalizeText(raw);
  // 1. Coincidencia exacta por id o código
  let found = list.find((x) => normalizeText(x.id) === n || (x.code && normalizeText(x.code) === n));
  if (found) return found;
  // 2. Coincidencia exacta por nombre
  found = list.find((x) => normalizeText(x.name) === n);
  if (found) return found;
  // 3. Código al principio (ej. "E4 · Dolor → Solución" o "G7 - ...")
  const codeMatch = /^([a-z]\d+)\b/i.exec(raw);
  if (codeMatch) {
    found = list.find((x) => x.code && normalizeText(x.code) === normalizeText(codeMatch[1]));
    if (found) return found;
  }
  // 4. Matchers extra (alias)
  for (const [alias, id] of extraMatchers) {
    if (n === normalizeText(alias)) return list.find((x) => x.id === id) || null;
  }
  // 5. Coincidencia parcial por nombre o id
  found = list.find((x) => n.length >= 3 && (normalizeText(x.name).includes(n) || n.includes(normalizeText(x.name)) || n.includes(normalizeText(x.id))));
  return found || null;
}

const PLATFORM_ALIASES = [
  ['ig', 'instagram'], ['instagram', 'instagram'], ['reels', 'instagram'],
  ['fb', 'facebook'], ['facebook', 'facebook'],
  ['tt', 'tiktok'], ['tik tok', 'tiktok'],
  ['yt', 'youtube'], ['shorts', 'youtube'], ['youtube shorts', 'youtube'],
  ['yt largo', 'youtube_long'], ['youtube largo', 'youtube_long'], ['youtube (largo)', 'youtube_long'],
  ['in', 'linkedin'], ['linked in', 'linkedin'],
];

const CTA_ALIASES = [
  ['dm', 'dm'], ['dms', 'dm'], ['mensaje directo', 'dm'],
  ['comentario', 'comentarios'], ['guardado', 'guardados'], ['compartido', 'compartidos'],
  ['seguidor', 'seguidores'], ['sitio', 'web'], ['enlace', 'web'], ['link', 'web'],
  ['informacion', 'info'], ['ventas', 'venta'],
];

function matchPlatform(val) {
  return matchFromList(val, PLATFORMS, PLATFORM_ALIASES);
}

function matchObjective(val) {
  return matchFromList(val, OBJECTIVES);
}

function matchStructure(val) {
  return matchFromList(val, STRUCTURES);
}

function matchCtaType(val) {
  return matchFromList(val, CTA_TYPES, CTA_ALIASES);
}

function matchHookLayer(val) {
  return matchFromList(val, HOOK_LAYERS);
}

function matchHookPattern(val) {
  return matchFromList(val, HOOK_PATTERNS);
}

function matchKnowledgeLevel(val) {
  if (isPlaceholder(val)) return null;
  const num = parseNum(val);
  if (num != null && num >= 0 && num <= 3) return Math.round(num);
  const found = matchFromList(val, KNOWLEDGE_LEVELS);
  return found ? found.id : null;
}

function matchPerson(val) {
  if (isPlaceholder(val)) return null;
  const n = normalizeText(val);
  return PERSONS.find((p) => normalizeText(p) === n) || null;
}

function matchRefKind(val) {
  if (isPlaceholder(val)) return 'video';
  const n = normalizeText(val);
  return REF_KINDS.find((k) => normalizeText(k) === n) || 'otro';
}

function matchBrandStatus(val) {
  const n = normalizeText(val);
  if (n.includes('archiv')) return 'archivada';
  if (n.includes('activ')) return 'activa';
  return null;
}

function matchItemStatus(val) {
  const n = normalizeText(val);
  if (n.includes('evit') || n.includes('no') || n.includes('rechaz')) return 'evitar';
  return 'aprobado';
}

function parseListItems(val, matcher) {
  if (isPlaceholder(val)) return [];
  const items = String(val).split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const it of items) {
    const m = matcher(it);
    if (m && !out.includes(m.id)) out.push(m.id);
  }
  return out;
}

function slugifyName(t) {
  return String(t || 'marca').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'marca';
}

// ---------- Shift de encabezados para Documentos IA ----------

function shiftDocDown(md, title) {
  // Quita el H1 inicial (si coincide o es el primero) y desplaza # -> ###, ## -> ####, etc. (+2 niveles).
  const lines = String(md || '').replace(/\r/g, '').split('\n');
  let start = 0;
  while (start < lines.length && !lines[start].trim()) start++;
  if (start < lines.length && /^#\s+/.test(lines[start])) {
    start++;
    while (start < lines.length && !lines[start].trim()) start++;
  }
  const shifted = lines.slice(start).map((l) => {
    const m = /^(#{1,6})(\s+.*)$/.exec(l);
    if (!m) return l;
    const lv = Math.min(6, m[1].length + 2);
    return `${'#'.repeat(lv)}${m[2]}`;
  });
  return shifted.join('\n').trim();
}

function shiftDocUp(body, title) {
  const lines = String(body || '').replace(/\r/g, '').split('\n').map((l) => {
    const m = /^(#{4,6})(\s+.*)$/.exec(l);
    if (!m) return l;
    const lv = Math.max(2, m[1].length - 2);
    return `${'#'.repeat(lv)}${m[2]}`;
  });
  const inner = lines.join('\n').trim();
  return inner ? `# ${title}\n\n${inner}\n` : `# ${title}\n\n`;
}

// ---------- Serializador (Exportar y Plantilla) ----------

function mdTable(headers, rows) {
  const head = `| ${headers.map(escCell).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${r.map(escCell).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

/**
 * Serializa un bundle de marca (o plantilla vacía) a Markdown (.md).
 * Función pura (no depende de store) para facilitar pruebas y round-trip.
 */
export function serializeBrandSheet(bundle = {}, { includeDocs = true, isTemplate = false } = {}) {
  const def = defaultBrandConfig();
  const brand = bundle.brand || {};
  const cfg = {
    voice: { ...def.voice, ...(bundle.config?.voice || {}) },
    visual: { ...def.visual, ...(bundle.config?.visual || {}) },
    strategy: { ...def.strategy, ...(bundle.config?.strategy || {}) },
  };
  const platforms = bundle.platforms || [];
  const pillars = bundle.pillars || [];
  const hooks = bundle.hooks || [];
  const ctas = bundle.ctas || [];
  const references = bundle.references || [];
  const docs = bundle.docs || [];

  const titleName = brand.name?.trim() || (isTemplate ? 'Nombre de la marca' : 'Sin nombre');
  const lines = [];
  const push = (...items) => lines.push(...items);

  push(`# Ficha de marca: ${titleName}`, '');
  if (isTemplate) {
    push(
      '<!-- Formato oficial de Ficha de marca de Content Studio (v1).',
      '     Cómo usarla:',
      '     1. Rellena los campos que tengas (puedes hacerlo a mano o pedirle a una IA que la complete).',
      '     2. Guarda el archivo .md y súbelo en Content Studio (Marcas → Importar .md).',
      '     3. Edita lo que necesites dentro de la app y descarga el .md actualizado cuando quieras.',
      '     Nota: los comentarios y las filas vacías de las tablas se ignoran automáticamente al importar. -->',
      '',
    );
  } else {
    push('<!-- Ficha de marca de Content Studio (v1). Puedes editar este archivo y volver a subirlo en Marcas → Importar .md. -->', '');
  }

  // 1. Identidad general
  push('## 1. Identidad general', '');
  push(`- **Nombre:** ${brand.name || ''}`);
  push(`- **Sector o nicho:** ${brand.sector || ''}`);
  push(`- **Color en la app:** ${brand.color || '#4f46e5'}`);
  push(`- **Estado:** ${brand.status === 'archivada' ? 'Archivada' : 'Activa'}`);
  push('');

  const addTextSub = (heading, value, hint) => {
    push(`### ${heading}`);
    if (isTemplate && hint) push(`<!-- ${hint} -->`);
    if (value && String(value).trim()) push(String(value).trim());
    push('');
  };

  addTextSub('Descripción', brand.description, 'Contexto general de la marca: quiénes son, qué hacen y por qué existen.');
  addTextSub('Propuesta de valor', brand.valueProp, 'Qué ofrece la marca y por qué elegirla frente a otras opciones.');
  addTextSub('Productos y servicios', brand.products, 'Lista verificada de lo que vende la marca. La IA no debe mencionar nada fuera de aquí.');
  addTextSub('Objetivos comerciales', brand.businessGoals, 'Qué quiere conseguir la marca en este periodo (ventas, reservas, clientes, alcance…).');
  addTextSub('Público objetivo', brand.audience, 'A quién se dirige la marca (perfil, edad, situación, nivel de conocimiento).');
  addTextSub('Problemas frecuentes de sus clientes', brand.painPoints, 'Uno por línea, con las palabras reales que usan los clientes.');

  // 2. Voz y tono
  const kl = KNOWLEDGE_LEVELS.find((l) => l.id === Number(cfg.voice.knowledgeLevel));
  push('## 2. Voz y tono', '');
  push(`- **Personalidad:** ${cfg.voice.personality || ''}`);
  push(`- **Trato:** ${cfg.voice.person || 'tú'}`);
  push(`- **Formalidad (1-5):** ${cfg.voice.formality ?? 2}`);
  push(`- **Nivel habitual de la audiencia (0-3):** ${kl ? `${kl.id} · ${kl.name}` : (cfg.voice.knowledgeLevel ?? 1)}`);
  if (isTemplate) {
    push('<!-- Trato: tú | usted | vosotros | ustedes. Formalidad: 1 (muy informal) a 5 (muy formal). Nivel: 0 · Nuevo, 1 · Familiar, 2 · Interesado, 3 · Experto. -->');
  }
  push('');
  addTextSub('Tono de voz', cfg.voice.tone, 'Cómo suena la marca al hablar (cercana, directa, didáctica, con humor suave…).');
  addTextSub('Vocabulario recomendado', cfg.voice.vocabulary, 'Palabras o expresiones que la marca suele usar.');
  addTextSub('Palabras y expresiones a evitar', cfg.voice.avoid, 'Separadas por comas. El evaluador de guiones avisa si aparecen.');
  addTextSub('Estilo de narración', cfg.voice.narrationStyle, 'A cámara en primera persona, voz en off, entrevista, tutorial…');
  addTextSub('Ejemplos de guiones aprobados', cfg.voice.approvedExamples, 'Pega 1 o 2 guiones que representen bien la voz de la marca.');

  // 3. Identidad visual
  push('## 3. Identidad visual', '');
  push('### Paleta de colores');
  if (isTemplate) push('<!-- Añade o modifica filas. El código hex debe ir en formato #RRGGBB. -->');
  const colorRows = (cfg.visual.colors || []).length
    ? cfg.visual.colors.map((c) => [c.name || '', c.hex || ''])
    : [['Principal', '#4f46e5'], ['Acento', '#f59e0b'], ['Texto', '#111827']];
  push(mdTable(['Nombre', 'Hex'], colorRows), '');

  push('### Tipografías');
  const fontRows = (cfg.visual.fonts || []).length
    ? cfg.visual.fonts.map((f) => [f.role || '', f.family || ''])
    : [['Títulos', ''], ['Subtítulos', '']];
  push(mdTable(['Uso', 'Fuente'], fontRows), '');

  push('### Estilo audiovisual');
  if (isTemplate) push('<!-- Subtítulos, estilo de edición y ritmo los usa la IA de guiones; todo va a la guía de edición. -->');
  push(`- **Estilo de subtítulos:** ${cfg.visual.subtitleStyle || ''}`);
  push(`- **Posición de textos:** ${cfg.visual.textPosition || ''}`);
  push(`- **Estilo de edición:** ${cfg.visual.editingStyle || ''}`);
  push(`- **Ritmo:** ${cfg.visual.pace || ''}`);
  push(`- **Transiciones:** ${cfg.visual.transitions || ''}`);
  push(`- **Música:** ${cfg.visual.music || ''}`);
  push(`- **Efectos de sonido:** ${cfg.visual.sfx || ''}`);
  push(`- **Recursos gráficos y referencias:** ${cfg.visual.graphics || ''}`);
  push(`- **Intro:** ${cfg.visual.intro || ''}`);
  push(`- **Outro:** ${cfg.visual.outro || ''}`);
  push('');

  // 4. Redes sociales
  push('## 4. Redes sociales', '');
  if (isTemplate) {
    push(
      '<!-- Activa: Sí o No. Objetivos: Alcance, Retención, Interacción, Confianza, Comunidad, Conversión.',
      '     Formatos (separados por coma): códigos E1..E15 o L1..L5 (p. ej. E3, E4, E10).',
      '     CTA (separados por coma): Comentarios, Guardados, Compartidos, Seguidores, Mensajes directos, Visitas al sitio, Solicitud de información, Ventas. -->',
    );
  }
  const platRows = PLATFORMS.map((p) => {
    const r = platforms.find((x) => x.platform === p.id);
    const active = r ? (r.active !== false ? 'Sí' : 'No') : 'No';
    const goal = OBJECTIVES.find((o) => o.id === r?.goal)?.name || r?.goal || '';
    const dur = r?.durationTarget ?? p.defaultDuration;
    const freq = r?.frequencyPerWeek ?? '';
    const fmts = (r?.formats || []).map((fid) => STRUCTURES.find((s) => s.id === fid)?.name || fid).join(', ');
    const pctas = (r?.ctas || []).map((cid) => CTA_TYPES.find((c) => c.id === cid)?.name || cid).join(', ');
    return [p.name, active, goal, dur, freq, fmts, pctas];
  });
  push(mdTable(['Plataforma', 'Activa', 'Objetivo', 'Duración (s)', 'Publicaciones/semana', 'Formatos', 'CTA'], platRows), '');

  // 5. Pilares y estrategia
  push('## 5. Pilares y estrategia', '');
  push('### Pilares de contenido');
  if (isTemplate) push('<!-- Define 3–5 pilares. Objetivo: Alcance, Retención, Interacción, Confianza, Comunidad o Conversión. -->');
  const pillarRows = pillars.length
    ? pillars.map((p) => [p.name || '', p.description || '', OBJECTIVES.find((o) => o.id === p.objective)?.name || p.objective || '', p.share ?? ''])
    : [['', '', '', ''], ['', '', '', ''], ['', '', '', '']];
  push(mdTable(['Pilar', 'Descripción', 'Objetivo', '% meta'], pillarRows), '');

  push('### Parámetros');
  push(`- **Meta de publicaciones al mes:** ${cfg.strategy.monthlyTarget ?? 8}`);
  push(`- **% de contenido seguro:** ${cfg.strategy.safeRatio ?? 80}`);
  push(`- **Palabras por minuto:** ${cfg.strategy.wpm ?? 160}`);
  push('');
  addTextSub('Notas estratégicas', cfg.strategy.notes, 'Temporadas, fechas clave, campañas o notas generales.');

  // 6. Hooks y CTA
  push('## 6. Hooks y CTA', '');
  push('### Hooks');
  if (isTemplate) push('<!-- Capa: Narrado, Visual, Textual, Auditivo. Patrón: G1..G21 (opcional). Estado: Aprobado o Evitar. -->');
  const hookRows = hooks.length
    ? hooks.map((h) => [
      h.text || '',
      HOOK_LAYERS.find((l) => l.id === h.layer)?.name || h.layer || 'Narrado',
      HOOK_PATTERNS.find((p) => p.id === h.patternId)?.name || h.patternId || '',
      h.status === 'evitar' ? 'Evitar' : 'Aprobado',
      h.notes || '',
    ])
    : [['', 'Narrado', '', 'Aprobado', '']];
  push(mdTable(['Texto', 'Capa', 'Patrón', 'Estado', 'Notas'], hookRows), '');

  push('### CTA');
  if (isTemplate) push('<!-- Tipo: Comentarios, Guardados, Compartidos, Seguidores, Mensajes directos, Visitas al sitio, Solicitud de información, Ventas. Estado: Aprobado o Evitar. -->');
  const ctaRows = ctas.length
    ? ctas.map((c) => [
      c.text || '',
      CTA_TYPES.find((t) => t.id === c.type)?.name || c.type || 'Comentarios',
      c.status === 'evitar' ? 'Evitar' : 'Aprobado',
    ])
    : [['', 'Comentarios', 'Aprobado']];
  push(mdTable(['Texto', 'Tipo', 'Estado'], ctaRows), '');

  // 7. Referencias
  push('## 7. Referencias', '');
  addTextSub('Notas generales de referencia', cfg.visual.references, 'Cuentas, estilos o ideas que inspiran a la marca.');
  push('### Referencias de la marca');
  if (isTemplate) push('<!-- Tipo: video, competencia, cuenta, articulo, dato, otro. -->');
  const refRows = references.length
    ? references.map((r) => [r.kind || 'video', r.title || '', r.url || '', r.metrics || '', r.notes || ''])
    : [['video', '', '', '', '']];
  push(mdTable(['Tipo', 'Título', 'Enlace', 'Métricas observadas', 'Notas'], refRows), '');

  // 8. Documentos IA
  if (includeDocs) {
    push('## 8. Documentos IA', '');
    if (isTemplate) {
      push('<!-- Contexto largo para la IA. Rellena al menos los documentos esenciales. Puedes borrar los que no necesites o añadir documentos propios con ### Título. -->', '');
    }
    const list = docs.length
      ? docs
      : DOC_TEMPLATES.map((t, i) => ({
        docType: t.type, title: t.title, active: true, order: i, tasks: t.tasks,
        content: templateMarkdown(t.type, {}),
      }));
    for (const d of list) {
      const tasks = docTasks(d);
      const meta = `<!-- doc:${d.docType || 'custom'} | activo:${d.active === false ? 'no' : 'sí'} | tareas:${tasks.join(', ')} -->`;
      push(`### ${d.title}`, meta, '');
      const shifted = shiftDocDown(d.content || '', d.title);
      if (shifted) push(shifted, '');
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Genera una plantilla vacía lista para llenar y subir. */
export function brandSheetTemplate({ includeDocs = true } = {}) {
  return serializeBrandSheet({}, { includeDocs, isTemplate: true });
}

/** Exporta la ficha completa de una marca existente desde el store. */
export function exportBrandSheet(brandId, { includeDocs = true } = {}) {
  const brand = store.get('brands', brandId);
  if (!brand) throw new Error('Marca no encontrada.');
  const bundle = {
    brand,
    config: brandConfig(brandId),
    platforms: store.all('platforms', { brandId }),
    pillars: store.all('pillars', { brandId }),
    hooks: store.all('hooks', { brandId }),
    ctas: store.all('ctas', { brandId }),
    references: store.all('references', { brandId }).filter((r) => !r.ideaId),
    docs: includeDocs ? docsFor(brandId) : [],
  };
  return {
    filename: `${slugifyName(brand.name)}-ficha.md`,
    markdown: serializeBrandSheet(bundle, { includeDocs, isTemplate: false }),
  };
}

// ---------- Parser (Importar desde .md) ----------

function stripComments(text) {
  return String(text || '').replace(/<!--[\s\S]*?-->/g, '');
}

function splitSections(markdown, level = 2) {
  const prefix = '#'.repeat(level);
  const re = new RegExp(`^${prefix}\\s+(.+?)\\s*$`);
  const lines = String(markdown || '').replace(/\r/g, '').split('\n');
  const sections = [];
  let current = { heading: '', lines: [] };
  let inCode = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    if (!inCode) {
      const m = re.exec(line);
      if (m) {
        sections.push(current);
        current = { heading: m[1].trim(), lines: [] };
        continue;
      }
    }
    current.lines.push(line);
  }
  sections.push(current);
  return sections;
}

function parseKeyValues(text) {
  const out = {};
  const lines = stripComments(text).split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('|') || line.startsWith('#')) continue;
    const m = /^(?:[-*•]\s+)?\*\*([^*:]+?):?\*\*:?\s*(.*)$/.exec(line)
      || /^(?:[-*•]\s+)?([A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 %()\-/]+):\s*(.*)$/.exec(line);
    if (m) out[normKey(m[1])] = m[2].trim();
  }
  return out;
}

function parseTable(text) {
  const lines = stripComments(text).split('\n');
  let headerIdx = -1;
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].includes('|') && isSeparatorRow(lines[i + 1])) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) return null;
  const headers = splitTableRow(lines[headerIdx]).map(normKey);
  const rows = [];
  for (let i = headerIdx + 2; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) { if (rows.length) break; continue; }
    if (!l.includes('|')) break;
    const cells = splitTableRow(l);
    if (cells.every(isPlaceholder)) continue;
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cells[idx] ?? ''; });
    rows.push(obj);
  }
  return rows;
}

function cleanBlockText(text) {
  return stripComments(text).replace(/\r/g, '').trim();
}

function parseDocMeta(text) {
  const m = /<!--\s*doc:([^\s|>]+)(?:\s*\|\s*([^>]*?))?\s*-->/i.exec(text);
  if (!m) return null;
  const meta = { docType: m[1].trim(), active: true, tasks: null };
  const rest = m[2] || '';
  for (const part of rest.split('|')) {
    const [k, ...vParts] = part.split(':');
    if (!k || !vParts.length) continue;
    const key = normKey(k);
    const val = vParts.join(':').trim();
    if (key === 'activo' || key === 'activa') {
      const b = parseBool(val, true);
      meta.active = b;
    } else if (key === 'tareas') {
      const validIds = new Set(DOC_TASKS.map((t) => t.id));
      const ids = val.split(/[,;]+/).map((x) => {
        const raw = x.trim();
        if (validIds.has(raw)) return raw;
        const byName = DOC_TASKS.find((t) => normalizeText(t.name) === normalizeText(raw));
        return byName?.id || null;
      }).filter(Boolean);
      if (ids.length) meta.tasks = ids;
    }
  }
  return meta;
}

/**
 * Parsea un archivo Markdown de ficha de marca y devuelve todos los datos estructurados
 * junto con un resumen legible y posibles avisos no fatales.
 */
export function parseBrandSheet(markdown) {
  const src = String(markdown || '').replace(/\r/g, '');
  const warnings = [];
  const result = {
    brand: {},
    voice: {},
    visual: {},
    strategy: {},
    platforms: null,
    pillars: null,
    hooks: null,
    ctas: null,
    references: null,
    docs: null,
    warnings,
  };

  // Título principal (# Ficha de marca: Nombre) como respaldo si falta "- **Nombre:**"
  const h1 = /^#\s+(.+)$/m.exec(src);
  let titleFallback = '';
  if (h1) {
    titleFallback = h1[1].replace(/^ficha\s+de\s+marca\s*[:\-–—]\s*/i, '').trim();
    if (normKey(titleFallback) === 'nombre de la marca') titleFallback = '';
  }

  const h2Sections = splitSections(src, 2);

  for (const sec of h2Sections) {
    const key = normKey(sec.heading);
    if (!key) continue;
    const body = sec.lines.join('\n');

    // ---- 1. Identidad general ----
    if (key.includes('identidad general') || key === 'identidad' || key === 'marca' || key === 'general') {
      const subs = splitSections(body, 3);
      const kv = parseKeyValues(subs[0]?.lines.join('\n') || '');
      if (kv.nombre != null) result.brand.name = kv.nombre;
      if (kv['sector o nicho'] != null || kv.sector != null || kv.nicho != null) {
        result.brand.sector = kv['sector o nicho'] ?? kv.sector ?? kv.nicho;
      }
      const colorRaw = kv['color en la app'] ?? kv.color;
      if (colorRaw != null && colorRaw !== '') {
        if (/^#[0-9a-f]{6}$/i.test(colorRaw)) result.brand.color = colorRaw.toLowerCase();
        else warnings.push(`Color en la app no válido ("${colorRaw}"), se espera formato #RRGGBB.`);
      }
      if (kv.estado != null && kv.estado !== '') {
        const st = matchBrandStatus(kv.estado);
        if (st) result.brand.status = st;
      }
      for (const sub of subs.slice(1)) {
        const sk = normKey(sub.heading);
        const val = cleanBlockText(sub.lines.join('\n'));
        if (sk.includes('descripcion')) result.brand.description = val;
        else if (sk.includes('propuesta de valor')) result.brand.valueProp = val;
        else if (sk.includes('productos') || sk.includes('servicios')) result.brand.products = val;
        else if (sk.includes('objetivos comerciales') || sk === 'objetivos') result.brand.businessGoals = val;
        else if (sk.includes('publico objetivo') || sk.includes('audiencia')) result.brand.audience = val;
        else if (sk.includes('problemas') || sk.includes('dolores')) result.brand.painPoints = val;
      }
      continue;
    }

    // ---- 2. Voz y tono / Comunicación ----
    if (key.includes('voz') || key.includes('comunicacion')) {
      const subs = splitSections(body, 3);
      const kv = parseKeyValues(subs[0]?.lines.join('\n') || '');
      if (kv.personalidad != null) result.voice.personality = kv.personalidad;
      if (kv.trato != null && kv.trato !== '') {
        const p = matchPerson(kv.trato);
        if (p) result.voice.person = p;
        else warnings.push(`Trato no reconocido ("${kv.trato}"); usa tú, usted, vosotros o ustedes.`);
      }
      const formRaw = kv['formalidad 1 5'] ?? kv.formalidad;
      if (formRaw != null && formRaw !== '') {
        const n = parseNum(formRaw);
        if (n != null && n >= 1 && n <= 5) result.voice.formality = Math.round(n);
      }
      const klRaw = kv['nivel habitual de la audiencia 0 3'] ?? kv['nivel habitual de la audiencia'] ?? kv['nivel de la audiencia'] ?? kv.nivel;
      if (klRaw != null && klRaw !== '') {
        const kl = matchKnowledgeLevel(klRaw);
        if (kl != null) result.voice.knowledgeLevel = kl;
      }
      for (const sub of subs.slice(1)) {
        const sk = normKey(sub.heading);
        const val = cleanBlockText(sub.lines.join('\n'));
        if (sk.includes('tono')) result.voice.tone = val;
        else if (sk.includes('vocabulario')) result.voice.vocabulary = val;
        else if (sk.includes('evitar') || sk.includes('prohibid')) result.voice.avoid = val;
        else if (sk.includes('narracion')) result.voice.narrationStyle = val;
        else if (sk.includes('ejemplos') || sk.includes('guiones')) result.voice.approvedExamples = val;
      }
      continue;
    }

    // ---- 3. Identidad visual ----
    if (key.includes('visual')) {
      const subs = splitSections(body, 3);
      for (const sub of subs.slice(1)) {
        const sk = normKey(sub.heading);
        const sb = sub.lines.join('\n');
        if (sk.includes('paleta') || sk.includes('colores')) {
          const rows = parseTable(sb);
          if (rows) {
            const colors = [];
            for (const r of rows) {
              const name = r.nombre || r.uso || '';
              const hex = (r.hex || r.codigo || r.color || '').trim();
              if (!name && !hex) continue;
              if (/^#[0-9a-f]{6}$/i.test(hex)) colors.push({ name: name || 'Color', hex: hex.toLowerCase() });
              else if (hex) warnings.push(`Color "${name || hex}" ignorado: el hex debe tener formato #RRGGBB.`);
            }
            if (colors.length) result.visual.colors = colors;
          }
        } else if (sk.includes('tipografia') || sk.includes('fuentes')) {
          const rows = parseTable(sb);
          if (rows) {
            const fonts = rows
              .map((r) => ({ role: (r.uso || r.rol || r.nombre || '').trim(), family: (r.fuente || r.familia || r.tipografia || '').trim() }))
              .filter((f) => f.role || f.family);
            if (fonts.length) result.visual.fonts = fonts;
          }
        } else if (sk.includes('audiovisual') || sk.includes('estilo')) {
          const kv = parseKeyValues(sb);
          const map = [
            ['estilo de subtitulos', 'subtitleStyle'], ['subtitulos', 'subtitleStyle'],
            ['posicion de textos', 'textPosition'],
            ['estilo de edicion', 'editingStyle'], ['edicion', 'editingStyle'],
            ['ritmo', 'pace'],
            ['transiciones', 'transitions'],
            ['musica', 'music'],
            ['efectos de sonido', 'sfx'], ['sfx', 'sfx'],
            ['recursos graficos y referencias', 'graphics'], ['recursos graficos', 'graphics'],
            ['intro', 'intro'],
            ['outro', 'outro'],
          ];
          for (const [k, field] of map) {
            if (kv[k] != null && result.visual[field] === undefined) result.visual[field] = kv[k];
          }
        }
      }
      continue;
    }

    // ---- 4. Redes sociales ----
    if (key.includes('redes') || key.includes('plataformas')) {
      const rows = parseTable(body);
      if (rows) {
        const plats = [];
        for (const r of rows) {
          const pRaw = r.plataforma || r.red || '';
          if (isPlaceholder(pRaw)) continue;
          const p = matchPlatform(pRaw);
          if (!p) { warnings.push(`Plataforma no reconocida: "${pRaw}".`); continue; }
          const active = parseBool(r.activa ?? r.usar ?? r.estado, false);
          const goalObj = matchObjective(r.objetivo);
          const dur = parseNum(r['duracion s'] ?? r.duracion);
          const freq = parseNum(r['publicaciones semana'] ?? r.frecuencia ?? r.publicaciones);
          const formats = parseListItems(r.formatos ?? r.estructuras, matchStructure);
          const ctas = parseListItems(r.cta ?? r.ctas, matchCtaType);
          plats.push({
            platform: p.id,
            active: !!active,
            goal: goalObj?.id || '',
            durationTarget: dur ?? p.defaultDuration,
            frequencyPerWeek: freq,
            formats,
            ctas,
          });
        }
        result.platforms = plats;
      }
      continue;
    }

    // ---- 5. Pilares y estrategia ----
    if (key.includes('pilares') || key.includes('estrategia')) {
      const subs = splitSections(body, 3);
      for (const sub of subs.slice(1)) {
        const sk = normKey(sub.heading);
        const sb = sub.lines.join('\n');
        if (sk.includes('pilares')) {
          const rows = parseTable(sb);
          if (rows) {
            result.pillars = rows
              .filter((r) => !isPlaceholder(r.pilar || r.nombre))
              .map((r) => ({
                name: (r.pilar || r.nombre || '').trim(),
                description: (r.descripcion || '').trim(),
                objective: matchObjective(r.objetivo)?.id || '',
                share: parseNum(r.meta ?? r['meta'] ?? r['porcentaje meta'] ?? r.porcentaje),
              }));
          }
        } else if (sk.includes('parametros')) {
          const kv = parseKeyValues(sb);
          const mt = parseNum(kv['meta de publicaciones al mes'] ?? kv['meta mensual']);
          if (mt != null) result.strategy.monthlyTarget = mt;
          const sr = parseNum(kv['de contenido seguro'] ?? kv['contenido seguro'] ?? kv['regla 80 20']);
          if (sr != null) result.strategy.safeRatio = Math.max(0, Math.min(100, sr));
          const wpm = parseNum(kv['palabras por minuto'] ?? kv.wpm);
          if (wpm != null) result.strategy.wpm = Math.max(80, Math.min(240, wpm));
        } else if (sk.includes('notas')) {
          result.strategy.notes = cleanBlockText(sb);
        }
      }
      continue;
    }

    // ---- 6. Hooks y CTA ----
    if (key.includes('hooks') || key.includes('cta') || key.includes('biblioteca')) {
      const subs = splitSections(body, 3);
      for (const sub of subs.slice(1)) {
        const sk = normKey(sub.heading);
        const sb = sub.lines.join('\n');
        if (sk.includes('hook')) {
          const rows = parseTable(sb);
          if (rows) {
            result.hooks = rows
              .filter((r) => !isPlaceholder(r.texto || r.hook))
              .map((r) => ({
                text: (r.texto || r.hook || '').trim(),
                layer: matchHookLayer(r.capa)?.id || 'narrado',
                patternId: matchHookPattern(r.patron)?.id || '',
                status: matchItemStatus(r.estado),
                notes: (r.notas || '').trim(),
                objective: '',
              }));
          }
        } else if (sk.includes('cta')) {
          const rows = parseTable(sb);
          if (rows) {
            result.ctas = rows
              .filter((r) => !isPlaceholder(r.texto || r.cta))
              .map((r) => ({
                text: (r.texto || r.cta || '').trim(),
                type: matchCtaType(r.tipo)?.id || 'comentarios',
                status: matchItemStatus(r.estado),
                objective: '',
                notes: '',
              }));
          }
        }
      }
      continue;
    }

    // ---- 7. Referencias ----
    if (key.includes('referencias')) {
      const subs = splitSections(body, 3);
      for (const sub of subs.slice(1)) {
        const sk = normKey(sub.heading);
        const sb = sub.lines.join('\n');
        if (sk.includes('notas')) {
          result.visual.references = cleanBlockText(sb);
        } else if (sk.includes('referencias')) {
          const rows = parseTable(sb);
          if (rows) {
            result.references = rows
              .filter((r) => !isPlaceholder(r.titulo) || !isPlaceholder(r.enlace || r.url))
              .map((r) => ({
                kind: matchRefKind(r.tipo),
                title: (r.titulo || '').trim(),
                url: (r.enlace || r.url || '').trim(),
                metrics: (r['metricas observadas'] || r.metricas || '').trim(),
                notes: (r.notas || '').trim(),
              }));
          }
        }
      }
      continue;
    }

    // ---- 8. Documentos IA ----
    if (key.includes('documentos')) {
      const subs = splitSections(body, 3);
      const docs = [];
      for (const sub of subs.slice(1)) {
        const title = sub.heading.trim();
        if (!title) continue;
        const rawBody = sub.lines.join('\n');
        const meta = parseDocMeta(rawBody);
        const bodyWithoutMeta = rawBody.replace(/<!--\s*doc:[\s\S]*?-->\s*\n?/i, '');
        const byType = meta?.docType && meta.docType !== 'custom' ? templateFor(meta.docType) : null;
        const byTitle = DOC_TEMPLATES.find((t) => normKey(t.title) === normKey(title));
        const tpl = byType || byTitle || null;
        const content = shiftDocUp(bodyWithoutMeta, tpl ? tpl.title : title).slice(0, MAX_DOC_CHARS);
        docs.push({
          docType: tpl ? tpl.type : 'custom',
          title: tpl ? tpl.title : title,
          content,
          hasContent: !!cleanDoc(content),
          active: meta ? meta.active : true,
          tasks: meta ? meta.tasks : null,
        });
      }
      result.docs = docs;
    }
  }

  if (!result.brand.name && titleFallback) result.brand.name = titleFallback;

  // Resumen legible para la vista previa de importación
  const countFilled = (obj) => Object.values(obj).filter((v) => {
    if (Array.isArray(v)) return v.length > 0;
    return v !== '' && v != null;
  }).length;

  result.summary = {
    brandFields: countFilled(result.brand),
    voiceFields: countFilled(result.voice),
    visualFields: countFilled(result.visual),
    activePlatforms: (result.platforms || []).filter((p) => p.active).length,
    pillars: (result.pillars || []).length,
    hooks: (result.hooks || []).length,
    ctas: (result.ctas || []).length,
    references: (result.references || []).length,
    docsWithContent: (result.docs || []).filter((d) => d.hasContent).length,
    totalDocs: (result.docs || []).length,
  };

  return result;
}

// ---------- Aplicar ficha parseada a una marca en el store ----------

function mergeFields(current, incoming, onlyFilled) {
  const out = { ...current };
  for (const [k, v] of Object.entries(incoming || {})) {
    if (v === undefined) continue;
    if (onlyFilled) {
      if (v === '' || v == null) continue;
      if (Array.isArray(v) && !v.length) continue;
    }
    out[k] = v;
  }
  return out;
}

/**
 * Aplica una ficha parseada a una marca existente en el store.
 * Conserva `visual.edit` (configuración de la skill de edición) y los recursos locales.
 */
export async function applyBrandSheet(brandId, parsed, { mode = 'replace', includeDocs = true, onlyFilled = false } = {}) {
  const brand = store.get('brands', brandId);
  if (!brand) throw new Error('Marca no encontrada.');

  // 1. Identidad general (nunca dejar el nombre vacío)
  const brandPatch = {};
  for (const [k, v] of Object.entries(parsed.brand || {})) {
    if (v === undefined) continue;
    if (k === 'name' && !String(v).trim()) continue;
    if (onlyFilled && (v === '' || v == null)) continue;
    brandPatch[k] = v;
  }
  if (Object.keys(brandPatch).length) {
    await store.update('brands', brandId, brandPatch, { summary: 'Importado desde ficha .md' });
  }

  // 2. ConfigMarca (voice, visual, strategy) preservando visual.edit
  const cfgRec = await ensureBrandConfig(brandId);
  const curCfg = brandConfig(brandId);
  const nextVoice = mergeFields(curCfg.voice, parsed.voice, onlyFilled);
  const nextVisual = mergeFields(curCfg.visual, parsed.visual, onlyFilled);
  if (curCfg.visual?.edit) nextVisual.edit = clone(curCfg.visual.edit);
  const nextStrategy = mergeFields(curCfg.strategy, parsed.strategy, onlyFilled);
  await store.update('brandConfigs', cfgRec.id, {
    voice: nextVoice, visual: nextVisual, strategy: nextStrategy,
  }, { summary: 'Configuración importada desde ficha .md' });

  // 3. Plataformas
  if (Array.isArray(parsed.platforms)) {
    const existingPlats = store.all('platforms', { brandId });
    for (const p of parsed.platforms) {
      const ex = existingPlats.find((x) => x.platform === p.platform);
      if (ex) {
        if (onlyFilled && !p.active && ex.active) continue;
        await store.update('platforms', ex.id, p, { silent: true });
      } else if (p.active || p.goal || p.formats?.length || p.ctas?.length) {
        await store.create('platforms', { brandId, ...p }, { silent: true });
      }
    }
  }

  // 4. Pilares (conserva IDs de pilares existentes cuando coincide el nombre para no romper ideas asociadas)
  if (Array.isArray(parsed.pillars)) {
    const existing = store.all('pillars', { brandId });
    if (mode === 'replace') {
      if (!(onlyFilled && !parsed.pillars.length)) {
        const matchedIds = new Set();
        for (const p of parsed.pillars) {
          const ex = existing.find((x) => !matchedIds.has(x.id) && normKey(x.name) === normKey(p.name));
          if (ex) {
            matchedIds.add(ex.id);
            await store.update('pillars', ex.id, p, { silent: true });
          } else {
            await store.create('pillars', { brandId, ...p }, { silent: true });
          }
        }
        for (const ex of existing) {
          if (!matchedIds.has(ex.id)) await store.remove('pillars', ex.id);
        }
      }
    } else {
      for (const p of parsed.pillars) {
        if (existing.some((x) => normKey(x.name) === normKey(p.name))) continue;
        await store.create('pillars', { brandId, ...p }, { silent: true });
      }
    }
  }

  // 5. Hooks
  if (Array.isArray(parsed.hooks)) {
    const existing = store.all('hooks', { brandId });
    if (mode === 'replace') {
      if (!(onlyFilled && !parsed.hooks.length)) {
        for (const ex of existing) await store.remove('hooks', ex.id);
        for (const h of parsed.hooks) await store.create('hooks', { brandId, sourceIdeaId: '', ...h }, { silent: true });
      }
    } else {
      for (const h of parsed.hooks) {
        if (existing.some((x) => normKey(x.text) === normKey(h.text))) continue;
        await store.create('hooks', { brandId, sourceIdeaId: '', ...h }, { silent: true });
      }
    }
  }

  // 6. CTA
  if (Array.isArray(parsed.ctas)) {
    const existing = store.all('ctas', { brandId });
    if (mode === 'replace') {
      if (!(onlyFilled && !parsed.ctas.length)) {
        for (const ex of existing) await store.remove('ctas', ex.id);
        for (const c of parsed.ctas) await store.create('ctas', { brandId, ...c }, { silent: true });
      }
    } else {
      for (const c of parsed.ctas) {
        if (existing.some((x) => normKey(x.text) === normKey(c.text))) continue;
        await store.create('ctas', { brandId, ...c }, { silent: true });
      }
    }
  }

  // 7. Referencias (solo las de marca, nunca las vinculadas a una idea)
  if (Array.isArray(parsed.references)) {
    const existing = store.all('references', { brandId }).filter((r) => !r.ideaId);
    if (mode === 'replace') {
      if (!(onlyFilled && !parsed.references.length)) {
        for (const ex of existing) await store.remove('references', ex.id);
        for (const r of parsed.references) await store.create('references', { brandId, ideaId: '', ...r }, { silent: true });
      }
    } else {
      for (const r of parsed.references) {
        if (existing.some((x) => (r.url && x.url === r.url) || (r.title && normKey(x.title) === normKey(r.title)))) continue;
        await store.create('references', { brandId, ideaId: '', ...r }, { silent: true });
      }
    }
  }

  // 8. Documentos IA
  let docsUpdated = 0;
  if (includeDocs && Array.isArray(parsed.docs) && parsed.docs.length) {
    await ensureBrandDocs(brandId);
    const existingDocs = docsFor(brandId);
    for (const d of parsed.docs) {
      if (!d.hasContent) continue; // no sobreescribir con plantillas vacías
      const ex = d.docType !== 'custom'
        ? existingDocs.find((x) => x.docType === d.docType)
        : existingDocs.find((x) => x.docType === 'custom' && normKey(x.title) === normKey(d.title));
      if (ex) {
        const patch = { content: d.content, active: d.active };
        if (d.tasks) patch.tasks = d.tasks;
        await store.update('brandDocs', ex.id, patch, { summary: 'Importado desde ficha .md' });
      } else {
        const created = await createCustomDoc(brandId, { title: d.title, content: d.content });
        if (d.active === false || d.tasks) {
          await store.update('brandDocs', created.id, { active: d.active, ...(d.tasks ? { tasks: d.tasks } : {}) }, { silent: true });
        }
      }
      docsUpdated++;
    }
  }

  return { brandId, docsUpdated };
}

/**
 * Crea una marca nueva a partir de una ficha .md parseada y la rellena completa.
 */
export async function importBrandSheetAsNew(parsed, { includeDocs = true } = {}) {
  const name = String(parsed.brand?.name || '').trim() || 'Nueva marca';
  const palette = ['#4f46e5', '#0d9488', '#db2777', '#ea580c', '#2563eb', '#65a30d'];
  const color = parsed.brand?.color || palette[store.all('brands').length % palette.length];
  const brand = await createBrand({
    name,
    sector: parsed.brand?.sector || '',
    color,
    status: parsed.brand?.status || 'activa',
    description: parsed.brand?.description || '',
    valueProp: parsed.brand?.valueProp || '',
    products: parsed.brand?.products || '',
    businessGoals: parsed.brand?.businessGoals || '',
    audience: parsed.brand?.audience || '',
    painPoints: parsed.brand?.painPoints || '',
  });
  await applyBrandSheet(brand.id, parsed, { mode: 'replace', includeDocs, onlyFilled: false });
  return brand;
}
