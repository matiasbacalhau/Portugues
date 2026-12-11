// Canciones guardadas en el teléfono, en una base aparte (`portugues-media`): el audio pesa y no entra al repo ni al
// backup JSON. En iOS Safari el `File` crudo puede volverse ilegible tras reiniciar la PWA, así que guardamos su
// `ArrayBuffer` (leído siempre antes de abrir la transacción IndexedDB) manteniendo lectura retrocompatible de `blob`.
const DB_NAME = 'portugues-media';
const STORE = 'songs';
let dbPromise;

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run(mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  }));
}

function updateSong(id, updater) {
  return db().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.get(id);
    let nextValue;
    req.onsuccess = () => {
      nextValue = updater(req.result ?? {});
      if (nextValue == null) store.delete(id);
      else store.put(nextValue, id);
    };
    tx.oncomplete = () => resolve(nextValue ?? {});
    tx.onerror = () => reject(tx.error);
  }));
}

export const getSong = async id => (await run('readonly', s => s.get(id))) ?? {};

export const songAudioBlob = rec => (rec?.data ? new Blob([rec.data], { type: rec.type || 'audio/mpeg' }) : (rec?.blob ?? null));

// Guarda el audio leído previamente como ArrayBuffer para persistir tras reinicios en iOS Safari y conserva `loops`.
export async function saveAudio(id, file) {
  const data = await file.arrayBuffer();
  const type = file.type || 'audio/mpeg';
  const name = file.name || `${id}.mp3`;
  const savedAt = Date.now();
  return updateSong(id, prev => {
    const { blob: _legacy, ...rest } = prev;
    return { ...rest, data, type, name, savedAt };
  });
}

// Quita el audio local conservando ajustes `loops` si existen; si el registro queda vacío, lo elimina.
export async function deleteAudio(id) {
  return updateSong(id, prev => {
    const { data: _d, blob: _b, name: _n, type: _t, savedAt: _s, ...rest } = prev;
    return rest.loops && Object.keys(rest.loops).length ? rest : null;
  });
}

// Guarda un tramo A–B personalizado por ejercicio (`exId`), sin afectar otras ediciones o temas con la misma canción.
export async function saveLoopOverride(songId, exId, loop) {
  return updateSong(songId, prev => ({ ...prev, loops: { ...(prev.loops ?? {}), [exId]: loop } }));
}

export async function clearLoopOverride(songId, exId) {
  return updateSong(songId, prev => {
    if (!prev.loops?.[exId]) return prev;
    const loops = { ...prev.loops };
    delete loops[exId];
    const { loops: _old, ...rest } = prev;
    const next = Object.keys(loops).length ? { ...rest, loops } : rest;
    return next.data || next.blob || next.loops ? next : null;
  });
}

// Devuelve un Set con los `song.id` que ya tienen audio local cargado.
export function listAudioIds() {
  return db().then(d => new Promise((resolve, reject) => {
    const ids = new Set();
    const tx = d.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      if (cur.value?.data || cur.value?.blob) ids.add(cur.key);
      cur.continue();
    };
    tx.oncomplete = () => resolve(ids);
    tx.onerror = () => reject(tx.error);
  }));
}
