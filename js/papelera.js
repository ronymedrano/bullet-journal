(window.OX_JS = window.OX_JS || {}).papelera = '5'; // versión: ver index.html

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
