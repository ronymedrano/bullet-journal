(window.OX_JS = window.OX_JS || {}).compositor = '7'; // versión: ver index.html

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
      // @colección solo al empezar una palabra (no en un correo como nombre@gmail.com)
      const atMatch = val.match(/(?:^|\s)@([^\s@]*)$/);
      if (atMatch) {
        const q = atMatch[1].toLowerCase();
        const cols = getActiveCollections().filter(c => c.name.toLowerCase().includes(q)).slice(0, 6);
        if (cols.length) {
          menu.innerHTML = cols.map(c => `<button type="button" data-slash-cmd onclick="pickComposerCollectionMention('${c.id}', '${escapeHtml(c.name)}')" class="w-full text-left px-3 py-2 rounded-xl text-xs text-neutral-200 hover:bg-neutral-800 transition">@${escapeHtml(c.name)}</button>`).join('');
          highlightSlashOption(0);
          menu.classList.remove('hidden');
          return;
        }
      }
      menu.classList.add('hidden');
    }

    // Opciones del menú abierto (comandos / o @colección): Tab/Enter eligen la resaltada y las flechas la cambian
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
      if (inp) inp.value = inp.value.replace(/(^|\s)@[^\s@]*$/, '$1').trim();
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
