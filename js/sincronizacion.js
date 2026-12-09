if (!window.oxCompleta('3')) throw new Error('OX-JOURNAL: archivos de versiones distintas'); // versión: ver index.html
    import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
    import {
      getAuth,
      GoogleAuthProvider,
      signInWithPopup,
      signOut,
      onAuthStateChanged
    } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
    import {
      getFirestore,
      collection,
      doc,
      setDoc,
      deleteDoc,
      onSnapshot,
      writeBatch,
      serverTimestamp,
      getDocFromServer,
      runTransaction
    } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

    const FB_CFG_STORAGE_KEY = 'bujo_firebase_cfg_v1';
    const APP_ID = typeof __app_id !== 'undefined' ? __app_id : 'bullet-journal-anytype';

    // Configuración de Firebase integrada para sincronización automática PC ↔ Móvil
    const DEFAULT_FIREBASE_CONFIG = {
      apiKey: "AIzaSyCCRQNgvfCVYO6iqpTP2aqPFEr76gmf7Kw",
      authDomain: "mi-bullet-journal-386ec.firebaseapp.com",
      projectId: "mi-bullet-journal-386ec",
      storageBucket: "mi-bullet-journal-386ec.firebasestorage.app",
      messagingSenderId: "908250284231",
      appId: "1:908250284231:web:b52494c7ffd7f602ebbee2"
    };

    let fbApp = null;
    let fbAuth = null;
    let fbDb = null;
    let currentUser = null;
    let unsubscribers = [];
    let pushTimer = null;
    let isPushing = false;
    let pendingPush = false;
    let lastSyncedMap = { collections: {}, entries: {}, habits: {}, reflections: {}, trashCards: {} };
    let lastSyncTimeStr = '—';
    let isApplyingRemote = false;

    // Leer antes de subir: no se envía nada hasta haber leído de la nube todas estas partes
    const SYNC_PARTS = ['collections', 'entries', 'habits', 'reflections', 'trashCards'];
    const cloudReadParts = new Set();
    let listenRetryTimer = null;

    function isCloudRead() {
      return SYNC_PARTS.every(p => cloudReadParts.has(p));
    }

    // Memoria de lo último sincronizado en este dispositivo: huella y fecha de cada elemento.
    // Sirve para distinguir un dato viejo de una edición que todavía no se subió.
    const SYNC_BASE_KEY = 'bujo_sync_base_v1';
    let syncBase = { uid: null, items: {} };

    function loadSyncBase(uid) {
      syncBase = { uid, items: {} };
      try {
        const saved = JSON.parse(localStorage.getItem(SYNC_BASE_KEY) || 'null');
        if (saved && saved.uid === uid && saved.items) syncBase = saved;
      } catch (e) {}
    }

    // Llamar solo después de haber guardado bien el estado en el dispositivo
    function saveSyncBase() {
      try { localStorage.setItem(SYNC_BASE_KEY, JSON.stringify(syncBase)); } catch (e) {}
    }

    function contentHash(colName, item) {
      const clean = colName === 'reflections'
        ? { mind: item.mind || '', priority: item.priority || '' }
        : serializeForFirestore(item);
      delete clean.id;
      delete clean.updatedAt;
      const str = stableStringify(clean);
      let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
      for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
    }

    function rememberSynced(colName, id, item) {
      syncBase.items[colName + '/' + id] = [contentHash(colName, item), Number(item.updatedAt || 0)];
    }

    // Compara una versión local con otra más nueva de la nube.
    // 'stale': lo local es viejo · 'local': solo cambió lo local · 'conflict': cambiaron ambas
    function compareWithCloud(colName, id, localItem, cloudItem) {
      const localHash = contentHash(colName, localItem);
      const cloudHash = contentHash(colName, cloudItem);
      if (localHash === cloudHash) return 'stale';
      const base = syncBase.items[colName + '/' + id];
      const edited = base
        ? localHash !== base[0] && Number(localItem.updatedAt || 0) >= base[1]
        : !localItem.updatedAt;
      if (!edited) return 'stale';
      return base && cloudHash === base[0] ? 'local' : 'conflict';
    }

    function mergeReflectionText(cloudText, localText) {
      const loc = (localText || '').trim();
      if (!loc || (cloudText || '').includes(loc)) return cloudText || '';
      return cloudText ? cloudText + '\n\n[Copia sin sincronizar]\n' + loc : loc;
    }

    function hasUnsyncedChanges() {
      if (!isCloudRead()) {
        return Boolean(state.entries.length || state.habits.length || Object.keys(state.reflections || {}).length);
      }
      if (isPushing) return true;
      const pending = ['collections', 'entries', 'habits', 'trashCards'].some(colName => (state[colName] || []).some(x =>
        x && x.id && !x.purged && lastSyncedMap[colName][x.id] !== stableStringify(serializeForFirestore(x))));
      return pending || Object.entries(state.reflections || {}).some(([id, v]) =>
        lastSyncedMap.reflections[id] !== stableStringify({ id, mind: v.mind || '', priority: v.priority || '', updatedAt: v.updatedAt || 0 }));
    }

    // Repinta tras la primera lectura aunque se esté escribiendo, para no seguir editando un texto viejo.
    // Conserva el borrador del compositor y el cursor.
    function renderAfterFirstRead() {
      const active = document.activeElement;
      const focusId = active && isUserActivelyEditing() ? active.id : '';
      const draft = document.getElementById('quickComposerInput')?.value || '';
      renderAll();
      const composer = document.getElementById('quickComposerInput');
      if (composer && draft) {
        composer.value = draft;
        autoResizeTextarea(composer);
      }
      const el = focusId ? document.getElementById(focusId) : null;
      if (el && el !== document.activeElement) {
        el.focus();
        if (el.isContentEditable) {
          const sel = window.getSelection();
          sel.selectAllChildren(el);
          sel.collapseToEnd();
        } else if (typeof el.value === 'string') {
          try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {}
        }
      }
    }

    function resolveFirebaseConfig() {
      try {
        if (typeof __firebase_config !== 'undefined' && __firebase_config) {
          const envCfg = typeof __firebase_config === 'string' ? JSON.parse(__firebase_config) : __firebase_config;
          if (envCfg && envCfg.apiKey && envCfg.projectId) return envCfg;
        }
      } catch (e) {}

      if (DEFAULT_FIREBASE_CONFIG.apiKey && DEFAULT_FIREBASE_CONFIG.projectId) {
        return DEFAULT_FIREBASE_CONFIG;
      }

      try {
        const saved = localStorage.getItem(FB_CFG_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.apiKey && parsed.projectId) return parsed;
        }
      } catch (e) {}
      return null;
    }

    function setCloudUi(status, detail = '') {
      const dot = document.getElementById('cloudStatusDot');
      const modalDot = document.getElementById('cloudModalDot');
      const accAvatar = document.getElementById('accountAvatar');
      const accName = document.getElementById('accountName');
      const accSub = document.getElementById('accountSub');
      const mAvatar = document.getElementById('accountModalAvatar');
      const mName = document.getElementById('accountModalName');
      const mEmail = document.getElementById('accountModalEmail');
      const mStatus = document.getElementById('cloudModalStatusText');
      const mSync = document.getElementById('cloudModalLastSyncText');
      const signedOutBox = document.getElementById('cloudSignedOutActions');
      const signedInBox = document.getElementById('cloudSignedInActions');
      const forceSyncBtn = document.getElementById('cloudForceSyncBtn');
      if (!dot) return;

      const isOffline = !navigator.onLine;
      const effectiveStatus = (isOffline && currentUser) ? 'offline'
        : (status === 'connected' && currentUser && !isCloudRead()) ? 'waiting' : status;

      const defaultAvatarSvg = `<svg class="w-4 h-4 text-neutral-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"></circle><path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6"></path></svg>`;
      if (currentUser) {
        const displayName = currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Mi cuenta');
        const initial = displayName.charAt(0).toUpperCase();
        const avatarHtml = currentUser.photoURL
          ? `<img src="${currentUser.photoURL}" alt="${escapeHtml(displayName)}" referrerpolicy="no-referrer" class="w-full h-full object-cover">`
          : `<span>${escapeHtml(initial)}</span>`;

        if (accAvatar) accAvatar.innerHTML = avatarHtml;
        if (mAvatar) mAvatar.innerHTML = avatarHtml;
        if (accName) accName.textContent = displayName;
        if (mName) mName.textContent = displayName;
        if (mEmail) mEmail.textContent = currentUser.email || '';
        if (signedOutBox) signedOutBox.classList.add('hidden');
        if (signedInBox) signedInBox.classList.remove('hidden');
        if (forceSyncBtn) forceSyncBtn.classList.remove('hidden');
      } else {
        if (accAvatar) accAvatar.innerHTML = defaultAvatarSvg;
        if (mAvatar) mAvatar.innerHTML = defaultAvatarSvg;
        if (accName) accName.textContent = 'Iniciar sesión';
        if (accSub) accSub.textContent = 'Sincronizar dispositivos';
        if (mName) mName.textContent = 'Invitado';
        if (mEmail) mEmail.textContent = 'Inicia sesión para sincronizar PC y móvil';
        if (signedOutBox) signedOutBox.classList.remove('hidden');
        if (signedInBox) signedInBox.classList.add('hidden');
        if (forceSyncBtn) forceSyncBtn.classList.add('hidden');
      }

      if (effectiveStatus === 'waiting') {
        dot.className = 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse ring-2 ring-[#121212]';
        if (modalDot) modalDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0';
        if (accSub && currentUser) accSub.textContent = 'Esperando a la nube…';
        if (mStatus) mStatus.textContent = 'Esperando a la nube…';
      } else if (effectiveStatus === 'syncing') {
        dot.className = 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse ring-2 ring-[#121212]';
        if (modalDot) modalDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0';
        if (accSub && currentUser) accSub.textContent = 'Guardando...';
        if (mStatus) mStatus.textContent = 'Guardando cambios...';
      } else if (effectiveStatus === 'offline') {
        dot.className = 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-neutral-500 ring-2 ring-[#121212]';
        if (modalDot) modalDot.className = 'w-2 h-2 rounded-full bg-neutral-500 shrink-0';
        if (accSub && currentUser) accSub.textContent = 'Sin conexión (guardado local)';
        if (mStatus) mStatus.textContent = 'Sin conexión';
      } else if (effectiveStatus === 'error') {
        dot.className = 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-[#121212]';
        if (modalDot) modalDot.className = 'w-2 h-2 rounded-full bg-red-500 shrink-0';
        if (accSub && currentUser) accSub.textContent = detail || 'Error al sincronizar';
        if (mStatus) mStatus.textContent = detail || 'Error al sincronizar';
      } else if (effectiveStatus === 'connected') {
        dot.className = 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#121212]';
        if (modalDot) modalDot.className = 'w-2 h-2 rounded-full bg-emerald-400 shrink-0';
        if (accSub && currentUser) accSub.textContent = currentUser.email || 'Sincronizado';
        if (mStatus) mStatus.textContent = 'Sincronizado';
      } else {
        dot.className = 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-neutral-600 ring-2 ring-[#121212]';
        if (modalDot) modalDot.className = 'w-2 h-2 rounded-full bg-neutral-600 shrink-0';
        if (mStatus) mStatus.textContent = detail || 'Sin iniciar sesión';
      }

      if (mSync) mSync.textContent = (currentUser && lastSyncTimeStr !== '—') ? `· ${lastSyncTimeStr}` : '';
    }

    window.addEventListener('online', () => {
      if (currentUser) {
        setCloudUi('connected');
        pushDiffToFirestore(false, false);
      }
    });
    window.addEventListener('offline', () => {
      if (currentUser) setCloudUi('offline');
    });
    window.addEventListener('visibilitychange', () => {
      if (document.hidden && currentUser && pushTimer) {
        clearTimeout(pushTimer);
        pushTimer = null;
        pushDiffToFirestore(false, false);
      }
    });

    function userColRef(colName) {
      return collection(fbDb, 'artifacts', APP_ID, 'users', currentUser.uid, colName);
    }

    function userDocRef(colName, docId) {
      return doc(fbDb, 'artifacts', APP_ID, 'users', currentUser.uid, colName, docId);
    }

    function stableStringify(val) {
      if (val === null || typeof val !== 'object') return JSON.stringify(val);
      if (Array.isArray(val)) return '[' + val.map(stableStringify).join(',') + ']';
      const keys = Object.keys(val).sort();
      return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(val[k])).join(',') + '}';
    }

    function serializeForFirestore(obj) {
      const clean = JSON.parse(JSON.stringify(obj, (k, v) => (v === undefined ? null : v)));
      if (Array.isArray(clean.tableData)) {
        clean.tableDataJson = JSON.stringify(clean.tableData);
        delete clean.tableData;
      }
      return clean;
    }

    function deserializeFromFirestore(data) {
      const out = { ...data };
      if (typeof out.tableDataJson === 'string') {
        try { out.tableData = JSON.parse(out.tableDataJson); } catch (e) { out.tableData = []; }
        delete out.tableDataJson;
      }
      return out;
    }

    function compressImageToLimit(dataUrl, maxChars = 720000) {
      return new Promise((resolve) => {
        if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.length <= maxChars) {
          resolve(dataUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          try {
            let maxDim = 1100;
            let quality = 0.72;
            let result = dataUrl;
            for (let attempt = 0; attempt < 5; attempt++) {
              let { width, height } = img;
              if (width > maxDim || height > maxDim) {
                const ratio = Math.min(maxDim / width, maxDim / height);
                width = Math.max(1, Math.round(width * ratio));
                height = Math.max(1, Math.round(height * ratio));
              }
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              canvas.getContext('2d').drawImage(img, 0, 0, width, height);
              result = canvas.toDataURL('image/jpeg', quality);
              if (result.length <= maxChars) break;
              maxDim = Math.round(maxDim * 0.75);
              quality = Math.max(0.4, quality - 0.12);
            }
            resolve(result);
          } catch (e) { resolve(dataUrl); }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      });
    }

    function markSyncTime() {
      const now = new Date();
      lastSyncTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }

    function detachListeners() {
      unsubscribers.forEach(u => { try { u(); } catch (e) {} });
      unsubscribers = [];
    }

    function startRealtimeListeners() {
      detachListeners();
      cloudReadParts.clear();
      clearTimeout(listenRetryTimer);
      listenRetryTimer = null;
      if (!fbDb || !currentUser) return;
      loadSyncBase(currentUser.uid);

      const handleSnapshotError = (err) => {
        console.error('Firestore snapshot error:', err);
        setCloudUi('error', 'Error de lectura en la nube');
        if (!isCloudRead() && !listenRetryTimer) {
          listenRetryTimer = setTimeout(() => {
            listenRetryTimer = null;
            if (currentUser && !isCloudRead()) startRealtimeListeners();
          }, 30000);
        }
      };

      const lastSnaps = {}; // última lectura de cada parte, por si algo recuperado llegó antes que su ficha
      const mergeCollectionSnapshot = (colName, snap) => {
        lastSnaps[colName] = snap;
        let changed = false;
        let revived = false;
        let cloudOutdated = false; // la nube quedó con una decisión más antigua que la de este dispositivo
        const firstRead = !cloudReadParts.has(colName);
        const unsyncedCopies = [];

        if (colName === 'reflections') {
          snap.forEach((docSnap) => {
            const data = deserializeFromFirestore(docSnap.data());
            const id = docSnap.id;
            const cur = state.reflections[id];
            const remTs = Number(data.updatedAt || 0);
            const locTs = Number(cur?.updatedAt || 0);
            lastSyncedMap.reflections[id] = stableStringify(serializeForFirestore({ id, mind: data.mind || '', priority: data.priority || '', updatedAt: remTs }));
            if (!cur || remTs > locTs) {
              const verdict = cur && firstRead ? compareWithCloud('reflections', id, cur, data) : 'stale';
              if (verdict === 'local') {
                cur.updatedAt = remTs;
              } else {
                const next = { mind: data.mind || '', priority: data.priority || '', updatedAt: remTs };
                if (verdict === 'conflict') {
                  next.mind = mergeReflectionText(next.mind, cur.mind);
                  next.priority = mergeReflectionText(next.priority, cur.priority);
                }
                state.reflections[id] = next;
              }
              rememberSynced('reflections', id, { ...data, updatedAt: remTs });
              changed = true;
            } else if (!syncBase.items['reflections/' + id] || contentHash('reflections', cur) === contentHash('reflections', data)) {
              rememberSynced('reflections', id, { ...data, updatedAt: remTs });
            }
          });
        } else {
          if (!Array.isArray(state[colName])) state[colName] = [];

          if (colName === 'collections' || colName === 'habits') {
            snap.docChanges().forEach((chg) => {
              // Que falte en la nube no significa que el usuario lo borrara: eso solo lo dice su ficha de la Papelera
              if (chg.type === 'removed') delete lastSyncedMap[colName][chg.doc.id];
            });
          }

          snap.forEach((docSnap) => {
            const data = deserializeFromFirestore({ ...docSnap.data(), id: docSnap.id });
            lastSyncedMap[colName][data.id] = stableStringify(serializeForFirestore(data));
            const idx = state[colName].findIndex(x => x.id === data.id);
            if (colName === 'trashCards') {
              const newer = idx === -1 ? 1 : compareCards(data, state.trashCards[idx]) || Number(data.updatedAt || 0) - Number(state.trashCards[idx].updatedAt || 0);
              if (newer > 0) {
                if (idx !== -1 && state.trashCards[idx].status === 'purged' && data.status !== 'purged') revived = true;
                if (idx === -1) state.trashCards.push(data);
                else state.trashCards[idx] = data;
                changed = true;
              } else if (newer < 0) {
                cloudOutdated = true;
              }
              return;
            }
            if (colName === 'entries' && idx !== -1) {
              // Borrado definitivo o recuperación: gana la decisión más reciente
              const remRev = getPurgeRev(data);
              const locRev = getPurgeRev(state.entries[idx]);
              if (remRev < locRev) { cloudOutdated = true; return; }
              if (remRev > locRev || data.purged) {
                if (remRev > locRev) changed = true;
                state.entries[idx] = data.purged ? makePurgedEntry(data) : data;
                rememberSynced('entries', data.id, state.entries[idx]);
                return;
              }
            }
            if (idx === -1) {
              if (colName === 'collections' && data.collapsed === undefined) data.collapsed = true;
              state[colName].push(data);
              if (colName === 'entries') rememberSynced('entries', data.id, data);
              changed = true;
            } else {
              const localItem = state[colName][idx];
              const remTs = Number(data.updatedAt || data.createdAt || 0);
              const locTs = Number(localItem.updatedAt || localItem.createdAt || 0);
              if (colName === 'entries' && remTs > locTs) {
                const verdict = firstRead ? compareWithCloud('entries', data.id, localItem, data) : 'stale';
                if (verdict === 'local') {
                  localItem.updatedAt = remTs;
                } else {
                  if (verdict === 'conflict' && !localItem.deleted) {
                    const copy = {
                      ...localItem,
                      id: 'copia_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9),
                      text: '(Copia sin sincronizar) ' + (localItem.text || ''),
                      deleted: true,
                      createdAt: Date.now()
                    };
                    delete copy.updatedAt;
                    unsyncedCopies.push(copy);
                  }
                  state.entries[idx] = data;
                }
                rememberSynced('entries', data.id, data);
                changed = true;
                return;
              }
              if (colName === 'entries') {
                if (!syncBase.items['entries/' + data.id] || contentHash('entries', localItem) === contentHash('entries', data)) {
                  rememberSynced('entries', data.id, { ...data, updatedAt: remTs });
                }
                return;
              }
              if (remTs > locTs) {
                if (colName === 'habits') {
                  data.logs = { ...(localItem.logs || {}), ...(data.logs || {}) };
                }
                if (colName === 'collections' && data.collapsed === undefined) {
                  data.collapsed = localItem.collapsed !== undefined ? localItem.collapsed : true;
                }
                state[colName][idx] = data;
                changed = true;
              }
            }
          });
        }

        if (colName !== 'entries' && colName !== 'reflections' && applyPurgedCards()) changed = true;
        if (cloudOutdated) window.CloudSync.schedulePush();
        if (revived) ['collections', 'habits'].forEach(k => { if (lastSnaps[k]) mergeCollectionSnapshot(k, lastSnaps[k]); });

        if (unsyncedCopies.length) {
          state.entries.push(...unsyncedCopies);
          showToast(`${unsyncedCopies.length} cambio(s) chocaron con la nube: hay copia en la Papelera`);
        }

        if (changed) {
          isApplyingRemote = true;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
            saveSyncBase();
            markSyncTime();
            setCloudUi('connected');
            if (firstRead) {
              renderAfterFirstRead();
            } else if (!isUserActivelyEditing()) {
              renderAll();
            } else {
              renderSidebar();
            }
          } finally {
            isApplyingRemote = false;
          }
        }
      };

      SYNC_PARTS.forEach((colName) => {
        const unsub = onSnapshot(
          userColRef(colName),
          // Incluye los avisos de estado para saber que se leyó el servidor aunque la nube esté vacía
          { includeMetadataChanges: true },
          (snap) => {
            if (!cloudReadParts.has(colName) || snap.docChanges().length) mergeCollectionSnapshot(colName, snap);
            if (!snap.metadata.fromCache && !cloudReadParts.has(colName)) {
              cloudReadParts.add(colName);
              if (isCloudRead()) {
                saveSyncBase();
                setCloudUi('connected');
                window.CloudSync.schedulePush();
                setTimeout(() => runTrashMaintenance(true), 4000);
              }
            }
          },
          handleSnapshotError
        );
        unsubscribers.push(unsub);
      });
    }

    // ---- Papelera: autoborrado con la hora del servidor de Google ----
    let serverOffset = null; // hora de Google menos hora del dispositivo; null si aún no se conoce
    let trashRunning = false;

    // Devuelve la hora de Google o null. Si tarda demasiado se descarta, para no usar una hora vieja.
    async function fetchServerNow() {
      if (!fbDb || !currentUser || !navigator.onLine) return null;
      const started = Date.now();
      const ask = async () => {
        const ref = userDocRef('meta', 'clock');
        await setDoc(ref, { t: serverTimestamp() });
        const snap = await getDocFromServer(ref);
        return snap.data().t.toMillis();
      };
      try {
        const now = await Promise.race([ask(), new Promise((_, rej) => setTimeout(() => rej(new Error('sin respuesta')), 15000))]);
        const took = Date.now() - started;
        if (!Number.isFinite(now) || took < 0 || took > 20000) return null;
        serverOffset = now - Date.now();
        return now;
      } catch (e) {
        console.warn('No se pudo obtener la hora de Google:', e);
        return null;
      }
    }

    async function runTrashMaintenance(checkExpired) {
      if (trashRunning || !currentUser || !isCloudRead() || !navigator.onLine) return;
      const uid = currentUser.uid;
      const stillValid = () => currentUser && currentUser.uid === uid && isCloudRead() && navigator.onLine;
      const needsStamp = e => !(Number(e.trashedAt) > 0);
      trashRunning = true;
      try {
        // Fuera de la Papelera no hay cuenta de días
        let touched = false;
        state.entries.forEach(e => {
          if (!e.deleted && e.trashedAt) { e.trashedAt = null; touched = true; }
        });
        if (touched) saveState();

        const trash = [...getTrashEntries(), ...getTrashedCards()];
        if (!trash.length || (!checkExpired && !trash.some(needsStamp))) return;
        const now = await fetchServerNow();
        if (!now || !stillValid()) return;

        let stamped = false;
        [...getTrashEntries(), ...getTrashedCards()].forEach(e => {
          if (needsStamp(e) || Number(e.trashedAt) > now + 60000) { e.trashedAt = now; stamped = true; }
        });
        if (stamped) saveState();

        let removed = 0;
        for (const { id } of checkExpired ? getTrashedCards() : []) {
          const card = state.trashCards.find(c => c.id === id);
          if (!stillValid()) break;
          if (!card || card.status !== 'trashed' || needsStamp(card) || now - Number(card.trashedAt) < TRASH_MS) continue;
          if (lastSyncedMap.trashCards[id] !== stableStringify(serializeForFirestore(card))) continue;
          const members = getCardEntries(card);
          if (!members.every(e => lastSyncedMap.entries[e.id] === stableStringify(serializeForFirestore(e)))) continue;
          const purgedCard = { ...makePurgedCard(card, now), updatedAt: Math.max(now, Number(card.updatedAt || 0) + 1) };
          try {
            // Se confirma en la nube que la ficha sigue igual y qué elementos siguen sin cambios; todo o nada
            const gone = await runTransaction(fbDb, async (tx) => {
              const ref = userDocRef('trashCards', id);
              const snap = await tx.get(ref);
              const cloud = snap.exists() ? snap.data() : null;
              if (!cloud || cloud.status !== 'trashed' || Number(cloud.trashedAt) !== Number(card.trashedAt) || Number(cloud.rev) !== Number(card.rev)) return null;
              const tombs = [];
              for (const e of members.slice(0, 400)) {
                const eSnap = await tx.get(userDocRef('entries', e.id));
                const ce = eSnap.exists() ? eSnap.data() : null;
                if (!ce || ce.deleted || ce.date || ce.periodScope || Number(ce.updatedAt || 0) !== Number(e.updatedAt || 0)) continue;
                tombs.push(makePurgedEntry({ id: e.id, purgeRev: Math.max(now, getPurgeRev(e) + 1), updatedAt: Math.max(now, Number(e.updatedAt || 0) + 1) }));
              }
              tx.set(ref, purgedCard);
              tombs.forEach(t => tx.set(userDocRef('entries', t.id), t));
              return tombs;
            });
            if (!gone) continue;
            const cIdx = state.trashCards.findIndex(c => c.id === id);
            if (cIdx !== -1 && compareCards(purgedCard, state.trashCards[cIdx]) >= 0) state.trashCards[cIdx] = purgedCard;
            lastSyncedMap.trashCards[id] = stableStringify(purgedCard);
            gone.forEach(t => {
              const idx = state.entries.findIndex(x => x.id === t.id);
              if (idx !== -1 && getPurgeRev(state.entries[idx]) <= t.purgeRev) state.entries[idx] = t;
              lastSyncedMap.entries[t.id] = stableStringify(t);
              rememberSynced('entries', t.id, t);
            });
            applyPurgedCards();
            removed += 1 + gone.length;
          } catch (err) {
            console.warn('No se pudo borrar de la Papelera:', err);
          }
        }
        for (const { id } of checkExpired ? getTrashEntries() : []) {
          const e = state.entries.find(x => x.id === id);
          if (!stillValid()) break;
          if (!e || !e.deleted || e.purged || needsStamp(e) || now - Number(e.trashedAt) < TRASH_MS) continue;
          // Con cambios locales sin subir no se toca
          if (lastSyncedMap.entries[id] !== stableStringify(serializeForFirestore(e))) continue;
          const tomb = makePurgedEntry({ id, purgeRev: Math.max(now, getPurgeRev(e) + 1), updatedAt: now });
          try {
            // Solo se borra si en la nube sigue en la Papelera y con la misma fecha
            const done = await runTransaction(fbDb, async (tx) => {
              const ref = userDocRef('entries', id);
              const snap = await tx.get(ref);
              const cloud = snap.exists() ? snap.data() : null;
              if (!cloud || cloud.deleted !== true || cloud.purged || Number(cloud.trashedAt) !== Number(e.trashedAt)) return false;
              tx.set(ref, tomb);
              return true;
            });
            if (!done) continue;
            const idx = state.entries.findIndex(x => x.id === id);
            if (idx !== -1 && getPurgeRev(state.entries[idx]) <= tomb.purgeRev) state.entries[idx] = tomb;
            lastSyncedMap.entries[id] = stableStringify(tomb);
            rememberSynced('entries', id, tomb);
            removed++;
          } catch (err) {
            console.warn('No se pudo borrar de la Papelera:', err);
          }
        }
        if (removed) {
          saveState();
          saveSyncBase();
          renderSidebar();
          showToast(removed === 1 ? `Se borró 1 elemento que llevaba ${TRASH_DAYS} días en la Papelera` : `Se borraron ${removed} elementos que llevaban ${TRASH_DAYS} días en la Papelera`, 6000);
        }
        if (currentView === 'trash' && !isUserActivelyEditing()) renderMainBody();
      } finally {
        trashRunning = false;
      }
    }

    setInterval(() => runTrashMaintenance(true), TRASH_CHECK_MS);

    async function pushDiffToFirestore(forceAll = false, notify = false) {
      if (!fbDb || !currentUser || isApplyingRemote) return;
      if (!isCloudRead()) {
        setCloudUi('connected'); // se muestra como "Esperando a la nube…"
        if (notify) showToast('Esperando a la nube: se subirá al conectar');
        return;
      }
      if (isPushing) {
        pendingPush = true;
        return;
      }
      isPushing = true;
      setCloudUi('syncing');

      try {
        const ops = [];
        const deleteOps = [];
        const nowTs = Date.now();

        const collectArrayOps = async (colName) => {
          const list = Array.isArray(state[colName]) ? state[colName] : [];
          const currentIds = new Set();

          for (const item of list) {
            if (!item || !item.id) continue;
            currentIds.add(item.id);
            const isPurged = colName === 'entries' && item.purged === true;
            const clean = serializeForFirestore(isPurged ? makePurgedEntry(item) : item);
            const prevStr = lastSyncedMap[colName][item.id];
            const curStr = stableStringify(clean);
            if (forceAll || prevStr !== curStr) {
              if (typeof clean.image === 'string' && clean.image.startsWith('data:image/') && curStr.length > 780000) {
                const compressed = await compressImageToLimit(clean.image, 700000);
                clean.image = compressed;
                item.image = compressed;
              }
              // En entradas, siempre posterior a la versión que se modifica, aunque el reloj del dispositivo esté mal
              const itemTs = colName === 'entries' || colName === 'trashCards' ? Math.max(nowTs, Number(item.updatedAt || 0) + 1) : nowTs;
              clean.updatedAt = itemTs;
              item.updatedAt = itemTs;
              ops.push({ colName, id: item.id, data: clean });
            }
          }

          // Solo se elimina de la nube lo que tiene ficha de borrado para siempre
          if (colName === 'collections' || colName === 'habits') {
            getHiddenRefIds(colName === 'habits' ? 'habit' : 'collection', ['purged']).forEach((id) => {
              if (!currentIds.has(id) && lastSyncedMap[colName][id] !== undefined) deleteOps.push({ colName, id });
            });
          }
        };

        await collectArrayOps('collections');
        await collectArrayOps('entries');
        await collectArrayOps('habits');
        await collectArrayOps('trashCards');

        Object.entries(state.reflections || {}).forEach(([dateKey, val]) => {
          const clean = serializeForFirestore({ id: dateKey, mind: val.mind || '', priority: val.priority || '', updatedAt: val.updatedAt || nowTs });
          const prevStr = lastSyncedMap.reflections[dateKey];
          const curStr = stableStringify(clean);
          if (forceAll || prevStr !== curStr) {
            clean.updatedAt = nowTs;
            state.reflections[dateKey].updatedAt = nowTs;
            ops.push({ colName: 'reflections', id: dateKey, data: clean });
          }
        });

        let syncedCount = 0;
        let failedCount = 0;

        for (let i = 0; i < ops.length; i += 40) {
          const chunk = ops.slice(i, i + 40);
          try {
            const batch = writeBatch(fbDb);
            chunk.forEach(op => {
              // La marca de borrado reemplaza todo el documento para vaciar su contenido en la nube
              batch.set(userDocRef(op.colName, op.id), op.data, { merge: !(op.colName === 'entries' && op.data.purged === true) });
            });
            await batch.commit();
            chunk.forEach(op => {
              lastSyncedMap[op.colName][op.id] = stableStringify(op.data);
              if (op.colName === 'entries' || op.colName === 'reflections') rememberSynced(op.colName, op.id, op.data);
              syncedCount++;
            });
          } catch (batchErr) {
            console.warn('Lote falló, reintentando documento por documento:', batchErr);
            for (const op of chunk) {
              try {
                await setDoc(userDocRef(op.colName, op.id), op.data, { merge: !(op.colName === 'entries' && op.data.purged === true) });
                lastSyncedMap[op.colName][op.id] = stableStringify(op.data);
                if (op.colName === 'entries' || op.colName === 'reflections') rememberSynced(op.colName, op.id, op.data);
                syncedCount++;
              } catch (docErr) {
                failedCount++;
                console.error(`Error subiendo ${op.colName}/${op.id}:`, docErr);
              }
            }
          }
        }

        for (const del of deleteOps) {
          try {
            await deleteDoc(userDocRef(del.colName, del.id));
            delete lastSyncedMap[del.colName][del.id];
            syncedCount++;
          } catch (e) {
            console.error(`Error eliminando ${del.colName}/${del.id}:`, e);
          }
        }

        if (syncedCount > 0) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
          saveSyncBase();
        }

        if (failedCount > 0) {
          setCloudUi('error', `${failedCount} elemento(s) sin subir`);
          if (notify) showToast(`Se sincronizaron ${syncedCount}, pero ${failedCount} fallaron (revisa tamaño de imagen).`);
        } else {
          markSyncTime();
          setCloudUi('connected');
          if (notify) showToast(syncedCount ? `Sincronizados ${syncedCount} elementos en la nube` : 'Todo ya está al día en la nube');
        }
      } catch (e) {
        console.error('Error subiendo a Firestore:', e);
        setCloudUi('error', 'Error al sincronizar');
        if (notify) showToast('Error al subir a la nube: revisa tu conexión o reglas de Firestore');
      } finally {
        isPushing = false;
        if (pendingPush) {
          pendingPush = false;
          setTimeout(() => pushDiffToFirestore(false, false), 300);
        } else {
          runTrashMaintenance(false);
        }
      }
    }

    function initFirebaseEngine() {
      const cfg = resolveFirebaseConfig();
      if (!cfg) {
        setCloudUi('unconfigured');
        return false;
      }

      try {
        if (!fbApp) {
          fbApp = initializeApp(cfg);
          fbAuth = getAuth(fbApp);
          fbDb = getFirestore(fbApp);

          onAuthStateChanged(fbAuth, async (user) => {
            currentUser = user;
            if (user) {
              setCloudUi('connected');
              startRealtimeListeners();
              setTimeout(() => pushDiffToFirestore(false, false), 1500);
            } else {
              detachListeners();
              cloudReadParts.clear();
              clearTimeout(listenRetryTimer);
              listenRetryTimer = null;
              lastSyncedMap = { collections: {}, entries: {}, habits: {}, reflections: {}, trashCards: {} };
              setCloudUi('ready');
            }
          });
        }
        return true;
      } catch (e) {
        console.error('Firebase init error:', e);
        setCloudUi('unconfigured', 'Configuración inválida');
        return false;
      }
    }

    window.CloudSync = {
      schedulePush() {
        if (!fbDb || !currentUser || isApplyingRemote) return;
        clearTimeout(pushTimer);
        pushTimer = setTimeout(() => {
          pushDiffToFirestore(false, false);
        }, 1200);
      },

      // Hora de Google estimada, o null si todavía no se conoce
      serverNow() {
        return serverOffset === null ? null : Date.now() + serverOffset;
      },

      canEmptyTrash() {
        return Boolean(currentUser && isCloudRead() && navigator.onLine);
      },

      async forceFullPush(notify = true) {
        if (!currentUser) {
          showToast('Inicia sesión con Google primero');
          return;
        }
        await pushDiffToFirestore(true, notify);
      },

      async signInGoogle() {
        if (!fbAuth && !initFirebaseEngine()) {
          showToast('Servicio de sincronización no disponible');
          return;
        }
        try {
          const provider = new GoogleAuthProvider();
          await signInWithPopup(fbAuth, provider);
          closeCloudSyncModal();
          showToast('Sesión iniciada');
        } catch (e) {
          console.error('Google Sign-In error:', e);
          showToast('No se pudo iniciar sesión con Google');
        }
      },

      async signOutUser() {
        if (!fbAuth || !currentUser) return;
        const shouldClearLocal = Boolean(document.getElementById('clearLocalOnSignOutChk')?.checked);
        if (shouldClearLocal && hasUnsyncedChanges()
          && !confirm('Hay cambios que todavía no se subieron a la nube.\n\nSi cierras sesión borrando los datos locales, esos cambios se perderán. ¿Cerrar sesión de todas formas?')) return;
        try {
          detachListeners();
          await signOut(fbAuth);
          if (shouldClearLocal) {
            localStorage.removeItem(STORAGE_KEY);
            localStorage.removeItem(SYNC_BASE_KEY);
            localStorage.removeItem(NAV_STATE_KEY);
            state = createDefaultState();
            currentView = 'scale';
            currentScale = 'day';
            activePageId = null;
            activeCollectionId = null;
            renderAll();
            showToast('Sesión cerrada y datos locales limpiados');
          } else {
            showToast('Sesión cerrada');
          }
          const chk = document.getElementById('clearLocalOnSignOutChk');
          if (chk) chk.checked = false;
          closeCloudSyncModal();
        } catch (e) {}
      },

      refreshModal() {
        if (currentUser) setCloudUi('connected');
        else setCloudUi('ready');
        updateDriveUiStatus();
      }
    };

    initFirebaseEngine();
