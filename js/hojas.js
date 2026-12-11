(window.OX_JS = window.OX_JS || {}).hojas = '7'; // versión: ver index.html

    function createNewPageEntry(customTitle = '', defaultDate = null, defaultColId = null) {
      const pgId = uid('ent');
      const resolvedCol = composerCollectionId || defaultColId || (currentView === 'collection' ? activeCollectionId : null);
      const pg = {
        id: pgId,
        type: 'page',
        status: 'open',
        text: customTitle || `Hoja ${getActiveEntries().filter(e => e.type === 'page').length + 1}`,
        description: '',
        content: '',
        date: activeComposerPeriodScope ? null : (defaultDate || null),
        periodScope: activeComposerPeriodScope || null,
        periodKey: activeComposerPeriodKey || null,
        collectionId: resolvedCol || null,
        collectionIds: resolvedCol ? [resolvedCol] : [],
        urgent: false,
        parentId: null,
        createdAt: Date.now()
      };
      state.entries.push(pg);
      state.entries.push({
        id: uid('blk'),
        type: 'note',
        blockKind: 'paragraph',
        status: 'open',
        text: '',
        html: '',
        parentId: pgId,
        createdAt: Date.now() + 1
      });
      composerCollectionId = '';
      saveState();
      navigate('page', pgId);
    }

    // Editor de Hojas (Anytype-style)
    const PAGE_SLASH_COMMANDS = [
      { id: 'h1', badge: 'H1', label: 'Título 1', desc: 'Encabezado principal', keywords: 'h1 titulo 1 encabezado grande' },
      { id: 'h2', badge: 'H2', label: 'Título 2', desc: 'Subtítulo de sección', keywords: 'h2 titulo 2 subtitulo' },
      { id: 'h3', badge: 'H3', label: 'Título 3', desc: 'Encabezado mediano', keywords: 'h3 titulo 3' },
      { id: 'h4', badge: 'H4', label: 'Título 4', desc: 'Encabezado pequeño', keywords: 'h4 titulo 4' },
      { id: 'h5', badge: 'H5', label: 'Título 5', desc: 'Etiqueta destacada', keywords: 'h5 titulo 5' },
      { id: 'h6', badge: 'H6', label: 'Título 6', desc: 'Subtítulo sutil', keywords: 'h6 titulo 6' },
      { id: 'todo', badge: '☐', label: 'Casilla de tarea', desc: 'Lista de verificación', keywords: 'casilla tarea todo check checkbox' },
      { id: 'bullet', badge: '•', label: 'Lista con viñetas', desc: 'Elemento con punto', keywords: 'viñeta vineta lista bullet punto' },
      { id: 'numbered', badge: '1.', label: 'Lista numerada', desc: 'Elemento con número', keywords: 'numerada numero lista ordenada 1' },
      { id: 'table', badge: '⊞', label: 'Tabla', desc: 'Insertar cuadrícula editable', keywords: 'tabla cuadro celdas' },
      { id: 'image', badge: '🖼', label: 'Imagen', desc: 'Subir imagen a la hoja', keywords: 'imagen foto subir' },
      { id: 'sketch', badge: '✎', label: 'Pizarra / Bosquejo', desc: 'Dibujar diagrama o boceto aquí', keywords: 'pizarra bosquejo dibujo canvas sketch' },
      { id: 'excalidraw', badge: 'Ex', label: 'Enlace Excalidraw', desc: 'Vista previa de pizarra Excalidraw', keywords: 'excalidraw enlace link pizarra diagrama' },
      { id: 'divider', badge: '—', label: 'Separador', desc: 'Línea divisoria horizontal', keywords: 'separador linea divisor hr' }
    ];

    let pageSlashState = { open: false, pageId: null, blockId: null, query: '', selectedIdx: 0 };
    let interactiveExcalidrawBlocks = {};

    function normalizeTableCell(cell) {
      if (cell && typeof cell === 'object') {
        const rawHtml = cell.html !== undefined ? cell.html : (cell.text !== undefined ? escapeHtml(cell.text) : '');
        return {
          html: String(rawHtml || ''),
          colspan: Math.max(1, Number(cell.colspan) || 1),
          rowspan: Math.max(1, Number(cell.rowspan) || 1),
          hidden: Boolean(cell.hidden)
        };
      }
      return { html: String(cell || ''), colspan: 1, rowspan: 1, hidden: false };
    }

    function ensureNormalizedTable(b) {
      if (!Array.isArray(b.tableData)) return [];
      b.tableData = b.tableData.map(row => Array.isArray(row) ? row.map(normalizeTableCell) : []);
      return b.tableData;
    }

    function closePageSlashMenu() {
      pageSlashState.open = false;
      const menu = document.getElementById('pageSlashMenu');
      if (menu) menu.classList.add('hidden');
    }

    function getFilteredPageSlashCommands() {
      const q = (pageSlashState.query || '').trim().toLowerCase();
      if (!q) return PAGE_SLASH_COMMANDS;
      return PAGE_SLASH_COMMANDS.filter(c =>
        c.id.includes(q) || c.label.toLowerCase().includes(q) || c.keywords.includes(q)
      );
    }

    function renderPageSlashMenuDOM(anchorEl) {
      let menu = document.getElementById('pageSlashMenu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'pageSlashMenu';
        menu.className = 'hidden fixed z-50 w-64 max-h-72 overflow-y-auto bg-[#1f1f1f] border border-neutral-800 rounded-2xl p-1.5 shadow-2xl space-y-0.5';
        document.body.appendChild(menu);
      }

      const cmds = getFilteredPageSlashCommands();
      if (!pageSlashState.open || !cmds.length) {
        menu.classList.add('hidden');
        return;
      }

      if (pageSlashState.selectedIdx >= cmds.length) pageSlashState.selectedIdx = 0;
      if (pageSlashState.selectedIdx < 0) pageSlashState.selectedIdx = cmds.length - 1;

      menu.innerHTML = cmds.map((c, idx) => `
        <button type="button" onmousedown="event.preventDefault(); applyPageSlashCommand('${c.id}')"
          class="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition ${idx === pageSlashState.selectedIdx ? 'bg-neutral-800 text-white' : 'text-neutral-300 hover:bg-neutral-800/70'}">
          <span class="w-7 h-7 rounded-lg bg-[#2a2a2a] text-[11px] font-bold flex items-center justify-center shrink-0 text-neutral-200">${c.badge}</span>
          <span class="min-w-0 flex-1">
            <span class="block text-xs font-medium leading-tight">${c.label}</span>
            <span class="block text-[10px] text-neutral-500 truncate">${c.desc}</span>
          </span>
        </button>
      `).join('');

      if (anchorEl) {
        const rect = anchorEl.getBoundingClientRect();
        const menuHeight = Math.min(288, cmds.length * 46 + 16);
        const spaceBelow = window.innerHeight - rect.bottom;
        const top = spaceBelow < menuHeight + 16 ? Math.max(12, rect.top - menuHeight - 6) : rect.bottom + 6;
        const left = Math.min(window.innerWidth - 268, Math.max(12, rect.left));
        menu.style.top = `${top}px`;
        menu.style.left = `${left}px`;
      }
      menu.classList.remove('hidden');
    }

    function applyPageSlashCommand(cmdId) {
      const { pageId, blockId } = pageSlashState;
      closePageSlashMenu();
      const b = state.entries.find(x => x.id === blockId);
      if (!b || !pageId) return;

      // Limpiar el comando /... del bloque actual
      b.text = '';
      b.html = '';

      if (cmdId === 'table') {
        const idx = state.entries.findIndex(x => x.id === blockId);
        const tblBlk = {
          id: uid('blk'),
          type: 'note',
          blockKind: 'table',
          status: 'open',
          text: 'Tabla',
          tableData: [
            [normalizeTableCell('Columna 1'), normalizeTableCell('Columna 2'), normalizeTableCell('Columna 3')],
            [normalizeTableCell(''), normalizeTableCell(''), normalizeTableCell('')],
            [normalizeTableCell(''), normalizeTableCell(''), normalizeTableCell('')]
          ],
          parentId: pageId,
          createdAt: Date.now()
        };
        state.entries.splice(idx + 1, 0, tblBlk);
        b.deleted = true;
        saveState();
        renderMainBody();
        return;
      }

      if (cmdId === 'image') {
        saveState();
        renderMainBody();
        triggerImageUpload('page', pageId, null, null, blockId);
        return;
      }

      if (cmdId === 'sketch') {
        saveState();
        renderMainBody();
        openSketchModal(pageId, null, blockId);
        return;
      }

      if (cmdId === 'excalidraw') {
        saveState();
        renderMainBody();
        openExcalidrawModal(pageId, null, blockId);
        return;
      }

      if (cmdId === 'divider') {
        b.blockKind = 'divider';
        const idx = state.entries.findIndex(x => x.id === blockId);
        const nextId = uid('blk');
        state.entries.splice(idx + 1, 0, {
          id: nextId, type: 'note', blockKind: 'paragraph', status: 'open', text: '', html: '', parentId: pageId, createdAt: Date.now()
        });
        saveState();
        renderMainBody();
        setTimeout(() => document.getElementById(`pageBlk_${nextId}`)?.focus(), 30);
        return;
      }

      b.blockKind = cmdId;
      if (cmdId === 'todo') b.status = 'open';
      saveState();
      renderMainBody();
      setTimeout(() => document.getElementById(`pageBlk_${blockId}`)?.focus(), 30);
    }

    function ensurePageBlocks(pageId) {
      let blocks = state.entries.filter(e => !e.deleted && e.parentId === pageId);
      if (!blocks.length) {
        const b = { id: uid('blk'), type: 'note', blockKind: 'paragraph', status: 'open', text: '', html: '', parentId: pageId, createdAt: Date.now() };
        state.entries.push(b);
        blocks = [b];
      }
      return blocks;
    }

    // A13: coloca la cabecera fija de la hoja justo debajo de la franja superior (que mide distinto en PC y celular)
    // y deja sitio arriba al desplazar, para que el renglón activo nunca quede escondido bajo la cabecera.
    function syncPageHeadOffsets() {
      const rootStyle = document.documentElement.style;
      const franja = document.querySelector('#mainScrollContainer > header');
      const fr = franja ? Math.round(franja.getBoundingClientRect().height) : 64;
      rootStyle.setProperty('--ox-franja', fr + 'px');
      const head = document.getElementById('pageEditorHead');
      if (!head) return;
      rootStyle.setProperty('--ox-cabecera', (fr + Math.round(head.getBoundingClientRect().height) + 12) + 'px');
      const bar = head.querySelector('.ox-barra-hoja');
      if (bar) updatePageToolbarFade(bar);
    }

    // Degradado en los bordes de la barra de formato cuando hay más botones a un lado (barra deslizable del celular)
    function updatePageToolbarFade(bar) {
      const wrap = bar && bar.parentElement;
      if (!wrap) return;
      wrap.classList.toggle('ox-mas-izq', bar.scrollLeft > 2);
      wrap.classList.toggle('ox-mas-der', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2);
    }

    const pageHeadObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncPageHeadOffsets()) : null;
    function watchPageHead() {
      const head = document.getElementById('pageEditorHead');
      if (pageHeadObserver) {
        pageHeadObserver.disconnect();
        const franja = document.querySelector('#mainScrollContainer > header');
        if (franja) pageHeadObserver.observe(franja);
        if (head) {
          pageHeadObserver.observe(head);
          const bar = head.querySelector('.ox-barra-hoja');
          if (bar) pageHeadObserver.observe(bar);
        }
      }
      syncPageHeadOffsets();
    }

    function renderPageEditorView(pg) {
      closePageSlashMenu();
      setTimeout(watchPageHead, 0);
      const blocks = ensurePageBlocks(pg.id);
      const colId = getSelectedCollectionId(pg);
      let numCounter = 0;
      const blocksHtml = blocks.map(b => {
        if (b.blockKind === 'numbered') numCounter++;
        else numCounter = 0;
        return renderPageBlock(pg.id, b, numCounter);
      }).join('');

      return `
        <div class="max-w-3xl mx-auto flex flex-col gap-3">
          <!-- Cabecera fija de la hoja (A13): justo debajo de la franja superior; --ox-franja la mide syncPageHeadOffsets -->
          <div id="pageEditorHead" class="ox-cabecera-hoja sticky z-10 flex flex-col gap-2 sm:gap-3 bg-[#111111] pt-1 pb-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button type="button" onclick="navigate('scale')" class="px-3 py-1.5 rounded-xl bg-[#1a1a1a] hover:bg-neutral-800 text-neutral-300 hover:text-white transition">← Volver</button>
            <div class="flex items-center gap-2">
              <select onchange="updatePageCollection('${pg.id}', this.value)" class="bg-[#1a1a1a] rounded-xl px-2.5 py-1.5 text-neutral-300 focus:outline-none">
                <option value="">Sin colección</option>
                ${getSelectableCollections(colId).map(c => `<option value="${c.id}" ${colId === c.id ? 'selected' : ''}>@${escapeHtml(c.name)}</option>`).join('')}
              </select>
              <input type="date" value="${pg.date || ''}" onchange="updatePageField('${pg.id}', 'date', this.value || null)" class="bg-[#1a1a1a] rounded-xl px-2.5 py-1.5 text-neutral-300 focus:outline-none">
            </div>
          </div>

          <input type="text" value="${escapeHtml(pg.text || '')}" oninput="updatePageField('${pg.id}', 'text', this.value)" placeholder="Título de la hoja..."
            class="w-full truncate bg-transparent text-xl sm:text-3xl font-bold text-white placeholder-neutral-600 focus:outline-none">

          <!-- Barra de formato (en celular, una sola fila que se desliza; el degradado avisa de que hay más) -->
          <div class="ox-barra-envoltura relative">
          <div onscroll="updatePageToolbarFade(this)" class="ox-barra-hoja flex flex-wrap items-center gap-1.5 bg-[#161616] p-2 rounded-2xl border border-neutral-800/70 text-xs">
            <button type="button" onmousedown="event.preventDefault(); execFormatCmd('bold')" class="w-7 h-7 rounded-lg hover:bg-neutral-800 font-bold">B</button>
            <button type="button" onmousedown="event.preventDefault(); execFormatCmd('italic')" class="w-7 h-7 rounded-lg hover:bg-neutral-800 italic">I</button>
            <button type="button" onmousedown="event.preventDefault(); execFormatCmd('underline')" class="w-7 h-7 rounded-lg hover:bg-neutral-800 underline">U</button>
            <button type="button" onmousedown="event.preventDefault(); execFormatCmd('strikeThrough')" class="w-7 h-7 rounded-lg hover:bg-neutral-800 line-through">S</button>
            <span class="w-px h-4 bg-neutral-800 mx-0.5"></span>
            ${customPalettes.text.map(c => `<button type="button" onmousedown="event.preventDefault(); execFormatCmd('foreColor', '${c}')" style="background:${c}" class="w-4 h-4 rounded-full ring-1 ring-neutral-700"></button>`).join('')}
            <button type="button" onmousedown="event.preventDefault(); openCustomColorPicker('text')" title="Color de texto personalizado" class="w-5 h-5 rounded-full bg-neutral-800 text-[10px] text-neutral-300">+</button>
            <span class="w-px h-4 bg-neutral-800 mx-0.5"></span>
            <button type="button" onmousedown="event.preventDefault(); execFormatCmd('hiliteColor', '#713f12')" class="px-2 py-1 rounded-lg bg-[#242424] hover:bg-neutral-700 text-amber-200">Resaltar</button>
            <button type="button" onmousedown="event.preventDefault(); openCustomColorPicker('highlight')" title="Color de resaltado" class="w-5 h-5 rounded-full bg-neutral-800 text-[10px] text-neutral-300">+</button>
            <div class="flex items-center gap-1.5 ml-auto">
              <button type="button" onclick="insertTableBlockInPage('${pg.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">+ Tabla</button>
              <button type="button" onclick="triggerImageUpload('page', '${pg.id}', null, null, activePageBlockId)" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">+ Imagen</button>
              <button type="button" onclick="openSketchModal('${pg.id}', null, activePageBlockId)" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">+ Pizarra</button>
              <button type="button" onclick="openExcalidrawModal('${pg.id}', null, activePageBlockId)" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-sky-300">+ Excalidraw</button>
            </div>
          </div>
          </div>
          </div>

          <div id="pageBlocksScrollContainer" class="space-y-2 pt-2">
            ${blocksHtml}
          </div>

          <button type="button" onclick="appendTextBlockInPage('${pg.id}')" class="text-left text-xs text-neutral-600 hover:text-neutral-400 py-3 px-1 transition">+ Escribe / para insertar bloque o haz clic aquí para añadir línea...</button>
        </div>
      `;
    }

    function renderPageBlock(pageId, b, numIndex = 0) {
      if (b.blockKind === 'excalidraw' && b.excalidrawUrl) {
        const hCls = b.excalidrawHeight === 'small' ? 'h-56' : (b.excalidrawHeight === 'large' ? 'h-[540px]' : 'h-80');
        const isInteractive = Boolean(interactiveExcalidrawBlocks[b.id]);
        const safeUrl = escapeHtml(b.excalidrawUrl);
        return `
          <div class="group bg-[#151515] rounded-2xl overflow-hidden border border-neutral-800/80">
            <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#1a1a1a] border-b border-neutral-800/70 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-300 text-[10px] font-bold shrink-0">Ex</span>
                <span class="font-medium text-neutral-200 truncate">${escapeHtml(b.text || 'Pizarra Excalidraw')}</span>
              </div>
              <div class="flex flex-wrap items-center gap-1 text-[11px]">
                <button type="button" onclick="toggleExcalidrawInteractive('${b.id}')" class="px-2 py-1 rounded-lg bg-[#242424] hover:bg-neutral-700 text-neutral-300 hover:text-white transition">
                  ${isInteractive ? 'Modo clic' : 'Explorar aquí'}
                </button>
                <button type="button" onclick="openExcalidrawModal('${pageId}', '${b.id}')" class="px-2 py-1 rounded-lg bg-[#242424] hover:bg-neutral-700 text-neutral-300 hover:text-white transition">Actualizar enlace</button>
                <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-white text-neutral-950 font-semibold transition">Abrir ↗</a>
                <button type="button" onclick="setExcalidrawBlockHeight('${b.id}','small')" class="px-1.5 py-1 rounded-lg ${b.excalidrawHeight === 'small' ? 'bg-neutral-700 text-white' : 'bg-[#222] text-neutral-400 hover:text-white'}">S</button>
                <button type="button" onclick="setExcalidrawBlockHeight('${b.id}','medium')" class="px-1.5 py-1 rounded-lg ${(!b.excalidrawHeight || b.excalidrawHeight === 'medium') ? 'bg-neutral-700 text-white' : 'bg-[#222] text-neutral-400 hover:text-white'}">M</button>
                <button type="button" onclick="setExcalidrawBlockHeight('${b.id}','large')" class="px-1.5 py-1 rounded-lg ${b.excalidrawHeight === 'large' ? 'bg-neutral-700 text-white' : 'bg-[#222] text-neutral-400 hover:text-white'}">L</button>
                <button type="button" onclick="deletePageBlock('${b.id}')" class="px-2 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25">✕</button>
              </div>
            </div>
            <div class="relative w-full ${hCls} bg-[#121212]">
              <iframe src="${safeUrl}" loading="lazy" referrerpolicy="no-referrer"
                class="w-full h-full border-0 ${isInteractive ? '' : 'pointer-events-none'}"></iframe>
              ${!isInteractive ? `
                <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="Abrir y editar en Excalidraw"
                  class="absolute inset-0 z-10 flex items-end justify-end p-3 bg-transparent hover:bg-black/15 transition cursor-pointer group/ov">
                  <span class="opacity-0 group-hover/ov:opacity-100 transition px-3 py-1.5 rounded-xl bg-neutral-950/90 text-white text-xs font-medium shadow-lg border border-neutral-700/70">
                    Clic para abrir y editar en Excalidraw ↗
                  </span>
                </a>
              ` : ''}
            </div>
          </div>
        `;
      }

      if (b.blockKind === 'sketch') {
        const sizeCls = b.imageSize === 'small' ? 'max-w-sm' : (b.imageSize === 'large' ? 'max-w-full' : 'max-w-xl');
        const previewSrc = b.image || '';
        return `
          <div class="group bg-[#151515] rounded-2xl overflow-hidden border border-neutral-800/80">
            <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#1a1a1a] border-b border-neutral-800/70 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-bold shrink-0">✎</span>
                <span class="font-medium text-neutral-200 truncate">${escapeHtml(b.text || 'Bosquejo')}</span>
              </div>
              <div class="flex items-center gap-1 text-[11px]">
                <button type="button" onclick="openSketchModal('${pageId}', '${b.id}')" class="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-white text-neutral-950 font-semibold transition">Editar pizarra</button>
                <button type="button" onclick="setBlockImageSize('${b.id}','small')" class="px-1.5 py-1 rounded-lg ${b.imageSize === 'small' ? 'bg-neutral-700 text-white' : 'bg-[#222] text-neutral-400 hover:text-white'}">S</button>
                <button type="button" onclick="setBlockImageSize('${b.id}','medium')" class="px-1.5 py-1 rounded-lg ${(!b.imageSize || b.imageSize === 'medium') ? 'bg-neutral-700 text-white' : 'bg-[#222] text-neutral-400 hover:text-white'}">M</button>
                <button type="button" onclick="setBlockImageSize('${b.id}','large')" class="px-1.5 py-1 rounded-lg ${b.imageSize === 'large' ? 'bg-neutral-700 text-white' : 'bg-[#222] text-neutral-400 hover:text-white'}">L</button>
                <button type="button" onclick="deletePageBlock('${b.id}')" class="px-2 py-1 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25">✕</button>
              </div>
            </div>
            <div onclick="openSketchModal('${pageId}', '${b.id}')" title="Clic para seguir dibujando" class="p-3 cursor-pointer hover:bg-[#191919] transition">
              ${previewSrc
                ? `<img src="${previewSrc}" alt="${escapeHtml(b.text || 'Bosquejo')}" class="${sizeCls} w-full rounded-xl mx-auto block border border-neutral-800/70">`
                : `<div class="py-10 text-center text-xs text-neutral-500">Bosquejo vacío · Haz clic para abrir la pizarra</div>`
              }
            </div>
          </div>
        `;
      }

      if (b.image) {
        const sizeCls = b.imageSize === 'small' ? 'max-w-xs' : (b.imageSize === 'large' ? 'max-w-full' : 'max-w-md');
        return `
          <div class="group relative bg-[#151515] rounded-2xl p-3 space-y-2">
            <img src="${b.image}" onclick="openImageLightbox('${b.image}')" class="${sizeCls} w-full rounded-xl cursor-zoom-in mx-auto block">
            <div class="flex items-center justify-end gap-1.5 text-[11px] opacity-80 group-hover:opacity-100">
              <button type="button" onclick="setBlockImageSize('${b.id}','small')" class="px-2 py-0.5 rounded-lg bg-[#222] text-neutral-300 hover:text-white">Pequeño</button>
              <button type="button" onclick="setBlockImageSize('${b.id}','medium')" class="px-2 py-0.5 rounded-lg bg-[#222] text-neutral-300 hover:text-white">Mediano</button>
              <button type="button" onclick="setBlockImageSize('${b.id}','large')" class="px-2 py-0.5 rounded-lg bg-[#222] text-neutral-300 hover:text-white">Grande</button>
              <button type="button" onclick="deletePageBlock('${b.id}')" class="px-2 py-0.5 rounded-lg bg-red-500/15 text-red-400">✕</button>
            </div>
          </div>
        `;
      }
      if (Array.isArray(b.tableData)) {
        const rows = ensureNormalizedTable(b);
        return `
          <div class="bg-[#151515] rounded-2xl p-3 space-y-2 overflow-x-auto">
            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <button type="button" onclick="modifyPageTable('${b.id}','addRow')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">+ Fila</button>
              <button type="button" onclick="modifyPageTable('${b.id}','delRow')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">- Fila</button>
              <button type="button" onclick="modifyPageTable('${b.id}','addCol')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">+ Col</button>
              <button type="button" onclick="modifyPageTable('${b.id}','delCol')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">- Col</button>
              <span class="w-px h-3.5 bg-neutral-800 mx-0.5"></span>
              <button type="button" onclick="modifyPageTable('${b.id}','mergeRight')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">Combinar →</button>
              <button type="button" onclick="modifyPageTable('${b.id}','mergeDown')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">Combinar ↓</button>
              <button type="button" onclick="modifyPageTable('${b.id}','splitCell')" class="px-2 py-1 rounded-lg bg-[#222] text-neutral-300 hover:text-white">Dividir</button>
              <button type="button" onclick="deletePageBlock('${b.id}')" class="px-2 py-1 rounded-lg bg-red-500/15 text-red-400 ml-auto">Eliminar tabla</button>
            </div>
            <table class="page-table">
              <tbody>
                ${rows.map((row, rIdx) => `
                  <tr>
                    ${row.map((cell, cIdx) => {
                      if (cell.hidden) return '';
                      const isActive = activeTableCell && activeTableCell.blockId === b.id && activeTableCell.r === rIdx && activeTableCell.c === cIdx;
                      return `
                        <td contenteditable="true"
                          colspan="${cell.colspan}" rowspan="${cell.rowspan}"
                          class="${isActive ? 'active-cell' : ''}"
                          onfocus="activeTableCell={blockId:'${b.id}',r:${rIdx},c:${cIdx}}; document.querySelectorAll('.page-table td.active-cell').forEach(el=>el.classList.remove('active-cell')); this.classList.add('active-cell');"
                          oninput="updateTableCell('${b.id}',${rIdx},${cIdx},this)">${sanitizeHtml(cell.html)}</td>
                      `;
                    }).join('')}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
      if (b.blockKind === 'divider') {
        return `
          <div class="group flex items-center gap-2 py-2">
            <hr class="flex-1 border-neutral-800">
            <button type="button" onclick="deletePageBlock('${b.id}')" title="Eliminar separador" class="opacity-0 group-hover:opacity-100 text-xs text-neutral-600 hover:text-red-400 px-1 transition">✕</button>
          </div>
        `;
      }

      const kind = b.blockKind || 'paragraph';
      const isTodo = kind === 'todo';
      const isBullet = kind === 'bullet';
      const isNumbered = kind === 'numbered';
      const styleMap = {
        h1: 'text-2xl sm:text-3xl font-bold text-white pt-2',
        h2: 'text-xl sm:text-2xl font-bold text-white pt-1.5',
        heading: 'text-xl font-bold text-white pt-1.5',
        h3: 'text-lg font-semibold text-white pt-1',
        h4: 'text-base font-semibold text-neutral-100 pt-0.5',
        h5: 'text-sm font-semibold text-neutral-200 uppercase tracking-wide pt-0.5',
        h6: 'text-xs font-semibold text-neutral-400 uppercase tracking-wider pt-0.5',
        paragraph: 'text-sm text-neutral-200',
        todo: 'text-sm text-neutral-200',
        bullet: 'text-sm text-neutral-200',
        numbered: 'text-sm text-neutral-200'
      };
      const textCls = styleMap[kind] || styleMap.paragraph;
      const placeholderMap = {
        h1: 'Título 1', h2: 'Título 2', heading: 'Título', h3: 'Título 3',
        h4: 'Título 4', h5: 'Título 5', h6: 'Título 6',
        todo: 'Tarea...', bullet: 'Elemento de lista...', numbered: 'Elemento numerado...'
      };
      const placeholder = placeholderMap[kind] || "Escribe '/' para comandos...";

      return `
        <div class="group flex items-start gap-2 rounded-xl px-1.5 py-0.5 hover:bg-[#161616]/60 transition">
          ${isTodo ? `
            <button type="button" onclick="togglePageTodoBlock('${b.id}')" class="mt-0.5 w-5 h-5 rounded-md border ${b.status === 'done' ? 'bg-neutral-200 border-neutral-200 text-neutral-950' : 'border-neutral-600 text-transparent hover:border-neutral-400'} flex items-center justify-center text-[11px] font-bold shrink-0 transition">✓</button>
          ` : ''}
          ${isBullet ? `<span class="mt-0.5 w-4 text-center text-neutral-400 shrink-0 select-none">•</span>` : ''}
          ${isNumbered ? `<span class="mt-0.5 min-w-[20px] text-right text-xs text-neutral-400 shrink-0 select-none">${numIndex}.</span>` : ''}
          <div id="pageBlk_${b.id}" contenteditable="true"
            onfocus="activePageBlockId='${b.id}'"
            onblur="setTimeout(() => { if (pageSlashState.blockId === '${b.id}') closePageSlashMenu(); }, 140)"
            oninput="handlePageBlockInput('${pageId}', '${b.id}', this)"
            onpaste="handlePageBlockPaste(event, '${pageId}', '${b.id}', this)"
            onkeydown="handlePageBlockKeydown(event, '${pageId}', '${b.id}', this)"
            data-placeholder="${placeholder}"
            class="flex-1 min-w-0 focus:outline-none leading-relaxed break-words ${textCls} ${isTodo && b.status === 'done' ? 'line-through text-neutral-500' : ''}">${sanitizeHtml(b.html) || escapeHtml(b.text || '')}</div>
          <button type="button" onclick="deletePageBlock('${b.id}')" title="Eliminar bloque" class="opacity-0 group-hover:opacity-100 text-xs text-neutral-600 hover:text-red-400 px-1 pt-0.5 transition">✕</button>
        </div>
      `;
    }
