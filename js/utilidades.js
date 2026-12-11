(window.OX_JS = window.OX_JS || {}).utilidades = '7'; // versión: ver index.html
    const STORAGE_KEY = 'bujo_anytype_v6';
    const NAV_STATE_KEY = 'bujo_nav_state_v1';
    const PALETTE_KEY = 'bujo_color_palettes_v1';
    const DRIVE_CFG_KEY = 'bujo_drive_cfg_v1';
    const MONTHS_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const DAYS_SHORT_ES = ['dom','lun','mar','mié','jue','vie','sáb'];
    const DAYS_LETTER_ES = ['D','L','M','X','J','V','S'];

    const DEFAULT_TEXT_COLORS = ['#f5f5f5', '#f87171', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#c084fc'];
    const DEFAULT_HIGHLIGHT_COLORS = ['transparent', '#7f1d1d', '#7c2d12', '#713f12', '#14532d', '#0c4a6e', '#581c87'];
    const PAGE_ICON_MINI = `<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z"></path><path d="M14 2v5h5"></path><path d="M9 13h6M9 17h4"></path></svg>`;

    function toIsoDate(d) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }

    function parseIsoDate(iso) {
      const [y, m, d] = (iso || toIsoDate(new Date())).split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1);
    }

    function addDays(iso, delta) {
      const d = parseIsoDate(iso);
      d.setDate(d.getDate() + delta);
      return toIsoDate(d);
    }

    function getMondayIso(iso) {
      const d = parseIsoDate(iso);
      const day = d.getDay();
      const diff = (day === 0 ? -6 : 1) - day;
      d.setDate(d.getDate() + diff);
      return toIsoDate(d);
    }

    function getIsoWeekNumber(iso) {
      const d = parseIsoDate(iso);
      const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      const dayNum = target.getUTCDay() || 7;
      target.setUTCDate(target.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
      return Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
    }

    function uid(prefix = 'id') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    // Limpieza de HTML: deja pasar el formato y descarta código. No modifica los datos guardados.
    const CLEAN_TAGS = new Set(('a abbr b blockquote br caption center cite code col colgroup dd del div dl dt em figcaption figure font '
      + 'h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q s small span strike strong sub sup table tbody td tfoot th thead time tr u ul').split(' '));
    // Estos se eliminan con su contenido; cualquier otra etiqueta desconocida se quita conservando su texto
    const CLEAN_DROP_TAGS = new Set('script style iframe frame frameset object embed applet noscript noembed noframes template svg math head title meta link base audio video canvas input select xmp plaintext'.split(' '));
    const CLEAN_GLOBAL_ATTRS = new Set(['style', 'title', 'dir', 'lang', 'align', 'data-note-id']);
    const CLEAN_TAG_ATTRS = {
      a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], font: ['color', 'face', 'size'],
      ol: ['start', 'type'], ul: ['type'], li: ['value'], table: ['border', 'cellpadding', 'cellspacing', 'width', 'bgcolor'],
      td: ['colspan', 'rowspan', 'width', 'height', 'bgcolor', 'valign'], th: ['colspan', 'rowspan', 'width', 'height', 'bgcolor', 'valign'],
      tr: ['bgcolor', 'valign'], col: ['span', 'width'], colgroup: ['span', 'width']
    };
    const CLEAN_BAD_STYLE = /^(--|position$|z-index$|top$|left$|right$|bottom$|inset|transform|translate$|behavior$|-moz-binding$|animation|pointer-events$)/;

    function isSafeCleanUrl(tag, url) {
      const u = String(url || '').replace(/[\u0000-\u0020]/g, '');
      if (tag === 'img') return /^(https?:|data:image\/|blob:)/i.test(u);
      return /^(https?:|mailto:|tel:|#)/i.test(u);
    }

    // Siempre devuelve lo que el navegador entendió (nunca el original), para que nada mal cerrado se cuele.
    function sanitizeHtml(html) {
      const src = String(html || '');
      if (!src.includes('<')) return src;
      const body = new DOMParser().parseFromString('<!DOCTYPE html><body>' + src, 'text/html').body;
      if (!body) return escapeHtml(src);
      const walk = (parent) => {
        let node = parent.firstChild;
        while (node) {
          let next = node.nextSibling;
          if (node.nodeType === 3) { node = next; continue; }
          const tag = node.nodeType === 1 ? node.localName : '';
          if (!tag || CLEAN_DROP_TAGS.has(tag) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
            parent.removeChild(node);
          } else if (!CLEAN_TAGS.has(tag)) {
            next = node.firstChild || next;
            while (node.firstChild) parent.insertBefore(node.firstChild, node);
            parent.removeChild(node);
          } else {
            for (const attr of Array.from(node.attributes)) {
              const name = attr.name;
              const allowed = CLEAN_GLOBAL_ATTRS.has(name) || (CLEAN_TAG_ATTRS[tag] || []).includes(name);
              if (!allowed || ((name === 'href' || name === 'src') && !isSafeCleanUrl(tag, attr.value))) {
                node.removeAttribute(name);
              }
            }
            if (node.hasAttribute('style')) {
              for (const prop of Array.from(node.style)) {
                if (CLEAN_BAD_STYLE.test(prop) || /url\(|image-set|expression\(/i.test(node.style.getPropertyValue(prop))) {
                  node.style.removeProperty(prop);
                }
              }
            }
            walk(node);
          }
          node = next;
        }
      };
      walk(body);
      return body.innerHTML;
    }

    // Al pegar, además, solo conserva el formato útil. Los colores solo se mantienen si se copió dentro de la app.
    function sanitizePastedHtml(html, target, keepColors) {
      let src = String(html || '');
      const frag = src.match(/<!--\s*StartFragment\s*-->([\s\S]*?)<!--\s*EndFragment\s*-->/i);
      if (frag) src = frag[1];
      const body = new DOMParser().parseFromString('<!DOCTYPE html><body>' + sanitizeHtml(src), 'text/html').body;
      const baseColor = target ? getComputedStyle(target).color : '';
      const appBackgrounds = new Set(['transparent', 'initial', 'rgba(0, 0, 0, 0)']);
      for (let el = target; el; el = el.parentElement) appBackgrounds.add(getComputedStyle(el).backgroundColor);
      if (!keepColors) {
        body.querySelectorAll('mark, font').forEach(el => {
          const span = document.createElement('span');
          if (el.hasAttribute('style')) span.setAttribute('style', el.getAttribute('style'));
          if (el.hasAttribute('data-note-id')) span.setAttribute('data-note-id', el.getAttribute('data-note-id'));
          span.append(...el.childNodes);
          el.replaceWith(span);
        });
        body.querySelectorAll('[bgcolor]').forEach(el => el.removeAttribute('bgcolor'));
      }
      body.querySelectorAll('[style]').forEach(el => {
        const keep = [];
        const take = (prop, skip) => {
          const v = el.style.getPropertyValue(prop);
          if (v && !skip(v)) keep.push(prop + ': ' + v);
        };
        const isBoldTag = el.localName === 'b' || el.localName === 'strong';
        take('color', v => !keepColors || v === baseColor || v === 'initial' || v === 'inherit');
        take('background-color', v => !keepColors || appBackgrounds.has(v));
        take('font-weight', v => !isBoldTag && (v === '400' || v === 'normal'));
        take('font-style', v => v === 'normal' && el.localName !== 'i' && el.localName !== 'em');
        take('text-decoration-line', v => v === 'none' || v === 'initial');
        take('text-align', v => v === 'start' || v === 'left');
        if (keep.length) el.setAttribute('style', keep.join('; '));
        else el.removeAttribute('style');
      });
      body.querySelectorAll('span:not([style]):not([data-note-id])').forEach(el => el.replaceWith(...el.childNodes));
      return body.innerHTML;
    }

    let dragStartedInsideApp = false;
    let lastSheetCopyText = null;
    const normalizeCopyText = (t) => String(t || '').replace(/\s+/g, ' ').trim();

    // Recordar lo último copiado en una hoja, para saber al pegar si viene de la propia app
    const rememberSheetCopy = () => {
      const sel = window.getSelection();
      lastSheetCopyText = sel && getSheetEditable(sel.anchorNode) ? normalizeCopyText(sel.toString()) : null;
    };
    document.addEventListener('copy', rememberSheetCopy);
    document.addEventListener('cut', rememberSheetCopy);

    function getSheetEditable(node) {
      const el = node && node.nodeType === 3 ? node.parentElement : node;
      return el && el.closest ? el.closest('[id^="pageBlk_"], .page-table td[contenteditable="true"]') : null;
    }

    function insertCleanTransfer(event, data, target) {
      const html = data.getData('text/html');
      if (!html) return;
      event.preventDefault();
      const fromSheet = event.type === 'paste' && lastSheetCopyText !== null
        && normalizeCopyText(data.getData('text/plain')) === lastSheetCopyText;
      const clean = sanitizePastedHtml(html, target, fromSheet);
      const probe = new DOMParser().parseFromString(clean, 'text/html').body;
      if (probe.textContent.trim() || probe.querySelector('img, hr')) document.execCommand('insertHTML', false, clean);
      else document.execCommand('insertText', false, data.getData('text/plain') || '');
    }

    document.addEventListener('paste', (event) => {
      const target = getSheetEditable(event.target);
      if (event.defaultPrevented || !target || !event.clipboardData) return;
      insertCleanTransfer(event, event.clipboardData, target);
    });

    document.addEventListener('dragstart', () => { dragStartedInsideApp = true; });
    document.addEventListener('dragend', () => { dragStartedInsideApp = false; });
    document.addEventListener('drop', (event) => {
      const target = getSheetEditable(event.target);
      // Mover texto dentro de la propia app sigue como siempre
      if (event.defaultPrevented || dragStartedInsideApp || !target || !event.dataTransfer) return;
      if (!event.dataTransfer.getData('text/html')) return;
      target.focus();
      const pos = document.caretPositionFromPoint ? document.caretPositionFromPoint(event.clientX, event.clientY) : null;
      const range = pos ? document.createRange() : (document.caretRangeFromPoint ? document.caretRangeFromPoint(event.clientX, event.clientY) : null);
      if (pos) range.setStart(pos.offsetNode, pos.offset);
      if (range && target.contains(range.startContainer)) {
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
      insertCleanTransfer(event, event.dataTransfer, target);
    });

    function linkifyText(str) {
      const safe = escapeHtml(str);
      return safe.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="text-sky-400 hover:underline break-all">$1</a>');
    }

    function extractTags(text) {
      if (!text) return [];
      const matches = String(text).match(/#[a-zA-ZáéíóúÁÉÍÓÚñÑ0-9_-]+/g);
      return matches ? [...new Set(matches.map(t => t.toLowerCase()))] : [];
    }

    function isLikelyImageUrl(str) {
      if (!str || !/^https?:\/\//i.test(str)) return false;
      return /\.(png|jpe?g|gif|webp|svg|bmp)(\?.*)?$/i.test(str);
    }

    function isExcalidrawUrl(str) {
      if (!str) return false;
      return /^https?:\/\/(www\.|link\.)?excalidraw\.com(\/|\?|#|$)/i.test(str.trim());
    }
