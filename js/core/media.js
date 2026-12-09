// Canciones guardadas en el teléfono, en una base aparte (`portugues-media`): el audio y la letra tienen derechos de autor
// y pesan, así que no van al backup JSON ni al repo. Un registro por canción: {blob, name, lyrics, loop: {a, b}}.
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

export const getSong = async id => (await run('readonly', s => s.get(id))) ?? {};

// Mezcla `patch` con lo guardado: cargar el audio no borra la letra, ni marcar el tramo borra el audio.
export async function saveSong(id, patch) {
  const next = { ...(await getSong(id)), ...patch };
  await run('readwrite', s => s.put(next, id));
  return next;
}
