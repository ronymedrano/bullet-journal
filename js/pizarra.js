(window.OX_JS = window.OX_JS || {}).pizarra = '3'; // versión: ver index.html

    // =========================================================================
    // BLOQUE EXCALIDRAW (VISTA PREVIA + ACTUALIZAR ENLACE)
    // =========================================================================
    let excalidrawModalCtx = { pageId: null, blockId: null, afterBlockId: null };

    function openExcalidrawModal(pageId, blockId = null, afterBlockId = null) {
      excalidrawModalCtx = { pageId, blockId, afterBlockId };
      const existing = blockId ? state.entries.find(x => x.id === blockId) : null;
      document.getElementById('excalidrawModalTitle').textContent = existing ? 'Actualizar enlace de Excalidraw' : 'Insertar enlace de Excalidraw';
      document.getElementById('excalidrawTitleInput').value = existing ? (existing.text || '') : '';
      document.getElementById('excalidrawUrlInput').value = existing ? (existing.excalidrawUrl || '') : '';
      const m = document.getElementById('excalidrawModal');
      m.classList.remove('hidden');
      m.classList.add('flex');
      setTimeout(() => document.getElementById('excalidrawUrlInput')?.focus(), 50);
    }

    function closeExcalidrawModal() {
      const m = document.getElementById('excalidrawModal');
      m.classList.add('hidden');
      m.classList.remove('flex');
    }

    function insertExcalidrawBlockInPage(pageId, url, title = 'Pizarra Excalidraw', afterBlockId = null) {
      const newBlk = {
        id: uid('blk'),
        type: 'note',
        blockKind: 'excalidraw',
        status: 'open',
        text: title || 'Pizarra Excalidraw',
        excalidrawUrl: url,
        excalidrawHeight: 'medium',
        parentId: pageId,
        createdAt: Date.now()
      };
      const idx = afterBlockId ? state.entries.findIndex(x => x.id === afterBlockId) : -1;
      if (idx !== -1) state.entries.splice(idx + 1, 0, newBlk);
      else state.entries.push(newBlk);
      return newBlk;
    }

    function saveExcalidrawModal() {
      const url = (document.getElementById('excalidrawUrlInput')?.value || '').trim();
      const title = (document.getElementById('excalidrawTitleInput')?.value || '').trim() || 'Pizarra Excalidraw';
      if (!isExcalidrawUrl(url)) {
        showToast('Pega un enlace válido de excalidraw.com');
        return;
      }
      const { pageId, blockId, afterBlockId } = excalidrawModalCtx;
      if (blockId) {
        const b = state.entries.find(x => x.id === blockId);
        if (b) {
          b.text = title;
          b.excalidrawUrl = url;
        }
      } else if (pageId) {
        insertExcalidrawBlockInPage(pageId, url, title, afterBlockId);
        if (afterBlockId) {
          const prev = state.entries.find(x => x.id === afterBlockId);
          if (prev && prev.blockKind === 'paragraph' && !(prev.text || '').trim()) prev.deleted = true;
        }
      }
      saveState();
      closeExcalidrawModal();
      renderMainBody();
      showToast(blockId ? 'Enlace de Excalidraw actualizado' : 'Pizarra Excalidraw insertada');
    }

    function setExcalidrawBlockHeight(blockId, size) {
      const b = state.entries.find(x => x.id === blockId);
      if (b) { b.excalidrawHeight = size; saveState(); renderMainBody(); }
    }

    function toggleExcalidrawInteractive(blockId) {
      interactiveExcalidrawBlocks[blockId] = !interactiveExcalidrawBlocks[blockId];
      renderMainBody();
    }

    // =========================================================================
    // PIZARRA DE BOSQUEJOS NATIVA INTEGRADA (VECTORIAL + TÁCTIL + FIREBASE)
    // =========================================================================
    let sketchCtx = {
      open: false,
      pageId: null,
      blockId: null,
      afterBlockId: null,
      tool: 'pen',
      color: '#f5f5f5',
      size: 4,
      bg: 'dark',
      elements: [],
      undoStack: [],
      redoStack: [],
      drawing: false,
      draftEl: null,
      floatingPos: null
    };
    let sketchEventsBound = false;

    function openSketchModal(pageId, blockId = null, afterBlockId = null) {
      const existing = blockId ? state.entries.find(x => x.id === blockId) : null;
      let parsedEls = [];
      if (existing && typeof existing.sketchDataJson === 'string') {
        try { parsedEls = JSON.parse(existing.sketchDataJson) || []; } catch (e) { parsedEls = []; }
      }
      sketchCtx.open = true;
      sketchCtx.pageId = pageId;
      sketchCtx.blockId = blockId;
      sketchCtx.afterBlockId = afterBlockId;
      sketchCtx.bg = existing?.sketchBg || 'dark';
      sketchCtx.elements = Array.isArray(parsedEls) ? parsedEls : [];
      sketchCtx.undoStack = [];
      sketchCtx.redoStack = [];
      sketchCtx.drawing = false;
      sketchCtx.draftEl = null;

      document.getElementById('sketchTitleInput').value = existing ? (existing.text || '') : '';
      const m = document.getElementById('sketchModal');
      m.classList.remove('hidden');
      m.classList.add('flex');

      setSketchTool(sketchCtx.tool);
      setSketchColor(sketchCtx.bg === 'light' && sketchCtx.color === '#f5f5f5' ? '#171717' : sketchCtx.color);
      setSketchSize(sketchCtx.size);
      updateSketchBgButton();

      bindSketchCanvasEvents();
      requestAnimationFrame(() => {
        resizeSketchCanvas();
        redrawSketchCanvas();
      });
    }

    function closeSketchModal() {
      sketchCtx.open = false;
      const inp = document.getElementById('sketchFloatingText');
      if (inp) inp.classList.add('hidden');
      const m = document.getElementById('sketchModal');
      m.classList.add('hidden');
      m.classList.remove('flex');
    }

    function setSketchTool(tool) {
      sketchCtx.tool = tool;
      document.querySelectorAll('.sketch-tool-btn').forEach(btn => {
        const active = btn.dataset.stool === tool;
        btn.className = `sketch-tool-btn px-2.5 py-1.5 rounded-xl transition ${active ? 'bg-neutral-100 text-neutral-950 font-bold' : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'}`;
      });
      const canvas = document.getElementById('sketchCanvas');
      if (canvas) canvas.style.cursor = tool === 'text' ? 'text' : (tool === 'eraser' ? 'cell' : 'crosshair');
    }

    function setSketchColor(color) {
      sketchCtx.color = color;
      document.querySelectorAll('.sketch-color-btn').forEach(btn => {
        const active = btn.dataset.scolor === color;
        btn.classList.toggle('ring-2', active);
        btn.classList.toggle('ring-offset-2', active);
        btn.classList.toggle('ring-offset-[#141414]', active);
        btn.classList.toggle('ring-white', active);
      });
    }

    function setSketchSize(size) {
      sketchCtx.size = size;
      document.querySelectorAll('.sketch-size-btn').forEach(btn => {
        const active = Number(btn.dataset.ssize) === size;
        btn.className = `sketch-size-btn px-2 py-1 rounded-lg transition ${active ? 'bg-neutral-200 text-neutral-950 font-semibold' : 'bg-[#222222] text-neutral-300 hover:text-white'}`;
      });
    }

    function updateSketchBgButton() {
      const btn = document.getElementById('sketchBgToggleBtn');
      if (btn) btn.textContent = sketchCtx.bg === 'dark' ? 'Oscuro' : 'Claro';
    }

    function toggleSketchBg() {
      sketchCtx.bg = sketchCtx.bg === 'dark' ? 'light' : 'dark';
      if (sketchCtx.bg === 'light' && sketchCtx.color === '#f5f5f5') setSketchColor('#171717');
      if (sketchCtx.bg === 'dark' && sketchCtx.color === '#171717') setSketchColor('#f5f5f5');
      updateSketchBgButton();
      redrawSketchCanvas();
    }

    function pushSketchUndo() {
      sketchCtx.undoStack.push(JSON.stringify(sketchCtx.elements));
      if (sketchCtx.undoStack.length > 40) sketchCtx.undoStack.shift();
      sketchCtx.redoStack = [];
    }

    function undoSketch() {
      if (!sketchCtx.undoStack.length) return;
      sketchCtx.redoStack.push(JSON.stringify(sketchCtx.elements));
      sketchCtx.elements = JSON.parse(sketchCtx.undoStack.pop());
      redrawSketchCanvas();
    }

    function redoSketch() {
      if (!sketchCtx.redoStack.length) return;
      sketchCtx.undoStack.push(JSON.stringify(sketchCtx.elements));
      sketchCtx.elements = JSON.parse(sketchCtx.redoStack.pop());
      redrawSketchCanvas();
    }

    function clearSketchCanvas() {
      if (!sketchCtx.elements.length) return;
      pushSketchUndo();
      sketchCtx.elements = [];
      redrawSketchCanvas();
    }

    function resizeSketchCanvas() {
      const canvas = document.getElementById('sketchCanvas');
      const wrap = document.getElementById('sketchCanvasWrapper');
      if (!canvas || !wrap) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = wrap.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawSketchElement(ctx, el) {
      ctx.save();
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineWidth = el.size || 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (el.type === 'pen' && Array.isArray(el.points) && el.points.length) {
        ctx.beginPath();
        ctx.moveTo(el.points[0].x, el.points[0].y);
        for (let i = 1; i < el.points.length; i++) {
          const prev = el.points[i - 1];
          const cur = el.points[i];
          const midX = (prev.x + cur.x) / 2;
          const midY = (prev.y + cur.y) / 2;
          ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        }
        const last = el.points[el.points.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      } else if (el.type === 'line') {
        ctx.beginPath();
        ctx.moveTo(el.x1, el.y1);
        ctx.lineTo(el.x2, el.y2);
        ctx.stroke();
      } else if (el.type === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(el.x1, el.y1);
        ctx.lineTo(el.x2, el.y2);
        ctx.stroke();
        const ang = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
        const headLen = Math.max(11, (el.size || 3) * 3.2);
        ctx.beginPath();
        ctx.moveTo(el.x2, el.y2);
        ctx.lineTo(el.x2 - headLen * Math.cos(ang - 0.45), el.y2 - headLen * Math.sin(ang - 0.45));
        ctx.moveTo(el.x2, el.y2);
        ctx.lineTo(el.x2 - headLen * Math.cos(ang + 0.45), el.y2 - headLen * Math.sin(ang + 0.45));
        ctx.stroke();
      } else if (el.type === 'rect') {
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(el.x1, el.y1, el.x2 - el.x1, el.y2 - el.y1, 6) : ctx.rect(el.x1, el.y1, el.x2 - el.x1, el.y2 - el.y1);
        ctx.stroke();
      } else if (el.type === 'ellipse') {
        const cx = (el.x1 + el.x2) / 2;
        const cy = (el.y1 + el.y2) / 2;
        const rx = Math.abs(el.x2 - el.x1) / 2;
        const ry = Math.abs(el.y2 - el.y1) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (el.type === 'text' && el.text) {
        const fSize = Math.max(14, (el.size || 4) * 4.5);
        ctx.font = `500 ${fSize}px Inter, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(el.text, el.x1, el.y1);
      }
      ctx.restore();
    }

    function redrawSketchCanvas() {
      const canvas = document.getElementById('sketchCanvas');
      const wrap = document.getElementById('sketchCanvasWrapper');
      if (!canvas || !wrap) return;
      const ctx = canvas.getContext('2d');
      const rect = wrap.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;

      // Fondo + cuadrícula sutil de puntos
      ctx.fillStyle = sketchCtx.bg === 'dark' ? '#121212' : '#fafafa';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = sketchCtx.bg === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      const step = 24;
      for (let x = step; x < w; x += step) {
        for (let y = step; y < h; y += step) {
          ctx.fillRect(x, y, 1.5, 1.5);
        }
      }

      sketchCtx.elements.forEach(el => drawSketchElement(ctx, el));
      if (sketchCtx.draftEl) drawSketchElement(ctx, sketchCtx.draftEl);
    }

    function eraseSketchAt(x, y) {
      const threshold = 16;
      const idx = sketchCtx.elements.findIndex(el => {
        if (el.type === 'pen' && el.points) {
          return el.points.some(pt => Math.hypot(pt.x - x, pt.y - y) <= threshold);
        }
        if (el.type === 'text') {
          return x >= el.x1 - 8 && x <= el.x1 + (el.text?.length || 1) * 11 && y >= el.y1 - 8 && y <= el.y1 + 28;
        }
        const minX = Math.min(el.x1, el.x2) - threshold;
        const maxX = Math.max(el.x1, el.x2) + threshold;
        const minY = Math.min(el.y1, el.y2) - threshold;
        const maxY = Math.max(el.y1, el.y2) + threshold;
        return x >= minX && x <= maxX && y >= minY && y <= maxY;
      });
      if (idx !== -1) {
        pushSketchUndo();
        sketchCtx.elements.splice(idx, 1);
        redrawSketchCanvas();
      }
    }

    function handleSketchFloatingTextKey(e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitSketchFloatingText();
      } else if (e.key === 'Escape') {
        const inp = document.getElementById('sketchFloatingText');
        if (inp) { inp.value = ''; inp.classList.add('hidden'); }
        sketchCtx.floatingPos = null;
      }
    }

    function commitSketchFloatingText() {
      const inp = document.getElementById('sketchFloatingText');
      if (!inp || inp.classList.contains('hidden')) return;
      const txt = inp.value.trim();
      inp.classList.add('hidden');
      inp.value = '';
      if (txt && sketchCtx.floatingPos) {
        pushSketchUndo();
        sketchCtx.elements.push({
          type: 'text',
          x1: sketchCtx.floatingPos.x,
          y1: sketchCtx.floatingPos.y,
          text: txt,
          color: sketchCtx.color,
          size: sketchCtx.size
        });
        redrawSketchCanvas();
      }
      sketchCtx.floatingPos = null;
    }

    function bindSketchCanvasEvents() {
      if (sketchEventsBound) return;
      sketchEventsBound = true;
      const canvas = document.getElementById('sketchCanvas');
      if (!canvas) return;

      const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
      };

      canvas.addEventListener('pointerdown', (e) => {
        if (!sketchCtx.open) return;
        e.preventDefault();
        canvas.setPointerCapture(e.pointerId);
        const pos = getPos(e);

        if (sketchCtx.tool === 'text') {
          const inp = document.getElementById('sketchFloatingText');
          sketchCtx.floatingPos = pos;
          inp.style.left = `${Math.max(8, pos.x)}px`;
          inp.style.top = `${Math.max(8, pos.y)}px`;
          inp.classList.remove('hidden');
          inp.value = '';
          setTimeout(() => inp.focus(), 20);
          return;
        }

        if (sketchCtx.tool === 'eraser') {
          sketchCtx.drawing = true;
          eraseSketchAt(pos.x, pos.y);
          return;
        }

        sketchCtx.drawing = true;
        if (sketchCtx.tool === 'pen') {
          sketchCtx.draftEl = { type: 'pen', color: sketchCtx.color, size: sketchCtx.size, points: [pos] };
        } else {
          sketchCtx.draftEl = { type: sketchCtx.tool, color: sketchCtx.color, size: sketchCtx.size, x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
        }
        redrawSketchCanvas();
      });

      canvas.addEventListener('pointermove', (e) => {
        if (!sketchCtx.open || !sketchCtx.drawing) return;
        e.preventDefault();
        const pos = getPos(e);
        if (sketchCtx.tool === 'eraser') {
          eraseSketchAt(pos.x, pos.y);
          return;
        }
        if (!sketchCtx.draftEl) return;
        if (sketchCtx.draftEl.type === 'pen') {
          const pts = sketchCtx.draftEl.points;
          const last = pts[pts.length - 1];
          if (!last || Math.hypot(pos.x - last.x, pos.y - last.y) > 2) {
            pts.push(pos);
          }
        } else {
          sketchCtx.draftEl.x2 = pos.x;
          sketchCtx.draftEl.y2 = pos.y;
        }
        redrawSketchCanvas();
      });

      const finishStroke = () => {
        if (!sketchCtx.drawing) return;
        sketchCtx.drawing = false;
        if (sketchCtx.draftEl) {
          pushSketchUndo();
          sketchCtx.elements.push(sketchCtx.draftEl);
          sketchCtx.draftEl = null;
          redrawSketchCanvas();
        }
      };

      canvas.addEventListener('pointerup', finishStroke);
      canvas.addEventListener('pointercancel', finishStroke);

      window.addEventListener('resize', () => {
        if (sketchCtx.open) {
          resizeSketchCanvas();
          redrawSketchCanvas();
        }
      });

      window.addEventListener('keydown', (e) => {
        if (!sketchCtx.open) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) redoSketch(); else undoSketch();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          redoSketch();
        } else if (e.key === 'Escape') {
          closeSketchModal();
        }
      });
    }

    function exportTrimmedSketchPreview() {
      const canvas = document.getElementById('sketchCanvas');
      if (!canvas) return '';
      return canvas.toDataURL('image/jpeg', 0.82);
    }

    function saveSketchModal() {
      commitSketchFloatingText();
      redrawSketchCanvas();
      const title = (document.getElementById('sketchTitleInput')?.value || '').trim() || 'Bosquejo';
      const previewUrl = exportTrimmedSketchPreview();
      const dataJson = JSON.stringify(sketchCtx.elements);
      const { pageId, blockId, afterBlockId } = sketchCtx;

      if (blockId) {
        const b = state.entries.find(x => x.id === blockId);
        if (b) {
          b.text = title;
          b.sketchDataJson = dataJson;
          b.sketchBg = sketchCtx.bg;
          b.image = previewUrl;
        }
      } else if (pageId) {
        const newBlk = {
          id: uid('blk'),
          type: 'note',
          blockKind: 'sketch',
          status: 'open',
          text: title,
          sketchDataJson: dataJson,
          sketchBg: sketchCtx.bg,
          image: previewUrl,
          imageSize: 'medium',
          parentId: pageId,
          createdAt: Date.now()
        };
        const idx = afterBlockId ? state.entries.findIndex(x => x.id === afterBlockId) : -1;
        if (idx !== -1) state.entries.splice(idx + 1, 0, newBlk);
        else state.entries.push(newBlk);
        if (afterBlockId) {
          const prev = state.entries.find(x => x.id === afterBlockId);
          if (prev && prev.blockKind === 'paragraph' && !(prev.text || '').trim()) prev.deleted = true;
        }
      }

      saveState();
      closeSketchModal();
      renderMainBody();
      showToast('Bosquejo guardado');
    }

    // Compresión de imágenes
    function compressImageDataUrl(dataUrl, callback) {
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1200;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          callback(canvas.toDataURL('image/jpeg', 0.8));
        } catch (e) { callback(dataUrl); }
      };
      img.onerror = () => callback(dataUrl);
      img.src = dataUrl;
    }
