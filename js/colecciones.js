(window.OX_JS = window.OX_JS || {}).colecciones = '5'; // versión: ver index.html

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
