(window.OX_JS = window.OX_JS || {}).tareas = '7'; // versión: ver index.html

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

    // A19: @colección al editar el texto de una tarea, nota o evento ya creado (mismas reglas que en el compositor)
    let entryMentionTargetId = null;
    let entryMentionIdx = 0;

    function getEntryTextAroundCaret(el) {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
      const r = document.createRange();
      r.selectNodeContents(el);
      r.setEnd(sel.anchorNode, sel.anchorOffset);
      const before = r.toString();
      return { before, after: el.textContent.slice(before.length) };
    }

    function getEntryMentionMenu() {
      let menu = document.getElementById('entryMentionMenu');
      if (!menu) {
        menu = document.createElement('div');
        menu.id = 'entryMentionMenu';
        menu.className = 'hidden fixed w-64 bg-[#1f1f1f] rounded-2xl p-1.5 shadow-2xl z-50 space-y-0.5';
        document.body.appendChild(menu);
        // Si la pantalla se desplaza, el menú sigue debajo del texto que se está editando
        document.addEventListener('scroll', () => {
          const el = entryMentionTargetId && document.getElementById('entryText_' + entryMentionTargetId);
          if (el && !menu.classList.contains('hidden')) placeEntryMentionMenu(menu, el);
        }, true);
      }
      return menu;
    }

    function placeEntryMentionMenu(menu, el) {
      const rect = el.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8));
      const below = rect.bottom + 4;
      const top = below + menu.offsetHeight > window.innerHeight - 8 ? Math.max(8, rect.top - menu.offsetHeight - 4) : below;
      menu.style.left = left + 'px';
      menu.style.top = top + 'px';
    }

    function closeEntryMentionMenu() {
      document.getElementById('entryMentionMenu')?.classList.add('hidden');
      entryMentionTargetId = null;
    }

    function handleEntryMentionInput(id, el) {
      const around = getEntryTextAroundCaret(el);
      const atMatch = around && around.before.match(/(?:^|\s)@([^\s@]*)$/);
      const cols = atMatch ? getActiveCollections().filter(c => c.name.toLowerCase().includes(atMatch[1].toLowerCase())).slice(0, 6) : [];
      if (!cols.length) { closeEntryMentionMenu(); return; }
      const menu = getEntryMentionMenu();
      menu.innerHTML = cols.map(c => `<button type="button" data-mention-col onmousedown="event.preventDefault()" onclick="pickEntryCollectionMention('${c.id}', '${escapeHtml(c.name)}')" class="w-full text-left px-3 py-2 rounded-xl text-xs text-neutral-200 hover:bg-neutral-800 transition">@${escapeHtml(c.name)}</button>`).join('');
      entryMentionTargetId = id;
      highlightEntryMentionOption(0);
      menu.classList.remove('hidden');
      placeEntryMentionMenu(menu, el);
    }

    function getEntryMentionOptions() {
      const menu = document.getElementById('entryMentionMenu');
      return menu && !menu.classList.contains('hidden') ? [...menu.querySelectorAll('[data-mention-col]')] : [];
    }

    function highlightEntryMentionOption(idx) {
      entryMentionIdx = idx;
      document.querySelectorAll('#entryMentionMenu [data-mention-col]').forEach((b, i) => b.classList.toggle('bg-neutral-800', i === idx));
    }

    // Teclas del texto de una fila: con el menú @ abierto, Tab/Enter eligen, flechas cambian y Esc solo cierra el menú
    function handleEntryTextKeydown(ev, id, el) {
      const options = ev.isComposing ? [] : getEntryMentionOptions();
      if (options.length && entryMentionTargetId === id && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        if (ev.key === 'Tab' || ev.key === 'Enter') {
          ev.preventDefault();
          (options[entryMentionIdx] || options[0]).click();
          return;
        }
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          const step = ev.key === 'ArrowDown' ? 1 : -1;
          highlightEntryMentionOption((entryMentionIdx + step + options.length) % options.length);
          return;
        }
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          closeEntryMentionMenu();
          return;
        }
      }
      if (ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
    }

    function pickEntryCollectionMention(colId, colName) {
      const id = entryMentionTargetId;
      const e = state.entries.find(x => x.id === id);
      const el = document.getElementById('entryText_' + id);
      closeEntryMentionMenu();
      if (!e || !el) return;
      const around = getEntryTextAroundCaret(el) || { before: el.textContent, after: '' };
      const newBefore = around.before.replace(/(^|\s)@[^\s@]*$/, '$1');
      const text = (newBefore + around.after).replace(/\s{2,}/g, ' ').trim();
      const caret = Math.min(newBefore.replace(/\s{2,}/g, ' ').trim().length, text.length);
      e.text = text;
      e.collectionId = colId;
      e.collectionIds = [colId];
      saveState();
      showToast(`Vinculado a @${colName}`);
      renderMainBody();
      // Sigue editando en el mismo sitio: el siguiente Enter guarda como siempre
      const el2 = document.getElementById('entryText_' + id);
      if (!el2) return;
      el2.focus();
      const node = el2.firstChild;
      const sel = window.getSelection();
      const r = document.createRange();
      if (node) r.setStart(node, Math.min(caret, node.textContent.length)); else r.setStart(el2, 0);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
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
                      oninput="updateEntryInlineText('${e.id}', this.innerText); handleEntryMentionInput('${e.id}', this)"
                      onkeydown="handleEntryTextKeydown(event, '${e.id}', this)"
                      onblur="setTimeout(() => { if (entryMentionTargetId === '${e.id}' && document.activeElement !== this) closeEntryMentionMenu(); }, 150)"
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
