(window.OX_JS = window.OX_JS || {}).estado = '7'; // versión: ver index.html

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
