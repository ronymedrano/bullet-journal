(window.OX_JS = window.OX_JS || {}).vistas = '7'; // versión: ver index.html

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
