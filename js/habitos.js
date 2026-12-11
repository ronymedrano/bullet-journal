(window.OX_JS = window.OX_JS || {}).habitos = '7'; // versión: ver index.html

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
