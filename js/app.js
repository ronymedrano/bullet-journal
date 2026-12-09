(window.OX_JS = window.OX_JS || {}).app = '3'; // versión: ver index.html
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

    function createDefaultState() {
      return {
        collections: [
          { id: 'col_diario', name: 'Diario', parentId: null, collapsed: true },
          { id: 'col_urgentes', name: 'Urgentes', parentId: null, collapsed: true }
        ],
        entries: [],
        habits: [],
        reflections: {},
        trashCards: []
      };
    }

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            collections: Array.isArray(parsed.collections) ? parsed.collections : [],
            entries: Array.isArray(parsed.entries) ? parsed.entries : [],
            habits: Array.isArray(parsed.habits) ? parsed.habits : [],
            reflections: parsed.reflections && typeof parsed.reflections === 'object' ? parsed.reflections : {},
            trashCards: Array.isArray(parsed.trashCards) ? parsed.trashCards : []
          };
        }
      } catch (e) {}
      return createDefaultState();
    }

    function loadNavState() {
      try {
        const raw = localStorage.getItem(NAV_STATE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return {};
    }

    let state = loadState();
    const savedNav = loadNavState();
    let currentView = savedNav.currentView || 'scale';
    let currentScale = savedNav.currentScale || 'day';
    let currentDate = toIsoDate(new Date());
    let activeCollectionId = savedNav.activeCollectionId || null;
    let activeTag = savedNav.activeTag || null;
    let activePageId = savedNav.activePageId || null;
    let yearViewMode = savedNav.yearViewMode || 'chrono';
    let desktopSidebarCollapsed = false;

    // Filtros
    let searchQuery = '';
    let filterType = 'all';
    let filterUrgentOnly = false;
    let filterCollectionId = 'all';
    let filterDatePreset = 'all';
    let filterExactDate = '';

    // Estado del compositor rápido
    let composerBulletType = 'task';
    let composerUrgent = false;
    let composerCollectionId = '';
    let composerPendingImage = null;
    let composerOptionsOpen = false;
    let composerPagePromptMode = false;
    let composerEventDate = '';
    let composerEventTime = '';
    let composerEventDesc = '';
    let activeComposerPeriodScope = null;
    let activeComposerPeriodKey = null;

    // Estado de UI y modales
    let editingCollectionId = null;
    let editingEventId = null;
    let assigningEntryId = null;
    let openActionsEntryId = null;
    let overdueSectionCollapsed = false;
    let reflectionAccordion = { mind: false, priority: false };
    let calModalMonthDate = new Date();
    let habitsMonthDate = new Date();
    let habitHistoryId = null;
    let habitHistoryYear = new Date().getFullYear();
    let pendingUploadTarget = { mode: 'entry', entryId: null, defaultDate: null, defaultColId: null, targetBlockId: null };
    let draggedColId = null;
    let activePageBlockId = null;
    let activeTableCell = null;
    let savedSelectionRange = null;
    let activePaletteTarget = 'text';
    let customPalettes = (() => {
      try {
        const p = JSON.parse(localStorage.getItem(PALETTE_KEY) || 'null');
        if (p && Array.isArray(p.text) && Array.isArray(p.highlight)) return p;
      } catch (e) {}
      return { text: [...DEFAULT_TEXT_COLORS], highlight: [...DEFAULT_HIGHLIGHT_COLORS] };
    })();

    let localSaveTimer = null;
    let toastTimer = null;
    let deferredPwaPrompt = null;

    function persistNavState() {
      try {
        localStorage.setItem(NAV_STATE_KEY, JSON.stringify({
          currentView: currentView === 'page' ? 'page' : currentView,
          currentScale,
          activeCollectionId,
          activeTag,
          activePageId,
          yearViewMode
        }));
      } catch (e) {}
    }

    function saveState() {
      try {
        state._updatedAt = Date.now();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        hideSaveError();
      } catch (e) {
        showSaveError(e);
      }
      if (window.CloudSync) window.CloudSync.schedulePush();
    }

    // Aviso de guardado fallido. Si se cierra, no vuelve a salir hasta pasado 1 minuto.
    let saveErrorSnoozeUntil = 0;

    function showSaveError(err) {
      console.error('No se pudo guardar en este dispositivo:', err);
      if (Date.now() < saveErrorSnoozeUntil) return;
      const box = document.getElementById('saveErrorBox');
      if (!box) return;
      const isFull = err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
      document.getElementById('saveErrorText').textContent =
        (isFull ? 'La memoria de la app está llena (las imágenes son lo que más ocupa). ' : 'El navegador no permitió guardar. ')
        + 'Tus últimos cambios podrían perderse: descarga un respaldo antes de cerrar la app.';
      box.classList.remove('hidden');
    }

    function hideSaveError() {
      saveErrorSnoozeUntil = 0;
      const box = document.getElementById('saveErrorBox');
      if (box) box.classList.add('hidden');
    }

    function dismissSaveError() {
      hideSaveError();
      saveErrorSnoozeUntil = Date.now() + 60000;
    }

    function scheduleLocalSave() {
      clearTimeout(localSaveTimer);
      localSaveTimer = setTimeout(() => saveState(), 400);
    }

    function showToast(msg, duration = 2400, onTap = null) {
      const box = document.getElementById('toastBox');
      if (!box) return;
      box.textContent = msg;
      box.style.cursor = onTap ? 'pointer' : '';
      box.onclick = onTap ? () => { box.classList.add('hidden'); onTap(); } : null;
      box.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => box.classList.add('hidden'), duration);
    }

    function isUserActivelyEditing() {
      const el = document.activeElement;
      if (!el) return false;
      return Boolean(el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
    }

    // PWA Manifest dinámico
    function setupDynamicPwaManifest() {
      try {
        const svgIcon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Crect width='512' height='512' rx='120' fill='%23161616'/%3E%3Ccircle cx='128' cy='256' r='48' fill='none' stroke='%23f5f5f5' stroke-width='28'/%3E%3Cpath d='M228 212L316 300M316 212L228 300' fill='none' stroke='%23f5f5f5' stroke-width='28' stroke-linecap='round'/%3E%3Cpath d='M368 256H432' fill='none' stroke='%23a3a3a3' stroke-width='28' stroke-linecap='round'/%3E%3C/svg%3E";
        const manifest = {
          name: 'OX-JOURNAL',
          short_name: 'OX-JOURNAL',
          start_url: location.href,
          display: 'standalone',
          background_color: '#111111',
          theme_color: '#111111',
          icons: [{ src: svgIcon, sizes: '512x512', type: 'image/svg+xml', purpose: 'any maskable' }]
        };
        const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
        const link = document.createElement('link');
        link.rel = 'manifest';
        link.href = URL.createObjectURL(blob);
        document.head.appendChild(link);
      } catch (e) {}
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPwaPrompt = e;
      const btn = document.getElementById('pwaInstallBtn');
      if (btn) btn.classList.remove('hidden');
    });

    async function triggerPwaInstall() {
      if (!deferredPwaPrompt) return;
      deferredPwaPrompt.prompt();
      await deferredPwaPrompt.userChoice;
      deferredPwaPrompt = null;
      const btn = document.getElementById('pwaInstallBtn');
      if (btn) btn.classList.add('hidden');
    }

    // Navegación
    function toggleSidebar(open) {
      const sb = document.getElementById('sidebar');
      const bd = document.getElementById('sidebarBackdrop');
      if (!sb || !bd) return;
      if (open) {
        sb.classList.remove('-translate-x-full');
        bd.classList.remove('hidden');
      } else {
        sb.classList.add('-translate-x-full');
        bd.classList.add('hidden');
      }
    }

    function toggleDesktopSidebar() {
      desktopSidebarCollapsed = !desktopSidebarCollapsed;
      const sb = document.getElementById('sidebar');
      const expandBtn = document.getElementById('desktopExpandBtn');
      const bottomNav = document.getElementById('bottomFloatingNav');
      if (desktopSidebarCollapsed) {
        sb.classList.add('lg:w-0', 'lg:opacity-0', 'lg:pointer-events-none');
        sb.classList.remove('lg:w-72');
        expandBtn.classList.remove('hidden');
        expandBtn.classList.add('lg:flex');
        bottomNav.classList.remove('lg:left-72');
      } else {
        sb.classList.remove('lg:w-0', 'lg:opacity-0', 'lg:pointer-events-none');
        sb.classList.add('lg:w-72');
        expandBtn.classList.add('hidden');
        expandBtn.classList.remove('lg:flex');
        bottomNav.classList.add('lg:left-72');
      }
    }

    function navigate(view, param = null) {
      currentView = view;
      if (view === 'collection') activeCollectionId = param;
      if (view === 'tag') activeTag = param;
      if (view === 'page') activePageId = param;
      openActionsEntryId = null;
      toggleSidebar(false);
      persistNavState();
      renderAll();
    }

    function setTimeScale(scale) {
      currentView = 'scale';
      currentScale = scale;
      openActionsEntryId = null;
      toggleSidebar(false);
      persistNavState();
      renderAll();
    }

    function setYearViewMode(mode) {
      yearViewMode = mode;
      persistNavState();
      renderAll();
    }

    function shiftDate(delta) {
      const d = parseIsoDate(currentDate);
      if (currentScale === 'day') d.setDate(d.getDate() + delta);
      else if (currentScale === 'week') d.setDate(d.getDate() + delta * 7);
      else if (currentScale === 'month') d.setMonth(d.getMonth() + delta);
      else if (currentScale === 'year') d.setFullYear(d.getFullYear() + delta);
      currentDate = toIsoDate(d);
      persistNavState();
      renderAll();
    }

    // Helpers de colecciones y entradas
    // Todas las colecciones anotadas en la entrada, aunque estén en la Papelera o ya no existan
    function getRawCollectionIds(e) {
      if (!e) return [];
      const arr = Array.isArray(e.collectionIds) ? [...e.collectionIds] : [];
      if (e.collectionId && !arr.includes(e.collectionId)) arr.push(e.collectionId);
      return arr.filter(Boolean);
    }

    // Solo las colecciones visibles
    function getEntryCollectionIds(e) {
      const raw = getRawCollectionIds(e);
      if (!raw.length) return raw;
      const hidden = getHiddenRefIds('collection');
      return raw.filter(id => !hidden.has(id) && state.collections.some(c => c.id === id));
    }

    // Fichas de la Papelera: una colección o un hábito borrado NO se modifica; una ficha aparte dice que está
    // en la Papelera y la app lo oculta. status: 'trashed' (en la Papelera), 'restored' o 'purged' (para siempre).
    // purgeRev sube al borrar para siempre o al recuperar de un respaldo; rev, en cada cambio. El mayor gana.
    const cardIdsCache = new Map();

    function parseCardIds(json) {
      if (!json) return [];
      if (!cardIdsCache.has(json)) {
        let ids = [];
        try { ids = JSON.parse(json); } catch (e) {}
        cardIdsCache.set(json, Array.isArray(ids) ? ids : []);
      }
      return cardIdsCache.get(json);
    }

    function getTrashedCards() {
      return (state.trashCards || []).filter(c => c.status === 'trashed');
    }

    function getHiddenRefIds(kind, statuses = ['trashed', 'purged']) {
      const ids = new Set();
      (state.trashCards || []).forEach(c => {
        if (c.kind === kind && statuses.includes(c.status)) parseCardIds(c.refIdsJson).forEach(id => ids.add(id));
      });
      return ids;
    }

    function getActiveCollections() {
      const hidden = getHiddenRefIds('collection');
      return hidden.size ? state.collections.filter(c => !hidden.has(c.id)) : state.collections;
    }

    function getActiveHabits() {
      const hidden = getHiddenRefIds('habit');
      return hidden.size ? state.habits.filter(h => !hidden.has(h.id)) : state.habits;
    }

    // Entradas que están dentro de la ficha: sin fecha, aún en esa colección y en ninguna otra visible
    function getCardEntries(card) {
      const listed = new Set(parseCardIds(card.entryIdsJson));
      if (!listed.size) return [];
      const cols = new Set(parseCardIds(card.refIdsJson));
      return state.entries.filter(e => listed.has(e.id) && !e.deleted && !e.date && !e.periodScope
        && getRawCollectionIds(e).some(id => cols.has(id)) && getEntryCollectionIds(e).length === 0);
    }

    function getHiddenEntryIds() {
      const hidden = new Set();
      getTrashedCards().forEach(card => getCardEntries(card).forEach(e => hidden.add(e.id)));
      // Lo de dentro (líneas de una hoja, subtareas) se oculta con su elemento
      let grew = hidden.size > 0;
      while (grew) {
        grew = false;
        state.entries.forEach(e => {
          if (e.parentId && hidden.has(e.parentId) && !hidden.has(e.id)) { hidden.add(e.id); grew = true; }
        });
      }
      return hidden;
    }

    // Opciones para elegir colección; conserva la actual aunque esté en la Papelera
    function getSelectableCollections(currentId = '') {
      const active = getActiveCollections();
      const cur = currentId && !active.some(c => c.id === currentId) ? state.collections.find(c => c.id === currentId) : null;
      return cur ? [...active, cur] : active;
    }

    function getSelectedCollectionId(e) {
      return getEntryCollectionIds(e)[0] || getRawCollectionIds(e).find(id => state.collections.some(c => c.id === id)) || '';
    }

    function entryBelongsToCollection(e, colId) {
      return getEntryCollectionIds(e).includes(colId);
    }

    function getActiveEntries() {
      const hidden = getHiddenEntryIds();
      return state.entries.filter(e => !e.deleted && !hidden.has(e.id));
    }

    function applyFilters(list) {
      const q = (searchQuery || '').trim().toLowerCase();
      const todayIso = toIsoDate(new Date());
      const monIso = getMondayIso(todayIso);
      const sunIso = addDays(monIso, 6);
      const ym = todayIso.slice(0, 7);

      return list.filter(e => {
        if (filterType !== 'all' && e.type !== filterType) return false;
        if (filterUrgentOnly && !e.urgent) return false;
        if (filterCollectionId !== 'all' && !entryBelongsToCollection(e, filterCollectionId)) return false;
        if (filterExactDate && e.date !== filterExactDate) return false;
        if (filterDatePreset === 'today' && e.date !== todayIso) return false;
        if (filterDatePreset === 'week' && (!e.date || e.date < monIso || e.date > sunIso)) return false;
        if (filterDatePreset === 'month' && (!e.date || !e.date.startsWith(ym))) return false;
        if (filterDatePreset === 'nodate' && e.date) return false;
        if (q) {
          const textMatch = (e.text || '').toLowerCase().includes(q) || (e.eventDesc || '').toLowerCase().includes(q);
          const colNames = getEntryCollectionIds(e).map(id => (state.collections.find(c => c.id === id)?.name || '').toLowerCase());
          const colMatch = colNames.some(n => n.includes(q.replace(/^@/, '')));
          if (!textMatch && !colMatch) return false;
        }
        return true;
      });
    }

    // Búsqueda y filtros UI
    function toggleSearchBar(focusInput = false) {
      const bar = document.getElementById('searchFilterBar');
      if (!bar) return;
      if (focusInput) {
        bar.classList.remove('hidden');
        setTimeout(() => document.getElementById('searchInput')?.focus(), 40);
      } else {
        bar.classList.toggle('hidden');
      }
      populateFilterCollections();
    }

    function populateFilterCollections() {
      const sel = document.getElementById('filterCollectionSelect');
      if (!sel) return;
      sel.innerHTML = '<option value="all">Todas las colecciones</option>' +
        getActiveCollections().map(c => `<option value="${c.id}" ${filterCollectionId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
    }

    function handleSearchInput(val) { searchQuery = val; renderMainBody(); }
    function setFilterType(t) {
      filterType = t;
      document.querySelectorAll('.ftype-btn').forEach(b => {
        const active = b.dataset.ftype === t;
        b.className = `ftype-btn px-2.5 py-1 rounded-full ${active ? 'bg-neutral-200 text-neutral-900 font-medium' : 'bg-[#1d1d1d] text-neutral-300'} ${b.dataset.ftype === 'page' ? 'inline-flex items-center gap-1.5' : ''}`;
      });
      renderMainBody();
    }
    function toggleFilterUrgent() {
      filterUrgentOnly = !filterUrgentOnly;
      const btn = document.getElementById('filterUrgentBtn');
      if (btn) btn.className = `px-2.5 py-1 rounded-full ${filterUrgentOnly ? 'bg-amber-400 text-neutral-950 font-semibold' : 'bg-[#1d1d1d] text-neutral-300'}`;
      renderMainBody();
    }
    function setFilterCollection(id) { filterCollectionId = id; renderMainBody(); }
    function setFilterDatePreset(p) { filterDatePreset = p; renderMainBody(); }
    function setFilterExactDate(d) { filterExactDate = d; renderMainBody(); }
    function clearFilters() {
      searchQuery = ''; filterType = 'all'; filterUrgentOnly = false;
      filterCollectionId = 'all'; filterDatePreset = 'all'; filterExactDate = '';
      const si = document.getElementById('searchInput'); if (si) si.value = '';
      const dp = document.getElementById('filterDatePresetSelect'); if (dp) dp.value = 'all';
      const ed = document.getElementById('filterExactDateInput'); if (ed) ed.value = '';
      setFilterType('all');
      const ub = document.getElementById('filterUrgentBtn');
      if (ub) ub.className = 'px-2.5 py-1 rounded-full bg-[#1d1d1d] text-neutral-300';
      populateFilterCollections();
      renderMainBody();
    }

    // Símbolos minimalistas más grandes y nítidos
    function getBulletSymbol(entry) {
      if (entry.type === 'page') return PAGE_ICON_MINI;
      if (entry.type === 'note') return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12"></path></svg>`;
      if (entry.type === 'event') return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="5"></circle></svg>`;
      if (entry.status === 'done') return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"></path></svg>`;
      if (entry.status === 'migrated') return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>`;
      if (entry.status === 'scheduled') return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"></path></svg>`;
      return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="3.6"></circle></svg>`;
    }

    // Sidebar render
    function renderSidebar() {
      const active = getActiveEntries();
      const inboxCount = active.filter(e => !e.date && getEntryCollectionIds(e).length === 0 && !e.parentId && !e.periodScope).length;
      document.getElementById('inboxCountBadge').textContent = inboxCount;

      const todayIso = toIsoDate(new Date());
      const habitsDoneToday = getActiveHabits().filter(h => h.logs && h.logs[todayIso]).length;
      document.getElementById('habitsSummaryBadge').textContent = `${habitsDoneToday}/${getActiveHabits().length}`;

      const pagesCount = active.filter(e => e.type === 'page').length;
      document.getElementById('graphNodesBadge').textContent = getActiveCollections().length + pagesCount;

      // Tabs de escala
      document.querySelectorAll('.scale-tab').forEach(btn => {
        const isAct = currentView === 'scale' && btn.dataset.scale === currentScale;
        btn.className = `scale-tab py-1.5 text-xs font-medium rounded-xl transition ${isAct ? 'bg-neutral-100 text-neutral-950 font-semibold' : 'text-neutral-400 hover:text-white'}`;
      });
      document.querySelectorAll('.scale-pill').forEach(btn => {
        const isAct = currentView === 'scale' && btn.dataset.scale === currentScale;
        btn.className = `scale-pill px-4 py-2 rounded-full text-xs font-medium transition ${isAct ? 'bg-neutral-100 text-neutral-950 font-semibold' : 'text-neutral-400 hover:text-white'}`;
      });

      const navHighlight = (id, activeCond) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (activeCond) el.classList.add('bg-neutral-800/90', 'text-white');
        else el.classList.remove('bg-neutral-800/90', 'text-white');
      };
      navHighlight('navInboxBtn', currentView === 'inbox');
      navHighlight('navHabitsBtn', currentView === 'habits');
      navHighlight('navGraphBtn', currentView === 'graph');

      // Árbol de colecciones
      const renderColBranch = (parentId = null, depth = 0) => {
        // Si la colección madre no está visible, la subcolección pasa al nivel principal
        const visible = getActiveCollections();
        const cols = visible.filter(c => (visible.some(p => p.id === c.parentId) ? c.parentId : null) === parentId);
        return cols.map(c => {
          const children = visible.filter(ch => ch.parentId === c.id);
          const count = active.filter(e => entryBelongsToCollection(e, c.id) && !e.parentId).length;
          const isAct = currentView === 'collection' && activeCollectionId === c.id;
          return `
            <div draggable="true" ondragstart="handleColDragStart(event, '${c.id}')" ondragover="handleColDragOver(event)" ondragleave="handleColDragLeave(event)" ondrop="handleColDrop(event, '${c.id}')"
              style="padding-left:${depth * 14}px" class="rounded-xl transition">
              <div class="group flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl cursor-pointer transition ${isAct ? 'bg-neutral-800 text-white' : 'text-neutral-300 hover:bg-neutral-800/60'}">
                <div class="flex items-center gap-1.5 min-w-0 flex-1" onclick="navigate('collection', '${c.id}')">
                  ${children.length
                    ? `<button type="button" onclick="event.stopPropagation(); toggleColCollapse('${c.id}')" class="w-4 h-4 text-[10px] text-neutral-500 hover:text-white flex items-center justify-center shrink-0">${c.collapsed ? '▸' : '▾'}</button>`
                    : '<span class="w-4 shrink-0"></span>'
                  }
                  <span class="text-xs font-medium truncate">${escapeHtml(c.name)}</span>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="event.stopPropagation(); openCollectionModal('${c.id}')" title="Editar" class="opacity-0 group-hover:opacity-100 text-[11px] text-neutral-500 hover:text-white px-1 transition">✎</button>
                  <span class="text-[11px] text-neutral-500">${count}</span>
                </div>
              </div>
              ${children.length && !c.collapsed ? renderColBranch(c.id, depth + 1) : ''}
            </div>
          `;
        }).join('');
      };
      document.getElementById('collectionsTree').innerHTML = renderColBranch(null, 0) || '<div class="px-3 text-xs text-neutral-600">Sin colecciones</div>';

      // Tags
      const tagMap = {};
      active.forEach(e => extractTags(e.text).forEach(t => { tagMap[t] = (tagMap[t] || 0) + 1; }));
      const tagsEntries = Object.entries(tagMap).sort((a, b) => b[1] - a[1]);
      document.getElementById('tagsList').innerHTML = tagsEntries.length
        ? tagsEntries.map(([t, cnt]) => `
            <button onclick="navigate('tag', '${t}')" class="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs transition ${currentView === 'tag' && activeTag === t ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-white'}">
              <span class="truncate">${escapeHtml(t)}</span>
              <span class="text-neutral-500">${cnt}</span>
            </button>
          `).join('')
        : '<div class="px-3 text-xs text-neutral-600">Sin #tags aún</div>';
    }

    function toggleColCollapse(colId) {
      const c = state.collections.find(x => x.id === colId);
      if (c) { c.collapsed = !c.collapsed; saveState(); renderSidebar(); }
    }

    function handleColDragStart(e, colId) { draggedColId = colId; e.dataTransfer.effectAllowed = 'move'; }
    function handleColDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drag-drop-inside'); }
    function handleColDragLeave(e) { e.currentTarget.classList.remove('drag-drop-inside'); }
    function handleColDrop(e, targetId) {
      e.preventDefault(); e.currentTarget.classList.remove('drag-drop-inside');
      if (!draggedColId || draggedColId === targetId) return;
      const col = state.collections.find(c => c.id === draggedColId);
      if (col) { col.parentId = targetId; saveState(); renderAll(); }
      draggedColId = null;
    }
    function handleColRootDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('drag-drop-inside'); }
    function handleColRootDragLeave(e) { e.currentTarget.classList.remove('drag-drop-inside'); }
    function handleColRootDrop(e) {
      e.preventDefault(); e.currentTarget.classList.remove('drag-drop-inside');
      if (!draggedColId) return;
      const col = state.collections.find(c => c.id === draggedColId);
      if (col) { col.parentId = null; saveState(); renderAll(); }
      draggedColId = null;
    }

    // Header render
    function renderHeader() {
      const sub = document.getElementById('headerSubtitle');
      const title = document.getElementById('headerTitle');
      const dateNav = document.getElementById('dateNavGroup');
      const yearModes = document.getElementById('yearModeControls');
      dateNav.classList.add('hidden');
      yearModes.classList.add('hidden');
      yearModes.classList.remove('flex');

      if (currentView === 'scale') {
        dateNav.classList.remove('hidden');
        const d = parseIsoDate(currentDate);
        const todayIso = toIsoDate(new Date());
        const todayDate = parseIsoDate(todayIso);
        if (currentScale === 'day') {
          sub.textContent = `${DAYS_SHORT_ES[d.getDay()]} · ${d.getDate()} ${MONTHS_ES[d.getMonth()].slice(0,3)} ${d.getFullYear()}`;
          title.textContent = currentDate === todayIso ? 'Hoy' : `${d.getDate()} de ${MONTHS_ES[d.getMonth()]}`;
        } else if (currentScale === 'week') {
          const monIso = getMondayIso(currentDate);
          const todayMonIso = getMondayIso(todayIso);
          const mon = parseIsoDate(monIso);
          const sun = parseIsoDate(addDays(monIso, 6));
          sub.textContent = `SEMANA ${getIsoWeekNumber(currentDate)} · ${mon.getFullYear()}`;
          if (monIso === todayMonIso) title.textContent = 'Esta semana';
          else if (monIso === addDays(todayMonIso, 7)) title.textContent = 'Próxima semana';
          else if (monIso === addDays(todayMonIso, -7)) title.textContent = 'Semana pasada';
          else title.textContent = `${mon.getDate()} ${MONTHS_ES[mon.getMonth()].slice(0,3)} – ${sun.getDate()} ${MONTHS_ES[sun.getMonth()].slice(0,3)}`;
        } else if (currentScale === 'month') {
          const curYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const todayYm = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}`;
          const nextMonthDate = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 1);
          const nextYm = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}`;
          sub.textContent = `${MONTHS_ES[d.getMonth()].toUpperCase()} ${d.getFullYear()}`;
          if (curYm === todayYm) title.textContent = 'Este mes';
          else if (curYm === nextYm) title.textContent = 'Próximo mes';
          else title.textContent = MONTHS_ES[d.getMonth()];
        } else if (currentScale === 'year') {
          const y = d.getFullYear();
          const ty = todayDate.getFullYear();
          sub.textContent = String(y);
          if (y === ty) title.textContent = 'Este año';
          else if (y === ty + 1) title.textContent = 'Próximo año';
          else title.textContent = String(y);
          yearModes.classList.remove('hidden');
          yearModes.classList.add('flex');
          ['chrono', 'goals', 'calendar'].forEach(m => {
            const btn = document.getElementById(`yearMode${m.charAt(0).toUpperCase() + m.slice(1)}Btn`);
            if (btn) btn.className = `w-7 h-7 rounded-lg flex items-center justify-center transition ${yearViewMode === m ? 'bg-neutral-100 text-neutral-950' : 'text-neutral-400 hover:text-white'}`;
          });
        }
      } else if (currentView === 'inbox') {
        sub.textContent = 'CAPTURA RÁPIDA'; title.textContent = 'Bandeja de entrada';
      } else if (currentView === 'collection') {
        const col = state.collections.find(c => c.id === activeCollectionId);
        sub.textContent = 'COLECCIÓN'; title.textContent = col ? col.name : 'Colección';
      } else if (currentView === 'tag') {
        sub.textContent = 'ETIQUETA'; title.textContent = activeTag || '#tag';
      } else if (currentView === 'page') {
        const pg = state.entries.find(e => e.id === activePageId);
        sub.textContent = 'HOJA'; title.textContent = pg ? (pg.text || 'Sin título') : 'Hoja';
      } else if (currentView === 'habits') {
        sub.textContent = 'SEGUIMIENTO'; title.textContent = 'Hábitos';
      } else if (currentView === 'graph') {
        sub.textContent = 'CONEXIONES'; title.textContent = 'Grafo';
      } else if (currentView === 'trash') {
        sub.textContent = 'ELEMENTOS ELIMINADOS'; title.textContent = 'Papelera';
      }
    }

    // Acciones sobre entradas
    function cycleEntryStatus(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e || e.type === 'page') return;
      if (e.type === 'task') {
        e.status = e.status === 'done' ? 'open' : 'done';
      } else if (e.type === 'event') {
        e.status = e.status === 'done' ? 'open' : 'done';
      }
      saveState();
      renderAll();
    }

    function toggleEntryUrgent(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      e.urgent = !e.urgent;
      saveState();
      renderAll();
    }

    function migrateEntryToTomorrow(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      e.date = addDays(e.date || toIsoDate(new Date()), 1);
      e.periodScope = null;
      e.periodKey = null;
      saveState();
      renderAll();
      showToast('Movido al día siguiente');
    }

    function moveOverdueToToday(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      e.date = toIsoDate(new Date());
      saveState();
      renderAll();
      showToast('Movido a Hoy');
    }

    function deleteEntry(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      e.deleted = true;
      if (openActionsEntryId === id) openActionsEntryId = null;
      saveState();
      renderAll();
      showMovedToTrash();
    }

    function showMovedToTrash() {
      const where = window.innerWidth < 1024 ? 'Está en el menú ☰, abajo.' : 'Está abajo, en la barra lateral.';
      showToast(`Movido a la Papelera. ${where} Toca aquí para abrirla.`, 6000, () => navigate('trash'));
    }

    function toggleEntryActionsMenu(id) {
      openActionsEntryId = openActionsEntryId === id ? null : id;
      renderMainBody();
    }

    function updateEntryInlineText(id, val) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      e.text = val;
      scheduleLocalSave();
    }

    function addSubtaskToEntry(parentId) {
      const parent = state.entries.find(x => x.id === parentId);
      if (!parent) return;
      const childId = uid('ent');
      state.entries.push({
        id: childId,
        type: 'task',
        status: 'open',
        text: '',
        date: parent.date || null,
        collectionId: parent.collectionId || null,
        collectionIds: getRawCollectionIds(parent),
        urgent: false,
        parentId: parentId,
        createdAt: Date.now()
      });
      openActionsEntryId = null;
      saveState();
      renderAll();
      setTimeout(() => document.getElementById(`entryText_${childId}`)?.focus(), 40);
    }

    function outdentSubtask(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      e.parentId = null;
      openActionsEntryId = null;
      saveState();
      renderAll();
    }

    // Renderizado de cada fila de entrada (tarjeta suave sin borde + botón ⋯ que nunca tapa texto)
    function renderEntryRow(e, depth = 0) {
      const isDone = e.status === 'done';
      const isPage = e.type === 'page';
      const isEvent = e.type === 'event';
      const isOpenMenu = openActionsEntryId === e.id;
      const colIds = getEntryCollectionIds(e);
      const colBadges = colIds.map(cid => {
        const c = state.collections.find(x => x.id === cid);
        return c ? `<button type="button" onclick="event.stopPropagation(); navigate('collection','${c.id}')" class="px-2 py-0.5 rounded-full bg-[#242424] text-[10px] text-neutral-400 hover:text-white transition">@${escapeHtml(c.name)}</button>` : '';
      }).join('');
      const children = isPage ? [] : getActiveEntries().filter(ch => ch.parentId === e.id);
      const symColor = e.urgent
        ? 'text-amber-400'
        : (isEvent ? 'text-indigo-300' : (isDone ? 'text-neutral-500' : 'text-neutral-200'));

      return `
        <div style="margin-left:${depth * 18}px" class="${depth > 0 ? 'nested-guide pl-2.5' : ''}">
          <div class="group bg-[#181818] hover:bg-[#1e1e1e] rounded-2xl px-3.5 py-2.5 transition">
            <div class="flex items-start gap-2.5">
              <button type="button" onclick="${isPage ? `navigate('page','${e.id}')` : `cycleEntryStatus('${e.id}')`}"
                class="w-6 h-6 mt-0.5 rounded-lg flex items-center justify-center shrink-0 ${symColor} hover:text-white transition">
                ${getBulletSymbol(e)}
              </button>

              <div class="flex-1 min-w-0">
                ${isPage ? `
                  <button type="button" onclick="navigate('page','${e.id}')"
                    class="w-full text-left text-sm font-medium text-neutral-100 hover:text-white py-0.5 break-words transition">
                    ${escapeHtml(e.text || 'Sin título')}
                  </button>
                ` : `
                  <div class="flex flex-wrap items-baseline gap-x-2">
                    ${isEvent && e.eventTime ? `<span class="text-xs font-semibold text-indigo-300 shrink-0">${escapeHtml(e.eventTime)}</span>` : ''}
                    <div id="entryText_${e.id}" contenteditable="true"
                      oninput="updateEntryInlineText('${e.id}', this.innerText)"
                      onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}"
                      data-placeholder="Escribe..."
                      class="flex-1 min-w-[120px] text-sm leading-relaxed focus:outline-none break-words py-0.5 ${isDone ? 'line-through text-neutral-500' : 'text-neutral-100'}">${escapeHtml(e.text || '')}</div>
                  </div>
                `}

                ${isEvent && e.eventDesc ? `<div class="text-xs text-neutral-400 mt-1 break-words">${linkifyText(e.eventDesc)}</div>` : ''}
                ${e.image ? `<img src="${e.image}" onclick="openImageLightbox('${e.image}')" class="mt-2 max-h-56 rounded-xl cursor-zoom-in object-cover">` : ''}

                ${(colBadges || (e.urgent && !isDone)) ? `
                  <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                    ${e.urgent ? '<span class="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[10px] font-semibold">! Urgente</span>' : ''}
                    ${colBadges}
                  </div>
                ` : ''}
              </div>

              <button type="button" onclick="toggleEntryActionsMenu('${e.id}')" title="Opciones"
                class="w-7 h-7 rounded-xl flex items-center justify-center text-neutral-500 hover:text-white hover:bg-neutral-800 shrink-0 transition ${isOpenMenu ? 'opacity-100 bg-neutral-800 text-white' : 'sm:opacity-0 sm:group-hover:opacity-100'}">
                ⋯
              </button>
            </div>

            ${isOpenMenu ? `
              <div class="flex flex-wrap items-center gap-1.5 pt-2.5 mt-2 border-t border-neutral-800/80 text-xs">
                ${isEvent ? `<button type="button" onclick="openEditEventModal('${e.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">✎ Editar evento</button>` : ''}
                ${isPage ? `<button type="button" onclick="navigate('page','${e.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">Abrir hoja</button>` : ''}
                <button type="button" onclick="openEntryAssignModal('${e.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">@ Organizar</button>
                ${!isPage && !e.parentId ? `<button type="button" onclick="addSubtaskToEntry('${e.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">↳ Subtarea</button>` : ''}
                ${e.parentId ? `<button type="button" onclick="outdentSubtask('${e.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">↰ Sacar</button>` : ''}
                <button type="button" onclick="toggleEntryUrgent('${e.id}')" class="px-2.5 py-1 rounded-xl ${e.urgent ? 'bg-amber-500/20 text-amber-300' : 'bg-[#242424] text-neutral-200'} hover:bg-neutral-700">! Urgente</button>
                <button type="button" onclick="migrateEntryToTomorrow('${e.id}')" class="px-2.5 py-1 rounded-xl bg-[#242424] hover:bg-neutral-700 text-neutral-200">› Mañana</button>
                <button type="button" onclick="deleteEntry('${e.id}')" class="px-2.5 py-1 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 ml-auto">✕ Borrar</button>
              </div>
            ` : ''}
          </div>
          ${children.length ? `<div class="space-y-2 mt-2">${children.map(ch => renderEntryRow(ch, depth + 1)).join('')}</div>` : ''}
        </div>
      `;
    }

    // Compositor rápido
    function autoResizeTextarea(el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 160) + 'px';
    }

    function cycleComposerBulletType() {
      if (composerPagePromptMode) {
        composerPagePromptMode = false;
        renderMainBody();
        return;
      }
      const order = ['task', 'note', 'event'];
      composerBulletType = order[(order.indexOf(composerBulletType) + 1) % order.length];
      renderMainBody();
      setTimeout(() => document.getElementById('quickComposerInput')?.focus(), 30);
    }

    function toggleComposerUrgent() {
      composerUrgent = !composerUrgent;
      renderMainBody();
    }

    function toggleComposerOptions() {
      composerOptionsOpen = !composerOptionsOpen;
      renderMainBody();
    }

    function renderQuickComposer(defaultDate = null, defaultColId = null, periodScope = null, periodKey = null, placeholderOverride = '') {
      activeComposerPeriodScope = periodScope || null;
      activeComposerPeriodKey = periodKey || null;
      const showExtra = composerOptionsOpen || Boolean(composerPendingImage);
      const isPageMode = composerPagePromptMode;
      const isEventMode = !isPageMode && composerBulletType === 'event';
      const effectiveEventDate = composerEventDate || defaultDate || toIsoDate(new Date());
      const defaultPlaceholder = placeholderOverride || 'Escribe aquí, usa /comando, @colección o pega imagen...';

      return `
        <div id="quickComposerBox" class="relative bg-[#181818] rounded-2xl p-3 space-y-2.5">
          <!-- Menú flotante de comandos / y @ -->
          <div id="composerSlashMenu" class="hidden absolute bottom-full left-3 mb-2 w-64 bg-[#1f1f1f] rounded-2xl p-1.5 shadow-2xl z-30 space-y-0.5"></div>

          <div class="flex items-start gap-2.5">
            <button type="button" onclick="cycleComposerBulletType()" title="${isPageMode ? 'Cancelar nueva hoja' : 'Cambiar tipo (• Tarea, — Nota, ○ Evento)'}"
              class="w-7 h-7 mt-0.5 rounded-xl ${isPageMode ? 'bg-sky-500/20 text-sky-300' : (isEventMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-[#222222] hover:bg-neutral-700 text-neutral-200')} text-sm font-bold flex items-center justify-center shrink-0">
              ${isPageMode ? PAGE_ICON_MINI : getBulletSymbol({ type: composerBulletType, status: 'open' })}
            </button>
            <textarea id="quickComposerInput" rows="1"
              oninput="autoResizeTextarea(this); handleComposerInput(this.value, '${defaultDate || ''}', '${defaultColId || ''}')"
              onkeydown="handleComposerKeydown(event, '${defaultDate || ''}', '${defaultColId || ''}')"
              onpaste="handleComposerPaste(event, '${defaultDate || ''}', '${defaultColId || ''}')"
              placeholder="${isPageMode ? 'Nombre de la hoja…' : (isEventMode ? 'Título del evento...' : defaultPlaceholder)}"
              class="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none resize-none leading-relaxed py-1 overflow-y-auto"></textarea>
            <div class="flex items-center gap-1 shrink-0 pt-0.5">
              <button type="button" onclick="triggerImageUpload('entry', null, '${defaultDate || ''}', '${defaultColId || ''}')" title="Subir imagen"
                class="w-7 h-7 rounded-xl hover:bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="3"></rect><circle cx="8.5" cy="9.5" r="1.5"></circle><path d="M21 15l-5-5L5 20"></path></svg>
              </button>
              <button type="button" onclick="toggleComposerUrgent()" title="Marcar urgente"
                class="w-7 h-7 rounded-xl ${composerUrgent ? 'bg-amber-500/20 text-amber-400' : 'hover:bg-neutral-800 text-neutral-400 hover:text-white'} flex items-center justify-center font-bold text-xs">!</button>
              <button type="button" onclick="toggleComposerOptions()" title="Más opciones"
                class="w-7 h-7 rounded-xl hover:bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center">
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M7 12h10M10 17h4"></path></svg>
              </button>
            </div>
          </div>

          ${isEventMode ? `
            <div class="grid grid-cols-2 gap-2 pt-1 text-xs">
              <input id="composerEventDateInput" type="date" value="${effectiveEventDate}" onchange="composerEventDate=this.value" class="bg-[#222222] rounded-xl px-2.5 py-1.5 text-neutral-200 focus:outline-none">
              <input id="composerEventTimeInput" type="time" value="${composerEventTime}" onchange="composerEventTime=this.value" class="bg-[#222222] rounded-xl px-2.5 py-1.5 text-neutral-200 focus:outline-none">
              <input id="composerEventDescInput" type="text" value="${escapeHtml(composerEventDesc)}" oninput="composerEventDesc=this.value" placeholder="Enlace o descripción del evento..." class="col-span-2 bg-[#222222] rounded-xl px-3 py-1.5 text-neutral-200 placeholder-neutral-500 focus:outline-none">
            </div>
          ` : ''}

          ${showExtra ? `
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-neutral-800/70 text-xs">
              <select onchange="composerCollectionId=this.value" class="bg-[#222222] rounded-xl px-2.5 py-1.5 text-neutral-300 focus:outline-none">
                <option value="">Sin colección</option>
                ${getActiveCollections().map(c => `<option value="${c.id}" ${(composerCollectionId || defaultColId) === c.id ? 'selected' : ''}>@${escapeHtml(c.name)}</option>`).join('')}
              </select>
              <button type="button" onclick="submitQuickComposer('${defaultDate || ''}', '${defaultColId || ''}')" class="px-3.5 py-1.5 rounded-xl bg-neutral-100 hover:bg-white text-neutral-950 font-semibold">Añadir</button>
            </div>
          ` : ''}
        </div>
      `;
    }

    function handleComposerInput(val, defaultDate, defaultColId) {
      const menu = document.getElementById('composerSlashMenu');
      if (!menu) return;
      const trimmed = val.trim();
      if (trimmed.startsWith('/')) {
        const q = trimmed.slice(1).toLowerCase();
        const cmds = [
          { key: 'tarea', label: '• Tarea', action: `selectSlashCommand('task')` },
          { key: 'nota', label: '— Nota', action: `selectSlashCommand('note')` },
          { key: 'evento', label: '○ Evento (con fecha y hora)', action: `selectSlashCommand('event')` },
          { key: 'hoja', label: 'Nueva Hoja (documento)', action: `selectSlashCommand('page')` }
        ].filter(c => c.key.includes(q))
          .sort((a, b) => Number(b.key.startsWith(q)) - Number(a.key.startsWith(q)));
        if (cmds.length) {
          menu.innerHTML = cmds.map(c => `<button type="button" data-slash-cmd onclick="${c.action}" class="w-full text-left px-3 py-2 rounded-xl text-xs text-neutral-200 hover:bg-neutral-800 transition">${c.label}</button>`).join('');
          highlightSlashOption(0);
          menu.classList.remove('hidden');
          return;
        }
      }
      const atMatch = val.match(/@([^\s@]*)$/);
      if (atMatch) {
        const q = atMatch[1].toLowerCase();
        const cols = getActiveCollections().filter(c => c.name.toLowerCase().includes(q)).slice(0, 6);
        if (cols.length) {
          menu.innerHTML = cols.map(c => `<button type="button" onclick="pickComposerCollectionMention('${c.id}', '${escapeHtml(c.name)}')" class="w-full text-left px-3 py-2 rounded-xl text-xs text-neutral-200 hover:bg-neutral-800 transition">@${escapeHtml(c.name)}</button>`).join('');
          menu.classList.remove('hidden');
          return;
        }
      }
      menu.classList.add('hidden');
    }

    // Opciones del menú de comandos / si está abierto (el de @colección no cuenta)
    function getOpenSlashOptions() {
      const menu = document.getElementById('composerSlashMenu');
      return menu && !menu.classList.contains('hidden') ? [...menu.querySelectorAll('[data-slash-cmd]')] : [];
    }

    let slashOptionIdx = 0;

    function highlightSlashOption(idx) {
      slashOptionIdx = idx;
      document.querySelectorAll('#composerSlashMenu [data-slash-cmd]').forEach((b, i) => b.classList.toggle('bg-neutral-800', i === idx));
    }

    function selectSlashCommand(cmd) {
      const inp = document.getElementById('quickComposerInput');
      if (inp) inp.value = '';
      document.getElementById('composerSlashMenu')?.classList.add('hidden');
      if (cmd === 'page') {
        composerPagePromptMode = true;
      } else {
        composerPagePromptMode = false;
        composerBulletType = cmd;
      }
      renderMainBody();
      document.getElementById('quickComposerInput')?.focus();
      setTimeout(() => document.getElementById('quickComposerInput')?.focus(), 40);
    }

    function pickComposerCollectionMention(colId, colName) {
      composerCollectionId = colId;
      const inp = document.getElementById('quickComposerInput');
      if (inp) inp.value = inp.value.replace(/@([^\s@]*)$/, '').trim();
      document.getElementById('composerSlashMenu')?.classList.add('hidden');
      showToast(`Vinculado a @${colName}`);
      inp?.focus();
    }

    function handleComposerKeydown(e, defaultDate, defaultColId) {
      const options = e.isComposing ? [] : getOpenSlashOptions();
      if (options.length && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === 'Tab' || e.key === 'Enter') {
          e.preventDefault();
          (options[slashOptionIdx] || options[0]).click();
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const step = e.key === 'ArrowDown' ? 1 : -1;
          highlightSlashOption((slashOptionIdx + step + options.length) % options.length);
          return;
        }
      }
      if (e.key === 'Escape') {
        document.getElementById('composerSlashMenu')?.classList.add('hidden');
        if (composerPagePromptMode) { composerPagePromptMode = false; renderMainBody(); }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitQuickComposer(defaultDate, defaultColId);
      }
    }

    function submitQuickComposer(defaultDate = null, defaultColId = null) {
      const inp = document.getElementById('quickComposerInput');
      const rawText = (inp ? inp.value : '').trim();
      if (!rawText && !composerPendingImage) return;

      if (composerPagePromptMode) {
        composerPagePromptMode = false;
        createNewPageEntry(rawText, defaultDate || null, defaultColId || null);
        document.querySelector('#pageBlocksScrollContainer [contenteditable="true"]')?.focus();
        return;
      }

      let text = rawText;
      let resolvedColId = composerCollectionId || defaultColId || (currentView === 'collection' ? activeCollectionId : null);
      const isEvent = composerBulletType === 'event';
      const evDateEl = document.getElementById('composerEventDateInput');
      const evTimeEl = document.getElementById('composerEventTimeInput');
      const evDescEl = document.getElementById('composerEventDescInput');

      const finalDate = isEvent
        ? ((evDateEl ? evDateEl.value : composerEventDate) || defaultDate || toIsoDate(new Date()))
        : (activeComposerPeriodScope ? null : (defaultDate || null));

      state.entries.push({
        id: uid('ent'),
        type: composerBulletType,
        status: 'open',
        text: text || '',
        date: finalDate,
        periodScope: activeComposerPeriodScope || null,
        periodKey: activeComposerPeriodKey || null,
        eventTime: isEvent ? ((evTimeEl ? evTimeEl.value : composerEventTime) || '') : '',
        eventDesc: isEvent ? ((evDescEl ? evDescEl.value : composerEventDesc) || '').trim() : '',
        collectionId: resolvedColId || null,
        collectionIds: resolvedColId ? [resolvedColId] : [],
        urgent: composerUrgent,
        image: composerPendingImage || null,
        parentId: null,
        createdAt: Date.now()
      });

      composerUrgent = false;
      composerPendingImage = null;
      composerCollectionId = '';
      composerEventDate = '';
      composerEventTime = '';
      composerEventDesc = '';
      if (isEvent) composerBulletType = 'task';
      saveState();
      renderAll();
      setTimeout(() => document.getElementById('quickComposerInput')?.focus(), 40);
    }

    function insertImageEntryDirectly(dataUrl, defaultDate = null, defaultColId = null) {
      if (!dataUrl) return;
      const resolvedColId = composerCollectionId || defaultColId || (currentView === 'collection' ? activeCollectionId : null);
      const resolvedDate = activeComposerPeriodScope ? null : (defaultDate || (currentView === 'scale' && currentScale === 'day' ? currentDate : null));
      state.entries.push({
        id: uid('ent'),
        type: 'note',
        status: 'open',
        text: '',
        date: resolvedDate,
        periodScope: activeComposerPeriodScope || null,
        periodKey: activeComposerPeriodKey || null,
        collectionId: resolvedColId || null,
        collectionIds: resolvedColId ? [resolvedColId] : [],
        urgent: composerUrgent,
        image: dataUrl,
        parentId: null,
        createdAt: Date.now()
      });
      saveState();
      renderAll();
      showToast('Imagen añadida');
    }
