(window.OX_JS = window.OX_JS || {}).grafo = '2'; // versión: ver index.html

    // =========================================================================
    // MOTOR DE GRAFO INTERACTIVO ESTILO ANYTYPE (ZOOM LOD + FÍSICA + TÁCTIL)
    // =========================================================================
    let graphAnimId = null;
    let graphResizeHandler = null;
    let graphRuntime = null;

    function stopInteractiveGraph() {
      if (graphAnimId) {
        cancelAnimationFrame(graphAnimId);
        graphAnimId = null;
      }
      if (graphResizeHandler) {
        window.removeEventListener('resize', graphResizeHandler);
        graphResizeHandler = null;
      }
      graphRuntime = null;
    }

    function adjustGraphZoom(factor) {
      if (!graphRuntime) return;
      graphRuntime.cam.zoom = Math.min(3.5, Math.max(0.22, graphRuntime.cam.zoom * factor));
    }

    function resetGraphCamera() {
      if (!graphRuntime) return;
      graphRuntime.cam.x = 0;
      graphRuntime.cam.y = 0;
      graphRuntime.cam.zoom = 1.0;
    }

    function buildGraphData() {
      const nodes = [];
      const edges = [];
      const nodeMap = new Map();
      const active = getActiveEntries();

      const addNode = (node) => {
        if (nodeMap.has(node.id)) return nodeMap.get(node.id);
        const angle = Math.random() * Math.PI * 2;
        const radius = 50 + Math.random() * 140;
        const full = {
          ...node,
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
          degree: 0
        };
        nodes.push(full);
        nodeMap.set(full.id, full);
        return full;
      };

      const addEdge = (sourceId, targetId) => {
        if (!sourceId || !targetId || sourceId === targetId) return;
        if (!nodeMap.has(sourceId) || !nodeMap.has(targetId)) return;
        const exists = edges.some(e =>
          (e.source === sourceId && e.target === targetId) ||
          (e.source === targetId && e.target === sourceId)
        );
        if (!exists) {
          edges.push({ source: sourceId, target: targetId });
          nodeMap.get(sourceId).degree++;
          nodeMap.get(targetId).degree++;
        }
      };

      // 1. Colecciones y subcolecciones
      getActiveCollections().forEach(c => {
        addNode({
          id: `col:${c.id}`,
          kind: c.parentId ? 'subcollection' : 'collection',
          label: c.name,
          color: c.parentId ? '#a855f7' : '#38bdf8',
          baseRadius: c.parentId ? 7.5 : 9.5,
          refId: c.id
        });
      });
      getActiveCollections().forEach(c => {
        if (c.parentId) addEdge(`col:${c.parentId}`, `col:${c.id}`);
      });

      // 2. Hojas
      const pages = active.filter(e => e.type === 'page');
      pages.forEach(p => {
        const pgNode = addNode({
          id: `page:${p.id}`,
          kind: 'page',
          label: p.text || 'Sin título',
          color: '#4ade80',
          baseRadius: 7.5,
          refId: p.id
        });
        getEntryCollectionIds(p).forEach(cid => addEdge(`col:${cid}`, pgNode.id));

        // Imágenes dentro de la hoja
        const imgBlocks = active.filter(b => b.parentId === p.id && b.image);
        imgBlocks.forEach((b, i) => {
          const imgNode = addNode({
            id: `img:${b.id}`,
            kind: 'image',
            label: b.text ? b.text.slice(0, 22) : `Imagen ${i + 1}`,
            color: '#fb923c',
            baseRadius: 5.5,
            imageSrc: b.image,
            refId: b.id
          });
          addEdge(pgNode.id, imgNode.id);
        });
      });

      // 3. Entradas con imagen directa (fuera de hojas)
      active.filter(e => !e.parentId && e.type !== 'page' && e.image).forEach((e, i) => {
        const imgNode = addNode({
          id: `img:${e.id}`,
          kind: 'image',
          label: e.text ? e.text.slice(0, 22) : `Imagen ${i + 1}`,
          color: '#fb923c',
          baseRadius: 5.5,
          imageSrc: e.image,
          refId: e.id
        });
        getEntryCollectionIds(e).forEach(cid => addEdge(`col:${cid}`, imgNode.id));
      });

      // 4. Tags y sus vínculos con colecciones u hojas
      active.forEach(e => {
        const tags = extractTags(e.text);
        if (!tags.length) return;
        tags.forEach(t => {
          const tagNode = addNode({
            id: `tag:${t}`,
            kind: 'tag',
            label: t,
            color: '#facc15',
            baseRadius: 6,
            refId: t
          });
          if (e.type === 'page') addEdge(`page:${e.id}`, tagNode.id);
          else if (e.parentId && nodeMap.has(`page:${e.parentId}`)) addEdge(`page:${e.parentId}`, tagNode.id);
          getEntryCollectionIds(e).forEach(cid => addEdge(`col:${cid}`, tagNode.id));
        });
      });

      return { nodes, edges, nodeMap };
    }

    function initInteractiveGraph() {
      stopInteractiveGraph();
      const canvas = document.getElementById('graphCanvas');
      const container = document.getElementById('graphContainer');
      if (!canvas || !container) return;

      const ctx = canvas.getContext('2d');
      const { nodes, edges, nodeMap } = buildGraphData();
      const cam = { x: 0, y: 0, zoom: 1.05 };
      let hoveredNode = null;
      let draggingNode = null;
      let isPanning = false;
      let pointerDownPos = { x: 0, y: 0 };
      let lastPointerPos = { x: 0, y: 0 };
      let movedDuringDrag = false;
      let pinchStartDist = null;
      let pinchStartZoom = 1;

      graphRuntime = { cam, nodes, edges };

      const resizeCanvas = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = container.getBoundingClientRect();
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resizeCanvas();
      graphResizeHandler = resizeCanvas;
      window.addEventListener('resize', resizeCanvas);

      const getCanvasSize = () => {
        const rect = container.getBoundingClientRect();
        return { w: rect.width, h: rect.height };
      };

      const screenToWorld = (sx, sy) => {
        const { w, h } = getCanvasSize();
        return {
          x: (sx - w / 2) / cam.zoom - cam.x,
          y: (sy - h / 2) / cam.zoom - cam.y
        };
      };

      const worldToScreen = (wx, wy) => {
        const { w, h } = getCanvasSize();
        return {
          x: (wx + cam.x) * cam.zoom + w / 2,
          y: (wy + cam.y) * cam.zoom + h / 2
        };
      };

      const findNodeAt = (sx, sy) => {
        const { x, y } = screenToWorld(sx, sy);
        const hitPad = Math.max(10, 14 / cam.zoom);
        for (let i = nodes.length - 1; i >= 0; i--) {
          const n = nodes[i];
          const r = n.baseRadius + Math.min(4, n.degree * 0.5) + hitPad;
          const dx = x - n.x;
          const dy = y - n.y;
          if (dx * dx + dy * dy <= r * r) return n;
        }
        return null;
      };

      const getLocalPoint = (clientX, clientY) => {
        const rect = canvas.getBoundingClientRect();
        return { x: clientX - rect.left, y: clientY - rect.top };
      };

      const handlePointerDown = (sx, sy) => {
        pointerDownPos = { x: sx, y: sy };
        lastPointerPos = { x: sx, y: sy };
        movedDuringDrag = false;
        const hit = findNodeAt(sx, sy);
        if (hit) {
          draggingNode = hit;
          draggingNode.vx = 0;
          draggingNode.vy = 0;
        } else {
          isPanning = true;
        }
      };

      const handlePointerMove = (sx, sy) => {
        const dx = sx - lastPointerPos.x;
        const dy = sy - lastPointerPos.y;
        if (Math.hypot(sx - pointerDownPos.x, sy - pointerDownPos.y) > 4) {
          movedDuringDrag = true;
        }
        if (draggingNode) {
          const wPos = screenToWorld(sx, sy);
          draggingNode.x = wPos.x;
          draggingNode.y = wPos.y;
          draggingNode.vx = 0;
          draggingNode.vy = 0;
        } else if (isPanning) {
          cam.x += dx / cam.zoom;
          cam.y += dy / cam.zoom;
        } else {
          hoveredNode = findNodeAt(sx, sy);
          canvas.style.cursor = hoveredNode ? 'pointer' : 'grab';
        }
        lastPointerPos = { x: sx, y: sy };
      };

      const handlePointerUp = () => {
        if (draggingNode && !movedDuringDrag) {
          const n = draggingNode;
          if (n.kind === 'collection' || n.kind === 'subcollection') navigate('collection', n.refId);
          else if (n.kind === 'page') navigate('page', n.refId);
          else if (n.kind === 'tag') navigate('tag', n.refId);
          else if (n.kind === 'image' && n.imageSrc) openImageLightbox(n.imageSrc);
        }
        draggingNode = null;
        isPanning = false;
      };

      canvas.addEventListener('mousedown', (e) => {
        const pt = getLocalPoint(e.clientX, e.clientY);
        handlePointerDown(pt.x, pt.y);
      });
      canvas.addEventListener('mousemove', (e) => {
        const pt = getLocalPoint(e.clientX, e.clientY);
        handlePointerMove(pt.x, pt.y);
      });
      window.addEventListener('mouseup', handlePointerUp);

      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const pt = getLocalPoint(e.clientX, e.clientY);
        const before = screenToWorld(pt.x, pt.y);
        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        cam.zoom = Math.min(3.5, Math.max(0.22, cam.zoom * factor));
        const after = screenToWorld(pt.x, pt.y);
        cam.x += after.x - before.x;
        cam.y += after.y - before.y;
      }, { passive: false });

      // Eventos táctiles (arrastre, toque y pellizco para zoom)
      canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
          isPanning = false;
          draggingNode = null;
          pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          pinchStartZoom = cam.zoom;
        } else if (e.touches.length === 1) {
          const pt = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
          handlePointerDown(pt.x, pt.y);
        }
      }, { passive: false });

      canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        if (e.touches.length === 2 && pinchStartDist) {
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          cam.zoom = Math.min(3.5, Math.max(0.22, pinchStartZoom * (dist / pinchStartDist)));
        } else if (e.touches.length === 1) {
          const pt = getLocalPoint(e.touches[0].clientX, e.touches[0].clientY);
          handlePointerMove(pt.x, pt.y);
        }
      }, { passive: false });

      canvas.addEventListener('touchend', () => {
        pinchStartDist = null;
        handlePointerUp();
      });

      const isConnected = (aId, bId) => edges.some(e =>
        (e.source === aId && e.target === bId) || (e.source === bId && e.target === aId)
      );

      const stepPhysics = () => {
        const repulsion = 2400;
        const springLen = 105;
        const springK = 0.018;
        const centerGravity = 0.0045;
        const damping = 0.84;

        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          if (a === draggingNode) continue;

          // Gravedad suave hacia el centro
          a.vx -= a.x * centerGravity;
          a.vy -= a.y * centerGravity;

          // Repulsión entre nodos
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            let dx = a.x - b.x;
            let dy = a.y - b.y;
            let distSq = dx * dx + dy * dy;
            if (distSq < 1) { dx = 0.5; dy = 0.5; distSq = 0.5; }
            const dist = Math.sqrt(distSq);
            const force = repulsion / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.vx += fx;
            a.vy += fy;
            if (b !== draggingNode) {
              b.vx -= fx;
              b.vy -= fy;
            }
          }
        }

        // Atracción en enlaces
        for (const e of edges) {
          const a = nodeMap.get(e.source);
          const b = nodeMap.get(e.target);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = (dist - springLen) * springK;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (a !== draggingNode) { a.vx += fx; a.vy += fy; }
          if (b !== draggingNode) { b.vx -= fx; b.vy -= fy; }
        }

        for (const n of nodes) {
          if (n === draggingNode) continue;
          n.vx *= damping;
          n.vy *= damping;
          n.x += Math.max(-14, Math.min(14, n.vx));
          n.y += Math.max(-14, Math.min(14, n.vy));
        }
      };

      const drawNodeGlyph = (n, sx, sy, screenR, alpha) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#111111';
        ctx.fillStyle = '#111111';
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const s = Math.min(6, screenR * 0.48);
        if (n.kind === 'page') {
          ctx.beginPath();
          ctx.rect(sx - s * 0.75, sy - s * 0.9, s * 1.5, s * 1.8);
          ctx.stroke();
        } else if (n.kind === 'collection' || n.kind === 'subcollection') {
          ctx.beginPath();
          ctx.arc(sx, sy, s * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        } else if (n.kind === 'tag') {
          ctx.font = `700 ${Math.max(9, Math.round(s * 1.8))}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('#', sx, sy + 0.5);
        }
        ctx.restore();
      };

      const renderFrame = () => {
        const { w, h } = getCanvasSize();
        ctx.clearRect(0, 0, w, h);

        if (!nodes.length) {
          ctx.fillStyle = '#737373';
          ctx.font = '13px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Crea colecciones, hojas o #tags para ver sus conexiones en el grafo.', w / 2, h / 2);
          return;
        }

        stepPhysics();

        // Nivel de detalle (LOD) según el zoom (igual que Anytype)
        const edgeAlpha = cam.zoom < 0.55 ? 0.12 : Math.min(0.45, (cam.zoom - 0.35) * 0.55);
        const labelAlpha = cam.zoom < 0.72 ? 0 : Math.min(1, (cam.zoom - 0.72) / 0.38);
        const glyphAlpha = cam.zoom < 1.05 ? 0 : Math.min(0.85, (cam.zoom - 1.05) / 0.35);

        // 1. Dibujar aristas (conexiones)
        for (const e of edges) {
          const a = nodeMap.get(e.source);
          const b = nodeMap.get(e.target);
          if (!a || !b) continue;
          const pa = worldToScreen(a.x, a.y);
          const pb = worldToScreen(b.x, b.y);
          const highlighted = hoveredNode && (hoveredNode.id === a.id || hoveredNode.id === b.id);
          const dimmed = hoveredNode && !highlighted;

          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.strokeStyle = highlighted ? 'rgba(255,255,255,0.65)' : `rgba(163,163,163,${dimmed ? edgeAlpha * 0.25 : edgeAlpha})`;
          ctx.lineWidth = highlighted ? 1.5 : 1;
          ctx.stroke();

          // Pequeña flecha sutil al acercar
          if (cam.zoom >= 0.95 && !dimmed) {
            const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
            const midX = (pa.x + pb.x) * 0.5;
            const midY = (pa.y + pb.y) * 0.5;
            ctx.beginPath();
            ctx.moveTo(midX, midY);
            ctx.lineTo(midX - 5 * Math.cos(ang - 0.45), midY - 5 * Math.sin(ang - 0.45));
            ctx.moveTo(midX, midY);
            ctx.lineTo(midX - 5 * Math.cos(ang + 0.45), midY - 5 * Math.sin(ang + 0.45));
            ctx.stroke();
          }
        }

        // 2. Dibujar nodos y etiquetas con tamaño de texto constante
        for (const n of nodes) {
          const p = worldToScreen(n.x, n.y);
          const baseR = n.baseRadius + Math.min(4, n.degree * 0.55);
          const screenR = Math.max(3.5, Math.min(20, baseR * Math.pow(cam.zoom, 0.72)));
          const isHover = hoveredNode && hoveredNode.id === n.id;
          const isNeighbor = hoveredNode && isConnected(hoveredNode.id, n.id);
          const isDimmed = hoveredNode && !isHover && !isNeighbor;

          ctx.save();
          ctx.globalAlpha = isDimmed ? 0.22 : 1;

          // Halo al pasar el mouse
          if (isHover) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, screenR + 6, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,255,255,0.12)';
            ctx.fill();
          }

          // Círculo principal del nodo
          ctx.beginPath();
          ctx.arc(p.x, p.y, screenR, 0, Math.PI * 2);
          ctx.fillStyle = n.color;
          ctx.fill();

          if (isHover) {
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          }

          if (glyphAlpha > 0 && screenR >= 8) {
            drawNodeGlyph(n, p.x, p.y, screenR, glyphAlpha);
          }

          // Etiqueta con tamaño fijo en pantalla (11px), aparece al acercar o en hover
          const effectiveLabelAlpha = isHover || isNeighbor ? 1 : labelAlpha;
          if (effectiveLabelAlpha > 0.02) {
            ctx.globalAlpha = isDimmed ? 0.15 : effectiveLabelAlpha;
            ctx.font = `${isHover ? '600' : '500'} 11px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            const text = n.label.length > 26 ? n.label.slice(0, 25) + '…' : n.label;
            ctx.fillStyle = isHover ? '#ffffff' : '#d4d4d4';
            ctx.fillText(text, p.x, p.y + screenR + 6);
          }
          ctx.restore();
        }

        graphAnimId = requestAnimationFrame(renderFrame);
      };

      graphAnimId = requestAnimationFrame(renderFrame);
    }

    function updatePageField(id, field, val) {
      const pg = state.entries.find(e => e.id === id);
      if (!pg) return;
      pg[field] = val;
      scheduleLocalSave();
      if (field === 'text') renderHeader();
    }
