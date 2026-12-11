(window.OX_JS = window.OX_JS || {}).bloques = '7'; // versión: ver index.html

    function togglePageTodoBlock(blockId) {
      const b = state.entries.find(x => x.id === blockId);
      if (!b) return;
      b.status = b.status === 'done' ? 'open' : 'done';
      saveState();
      renderMainBody();
    }

    function updatePageCollection(pageId, colId) {
      const pg = state.entries.find(e => e.id === pageId);
      if (!pg) return;
      pg.collectionId = colId || null;
      pg.collectionIds = colId ? [colId] : [];
      saveState();
      renderSidebar();
    }

    function execFormatCmd(cmd, val = null) {
      document.execCommand(cmd, false, val);
      if (activePageBlockId) {
        const el = document.getElementById(`pageBlk_${activePageBlockId}`);
        if (el) updatePageBlockHtml(activePageBlockId, el);
      }
    }

    function openCustomColorPicker(target) {
      activePaletteTarget = target;
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) savedSelectionRange = sel.getRangeAt(0).cloneRange();
      document.getElementById('paletteColorPicker')?.click();
    }

    function handlePalettePickerInput(color) {
      if (savedSelectionRange) {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedSelectionRange);
      }
      execFormatCmd(activePaletteTarget === 'text' ? 'foreColor' : 'hiliteColor', color);
    }

    function handlePalettePickerChange(color) {
      handlePalettePickerInput(color);
    }

    function updatePageBlockHtml(blockId, el) {
      const b = state.entries.find(x => x.id === blockId);
      if (!b) return;
      b.html = el.innerHTML;
      b.text = el.innerText;
      scheduleLocalSave();
    }

    function handlePageBlockInput(pageId, blockId, el) {
      updatePageBlockHtml(blockId, el);
      const raw = (el.innerText || '').replace(/\u00A0/g, ' ');
      const trimmed = raw.trim();
      if (trimmed.startsWith('/')) {
        pageSlashState = {
          open: true,
          pageId,
          blockId,
          query: trimmed.slice(1),
          selectedIdx: 0
        };
        renderPageSlashMenuDOM(el);
      } else if (pageSlashState.open && pageSlashState.blockId === blockId) {
        closePageSlashMenu();
      }
    }

    function handlePageBlockPaste(e, pageId, blockId, el) {
      const cd = e.clipboardData || window.clipboardData;
      if (!cd) return;
      const text = (cd.getData('text/plain') || '').trim();
      if (isExcalidrawUrl(text) && (el.innerText || '').trim() === '') {
        e.preventDefault();
        insertExcalidrawBlockInPage(pageId, text, 'Pizarra Excalidraw', blockId);
        const cur = state.entries.find(x => x.id === blockId);
        if (cur && !(cur.text || '').trim()) cur.deleted = true;
        saveState();
        renderMainBody();
        showToast('Vista previa de Excalidraw insertada');
      }
    }

    function handlePageBlockKeydown(e, pageId, blockId, el) {
      if (pageSlashState.open && pageSlashState.blockId === blockId) {
        const cmds = getFilteredPageSlashCommands();
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          pageSlashState.selectedIdx = (pageSlashState.selectedIdx + 1) % Math.max(1, cmds.length);
          renderPageSlashMenuDOM(el);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          pageSlashState.selectedIdx = (pageSlashState.selectedIdx - 1 + cmds.length) % Math.max(1, cmds.length);
          renderPageSlashMenuDOM(el);
          return;
        }
        // Tab elige la opción resaltada igual que Enter (no con Mayús ni si no hay opciones: entonces Tab es normal)
        const tabElige = e.key === 'Tab' && cmds.length && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing;
        if (e.key === 'Enter' || tabElige) {
          e.preventDefault();
          const chosen = cmds[pageSlashState.selectedIdx];
          if (chosen) applyPageSlashCommand(chosen.id);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          closePageSlashMenu();
          return;
        }
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const curBlk = state.entries.find(x => x.id === blockId);
        const curKind = curBlk?.blockKind || 'paragraph';
        const isEmpty = (el.innerText || '').trim() === '';

        // Si presiona Enter en una lista/casilla vacía, vuelve a párrafo normal
        if (isEmpty && ['todo', 'bullet', 'numbered'].includes(curKind)) {
          curBlk.blockKind = 'paragraph';
          saveState();
          renderMainBody();
          setTimeout(() => document.getElementById(`pageBlk_${blockId}`)?.focus(), 30);
          return;
        }

        const nextKind = ['todo', 'bullet', 'numbered'].includes(curKind) ? curKind : 'paragraph';
        const newId = uid('blk');
        const idx = state.entries.findIndex(x => x.id === blockId);
        const newBlk = { id: newId, type: 'note', blockKind: nextKind, status: 'open', text: '', html: '', parentId: pageId, createdAt: Date.now() };
        state.entries.splice(idx + 1, 0, newBlk);
        saveState();
        renderMainBody();
        setTimeout(() => document.getElementById(`pageBlk_${newId}`)?.focus(), 30);
      } else if (e.key === 'Backspace' && (el.innerText || '').trim() === '') {
        const curBlk = state.entries.find(x => x.id === blockId);
        if (curBlk && curBlk.blockKind && curBlk.blockKind !== 'paragraph') {
          e.preventDefault();
          curBlk.blockKind = 'paragraph';
          saveState();
          renderMainBody();
          setTimeout(() => document.getElementById(`pageBlk_${blockId}`)?.focus(), 30);
          return;
        }
        const siblings = state.entries.filter(x => !x.deleted && x.parentId === pageId);
        if (siblings.length > 1) {
          e.preventDefault();
          const curIdx = siblings.findIndex(x => x.id === blockId);
          const prevBlk = siblings[Math.max(0, curIdx - 1)];
          deletePageBlock(blockId);
          if (prevBlk) setTimeout(() => document.getElementById(`pageBlk_${prevBlk.id}`)?.focus(), 30);
        }
      }
    }

    function appendTextBlockInPage(pageId) {
      const newId = uid('blk');
      state.entries.push({ id: newId, type: 'note', blockKind: 'paragraph', status: 'open', text: '', html: '', parentId: pageId, createdAt: Date.now() });
      saveState();
      renderMainBody();
      setTimeout(() => document.getElementById(`pageBlk_${newId}`)?.focus(), 30);
    }

    function insertImageBlockInPage(pageId, dataUrl, afterBlockId = null) {
      const newBlk = { id: uid('blk'), type: 'note', blockKind: 'image', status: 'open', text: '', image: dataUrl, imageSize: 'medium', parentId: pageId, createdAt: Date.now() };
      const idx = afterBlockId ? state.entries.findIndex(x => x.id === afterBlockId) : -1;
      if (idx !== -1) state.entries.splice(idx + 1, 0, newBlk);
      else state.entries.push(newBlk);
      saveState();
      renderMainBody();
    }

    function setBlockImageSize(blockId, size) {
      const b = state.entries.find(x => x.id === blockId);
      if (b) { b.imageSize = size; saveState(); renderMainBody(); }
    }

    function insertTableBlockInPage(pageId) {
      state.entries.push({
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
      });
      saveState();
      renderMainBody();
    }

    function updateTableCell(blockId, r, c, tdEl) {
      const b = state.entries.find(x => x.id === blockId);
      if (!b || !Array.isArray(b.tableData) || !b.tableData[r]) return;
      const cell = normalizeTableCell(b.tableData[r][c]);
      cell.html = tdEl.innerHTML;
      b.tableData[r][c] = cell;
      scheduleLocalSave();
    }

    function modifyPageTable(blockId, action) {
      const b = state.entries.find(x => x.id === blockId);
      if (!b || !Array.isArray(b.tableData)) return;
      const rows = ensureNormalizedTable(b);
      const numRows = rows.length;
      const numCols = rows[0]?.length || 2;

      if (action === 'addRow') {
        rows.push(Array.from({ length: numCols }, () => normalizeTableCell('')));
      } else if (action === 'delRow' && numRows > 1) {
        rows.pop();
        rows.forEach((row, rIdx) => row.forEach(cell => {
          if (rIdx + cell.rowspan > rows.length) cell.rowspan = Math.max(1, rows.length - rIdx);
        }));
      } else if (action === 'addCol') {
        rows.forEach(r => r.push(normalizeTableCell('')));
      } else if (action === 'delCol' && numCols > 1) {
        rows.forEach(r => {
          r.pop();
          r.forEach((cell, cIdx) => {
            if (cIdx + cell.colspan > r.length) cell.colspan = Math.max(1, r.length - cIdx);
          });
        });
      } else if (action === 'mergeRight' || action === 'mergeDown' || action === 'splitCell') {
        if (!activeTableCell || activeTableCell.blockId !== blockId) {
          showToast('Selecciona una celda primero');
          return;
        }
        const { r, c } = activeTableCell;
        const cell = rows[r]?.[c];
        if (!cell || cell.hidden) return;

        if (action === 'mergeRight') {
          const nextC = c + cell.colspan;
          const neighbor = rows[r]?.[nextC];
          if (!neighbor || neighbor.hidden || neighbor.rowspan !== cell.rowspan) {
            showToast('No se puede combinar a la derecha');
            return;
          }
          if (neighbor.html) cell.html = cell.html ? `${cell.html} ${neighbor.html}` : neighbor.html;
          const addSpan = neighbor.colspan;
          for (let rr = r; rr < r + cell.rowspan; rr++) {
            for (let cc = nextC; cc < nextC + addSpan; cc++) {
              if (rows[rr]?.[cc]) rows[rr][cc] = { html: '', colspan: 1, rowspan: 1, hidden: true };
            }
          }
          cell.colspan += addSpan;
        } else if (action === 'mergeDown') {
          const nextR = r + cell.rowspan;
          const neighbor = rows[nextR]?.[c];
          if (!neighbor || neighbor.hidden || neighbor.colspan !== cell.colspan) {
            showToast('No se puede combinar hacia abajo');
            return;
          }
          if (neighbor.html) cell.html = cell.html ? `${cell.html}<br>${neighbor.html}` : neighbor.html;
          const addSpan = neighbor.rowspan;
          for (let rr = nextR; rr < nextR + addSpan; rr++) {
            for (let cc = c; cc < c + cell.colspan; cc++) {
              if (rows[rr]?.[cc]) rows[rr][cc] = { html: '', colspan: 1, rowspan: 1, hidden: true };
            }
          }
          cell.rowspan += addSpan;
        } else if (action === 'splitCell') {
          if (cell.colspan === 1 && cell.rowspan === 1) return;
          for (let rr = r; rr < r + cell.rowspan; rr++) {
            for (let cc = c; cc < c + cell.colspan; cc++) {
              if (rows[rr]?.[cc]) {
                rows[rr][cc].colspan = 1;
                rows[rr][cc].rowspan = 1;
                rows[rr][cc].hidden = false;
              }
            }
          }
        }
      }
      saveState();
      renderMainBody();
    }

    function deletePageBlock(blockId) {
      const b = state.entries.find(x => x.id === blockId);
      if (b) { b.deleted = true; saveState(); renderMainBody(); }
    }
