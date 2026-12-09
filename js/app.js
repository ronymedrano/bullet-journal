window.OX_APP_VERSION = '1'; // versión: ver index.html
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

    function renderPageEditorView(pg) {
      closePageSlashMenu();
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
            class="w-full bg-transparent text-2xl sm:text-3xl font-bold text-white placeholder-neutral-600 focus:outline-none pt-1">

          <!-- Barra de formato -->
          <div class="sticky top-16 z-10 flex flex-wrap items-center gap-1.5 bg-[#161616] p-2 rounded-2xl border border-neutral-800/70 text-xs">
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
        if (e.key === 'Enter') {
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

    // Modales de Evento y Organización
    function openEditEventModal(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      editingEventId = id;
      document.getElementById('editEventTitleInput').value = e.text || '';
      document.getElementById('editEventDateInput').value = e.date || '';
      document.getElementById('editEventTimeInput').value = e.eventTime || '';
      document.getElementById('editEventDescInput').value = e.eventDesc || '';
      const sel = document.getElementById('editEventColSelect');
      const curCol = getSelectedCollectionId(e);
      sel.innerHTML = '<option value="">Sin colección</option>' +
        getSelectableCollections(curCol).map(c => `<option value="${c.id}" ${curCol === c.id ? 'selected' : ''}>@${escapeHtml(c.name)}</option>`).join('');
      const m = document.getElementById('editEventModal');
      m.classList.remove('hidden'); m.classList.add('flex');
    }

    function closeEditEventModal() {
      const m = document.getElementById('editEventModal');
      m.classList.add('hidden'); m.classList.remove('flex');
      editingEventId = null;
    }

    function saveEditEventModal() {
      const e = state.entries.find(x => x.id === editingEventId);
      if (!e) return;
      e.text = document.getElementById('editEventTitleInput').value.trim();
      e.date = document.getElementById('editEventDateInput').value || null;
      e.eventTime = document.getElementById('editEventTimeInput').value || '';
      e.eventDesc = document.getElementById('editEventDescInput').value.trim();
      const colId = document.getElementById('editEventColSelect').value || null;
      e.collectionId = colId;
      e.collectionIds = colId ? [colId] : [];
      saveState();
      closeEditEventModal();
      renderAll();
    }

    function openEntryAssignModal(id) {
      const e = state.entries.find(x => x.id === id);
      if (!e) return;
      assigningEntryId = id;
      const sel = document.getElementById('assignEntryColSelect');
      const curCol = getSelectedCollectionId(e);
      sel.innerHTML = '<option value="">Sin colección</option>' +
        getSelectableCollections(curCol).map(c => `<option value="${c.id}" ${curCol === c.id ? 'selected' : ''}>@${escapeHtml(c.name)}</option>`).join('');
      document.getElementById('assignEntryDateInput').value = e.date || '';
      const m = document.getElementById('entryAssignModal');
      m.classList.remove('hidden'); m.classList.add('flex');
    }

    function closeEntryAssignModal() {
      const m = document.getElementById('entryAssignModal');
      m.classList.add('hidden'); m.classList.remove('flex');
      assigningEntryId = null;
    }

    function saveEntryAssignModal() {
      const e = state.entries.find(x => x.id === assigningEntryId);
      if (!e) return;
      const colId = document.getElementById('assignEntryColSelect').value || null;
      e.collectionId = colId;
      e.collectionIds = colId ? [colId] : [];
      e.date = document.getElementById('assignEntryDateInput').value || null;
      if (e.date) { e.periodScope = null; e.periodKey = null; }
      openActionsEntryId = null;
      saveState();
      closeEntryAssignModal();
      renderAll();
    }

    // Acordeones de reflexión y scroll centrado
    function toggleReflectionAccordion(field) {
      reflectionAccordion[field] = !reflectionAccordion[field];
      renderMainBody();
      if (reflectionAccordion[field]) {
        setTimeout(() => {
          const inp = document.getElementById(`reflectionInput_${field}`);
          if (inp) {
            inp.focus();
            scrollElementIntoMainCenter(inp.closest('.reflection-card') || inp);
          }
        }, 60);
      }
    }

    function scrollElementIntoMainCenter(el) {
      if (!el || currentView === 'page') return;
      const container = document.getElementById('mainScrollContainer');
      if (!container) return;
      const elRect = el.getBoundingClientRect();
      const cRect = container.getBoundingClientRect();
      const targetOffset = elRect.top - cRect.top - (cRect.height * 0.35);
      container.scrollBy({ top: targetOffset, behavior: 'smooth' });
    }

    function renderCompactTimelineItem(e) {
      const isDone = e.status === 'done';
      const label = e.text || (e.image ? 'Imagen' : 'Sin título');
      const colorClass = e.urgent
        ? 'text-amber-400'
        : (e.type === 'event' ? 'text-indigo-300' : (isDone ? 'text-neutral-500' : 'text-neutral-300'));
      return `
        <div class="inline-flex items-center gap-1.5 max-w-full group/item">
          <button type="button" onclick="event.stopPropagation(); ${e.type === 'page' ? `navigate('page', '${e.id}')` : `cycleEntryStatus('${e.id}')`}"
            class="w-4 h-4 flex items-center justify-center shrink-0 ${colorClass} hover:text-white transition">
            ${getBulletSymbol(e)}
          </button>
          <button type="button" onclick="event.stopPropagation(); ${e.type === 'page' ? `navigate('page', '${e.id}')` : (e.date ? `currentDate='${e.date}'; setTimeScale('day')` : `cycleEntryStatus('${e.id}')`)}"
            class="text-xs sm:text-sm truncate text-left transition ${isDone ? 'line-through text-neutral-500' : 'text-neutral-200 hover:text-white'}">
            ${e.type === 'event' && e.eventTime ? `<span class="text-[11px] text-indigo-300 mr-1">${escapeHtml(e.eventTime)}</span>` : ''}${escapeHtml(label)}
          </button>
        </div>
      `;
    }

    // Cuerpo principal dinámico
    function renderMainBody() {
      stopInteractiveGraph();
      const body = document.getElementById('mainBody');
      const prevPageScroll = document.getElementById('pageBlocksScrollContainer');
      const savedPageScrollTop = prevPageScroll ? prevPageScroll.scrollTop : null;
      const active = applyFilters(getActiveEntries().filter(e => !e.parentId));

      if (currentView === 'scale' && currentScale === 'day') {
        const todayIso = toIsoDate(new Date());
        const dayEntries = active.filter(e => e.date === currentDate);
        const ref = state.reflections[currentDate] || { mind: '', priority: '' };
        const hasMindText = Boolean((ref.mind || '').trim());
        const hasPriorityText = Boolean((ref.priority || '').trim());

        // Tareas vencidas (solo en vista de Hoy)
        let overdueHtml = '';
        if (currentDate === todayIso) {
          const overdueTasks = getActiveEntries().filter(e => !e.parentId && e.type === 'task' && e.status === 'open' && e.date && e.date < todayIso);
          if (overdueTasks.length) {
            overdueHtml = `
              <div class="space-y-2 pb-2">
                <button type="button" onclick="overdueSectionCollapsed=!overdueSectionCollapsed; renderMainBody()"
                  class="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-neutral-500 hover:text-neutral-300 uppercase px-1 transition">
                  <span>${overdueTasks.length} ${overdueTasks.length === 1 ? 'VENCIDA' : 'VENCIDAS'}</span>
                  <span>${overdueSectionCollapsed ? '›' : '⌄'}</span>
                </button>
                ${!overdueSectionCollapsed ? `
                  <div class="space-y-2">
                    ${overdueTasks.map(t => {
                      const dObj = parseIsoDate(t.date);
                      const diffDays = Math.max(1, Math.round((parseIsoDate(todayIso) - dObj) / 86400000));
                      return `
                        <div class="bg-[#181818] rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                          <div class="flex items-start gap-2.5 min-w-0">
                            <button type="button" onclick="cycleEntryStatus('${t.id}')" class="w-6 h-6 mt-0.5 flex items-center justify-center text-neutral-300 hover:text-white shrink-0">${getBulletSymbol(t)}</button>
                            <div class="min-w-0">
                              <div class="text-sm text-neutral-100 break-words">${escapeHtml(t.text || 'Sin título')}</div>
                              <div class="text-[11px] text-red-400/80 mt-0.5">${DAYS_SHORT_ES[dObj.getDay()]}, ${dObj.getDate()} ${MONTHS_ES[dObj.getMonth()].slice(0,3).toLowerCase()} · ${diffDays} ${diffDays === 1 ? 'día' : 'días'} de retraso</div>
                            </div>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="moveOverdueToToday('${t.id}')" title="Mover a Hoy" class="w-8 h-8 rounded-xl bg-[#222222] hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center text-xs transition">↓</button>
                            <button type="button" onclick="cycleEntryStatus('${t.id}')" title="Completar" class="w-8 h-8 rounded-xl bg-[#222222] hover:bg-emerald-500/20 text-neutral-300 hover:text-emerald-300 flex items-center justify-center text-xs transition">✓</button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }
        }

        body.innerHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div class="lg:col-span-2 space-y-4">
              ${overdueHtml}
              <div class="space-y-2">
                ${dayEntries.length ? dayEntries.map(e => renderEntryRow(e)).join('') : '<div class="text-xs text-neutral-600 py-3 px-2">Sin registros para este día.</div>'}
              </div>
              ${renderQuickComposer(currentDate, null)}
            </div>
            <div class="space-y-2.5 h-fit">
              <div class="reflection-card bg-[#161616] rounded-2xl overflow-hidden transition">
                <button type="button" onclick="toggleReflectionAccordion('mind')"
                  class="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#1b1b1b] transition">
                  <span class="flex items-center gap-2 min-w-0">
                    <span class="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase truncate">¿Qué tengo en mente?</span>
                    ${hasMindText && !reflectionAccordion.mind ? '<span class="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0"></span>' : ''}
                  </span>
                  <span class="text-neutral-500 text-sm leading-none shrink-0">${reflectionAccordion.mind ? '⌄' : '›'}</span>
                </button>
                ${reflectionAccordion.mind ? `
                  <div class="px-4 pb-4">
                    <textarea id="reflectionInput_mind" rows="3" oninput="saveReflection('${currentDate}', 'mind', this.value)" placeholder="Escribe algo..."
                      class="w-full bg-transparent text-sm text-neutral-200 placeholder-neutral-600 focus:outline-none resize-none leading-relaxed">${escapeHtml(ref.mind)}</textarea>
                  </div>
                ` : ''}
              </div>

              <div class="reflection-card bg-[#161616] rounded-2xl overflow-hidden transition">
                <button type="button" onclick="toggleReflectionAccordion('priority')"
                  class="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-[#1b1b1b] transition">
                  <span class="flex items-center gap-2 min-w-0">
                    <span class="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase truncate">¿Cuál es mi prioridad hoy?</span>
                    ${hasPriorityText && !reflectionAccordion.priority ? '<span class="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0"></span>' : ''}
                  </span>
                  <span class="text-neutral-500 text-sm leading-none shrink-0">${reflectionAccordion.priority ? '⌄' : '›'}</span>
                </button>
                ${reflectionAccordion.priority ? `
                  <div class="px-4 pb-4">
                    <textarea id="reflectionInput_priority" rows="3" oninput="saveReflection('${currentDate}', 'priority', this.value)" placeholder="Escribe algo..."
                      class="w-full bg-transparent text-sm text-neutral-200 placeholder-neutral-600 focus:outline-none resize-none leading-relaxed">${escapeHtml(ref.priority)}</textarea>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        `;
      } else if (currentView === 'scale' && currentScale === 'week') {
        const mon = getMondayIso(currentDate);
        const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
        const todayIso = toIsoDate(new Date());
        const weekGoals = active.filter(e => e.periodScope === 'week' && e.periodKey === mon);

        body.innerHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
            <div class="lg:col-span-7 divide-y divide-neutral-800/70">
              ${days.map(iso => {
                const d = parseIsoDate(iso);
                const items = active.filter(e => e.date === iso);
                const isToday = iso === todayIso;
                return `
                  <div onclick="currentDate='${iso}'; setTimeScale('day')"
                    class="group py-3.5 px-2 -mx-2 rounded-2xl hover:bg-[#161616]/80 transition cursor-pointer flex items-start gap-4">
                    <div class="w-11 shrink-0 flex flex-col items-center justify-center py-1.5 rounded-xl transition ${isToday ? 'bg-[#2a2a2a] text-white' : 'text-neutral-400 group-hover:text-neutral-200'}">
                      <span class="text-[11px] lowercase leading-tight ${isToday ? 'text-neutral-200' : 'text-neutral-500'}">${DAYS_SHORT_ES[d.getDay()]}</span>
                      <span class="text-sm font-semibold leading-tight mt-0.5">${d.getDate()}</span>
                    </div>
                    <div class="flex-1 min-w-0 pt-1 space-y-1.5">
                      ${items.length
                        ? items.map(e => `<div class="flex items-center">${renderCompactTimelineItem(e)}</div>`).join('')
                        : '<div class="text-xs text-neutral-700 py-1 opacity-0 group-hover:opacity-100 transition">Ir al día →</div>'
                      }
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="lg:col-span-5 space-y-3 h-fit">
              <div class="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase px-1">TODA LA SEMANA</div>
              <div class="space-y-2">
                ${weekGoals.length
                  ? weekGoals.map(e => renderEntryRow(e)).join('')
                  : '<div class="text-xs text-neutral-600 py-4 px-2 text-center bg-[#151515]/60 rounded-2xl">Añade objetivos, tareas o notas para toda esta semana.</div>'
                }
              </div>
              ${renderQuickComposer(null, null, 'week', mon, 'Añadir objetivo para toda la semana...')}
            </div>
          </div>
        `;
      } else if (currentView === 'scale' && currentScale === 'month') {
        const d = parseIsoDate(currentDate);
        const year = d.getFullYear();
        const month = d.getMonth();
        const ym = `${year}-${String(month + 1).padStart(2, '0')}`;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const todayIso = toIsoDate(new Date());
        const monthGoals = active.filter(e => e.periodScope === 'month' && e.periodKey === ym);

        let daysRowsHtml = '';
        for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
          const iso = `${ym}-${String(dayNum).padStart(2, '0')}`;
          const dayDate = parseIsoDate(iso);
          const dayOfWeek = dayDate.getDay();
          const isToday = iso === todayIso;
          const items = active.filter(e => e.date === iso);

          daysRowsHtml += `
            <div onclick="currentDate='${iso}'; setTimeScale('day')"
              class="group flex items-start gap-3 px-3 py-1.5 rounded-xl cursor-pointer transition ${isToday ? 'bg-[#262626] text-white' : 'hover:bg-[#171717]'}">
              <div class="flex items-center gap-2 w-12 shrink-0 pt-0.5">
                <span class="w-5 text-right text-xs font-medium ${isToday ? 'text-white font-semibold' : 'text-neutral-300'}">${dayNum}</span>
                <span class="w-4 text-[11px] ${isToday ? 'text-neutral-300' : 'text-neutral-500'}">${DAYS_LETTER_ES[dayOfWeek]}</span>
              </div>
              <div class="flex-1 min-w-0 flex flex-wrap items-center gap-x-4 gap-y-1">
                ${items.length ? items.map(e => renderCompactTimelineItem(e)).join('') : ''}
              </div>
            </div>
            ${dayOfWeek === 0 && dayNum < daysInMonth ? '<div class="border-b border-neutral-800/70 my-1.5 mx-2"></div>' : ''}
          `;
        }

        body.innerHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
            <div class="lg:col-span-7 space-y-0.5">
              ${daysRowsHtml}
            </div>
            <div class="lg:col-span-5 space-y-3 h-fit lg:sticky lg:top-24">
              <div class="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase px-1">TODO EL MES</div>
              <div class="space-y-2">
                ${monthGoals.length
                  ? monthGoals.map(e => renderEntryRow(e)).join('')
                  : '<div class="text-xs text-neutral-600 py-4 px-2 text-center bg-[#151515]/60 rounded-2xl">Añade objetivos, tareas o notas para todo este mes.</div>'
                }
              </div>
              ${renderQuickComposer(null, null, 'month', ym, 'Añadir objetivo para todo el mes...')}
            </div>
          </div>
        `;
      } else if (currentView === 'scale' && currentScale === 'year') {
        const year = parseIsoDate(currentDate).getFullYear();
        const yearKey = String(year);
        const todayIso = toIsoDate(new Date());
        const yearGoals = active.filter(e => e.periodScope === 'year' && e.periodKey === yearKey);

        if (yearViewMode === 'goals') {
          body.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              ${MONTHS_ES.map((mName, idx) => {
                const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
                const items = active.filter(e => e.periodScope === 'month' && e.periodKey === ym);
                return `
                  <div onclick="currentDate='${ym}-01'; setTimeScale('month')" class="bg-[#161616] hover:bg-[#1b1b1b] rounded-2xl p-4 cursor-pointer transition space-y-2">
                    <div class="flex items-center justify-between">
                      <span class="text-sm font-semibold text-white">${mName}</span>
                      <span class="text-xs text-neutral-500">${items.length}</span>
                    </div>
                    <div class="space-y-1">
                      ${items.slice(0, 4).map(e => `<div class="text-xs text-neutral-400 truncate">• ${escapeHtml(e.text || 'Imagen')}</div>`).join('') || '<div class="text-xs text-neutral-600">Sin objetivos</div>'}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `;
        } else if (yearViewMode === 'calendar') {
          body.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              ${MONTHS_ES.map((mName, mIdx) => {
                const ym = `${year}-${String(mIdx + 1).padStart(2, '0')}`;
                const daysInM = new Date(year, mIdx + 1, 0).getDate();
                const firstD = new Date(year, mIdx, 1).getDay();
                const offset = firstD === 0 ? 6 : firstD - 1;
                let cells = '<div></div>'.repeat(offset);
                for (let dNum = 1; dNum <= daysInM; dNum++) {
                  const iso = `${ym}-${String(dNum).padStart(2, '0')}`;
                  const hasItems = active.some(e => e.date === iso);
                  const isToday = iso === todayIso;
                  cells += `
                    <button type="button" onclick="currentDate='${iso}'; setTimeScale('day')"
                      class="aspect-square rounded-lg text-[10px] flex flex-col items-center justify-center transition ${isToday ? 'bg-neutral-100 text-neutral-950 font-bold' : (hasItems ? 'bg-[#262626] text-white font-semibold hover:bg-neutral-700' : 'text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200')}">
                      <span>${dNum}</span>
                    </button>
                  `;
                }
                return `
                  <div class="bg-[#161616] rounded-2xl p-3.5 space-y-2">
                    <button type="button" onclick="currentDate='${ym}-01'; setTimeScale('month')" class="text-xs font-semibold text-white hover:underline uppercase tracking-wider">${mName}</button>
                    <div class="grid grid-cols-7 gap-1 text-center text-[9px] text-neutral-600"><div>L</div><div>M</div><div>X</div><div>J</div><div>V</div><div>S</div><div>D</div></div>
                    <div class="grid grid-cols-7 gap-1">${cells}</div>
                  </div>
                `;
              }).join('')}
            </div>
          `;
        } else {
          const monthsHtml = MONTHS_ES.map((mName, idx) => {
            const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
            const monthScopedItems = active.filter(e => e.periodScope === 'month' && e.periodKey === ym);
            const isCurrentMonth = todayIso.startsWith(ym);

            return `
              <div class="py-3.5 space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <button type="button" onclick="currentDate='${ym}-01'; setTimeScale('month')"
                    class="inline-flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase transition ${isCurrentMonth ? 'text-white' : 'text-neutral-400 hover:text-white'}">
                    <span>${mName.toUpperCase()}</span>
                    ${isCurrentMonth ? '<span class="w-1.5 h-1.5 rounded-full bg-neutral-200"></span>' : ''}
                  </button>
                  ${monthScopedItems.length ? `<span class="text-[10px] text-neutral-500">${monthScopedItems.length}</span>` : ''}
                </div>
                ${monthScopedItems.length ? `
                  <div class="space-y-1.5 pl-1">
                    ${monthScopedItems.map(e => `<div class="flex items-center">${renderCompactTimelineItem(e)}</div>`).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('');

          body.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
              <div class="lg:col-span-7 divide-y divide-neutral-800/70">
                ${monthsHtml}
              </div>
              <div class="lg:col-span-5 space-y-3 h-fit lg:sticky lg:top-24">
                <div class="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase px-1">TODO EL AÑO</div>
                <div class="space-y-2">
                  ${yearGoals.length
                    ? yearGoals.map(e => renderEntryRow(e)).join('')
                    : '<div class="text-xs text-neutral-600 py-4 px-2 text-center bg-[#151515]/60 rounded-2xl">Añade objetivos, tareas o notas para todo este año.</div>'
                  }
                </div>
                ${renderQuickComposer(null, null, 'year', yearKey, 'Añadir objetivo para todo el año...')}
              </div>
            </div>
          `;
        }
      } else if (currentView === 'inbox') {
        const inboxItems = active.filter(e => !e.date && !e.periodScope && getEntryCollectionIds(e).length === 0);
        body.innerHTML = `
          <div class="max-w-3xl space-y-4">
            <div class="space-y-2">
              ${inboxItems.length ? inboxItems.map(e => renderEntryRow(e)).join('') : '<div class="text-xs text-neutral-500 py-4">La bandeja de entrada está vacía.</div>'}
            </div>
            ${renderQuickComposer(null, null)}
          </div>
        `;
      } else if (currentView === 'collection') {
        const colItems = active.filter(e => entryBelongsToCollection(e, activeCollectionId));
        const subCols = getActiveCollections().filter(c => (c.parentId || null) === activeCollectionId);
        const allActiveRaw = getActiveEntries();
        body.innerHTML = `
          <div class="max-w-4xl space-y-5">
            ${subCols.length ? `
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                ${subCols.map(sc => {
                  const scCount = allActiveRaw.filter(e => entryBelongsToCollection(e, sc.id) && !e.parentId).length;
                  const nestedColsCount = getActiveCollections().filter(c => c.parentId === sc.id).length;
                  return `
                    <div onclick="navigate('collection', '${sc.id}')"
                      class="group bg-[#171717] hover:bg-[#1e1e1e] rounded-2xl p-4 cursor-pointer transition flex flex-col justify-between min-h-[104px]">
                      <div class="flex items-start justify-between gap-2">
                        <span class="text-sm font-semibold text-white group-hover:text-neutral-100 line-clamp-2">${escapeHtml(sc.name)}</span>
                        <button onclick="event.stopPropagation(); openCollectionModal('${sc.id}')" title="Editar"
                          class="opacity-0 group-hover:opacity-100 text-xs text-neutral-500 hover:text-white px-1 transition">✎</button>
                      </div>
                      <div class="flex items-center justify-between text-[11px] text-neutral-500 pt-3">
                        <span>${scCount} ${scCount === 1 ? 'elemento' : 'elementos'}</span>
                        ${nestedColsCount ? `<span>${nestedColsCount} sub</span>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
            <div class="max-w-3xl space-y-4">
              <div class="space-y-2">
                ${colItems.length ? colItems.map(e => renderEntryRow(e)).join('') : (!subCols.length ? '<div class="text-xs text-neutral-500 py-3 px-2">Aún no hay elementos en esta colección.</div>' : '')}
              </div>
              ${renderQuickComposer(null, activeCollectionId)}
            </div>
          </div>
        `;
      } else if (currentView === 'tag') {
        const tagItems = active.filter(e => extractTags(e.text).includes(activeTag));
        body.innerHTML = `
          <div class="max-w-3xl space-y-2">
            ${tagItems.length ? tagItems.map(e => renderEntryRow(e)).join('') : '<div class="text-xs text-neutral-500 py-4">Sin elementos con esta etiqueta.</div>'}
          </div>
        `;
      } else if (currentView === 'page') {
        const pg = state.entries.find(e => e.id === activePageId);
        if (!pg) return;
        body.innerHTML = renderPageEditorView(pg);
        if (savedPageScrollTop !== null) {
          const nextPageScrollEl = document.getElementById('pageBlocksScrollContainer');
          if (nextPageScrollEl) nextPageScrollEl.scrollTop = savedPageScrollTop;
        }
      } else if (currentView === 'habits') {
        const refD = habitsMonthDate || new Date();
        const year = refD.getFullYear();
        const month = refD.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay();
        const startOffset = firstDay === 0 ? 6 : firstDay - 1;
        const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
        const todayIso = toIsoDate(new Date());

        body.innerHTML = `
          <div class="max-w-6xl space-y-4">
            <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div class="flex-1 flex items-center gap-2">
                <input id="newHabitInput" type="text" placeholder="Nuevo hábito..." onkeydown="if(event.key==='Enter') addHabit()"
                  class="flex-1 bg-[#181818] rounded-2xl px-4 py-2.5 text-sm text-white placeholder-neutral-500 focus:outline-none">
                <button onclick="addHabit()" class="px-4 py-2.5 rounded-2xl bg-neutral-100 hover:bg-white text-neutral-950 text-xs font-semibold shrink-0">Añadir</button>
              </div>
              <div class="flex items-center justify-between sm:justify-end gap-2 bg-[#181818] px-3 py-1.5 rounded-2xl text-xs">
                <button onclick="shiftHabitsMonth(-1)" class="w-7 h-7 rounded-xl hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center">‹</button>
                <span class="font-semibold text-neutral-200 min-w-[110px] text-center">${MONTHS_ES[month]} ${year}</span>
                <button onclick="shiftHabitsMonth(1)" class="w-7 h-7 rounded-xl hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center">›</button>
              </div>
            </div>

            ${getActiveHabits().length ? `
              <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
                ${getActiveHabits().map(h => {
                  const logs = h.logs || {};
                  const monthCount = Object.keys(logs).filter(k => k.startsWith(monthPrefix) && logs[k]).length;
                  let cellsHtml = '<div></div>'.repeat(startOffset);
                  for (let d = 1; d <= daysInMonth; d++) {
                    const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
                    const done = !!logs[iso];
                    const isToday = iso === todayIso;
                    cellsHtml += `
                      <button type="button" onclick="toggleHabitDay('${h.id}', '${iso}')" title="${iso}"
                        class="aspect-square rounded-lg text-[10px] font-semibold flex items-center justify-center transition ${done ? 'bg-neutral-100 text-neutral-950 shadow-sm' : 'bg-[#212121] text-neutral-400 hover:bg-neutral-700 hover:text-white'} ${isToday && !done ? 'ring-1 ring-neutral-500' : ''}">
                        ${d}
                      </button>
                    `;
                  }
                  return `
                    <div class="bg-[#161616] rounded-2xl p-3.5 space-y-2.5">
                      <div class="flex items-center justify-between gap-1.5">
                        <button type="button" onclick="openHabitHistoryModal('${h.id}')" title="Ver historial anual"
                          class="text-left text-sm font-semibold text-white hover:text-neutral-300 truncate transition min-w-0">
                          ${escapeHtml(h.name)}
                        </button>
                        <div class="flex items-center gap-1 shrink-0">
                          <span class="text-[10px] text-neutral-500">${monthCount}/${daysInMonth}</span>
                          <button type="button" onclick="openHabitHistoryModal('${h.id}')" title="Historial anual"
                            class="px-2 py-0.5 rounded-lg bg-[#222222] hover:bg-neutral-700 text-[10px] text-neutral-300 hover:text-white transition">
                            Historial
                          </button>
                          <button type="button" onclick="deleteHabit('${h.id}')" title="Eliminar hábito"
                            class="w-6 h-6 rounded-lg hover:bg-red-500/15 text-[11px] text-neutral-500 hover:text-red-400 flex items-center justify-center transition">
                            ✕
                          </button>
                        </div>
                      </div>
                      <div class="grid grid-cols-7 gap-1 text-center text-[9px] font-medium text-neutral-600">
                        <div>L</div><div>M</div><div>X</div><div>J</div><div>V</div><div>S</div><div>D</div>
                      </div>
                      <div class="grid grid-cols-7 gap-1">
                        ${cellsHtml}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : '<div class="text-xs text-neutral-500 py-6 text-center">Aún no tienes hábitos registrados. Añade uno arriba.</div>'}
          </div>
        `;
      } else if (currentView === 'graph') {
        body.innerHTML = `
          <div id="graphContainer" class="relative w-full h-[calc(100dvh-190px)] min-h-[420px] bg-[#131313] rounded-3xl overflow-hidden select-none border border-neutral-800/60">
            <canvas id="graphCanvas" class="block w-full h-full cursor-grab active:cursor-grabbing touch-none"></canvas>

            <!-- Leyenda sutil -->
            <div class="pointer-events-none absolute top-3.5 left-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 bg-[#181818]/85 backdrop-blur-md px-3 py-1.5 rounded-2xl text-[11px] text-neutral-400">
              <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#38bdf8]"></span>Colecciones</span>
              <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#a855f7]"></span>Subcolecciones</span>
              <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#4ade80]"></span>Hojas</span>
              <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#fb923c]"></span>Imágenes</span>
              <span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-[#facc15]"></span>Tags</span>
            </div>

            <!-- Controles de zoom -->
            <div class="absolute top-3.5 right-3.5 flex items-center gap-1 bg-[#181818]/90 backdrop-blur-md p-1 rounded-2xl border border-neutral-800/70 text-xs">
              <button type="button" onclick="adjustGraphZoom(1.25)" title="Acercar" class="w-7 h-7 rounded-xl hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center font-semibold">+</button>
              <button type="button" onclick="adjustGraphZoom(0.8)" title="Alejar" class="w-7 h-7 rounded-xl hover:bg-neutral-800 text-neutral-300 hover:text-white flex items-center justify-center font-semibold">−</button>
              <button type="button" onclick="resetGraphCamera()" title="Centrar vista" class="px-2.5 h-7 rounded-xl hover:bg-neutral-800 text-[11px] text-neutral-300 hover:text-white flex items-center justify-center">Centrar</button>
            </div>

            <!-- Ayuda inferior -->
            <div class="pointer-events-none absolute bottom-3 left-3.5 text-[10px] text-neutral-500 hidden sm:block">
              Rueda: zoom · Arrastra el fondo o los nodos · Clic en un nodo para abrir
            </div>
          </div>
        `;
        requestAnimationFrame(() => initInteractiveGraph());
      } else if (currentView === 'trash') {
        const deleted = getTrashEntries();
        const cards = getTrashedCards();
        body.innerHTML = `
          <div class="max-w-3xl space-y-2">
            ${deleted.length + cards.length ? `
              <div class="flex items-center justify-between gap-3 pb-1 text-xs">
                <span class="text-neutral-500">Lo que lleva ${TRASH_DAYS} días en la Papelera se borra para siempre.</span>
                <button onclick="emptyTrash()" class="px-2.5 py-1 rounded-lg bg-[#222222] text-red-400 shrink-0">Vaciar papelera</button>
              </div>
            ` : ''}
            ${cards.map(c => `
              <div class="bg-[#161616] rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <div class="min-w-0">
                  <div class="text-neutral-300 truncate">${c.kind === 'habit' ? 'Hábito' : 'Colección'} «${escapeHtml(cardName(c))}»</div>
                  <div class="text-[11px] text-neutral-500">${cardContentText(c)} · ${trashCountdownText(c)}</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button onclick="restoreTrashCard('${c.id}')" class="px-2.5 py-1 rounded-lg bg-[#222222] text-neutral-200">Restaurar</button>
                  <button onclick="purgeTrashCard('${c.id}')" class="px-2.5 py-1 rounded-lg text-red-400">Borrar</button>
                </div>
              </div>
            `).join('')}
            ${deleted.length ? deleted.map(e => `
              <div class="bg-[#161616] rounded-2xl px-4 py-3 flex items-center justify-between text-xs">
                <div class="min-w-0">
                  <div class="text-neutral-300 truncate">${escapeHtml(e.text)}</div>
                  <div class="text-[11px] text-neutral-500">${trashCountdownText(e)}</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button onclick="restoreDeletedEntry('${e.id}')" class="px-2.5 py-1 rounded-lg bg-[#222222] text-neutral-200">Restaurar</button>
                  <button onclick="purgeDeletedEntry('${e.id}')" class="px-2.5 py-1 rounded-lg text-red-400">Borrar</button>
                </div>
              </div>
            `).join('') : (cards.length ? '' : '<div class="text-xs text-neutral-500 py-4">La papelera está vacía.</div>')}
          </div>
        `;
      }
    }

    function saveReflection(date, field, val) {
      if (!state.reflections[date]) state.reflections[date] = { mind: '', priority: '' };
      state.reflections[date][field] = val;
      scheduleLocalSave();
    }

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

    function addHabit() {
      const inp = document.getElementById('newHabitInput');
      const name = (inp.value || '').trim();
      if (!name) return;
      state.habits.push({ id: uid('hab'), name, logs: {} });
      saveState();
      renderAll();
    }

    function deleteHabit(hid) {
      const h = getActiveHabits().find(x => x.id === hid);
      if (!h) return;
      if (!confirm(`¿Mover el hábito «${h.name}» a la Papelera?\n\nSe conserva su historial (${plural(habitDays(h), 'día marcado', 'días marcados')}). Puedes restaurarlo durante ${TRASH_DAYS} días.`)) return;
      moveToTrashCard('habit', h, [h.id], []);
      saveState();
      renderAll();
      showMovedToTrash();
    }

    function shiftHabitsMonth(delta) {
      habitsMonthDate.setMonth(habitsMonthDate.getMonth() + delta);
      renderMainBody();
    }

    function toggleHabitDay(hid, iso) {
      const h = state.habits.find(x => x.id === hid);
      if (!h) return;
      if (!h.logs) h.logs = {};
      h.logs[iso] = !h.logs[iso];
      saveState();
      renderAll();
    }

    function openHabitHistoryModal(hid) {
      habitHistoryId = hid;
      habitHistoryYear = (habitsMonthDate || new Date()).getFullYear();
      renderHabitHistoryModal();
      const m = document.getElementById('habitHistoryModal');
      m.classList.remove('hidden');
      m.classList.add('flex');
    }

    function shiftHabitHistoryYear(delta) {
      habitHistoryYear += delta;
      renderHabitHistoryModal();
    }

    function renderHabitHistoryModal() {
      const h = state.habits.find(x => x.id === habitHistoryId);
      if (!h) return;
      const logs = h.logs || {};
      document.getElementById('habitHistoryTitle').textContent = h.name;
      document.getElementById('habitHistoryYearLabel').textContent = String(habitHistoryYear);

      const yearPrefix = `${habitHistoryYear}-`;
      const totalYear = Object.keys(logs).filter(k => k.startsWith(yearPrefix) && logs[k]).length;
      document.getElementById('habitHistoryStats').textContent = `Total completado en ${habitHistoryYear}: ${totalYear} días`;

      const grid = document.getElementById('habitHistoryGrid');
      grid.innerHTML = MONTHS_ES.map((mName, mIdx) => {
        const ym = `${habitHistoryYear}-${String(mIdx + 1).padStart(2, '0')}`;
        const daysInM = new Date(habitHistoryYear, mIdx + 1, 0).getDate();
        const firstD = new Date(habitHistoryYear, mIdx, 1).getDay();
        const offset = firstD === 0 ? 6 : firstD - 1;
        const mDone = Object.keys(logs).filter(k => k.startsWith(ym) && logs[k]).length;
        let daysHtml = '<div></div>'.repeat(offset);
        for (let d = 1; d <= daysInM; d++) {
          const iso = `${ym}-${String(d).padStart(2, '0')}`;
          const done = !!logs[iso];
          daysHtml += `
            <button type="button" onclick="toggleHabitDay('${h.id}', '${iso}'); renderHabitHistoryModal();"
              class="aspect-square rounded-md text-[10px] font-medium flex items-center justify-center transition ${done ? 'bg-neutral-100 text-neutral-950 font-bold' : 'bg-[#222222] text-neutral-500 hover:text-white'}">
              ${d}
            </button>
          `;
        }
        return `
          <div class="bg-[#1b1b1b] rounded-2xl p-3 space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-neutral-200">${mName}</span>
              <span class="text-[11px] text-neutral-500">${mDone}/${daysInM}</span>
            </div>
            <div class="grid grid-cols-7 gap-1">${daysHtml}</div>
          </div>
        `;
      }).join('');
    }

    function restoreDeletedEntry(id) {
      const e = state.entries.find(x => x.id === id);
      if (e && !e.purged) {
        e.deleted = false;
        e.trashedAt = null; // si vuelve a la Papelera, los 30 días empiezan de cero
        saveState();
        renderAll();
      }
    }

    // Papelera: trashedAt es la hora del servidor de Google (nunca la del dispositivo) desde la que cuentan los días
    const TRASH_DAYS = 30;
    const TRASH_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;
    const TRASH_CHECK_MS = 60 * 60 * 1000;

    function getTrashEntries() {
      return state.entries.filter(e => e.deleted && !e.purged);
    }

    function trashCountdownText(e) {
      const now = window.CloudSync?.serverNow?.();
      if (!e.trashedAt || !now) return `Se borra a los ${TRASH_DAYS} días`;
      const days = Math.ceil((e.trashedAt + TRASH_MS - now) / (24 * 60 * 60 * 1000));
      if (days <= 0) return 'Se borrará pronto';
      return `Se borra en ${Math.min(days, TRASH_DAYS)} ${days === 1 ? 'día' : 'días'}`;
    }

    // Lo que llega de un respaldo no trae su cuenta de días: conserva la de este dispositivo o empieza de cero
    function resetImportedTrashDates(entries) {
      (Array.isArray(entries) ? entries : []).forEach(x => {
        if (!x || !x.trashedAt) return;
        const loc = state.entries.find(y => y.id === x.id);
        x.trashedAt = (x.deleted && loc && loc.deleted && !loc.purged && loc.trashedAt) || null;
      });
    }

    function purgeEntryAt(idx) {
      const e = state.entries[idx];
      const rev = Math.max(Date.now(), getPurgeRev(e) + 1);
      state.entries[idx] = makePurgedEntry({ id: e.id, purgeRev: rev, updatedAt: rev });
    }

    function plural(n, one, many) {
      return `${n} ${n === 1 ? one : many}`;
    }

    function habitDays(h) {
      return Object.values((h && h.logs) || {}).filter(Boolean).length;
    }

    function getCardObject(card) {
      return (card.kind === 'habit' ? state.habits : state.collections).find(x => x.id === card.refId);
    }

    function cardName(card) {
      return (getCardObject(card) || card).name || 'Sin nombre';
    }

    // Subcolecciones y elementos sin fecha que se van con la ficha
    function cardContentCount(card) {
      return card.kind === 'habit' ? 0 : parseCardIds(card.refIdsJson).length - 1 + getCardEntries(card).length;
    }

    function cardContentText(card) {
      if (card.kind === 'habit') return plural(habitDays(getCardObject(card)), 'día marcado', 'días marcados');
      return 'contiene ' + plural(cardContentCount(card), 'elemento', 'elementos');
    }

    function moveToTrashCard(kind, obj, refIds, entryIds) {
      const id = kind + '_' + obj.id;
      const prev = state.trashCards.find(c => c.id === id);
      const card = {
        id, kind, refId: obj.id, name: obj.name || '', status: 'trashed',
        refIdsJson: JSON.stringify(refIds), entryIdsJson: JSON.stringify(entryIds),
        trashedAt: null, purgeRev: getPurgeRev(prev),
        rev: Math.max(Date.now(), Number(prev?.rev || 0) + 1), updatedAt: Number(prev?.updatedAt || 0)
      };
      state.trashCards = state.trashCards.filter(c => c.id !== id).concat(card);
    }

    // Mayor que 0 si a es más reciente que b
    function compareCards(a, b) {
      return (getPurgeRev(a) - getPurgeRev(b)) || (Number(a.rev || 0) - Number(b.rev || 0));
    }

    // Quita de este dispositivo las colecciones y hábitos que se borraron para siempre
    function applyPurgedCards() {
      const cols = getHiddenRefIds('collection', ['purged']);
      const habs = getHiddenRefIds('habit', ['purged']);
      const before = state.collections.length + state.habits.length;
      if (cols.size) state.collections = state.collections.filter(c => !cols.has(c.id));
      if (habs.size) state.habits = state.habits.filter(h => !habs.has(h.id));
      return state.collections.length + state.habits.length !== before;
    }

    function makePurgedCard(card, now) {
      return { ...card, name: '', status: 'purged', entryIdsJson: '[]', trashedAt: null, purgeRev: Math.max(now, getPurgeRev(card) + 1), rev: Math.max(now, Number(card.rev || 0) + 1) };
    }

    function purgeCardNow(cardId) {
      const idx = state.trashCards.findIndex(c => c.id === cardId && c.status === 'trashed');
      if (idx === -1) return;
      const entryIds = getCardEntries(state.trashCards[idx]).map(e => e.id);
      state.trashCards[idx] = makePurgedCard(state.trashCards[idx], Date.now());
      entryIds.forEach(id => purgeEntryAt(state.entries.findIndex(e => e.id === id)));
      applyPurgedCards();
    }

    function restoreTrashCard(cardId) {
      const card = state.trashCards.find(c => c.id === cardId && c.status === 'trashed');
      if (!card) return;
      const obj = getCardObject(card);
      const norm = x => String(x?.name || '').trim().toLowerCase();
      const others = card.kind === 'habit' ? getActiveHabits() : getActiveCollections();
      const repeated = obj && others.some(x => x.id !== obj.id && norm(x) === norm(obj));
      card.status = 'restored';
      card.trashedAt = null;
      card.rev = Math.max(Date.now(), Number(card.rev || 0) + 1);
      saveState();
      renderAll();
      if (repeated) showToast(`Restaurado. Ya había ${card.kind === 'habit' ? 'otro hábito' : 'otra colección'} con el nombre «${obj.name}»: quedan por separado y puedes cambiar un nombre.`, 8000);
      else showToast('Restaurado');
    }

    function purgeTrashCard(cardId) {
      const card = state.trashCards.find(c => c.id === cardId && c.status === 'trashed');
      if (!card) return;
      const n = cardContentCount(card);
      const extra = card.kind === 'habit'
        ? `Se perderá todo su historial (${cardContentText(card)}).`
        : `${n ? `También se ${n === 1 ? 'borrará' : 'borrarán'} ${plural(n, 'elemento que contiene', 'elementos que contiene')}. ` : ''}Lo que tiene fecha se queda en su día.`;
      if (!confirm(`¿Borrar ${card.kind === 'habit' ? 'el hábito' : 'la colección'} «${cardName(card)}» PARA SIEMPRE?\n\n${extra}\n\nEl borrado es permanente en todos tus dispositivos y en la nube. No se podrá recuperar.`)) return;
      purgeCardNow(cardId);
      saveState();
      renderAll();
    }

    function emptyTrash() {
      const ids = getTrashEntries().map(e => e.id);
      const cards = getTrashedCards();
      const count = ids.length + cards.length;
      if (!count) return;
      if (!window.CloudSync?.canEmptyTrash()) {
        showToast('Para vaciar la Papelera necesitas internet y haber sincronizado con tu cuenta', 5000);
        return;
      }
      const what = count === 1 ? 'el único elemento' : `los ${count} elementos`;
      const inside = cards.reduce((sum, c) => sum + cardContentCount(c), 0);
      const one = count + inside === 1;
      const ends = one ? 'Se eliminará' : 'Se eliminarán';
      const cardLines = cards.map(c => `\n• ${c.kind === 'habit' ? 'Hábito' : 'Colección'} «${cardName(c)}»: ${cardContentText(c)}`).join('');
      const detail = cards.length ? `\n\nIncluye:${cardLines}${inside ? `\n\nEn total se borrarán ${count + inside} elementos.` : ''}` : '';
      if (!confirm(`¿Borrar PARA SIEMPRE ${what} de la Papelera?${detail}\n\n${ends} de este dispositivo, de la nube y de tus demás dispositivos. No se ${one ? 'podrá' : 'podrán'} recuperar.`)) return;
      ids.forEach(id => {
        const idx = state.entries.findIndex(x => x.id === id && x.deleted && !x.purged);
        if (idx !== -1) purgeEntryAt(idx);
      });
      cards.forEach(c => purgeCardNow(c.id));
      saveState();
      renderAll();
      showToast('Papelera vaciada');
    }

    // Borrado definitivo: la entrada se vacía y queda como marca ("purged") para que los demás
    // dispositivos también la quiten. Nunca se deduce un borrado porque falte una entrada.
    // purgeRev es el momento del último borrado o recuperación: el más reciente gana.
    function getPurgeRev(e) {
      return Number((e && e.purgeRev) || 0);
    }

    function makePurgedEntry(e) {
      const purgeRev = getPurgeRev(e);
      return { id: e.id, type: 'task', status: 'open', text: '', deleted: true, purged: true, purgeRev, updatedAt: Number(e.updatedAt || purgeRev) };
    }

    function purgeDeletedEntry(id) {
      const idx = state.entries.findIndex(x => x.id === id);
      const e = state.entries[idx];
      if (!e || !e.deleted || e.purged) return;
      const name = String(e.text || '').trim().slice(0, 80);
      if (!confirm(`¿Borrar ${name ? '"' + name + '"' : 'este elemento'} PARA SIEMPRE?

El borrado es permanente: se eliminará de este dispositivo, de la nube y de tus demás dispositivos. No se podrá recuperar.`)) return;
      purgeEntryAt(idx);
      saveState();
      renderAll();
    }

    function openCollectionModal(colId = null) {
      editingCollectionId = colId;
      const modal = document.getElementById('collectionModal');
      const col = state.collections.find(c => c.id === colId);
      document.getElementById('colModalTitle').textContent = col ? 'Editar colección' : 'Nueva colección';
      document.getElementById('colNameInput').value = col ? col.name : '';
      const delBtn = document.getElementById('colDeleteBtn');
      if (col) delBtn.classList.remove('hidden'); else delBtn.classList.add('hidden');
      const sel = document.getElementById('colParentSelect');
      sel.innerHTML = '<option value="">Ninguna (raíz)</option>' +
        getSelectableCollections(col ? col.parentId : '').filter(c => c.id !== colId).map(c => `<option value="${c.id}" ${col && col.parentId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeCollectionModal() {
      const modal = document.getElementById('collectionModal');
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }

    function saveCollectionModal() {
      const name = document.getElementById('colNameInput').value.trim();
      const parentId = document.getElementById('colParentSelect').value || null;
      if (!name) return;
      if (editingCollectionId) {
        const col = state.collections.find(c => c.id === editingCollectionId);
        if (col) { col.name = name; col.parentId = parentId; }
      } else {
        state.collections.push({ id: uid('col'), name, parentId, collapsed: true });
      }
      saveState();
      closeCollectionModal();
      renderAll();
    }

    function deleteActiveModalCollection() {
      const col = getActiveCollections().find(c => c.id === editingCollectionId);
      if (!col) return;
      // La colección y todas sus subcolecciones visibles
      const ids = new Set([col.id]);
      let grew = true;
      while (grew) {
        grew = false;
        getActiveCollections().forEach(c => {
          if (ids.has(c.parentId) && !ids.has(c.id)) { ids.add(c.id); grew = true; }
        });
      }
      const inside = getActiveEntries().filter(e => !e.parentId && getEntryCollectionIds(e).some(id => ids.has(id)));
      const dated = inside.filter(e => e.date || e.periodScope);
      const undated = inside.filter(e => !e.date && !e.periodScope && getEntryCollectionIds(e).every(id => ids.has(id)));
      const shared = inside.length - dated.length - undated.length;
      const subs = ids.size - 1;
      const parts = [];
      if (subs) parts.push(plural(subs, 'subcolección', 'subcolecciones'));
      if (undated.length) parts.push(plural(undated.length, 'elemento sin fecha', 'elementos sin fecha'));
      const total = subs + inside.length;
      const msg = `¿Mover la colección «${col.name}» a la Papelera?\n\n`
        + (total ? `Tiene ${plural(total, 'elemento', 'elementos')} en total.\n` : 'Está vacía.\n')
        + (parts.length ? `Se ${subs + undated.length === 1 ? 'va' : 'van'} con ella: ${parts.join(' y ')}.\n` : '')
        + (dated.length ? `${dated.length === 1 ? 'Se queda' : 'Se quedan'} en su día: ${plural(dated.length, 'elemento con fecha', 'elementos con fecha')}.\n` : '')
        + (shared ? `${shared === 1 ? 'Se queda' : 'Se quedan'} en su otra colección: ${plural(shared, 'elemento', 'elementos')}.\n` : '')
        + `\nPuedes restaurarla durante ${TRASH_DAYS} días.`;
      if (!confirm(msg)) return;
      moveToTrashCard('collection', col, [...ids], undated.map(e => e.id));
      if (ids.has(composerCollectionId)) composerCollectionId = '';
      if (ids.has(filterCollectionId)) filterCollectionId = 'all';
      saveState();
      closeCollectionModal();
      navigate('scale');
      showMovedToTrash();
    }

    function openCalendarJump() {
      calModalMonthDate = parseIsoDate(currentDate);
      renderCalModal();
      const m = document.getElementById('calendarModal');
      m.classList.remove('hidden');
      m.classList.add('flex');
    }

    function closeCalendarJump() {
      const m = document.getElementById('calendarModal');
      m.classList.add('hidden');
      m.classList.remove('flex');
    }

    function shiftCalModalMonth(delta) {
      calModalMonthDate.setMonth(calModalMonthDate.getMonth() + delta);
      renderCalModal();
    }

    function jumpToToday() {
      currentDate = toIsoDate(new Date());
      persistNavState();
      closeCalendarJump();
      renderAll();
    }

    function renderCalModal() {
      const y = calModalMonthDate.getFullYear();
      const m = calModalMonthDate.getMonth();
      document.getElementById('calModalTitle').textContent = `${MONTHS_ES[m]} ${y}`;
      const firstDay = new Date(y, m, 1).getDay();
      const offset = firstDay === 0 ? 6 : firstDay - 1;
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      let html = '<div></div>'.repeat(offset);
      for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${y}-${String(m + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const active = iso === currentDate;
        html += `<button onclick="currentDate='${iso}'; persistNavState(); closeCalendarJump(); renderAll();" class="py-1.5 rounded-lg ${active ? 'bg-neutral-100 text-neutral-950 font-bold' : 'text-neutral-300 hover:bg-neutral-800'}">${d}</button>`;
      }
      document.getElementById('calModalGrid').innerHTML = html;
    }

    function triggerImageUpload(mode, entryId = null, defaultDate = null, defaultColId = null, targetBlockId = null) {
      pendingUploadTarget = { mode, entryId, defaultDate, defaultColId, targetBlockId };
      document.getElementById('hiddenImageInput').click();
    }

    function handleHiddenImageFile(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        compressImageDataUrl(reader.result, (finalDataUrl) => {
          if (pendingUploadTarget.mode === 'page' && pendingUploadTarget.entryId) {
            insertImageBlockInPage(pendingUploadTarget.entryId, finalDataUrl, pendingUploadTarget.targetBlockId || null);
            showToast('Imagen añadida a la hoja');
          } else {
            insertImageEntryDirectly(finalDataUrl, pendingUploadTarget.defaultDate || null, pendingUploadTarget.defaultColId || null);
          }
        });
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    }

    function handleComposerPaste(event, defaultDate = null, defaultColId = null) {
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          event.preventDefault();
          const file = item.getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onload = () => {
              compressImageDataUrl(reader.result, (finalDataUrl) => {
                insertImageEntryDirectly(finalDataUrl, defaultDate || null, defaultColId || null);
              });
            };
            reader.readAsDataURL(file);
          }
          return;
        }
      }
    }

    function openImageLightbox(src) {
      document.getElementById('imageLightboxImg').src = src;
      const lb = document.getElementById('imageLightbox');
      lb.classList.remove('hidden');
      lb.classList.add('flex');
    }

    function closeImageLightbox() {
      const lb = document.getElementById('imageLightbox');
      lb.classList.add('hidden');
      lb.classList.remove('flex');
    }

    function closeHabitHistoryModal() {
      const m = document.getElementById('habitHistoryModal');
      m.classList.add('hidden');
      m.classList.remove('flex');
    }

    // Respaldo manual JSON + Google Drive
    function exportLocalJsonBackup() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ox-journal-backup-${toIsoDate(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Respaldo .json exportado');
    }

    function mergeStatesById(localSt, remoteSt) {
      const mergeArr = (a = [], b = []) => {
        const map = new Map();
        a.forEach(item => { if (item && item.id) map.set(item.id, item); });
        b.forEach(item => {
          if (!item || !item.id) return;
          const prev = map.get(item.id);
          if (prev && getPurgeRev(item) !== getPurgeRev(prev)) {
            if (getPurgeRev(item) > getPurgeRev(prev)) map.set(item.id, item);
            return;
          }
          if (!prev || Number(item.updatedAt || item.createdAt || 0) > Number(prev.updatedAt || prev.createdAt || 0)) {
            map.set(item.id, item);
          }
        });
        return Array.from(map.values());
      };
      const mergeCards = (a = [], b = []) => {
        const map = new Map(a.map(c => [c.id, c]));
        b.forEach(c => {
          if (c && c.id && (!map.has(c.id) || compareCards(c, map.get(c.id)) > 0)) map.set(c.id, c);
        });
        return Array.from(map.values());
      };
      const mergedReflections = { ...(localSt.reflections || {}) };
      Object.entries(remoteSt.reflections || {}).forEach(([k, v]) => {
        if (!mergedReflections[k] || Number(v.updatedAt || 0) > Number(mergedReflections[k].updatedAt || 0)) {
          mergedReflections[k] = v;
        }
      });
      return {
        collections: mergeArr(localSt.collections, remoteSt.collections),
        entries: mergeArr(localSt.entries, remoteSt.entries),
        habits: mergeArr(localSt.habits, remoteSt.habits),
        reflections: mergedReflections,
        trashCards: mergeCards(localSt.trashCards, remoteSt.trashCards)
      };
    }

    function importLocalJsonBackup(event) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          // Un respaldo nunca borra entradas; solo puede recuperarlas si el usuario lo acepta
          // De sus fichas solo valen las de cosas que este dispositivo no conoce (siguen en la Papelera, con días nuevos)
          parsed.trashCards = (Array.isArray(parsed.trashCards) ? parsed.trashCards : []).filter(c => c && c.status === 'trashed'
            && !state.trashCards.some(x => x.id === c.id)
            && !(c.kind === 'habit' ? state.habits : state.collections).some(x => x.id === c.refId));
          parsed.trashCards.forEach(c => { c.trashedAt = null; });
          const purgedCards = state.trashCards.filter(c => c.status === 'purged');
          const cardOf = (kind, x) => purgedCards.find(c => c.kind === kind && parseCardIds(c.refIdsJson).includes(x.id));
          const listOf = key => Array.isArray(parsed[key]) ? parsed[key].filter(x => x && x.id) : [];
          const lostCards = [...listOf('collections').map(x => cardOf('collection', x)), ...listOf('habits').map(x => cardOf('habit', x))].filter(Boolean);
          if (Array.isArray(parsed.entries)) {
            parsed.entries = parsed.entries.filter(x => x && !x.purged);
            resetImportedTrashDates(parsed.entries);
            const purgedById = new Map(state.entries.filter(x => x.purged).map(x => [x.id, x]));
            const recoverable = parsed.entries.filter(x => purgedById.has(x.id));
            const lost = recoverable.length + lostCards.length;
            const recover = lost > 0 && confirm(`Este respaldo contiene ${lost} elemento(s) que borraste para siempre.

Aceptar: recuperarlos.
Cancelar: importar lo demás sin recuperarlos.`);
            const now = Date.now();
            recoverable.forEach(x => {
              x.purged = false;
              x.deleted = x.deleted === true; // explícito, para reemplazar el de la marca en la nube
              x.purgeRev = recover ? Math.max(now, getPurgeRev(purgedById.get(x.id)) + 1) : 0;
              if (recover) x.updatedAt = now;
            });
            if (recover) {
              new Set(lostCards).forEach(c => {
                c.status = 'restored';
                c.purgeRev = Math.max(now, getPurgeRev(c) + 1);
                c.rev = Math.max(now, Number(c.rev || 0) + 1);
              });
            }
          }
          state = mergeStatesById(state, parsed);
          applyPurgedCards();
          saveState();
          renderAll();
          showToast('Respaldo importado y fusionado');
        } catch (e) { showToast('Archivo .json inválido'); }
      };
      reader.readAsText(file);
      event.target.value = '';
    }

    let driveCfg = (() => {
      try { return JSON.parse(localStorage.getItem(DRIVE_CFG_KEY) || '{}'); } catch (e) { return {}; }
    })();
    let driveAccessToken = null;
    let driveTokenClient = null;

    function updateDriveUiStatus() {
      const badge = document.getElementById('driveBackupMiniBadge');
      const statusTxt = document.getElementById('driveModalStatusText');
      const folderTxt = document.getElementById('driveModalFolderText');
      const syncTxt = document.getElementById('driveModalLastSyncText');
      if (badge) badge.textContent = driveAccessToken ? 'Conectado' : (driveCfg.clientId ? 'Listo' : 'Configurar');
      if (statusTxt) statusTxt.textContent = driveAccessToken ? 'Conectado' : (driveCfg.clientId ? 'Listo para reconectar' : 'Sin conectar');
      if (folderTxt) folderTxt.textContent = driveCfg.folderName || 'Automática';
      if (syncTxt) syncTxt.textContent = driveCfg.lastSync || '—';
    }

    function openCloudSyncModal() {
      const m = document.getElementById('cloudSyncModal');
      m.classList.remove('hidden'); m.classList.add('flex');
      window.CloudSync?.refreshModal();
    }

    function closeCloudSyncModal() {
      const m = document.getElementById('cloudSyncModal');
      m.classList.add('hidden'); m.classList.remove('flex');
    }

    function openDriveModal() {
      const inp = document.getElementById('driveClientIdInput');
      if (inp) inp.value = driveCfg.clientId || '';
      updateDriveUiStatus();
      const m = document.getElementById('driveModal');
      m.classList.remove('hidden'); m.classList.add('flex');
    }

    function closeDriveModal() {
      const m = document.getElementById('driveModal');
      m.classList.add('hidden'); m.classList.remove('flex');
    }

    function connectGoogleDrive() {
      const inp = document.getElementById('driveClientIdInput');
      const cid = (inp ? inp.value.trim() : '') || driveCfg.clientId;
      if (!cid) { showToast('Ingresa tu Client ID en Configuración avanzada'); return; }
      driveCfg.clientId = cid;
      localStorage.setItem(DRIVE_CFG_KEY, JSON.stringify(driveCfg));
      if (!window.google || !google.accounts || !google.accounts.oauth2) {
        showToast('Cargando Google API, intenta en un segundo...'); return;
      }
      driveTokenClient = google.accounts.oauth2.initTokenClient({
        client_id: cid,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (resp) => {
          if (resp.access_token) {
            driveAccessToken = resp.access_token;
            updateDriveUiStatus();
            syncNowWithDrive(true);
          }
        }
      });
      driveTokenClient.requestAccessToken();
    }

    function disconnectGoogleDrive() {
      driveAccessToken = null;
      driveCfg = {};
      localStorage.removeItem(DRIVE_CFG_KEY);
      updateDriveUiStatus();
      showToast('Google Drive desconectado');
    }

    async function loadDriveFoldersList() {
      if (!driveAccessToken) { showToast('Primero inicia sesión con Google Drive'); return; }
      const browser = document.getElementById('driveFolderBrowser');
      const list = document.getElementById('driveFoldersListContainer');
      browser.classList.remove('hidden');
      list.innerHTML = '<div class="text-neutral-500 py-2">Cargando carpetas...</div>';
      try {
        const res = await fetch("https://www.googleapis.com/drive/v3/files?q=mimeType='application/vnd.google-apps.folder'+and+trashed=false&fields=files(id,name)", {
          headers: { Authorization: `Bearer ${driveAccessToken}` }
        });
        const data = await res.json();
        list.innerHTML = (data.files || []).map(f => `
          <button type="button" onclick="selectDriveFolder('${f.id}','${escapeHtml(f.name)}')" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-neutral-800 text-neutral-200 truncate">${escapeHtml(f.name)}</button>
        `).join('') || '<div class="text-neutral-500 py-1">Sin carpetas creadas por la app.</div>';
      } catch (e) { list.innerHTML = '<div class="text-red-400">Error al listar carpetas</div>'; }
    }

    function selectDriveFolder(id, name) {
      driveCfg.folderId = id; driveCfg.folderName = name;
      localStorage.setItem(DRIVE_CFG_KEY, JSON.stringify(driveCfg));
      document.getElementById('driveFolderBrowser').classList.add('hidden');
      updateDriveUiStatus();
      showToast(`Carpeta seleccionada: ${name}`);
    }

    async function createDriveFolderNative() {
      if (!driveAccessToken) return;
      const name = (document.getElementById('newDriveFolderNameInput')?.value || '').trim() || 'OX-JOURNAL';
      const res = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: { Authorization: `Bearer ${driveAccessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' })
      });
      const f = await res.json();
      if (f.id) selectDriveFolder(f.id, f.name);
    }

    async function syncNowWithDrive(notify = false) {
      if (!driveAccessToken) { if (notify) showToast('Inicia sesión en Google Drive primero'); return; }
      try {
        const q = `name='ox_journal_backup.json' and trashed=false` + (driveCfg.folderId ? ` and '${driveCfg.folderId}' in parents` : '');
        const searchRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`, {
          headers: { Authorization: `Bearer ${driveAccessToken}` }
        });
        const searchData = await searchRes.json();
        const existingId = searchData.files && searchData.files[0]?.id;
        if (existingId) {
          const dlRes = await fetch(`https://www.googleapis.com/drive/v3/files/${existingId}?alt=media`, {
            headers: { Authorization: `Bearer ${driveAccessToken}` }
          });
          if (dlRes.ok) {
            const remoteData = await dlRes.json();
            resetImportedTrashDates(remoteData.entries);
            state = mergeStatesById(state, remoteData);
            applyPurgedCards();
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          }
        }
        const metadata = { name: 'ox_journal_backup.json', mimeType: 'application/json' };
        if (!existingId && driveCfg.folderId) metadata.parents = [driveCfg.folderId];
        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
        form.append('file', new Blob([JSON.stringify(state)], { type: 'application/json' }));
        const url = existingId
          ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart`
          : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
        await fetch(url, { method: existingId ? 'PATCH' : 'POST', headers: { Authorization: `Bearer ${driveAccessToken}` }, body: form });
        const now = new Date();
        driveCfg.lastSync = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
        localStorage.setItem(DRIVE_CFG_KEY, JSON.stringify(driveCfg));
        updateDriveUiStatus();
        renderAll();
        if (notify) showToast('Respaldo guardado en Google Drive');
      } catch (e) { if (notify) showToast('Error al respaldar en Google Drive'); }
    }

    function renderAll() {
      renderSidebar();
      renderHeader();
      renderMainBody();
      updateDriveUiStatus();
    }

    window.addEventListener('DOMContentLoaded', () => {
      setupDynamicPwaManifest();
      renderAll();
    });

    // Ocultar la barra inferior al enfocar cualquier campo editable y centrar el campo activo
    let keyboardBlurTimer = null;
    document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (!t) return;
      const isEditable = t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA';
      if (isEditable) {
        clearTimeout(keyboardBlurTimer);
        document.body.classList.add('keyboard-open');
        if (currentView !== 'page') {
          setTimeout(() => {
            const targetBox = t.closest('#quickComposerBox') || t.closest('.reflection-card') || t;
            scrollElementIntoMainCenter(targetBox);
          }, 120);
        }
      }
    });

    document.addEventListener('focusout', () => {
      clearTimeout(keyboardBlurTimer);
      keyboardBlurTimer = setTimeout(() => {
        if (!isUserActivelyEditing()) {
          document.body.classList.remove('keyboard-open');
        }
      }, 150);
    });

    // Pegar imágenes o enlaces de imagen en la Hoja
    document.addEventListener('paste', (event) => {
      if (event.defaultPrevented || currentView !== 'page' || !activePageId || isUserActivelyEditing()) return;
      const cd = event.clipboardData || window.clipboardData;
      if (!cd) return;
      if (cd.items) {
        for (const item of cd.items) {
          if (item.type && item.type.startsWith('image/')) {
            event.preventDefault();
            const file = item.getAsFile();
            if (file) {
              const reader = new FileReader();
              reader.onload = () => {
                compressImageDataUrl(reader.result, (finalDataUrl) => {
                  insertImageBlockInPage(activePageId, finalDataUrl, null);
                  showToast('Imagen añadida a la hoja');
                });
              };
              reader.readAsDataURL(file);
            }
            return;
          }
        }
      }
      const trimmed = (cd.getData('text/plain') || '').trim();
      if (isExcalidrawUrl(trimmed)) {
        event.preventDefault();
        insertExcalidrawBlockInPage(activePageId, trimmed, 'Pizarra Excalidraw', null);
        saveState();
        renderMainBody();
        showToast('Vista previa de Excalidraw insertada');
        return;
      }
      if (isLikelyImageUrl(trimmed)) {
        event.preventDefault();
        insertImageBlockInPage(activePageId, trimmed, null);
        showToast('Imagen insertada desde enlace');
      }
    });
