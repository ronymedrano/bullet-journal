(window.OX_JS = window.OX_JS || {}).respaldo = '2'; // versión: ver index.html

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
