/* --- 2. IndexedDB persistence --- */
import { SAVE_DEBOUNCE, EMBED, state } from './state.js';
import { hideSaveError, showSaveError } from './interactions.js';

// B124 embed namespace; never wiped at boot (B136).
const DB_NAME = EMBED ? 'boards-db-embed' : 'boards-db', STORE = 'boards';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
let dbPromise;
function db() {
  if (!dbPromise) dbPromise = openDB();
  return dbPromise;
}

function withStore(mode, operation) {
  return db().then((database) => new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, mode);
    const result = operation(tx.objectStore(STORE));
    if (mode === 'readonly') {
      result.onsuccess = () => resolve(result.result);
      result.onerror = () => reject(result.error);
    } else {
      // A write succeeds with its transaction; the request value is unused.
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }
  }));
}
const rawPut = (rec) => withStore('readwrite', (store) => store.put(rec));
/* Reads check the save queue first (§3) so unsaved edits win (issue #473). */
export async function idbGetAll() {
  const all = await withStore('readonly', (store) => store.getAll());
  const ahead = unsaved();
  if (!ahead.size) return all;
  const out = all.map((r) => ahead.get(r.id) || r);
  for (const [id, rec] of ahead) if (!all.some((r) => r.id === id)) out.push(rec);
  return out;
}
export async function idbGet(id) {
  const rec = await withStore('readonly', (store) => store.get(id));
  return unsaved().get(id) || rec;
}
/* A direct write or delete supersedes its queued save so an older copy can't land; a failed put hands it back. */
export async function idbPut(rec) {
  const prev = supersede(rec.id);
  try { return await rawPut(rec); } catch (e) { requeue(prev); throw e; }
}
export async function idbDelete(id) {
  supersede(id);
  return withStore('readwrite', (store) => store.delete(id));
}

/* --- 3. State + save queue --- */
// Single-flight persist with exponential backoff; capture is never blocked.
const RETRY_MS_MIN = 1000, RETRY_MS_MAX = 16000;
let saveTimer = null, retryTimer = null, retryDelay = RETRY_MS_MIN;
/* Each save carries its own record (issue #473): a retry or queued save writes THAT board, not whichever is open. One entry per board id, oldest first. */
const queue = new Map();
let flight = null;
function unsaved() {
  const ahead = new Map();
  if (flight && !flight.dead) ahead.set(flight.rec.id, flight.rec);
  for (const [id, entry] of queue) ahead.set(id, entry.rec);
  return ahead;
}
function supersede(id) {
  const prev = queue.get(id) || (flight && !flight.dead && flight.rec.id === id ? flight : null);
  queue.delete(id);
  if (flight && flight.rec.id === id) flight.dead = true;
  return prev;
}
function requeue(entry) {
  if (!entry || queue.has(entry.rec.id)) return;   // a newer save of it is queued
  queue.set(entry.rec.id, { rec: entry.rec });
  if (!flight) { clearTimeout(retryTimer); retryTimer = setTimeout(drain, retryDelay); }
}
export function scheduleSave() { state.dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, SAVE_DEBOUNCE); }
export function cancelPendingSave() { clearTimeout(saveTimer); }
export function saveNow() {
  clearTimeout(saveTimer);
  if (!state.current) return;
  stampUpdated();
  persist();
}
/* Flush on board exit; stamp updatedAt only if dirty so a left board doesn't outrank a new one (B63, B69). */
export function flushSave() {
  clearTimeout(saveTimer);
  if (!state.current) return;
  if (state.dirty) stampUpdated();
  persist();
}
/* The stamp orders listings (B69) without resetting the page (B42). */
function stampUpdated() {
  state.current.updatedAt = Date.now();
  state.dirty = false;
}
export function persist(rec = state.current) {
  if (!rec) return;
  queue.delete(rec.id);
  queue.set(rec.id, { rec });
  if (!flight) drain();
}
function drain() {
  clearTimeout(retryTimer);
  const entry = queue.values().next().value;
  // A direct write or delete can empty the queue: nothing is left unsaved, clear the notice.
  if (!entry) { hideSaveError(); return; }
  queue.delete(entry.rec.id);
  flight = entry;
  rawPut(entry.rec).then(() => {
    flight = null; retryDelay = RETRY_MS_MIN; hideSaveError();
    drain();
  }).catch(() => {
    flight = null;
    // Requeue unless superseded; a superseded failure isn't unsaved work.
    if (!entry.dead) {
      showSaveError();
      if (!queue.has(entry.rec.id)) queue.set(entry.rec.id, { rec: entry.rec });
    }
    clearTimeout(retryTimer);
    retryTimer = setTimeout(drain, retryDelay);
    retryDelay = Math.min(retryDelay * 2, RETRY_MS_MAX);
  });
}
