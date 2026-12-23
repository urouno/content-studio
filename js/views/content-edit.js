// Pestaña «Edición» de un contenido: el encargo para la skill de reels, la toma, el mensaje para Claude Code y lo que
// la skill entrega. Con la carpeta «Reels con Claude» conectada, «Grabado» y «Editado» se marcan solos.
import { store } from '../core/store.js';
import { icon, toast, renderFields, readFields, withBusy, emptyState } from '../core/ui.js';
import { esc, copyText, download, fmtRelative } from '../core/utils.js';
import { PRODUCTION_TYPES, GRAPHICS_PRESETS, PLATFORMS } from '../services/methodology.js';
import { approvedVersion, scriptFor, brandConfig, productionState, setEdited } from '../services/workflow.js';
import * as F from '../services/folder.js';
import { reelStatus, sendToEdit, addTake, syncStatus } from '../services/production.js';
import { defaultVideoOpts, reelFolderName, editMessage, buildProyecto, buildGuionMd, buildPropuestaMd, buildVocab, MUSIC_STYLES, skillFor } from '../services/reels.js';
import { scriptStats } from '../services/scriptkit.js';

const fmtSize = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);

export function render(host, b, ctx) {
  const { idea } = b;
  const ver = approvedVersion(idea.id);
  if (!ver) {
    const ps = productionState(store.get('ideas', idea.id));
    host.innerHTML = `<div class="rec-v2">
      ${ps.edited ? `<section class="card step-card is-done"><div class="card-b"><div class="step-main">
        <div><h3>${icon('check')}Edición confirmada</h3><p class="small muted">El corte final está listo. Sigue la publicación y copies.</p></div>
        <div class="step-acts"><button class="btn btn-primary" data-topub>Ir a Publicación${icon('right', 'ic-sm')}</button>${ps.locked ? '' : '<button class="btn btn-ghost btn-sm" data-unedit>Desmarcar</button>'}</div>
      </div></div></section>` : (!ps.recorded ? `<div class="notice warn">${icon('camera')}<div><b>Falta confirmar la grabación</b><p class="small" style="margin:2px 0 0">Marca primero la grabación en la pestaña Grabación antes de confirmar la edición.</p></div></div>` : '')}
      <div class="notice info">${icon('film')}<div style="flex:1"><b>Sin guion aprobado en la app</b><p class="small" style="margin:2px 0 0">Para generar el paquete de instrucciones <code>.md</code> para Claude Code necesitas aprobar el guion. Si editaste por tu cuenta, puedes confirmar la etapa abajo.</p></div><button type="button" class="btn btn-sm" data-go>${icon('edit', 'ic-sm')}Ir al guion</button></div>
      ${!ps.edited ? `<div class="stage-confirm-bar">
        <button type="button" class="btn btn-ok btn-lg stage-confirm-btn" data-edited ${ps.recorded ? '' : 'disabled'}>${icon('check', 'ic-sm')}Marcar como editado</button>
      </div>` : ''}
    </div>`;
    host.querySelector('[data-go]')?.addEventListener('click', () => ctx.setTab('guion'));
    host.querySelector('[data-topub]')?.addEventListener('click', () => ctx.setTab('publicar'));
    host.querySelector('[data-edited]')?.addEventListener('click', async () => { await setEdited(idea.id, true); toast('Edición confirmada. Ahora prográmalo o publícalo.', 'success'); ctx.setTab('publicar'); });
    host.querySelector('[data-unedit]')?.addEventListener('click', async () => { await setEdited(idea.id, false); toast('Edición desmarcada', 'success'); ctx.refresh(); });
    return null;
  }
  const urls = [];
  let alive = true;
  let fs = { supported: F.folderSupported() }; let st = null;
  const script = () => scriptFor(idea.id);
  const opts0 = { ...defaultVideoOpts({ idea, script: ver.data }), ...(script()?.editOpts || {}) };

  const fields = (o) => [
    { name: 'production', label: 'Tipo de producción', type: 'select', options: PRODUCTION_TYPES.map((p) => ({ value: p.id, label: p.name })), empty: false },
    { name: 'graphics', label: 'Cantidad de gráficos', type: 'select', options: GRAPHICS_PRESETS.map((p) => ({ value: p.id, label: p.name })), empty: false, hint: 'La del guion; puedes cambiarla para este video.' },
    { name: 'scenes', label: 'Escenas animadas', type: 'select', options: [{ value: 'ninguna', label: 'Ninguna' }, { value: 'algunas', label: '2-3 escenas (animar-reels-claude)' }, { value: 'video', label: 'Video animado completo' }], empty: false },
    ...(o.production === 'cabeza' ? [{ name: 'behind', label: 'Texto detrás de la cabeza (tarda más: recorta a la persona)', type: 'checkbox', span: 3 }] : []),
    ...(o.production === 'animado' ? [{ name: 'voice', label: 'Voz', type: 'select', options: [{ value: 'grabada', label: 'Grabada (tu voz)' }, { value: 'clonada', label: 'Clonada (sintética con tu voz)' }, { value: 'generica', label: 'Genérica (sintética)' }], empty: false }] : []),
    { name: 'music', label: 'Música', type: 'select', options: [{ value: 'marca', label: 'La de la marca' }, ...MUSIC_STYLES.map((m) => ({ value: m.id, label: m.name }))], empty: false },
    { name: 'platform', label: 'Red principal', type: 'select', options: PLATFORMS.map((p) => ({ value: p.id, label: p.name })), empty: false },
    { name: 'review', label: 'Revisión', type: 'select', options: [{ value: 'guiada', label: 'Guiada (vista previa en cada pasada)' }, { value: 'rapida', label: 'Rápida (solo lo esencial)' }], empty: false },
    { name: 'editor', label: 'Abrir el editor en vivo antes de exportar', type: 'checkbox', span: 3 },
  ];
  let opts = opts0;

  const draw = async () => {
    fs = await F.folderState();
    if (!alive) return;
    if (fs.connected && fs.granted) st = await reelStatus(idea.id).catch((e) => { toast(e.message, 'error'); return null; });
    if (!alive) return;
    const optsOpen = !!host.querySelector('[data-opts]')?.closest('details').open;   // al repintar, el panel abierto sigue abierto
    const folderName = st?.folder || script()?.reelFolder || reelFolderName(idea);
    const sent = !!st?.folder;
    const skill = skillFor(opts.production);
    urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
    const ps = productionState(store.get('ideas', idea.id));
    const canSend = fs.connected && fs.granted;
    const msgPreview = editMessage({ folderName, opts, take: st?.takes?.[0]?.name || '' });
    const topDoneBanner = ps.edited
      ? `<section class="card step-card is-done" style="margin-bottom:16px"><div class="card-b"><div class="step-main">
          <div><h3>${icon('check')}Edición confirmada</h3><p class="small muted">El corte final está listo. Sigue la publicación y copies.</p></div>
          <div class="step-acts"><button class="btn btn-primary" data-topub>Ir a Publicación${icon('right', 'ic-sm')}</button>${ps.locked ? '' : '<button class="btn btn-ghost btn-sm" data-unedit>Desmarcar</button>'}</div>
        </div></div></section>`
      : (!ps.recorded ? `<div class="notice warn" style="margin-bottom:16px">${icon('camera')}<div><b>Falta confirmar la grabación</b><p class="small" style="margin:2px 0 0">Puedes preparar o copiar el paquete .md desde ahora; para confirmar la edición, marca primero la grabación en la pestaña Grabación.</p></div></div>` : '');

    const consoleCard = `<section class="card md-console-card">
      <div class="card-h">
        <div><span class="eyebrow">Prompt de montaje</span><h3 style="margin-top:2px">Instrucciones para Claude Code</h3></div>
        <span class="tag mono-meta">.md · ${esc(skill)}</span>
      </div>
      <div class="card-b stack">
        <pre class="md-console-pre mono-meta">${esc(msgPreview)}</pre>
        <button type="button" class="btn btn-primary md-console-btn" data-msg>${icon('copy', 'ic-sm')}${canSend && !sent ? 'Preparar encargo y copiar paquete .md' : 'Copiar paquete .md para Claude Code'}</button>
      </div>
    </section>`;

    const resRow = (ok, title, detail, okLabel = 'Lista') => `<div class="edit-res-row">
      <div class="edit-res-body"><b>${title}</b><span class="xs muted">${detail}</span></div>
      <span class="edit-res-st ${ok ? 'is-ok' : ''}">${ok ? okLabel : 'Pendiente'}</span>
    </div>`;

    host.innerHTML = `${topDoneBanner}<div class="split">
      <div class="stack-lg">
        ${consoleCard}
        ${folderNotice()}
        ${st?.final ? `<section class="card"><div class="card-h"><h3>${icon('eye')}Video editado</h3><span class="xs muted mono-meta">${esc(st.final.name)} · ${fmtSize(st.final.size)} · ${esc(fmtRelative(new Date(st.final.modified).toISOString()))}</span></div>
          <div class="card-b row" style="align-items:flex-start;gap:16px"><video data-final controls playsinline style="max-height:520px;max-width:100%;border-radius:12px;background:var(--black)"></video>${st.portada ? '<img data-portada alt="Portada" style="max-height:520px;max-width:40%;border-radius:12px">' : ''}</div></section>` : ''}
        <details class="card" ${optsOpen ? 'open' : ''}><summary class="card-h"><h3>${icon('sliders', 'ic-sm')}Opciones de edición <span class="xs muted">(opcional · <code>${esc(skill)}</code>)</span></h3></summary>
          <div class="card-b"><form class="form-grid cols-3" data-opts>${renderFields(fields(opts), opts)}</form>
          <div class="field" style="margin-top:8px"><label>Carpeta del reel</label><div class="row"><span class="small muted">Reels/</span><input class="input input-sm" data-folder value="${esc(folderName)}" ${sent ? 'disabled' : ''} style="flex:1"></div>
          <small class="hint">${sent ? 'Ya existe en la carpeta. Si la renombras en el Finder, la app la encuentra igual por su proyecto.json.' : 'Como las que crea la skill: fecha y tema.'}</small></div></div></details>
      </div>
      <aside class="stack-lg sticky">
        <section class="card"><div class="card-h"><h3>${icon('layers', 'ic-sm')}Recursos vinculados</h3>${canSend ? `<button class="btn btn-sm btn-ghost" data-check>${icon('refresh', 'ic-sm')}Comprobar</button>` : ''}</div><div class="card-b stack small" style="gap:10px">
          ${resRow(sent, 'Encargo', sent ? `Reels/${esc(st.folder)}/` : 'Se crea al preparar el paquete .md', 'Listo')}
          ${resRow(!!st?.takes?.length, 'Tomas', st?.takes?.length ? st.takes.map((t) => `${esc(t.name)} (${fmtSize(t.size)})`).join(', ') : 'Sin tomas en Tomas/ aún', 'Lista')}
          ${resRow(!!st?.final, 'Video editado', st?.final ? esc(st.final.name) : 'Lo deja Claude Code al exportar', 'Listo')}
          ${canSend ? `
            <div class="row" style="gap:6px;flex-wrap:wrap">
              <button class="btn btn-sm" data-send style="flex:1">${icon('send', 'ic-sm')}${sent ? 'Actualizar encargo' : 'Crear encargo'}</button>
              <label class="btn btn-sm" style="flex:1;justify-content:center;cursor:pointer">${icon('upload', 'ic-sm')}Añadir toma<input type="file" accept="video/*,.mov,.mp4,.m4v" hidden data-take></label>
            </div>
            <div data-progress class="xs muted"></div>` : `<button class="btn btn-sm" data-dl>${icon('download', 'ic-sm')}Descargar archivos del encargo</button><p class="xs muted" style="margin:0">Sin carpeta conectada: guarda en <code>Reels con Claude/Reels/${esc(folderName)}/</code>.</p>`}
        </div></section>
      </aside></div>
      ${!ps.edited ? `<div class="stage-confirm-bar">
        <button type="button" class="btn btn-ok btn-lg stage-confirm-btn" data-edited ${ps.recorded ? '' : 'disabled'}>${icon('check', 'ic-sm')}Marcar como editado</button>
      </div>` : ''}`;
    bind();
    if (st?.final && fs.granted) {
      const u = await F.fileURL(`Reels/${st.folder}/${st.final.name}`);
      if (u) {
        const vid = host.querySelector('[data-final]');
        if (!alive || !vid) URL.revokeObjectURL(u); else { urls.push(u); vid.src = u; }
      }
      if (st.portada && alive) {
        const p = await F.fileURL(`Reels/${st.folder}/portada.png`);
        if (p) {
          const img = host.querySelector('[data-portada]');
          if (!alive || !img) URL.revokeObjectURL(p); else { urls.push(p); img.src = p; }
        }
      }
    }
  };

  const folderNotice = () => {
    if (!fs.supported) {
      return `<div class="notice warn">${icon('alert')}<div><p><b>Este navegador no deja conectar carpetas.</b> ${F.isBrave() ? 'En Brave se activa una vez: abre <code>brave://flags/#file-system-access-api</code>, elige <b>Enabled</b> y reinicia Brave.' : 'Usa Chrome, Edge o Brave (con <code>brave://flags/#file-system-access-api</code> activado).'} Mientras, puedes descargar el encargo.</p></div></div>`;
    }
    if (!fs.connected) return `<div class="notice">${icon('info')}<div><p><b>Conecta tu carpeta «Reels con Claude»</b> para que la app deje el encargo y la toma en su sitio y marque sola «Grabado» y «Editado».</p><button class="btn btn-sm btn-primary" data-connect style="margin-top:6px">${icon('link', 'ic-sm')}Conectar carpeta</button></div></div>`;
    if (!fs.granted) return `<div class="notice">${icon('lock')}<div><p>El navegador necesita tu permiso para usar la carpeta <b>${esc(fs.name)}</b> en esta sesión.</p><button class="btn btn-sm btn-primary" data-grant style="margin-top:6px">${icon('check', 'ic-sm')}Dar permiso</button></div></div>`;
    return '';
  };

  const readOpts = () => { const f = host.querySelector('[data-opts]'); return { ...opts, ...readFields(f, fields(opts)) }; };

  const bind = () => {
    host.querySelector('[data-edited]')?.addEventListener('click', async () => { await setEdited(idea.id, true); toast('Edición confirmada. Ahora prográmalo o publícalo.', 'success'); ctx.setTab('publicar'); });
    host.querySelector('[data-unedit]')?.addEventListener('click', async () => { await setEdited(idea.id, false); toast('Edición desmarcada', 'success'); draw(); });
    host.querySelector('[data-topub]')?.addEventListener('click', () => ctx.setTab('publicar'));
    const form = host.querySelector('[data-opts]');
    form.addEventListener('change', async (e) => {
      opts = readOpts();
      const s = script(); if (s) store.update('scripts', s.id, { editOpts: opts }, { silent: true });
      if (e.target.name === 'production') { await draw(); host.querySelector('[name="production"]:checked')?.focus(); }   // cambian las opciones: se repinta y sigues donde estabas
    });
    host.querySelector('[data-connect]')?.addEventListener('click', async () => {
      try {
        await F.connectFolder();
        const chk = await F.checkStructure();
        if (chk.nested) toast('Elegiste la carpeta que contiene «Reels con Claude». Vuelve a conectar y elige «Reels con Claude».', 'error');
        else if (!chk.tomas && !chk.reels) toast('Esa carpeta no tiene Tomas/ ni Reels/: ¿es «Reels con Claude»? Puedes cambiarla en Ajustes → Carpeta de reels.', 'error');
        else toast('Carpeta conectada', 'success');
        draw();
      } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'error'); }
    });
    host.querySelector('[data-grant]')?.addEventListener('click', async () => { await F.getRoot({ ask: true }); draw(); });
    host.querySelector('[data-check]')?.addEventListener('click', (e) => withBusy(e.currentTarget, async () => { await check(true); }, 'Comprobando…'));
    host.querySelector('[data-send]')?.addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
      try {
        opts = readOpts();
        const name = await sendToEdit(idea.id, opts, host.querySelector('[data-folder]').value);
        toast(`Encargo en Reels/${name}/`, 'success'); await draw();
      } catch (err) { toast(err.message, 'error'); }
    }, 'Guardando…'));
    host.querySelector('[data-take]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
      const prog = host.querySelector('[data-progress]');
      try {
        const name = await addTake(idea.id, file, (p) => { prog.textContent = `Copiando ${file.name}… ${Math.round(p * 100)} %`; });
        prog.textContent = ''; toast(`Toma copiada como Tomas/${name}`, 'success'); await check(false); await draw();
      } catch (err) { prog.textContent = ''; toast(err.message, 'error'); }
    });
    host.querySelector('[data-msg]')?.addEventListener('click', async (e) => {
      opts = readOpts();
      let folderName = st?.folder || host.querySelector('[data-folder]').value || reelFolderName(idea);
      if (fs.connected && fs.granted && !st?.folder) {
        try {
          folderName = await withBusy(e.currentTarget, () => sendToEdit(idea.id, opts, folderName), 'Preparando…');
          await copyText(editMessage({ folderName, opts, take: st?.takes?.[0]?.name || '' }));
          toast(`Encargo creado en Reels/${folderName}/ y mensaje copiado`, 'success');
          await draw();
          return;
        } catch (err) { toast(err.message, 'error'); return; }
      }
      await copyText(editMessage({ folderName, opts, take: st?.takes?.[0]?.name || '' }));
      toast(st?.folder || !fs.granted ? 'Mensaje copiado: pégalo en Claude Code' : 'Mensaje copiado', 'success');
    });
    host.querySelector('[data-dl]')?.addEventListener('click', () => {
      opts = readOpts();
      const brand = store.get('brands', idea.brandId); const config = brandConfig(idea.brandId);
      const durationSec = scriptStats(ver.data, config.strategy?.wpm || 160).seconds;
      download('proyecto.json', JSON.stringify(buildProyecto({ idea, brand, config, opts, durationSec }), null, 1), 'application/json');
      download('guion-aprobado.md', buildGuionMd({ idea, brand, script: ver.data }), 'text/markdown');
      download('propuesta-graficos.md', buildPropuestaMd({ script: ver.data, opts }), 'text/markdown');
      download('vocab.txt', buildVocab({ idea, brand, config }), 'text/plain');
      toast('Descargados los 4 archivos del encargo', 'success');
    });
  };

  async function check(verbose) {
    const s = await reelStatus(idea.id); st = s;
    const changed = await syncStatus(idea.id, s);
    if (changed.includes('editado')) toast('Video editado encontrado: marcado como «Editado».', 'success');
    else if (changed.includes('grabado')) toast('Toma encontrada: marcado como «Grabado».', 'success');
    else if (verbose) toast('Comprobado: sin cambios.', 'info');
    if ((verbose || changed.length) && alive) await draw();
  }

  draw().then(() => { if (alive && fs.connected && fs.granted && st) check(false).then(() => {}); });
  return () => { alive = false; urls.splice(0).forEach((u) => URL.revokeObjectURL(u)); };
}
