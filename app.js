import { ACTION_DELAY, DESKTOP_MQ, EMBED, EMBED_MODE, TABLET_MQ, boardsOf, calKey, el, newBoardRecord, newCalEvent, readTier, state } from './state.js';
import { idbDelete, idbGet, idbGetAll, idbPut, persist } from './persistence.js';
import { LOGICAL_H, LOGICAL_W, applyLayout, calSqueeze, inEnvironmentPass, lotH, migrateLegacyBoards, onViewportResize, renderX } from './geometry.js';
import { linkSource, noteEls, registerRender, renderBoard, updateLinks } from './render.js';
import { cancelGesture, clearSelection, commitAction, deleteNote, engaged, g, hideToast, leave, pointers, registerInteractions, selected } from './interactions.js';
import { closeMenu, registerMenus } from './menus.js';
import { EXPORT_GEO, buildBoardPdf, exportBoardPdf, exportNoteBox, pdfTextW } from './export.js';
import { catOf, catOrder, catPageCap, catView, checkDayRoll, drillCat, goToList, hideCalRail, listOpen, lotMenuOpen, openBoardObj, registerBoards, renderCal, renderPane, returnToBoard, showCalRail, swapBoard, collapsePane, tearDownCal } from './boards.js';

/* --- B125 frame-guard ---
   Framed only by its own origin or https://alastairzeved.com; on denial blank
   the document and abort before boot. ancestorOrigins is Chromium-only;
   browsers without it default-allow (B125). Exact origins only. */
function frameGuard() {
  if (window.top === window.self) return;                 // not framed: inert
  const origins = window.location.ancestorOrigins;        // DOMTokenList, Chromium only
  if (!origins || origins.length === 0) return;           // B125: no API → default-allow
  const allowed = ['https://alastairzeved.com', window.location.origin];
  for (let i = 0; i < origins.length; i++) {
    if (allowed.indexOf(origins[i]) !== -1) return;       // exact origin match
  }
  document.documentElement.textContent = '';              // blank, no redirect
  throw new Error('frame-guard: framing origin not allowed (B125)');
}

/* --- Trusted Types default policy ---
   index.html's CSP requires Trusted Types for 'script'; the identity policy
   covers developer-owned GLYPH and the sw.js registration only. */
if (window.trustedTypes) {
  try {
    window.trustedTypes.createPolicy('default', {
      createHTML: (s) => s,        // identity: only GLYPH reaches an HTML sink
      createScriptURL: (s) => s,   // identity: only the 'sw.js' registration
    });
  } catch (_) { /* a default policy already exists: it governs, evaluation continues */ }
}
frameGuard();

/* ONE environment pass: resize and MQ triggers coalesce onto one animation
   frame, read the environment once, derive tier and frame together. B103:
   width classifies the tier. */
let envRaf = 0;
let lastEnv = null;                     // the environment the last pass applied
function scheduleEnvironment() {
  if (envRaf) return;                   // three triggers, one pass
  envRaf = requestAnimationFrame(() => { envRaf = 0; applyEnvironment(); });
}
function applyEnvironment() {
  const vw = window.innerWidth, vh = window.innerHeight;
  // B124 embed: a forced view pins the tier (MQ listeners aren't registered under EMBED_MODE).
  const { desktop, tablet, wide } = readTier();   // one derivation, boot or flip
  const tierChanged = wide !== state.isWide;
  // B152: focusout hold armed the pass; the held frame still owes one application.
  const changed = !lastEnv || tierChanged || vw !== lastEnv.vw || vh !== lastEnv.vh ||
                  state.editVP.holdPending;
  state.editVP.holdPending = false;
  lastEnv = { vw, vh, wide };
  if (!changed) return;
  inEnvironmentPass(true);
  try {
    if (tierChanged) applyTier({ desktop, tablet, wide });
    // B152: an application discharges the focusout hold (no stale baseline).
    if (!applyLayout(vw, vh)) { state.editVP.deferred = false; state.editVP.startH = 0; }
  } finally {
    inEnvironmentPass(false);
  }
}

/* Tier half of a pass: flags, html classes, flip teardown; never lays out itself. */
function setTierClasses({ desktop, tablet, wide }) {
  state.isDesktop = desktop;
  state.isWide = wide;
  document.documentElement.classList.toggle('desktop', desktop);
  document.documentElement.classList.toggle('tablet', tablet);
  // `wide` gates the rail and calendar-panel arrangement in CSS (B96).
  document.documentElement.classList.toggle('wide', wide);
}
function applyTier(tier) {
  setTierClasses(tier);
  // Teardown: nothing half-finished survives the flip.
  clearSelection();
  closeMenu();
  cancelGesture();
  pointers.clear();
  if (state.isWide && listOpen) returnToBoard();  // pops the whole list nav (B9; a drill is two deep)
  // B99: only the mobile screen state and wide expanded panel tear down; the rail survives every flip.
  if (state.calOpen || state.calExpanded) {
    tearDownCal({ popHistory: true });
  }
  // A fold under a focused editor holds the frame (geometry.js:deferLayoutIfEditing); it lands on focusout (interactions.js:onFocusOut).
  if (state.isWide) {
    collapsePane();                  // B118: re-enter wide collapsed
    renderPane();
    showCalRail();                   // B99: re-rendered on every flip to wide
  } else {
    hideCalRail();
  }
}
if (!EMBED_MODE) {                    // B124: a forced view is never re-applied
  DESKTOP_MQ.addEventListener('change', scheduleEnvironment);
  TABLET_MQ.addEventListener('change', scheduleEnvironment);
}

function applyInitialMode() {
  setTierClasses(readTier());
}

/* --- 12. Boot + service worker --- */
// onViewportResize owns the keyboard laws (B28/B80, fold guard); it returns true when consumed.
function onResize() {
  if (onViewportResize()) return;
  scheduleEnvironment();
}
window.addEventListener('resize', onResize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);

/* Re-measure once the web fonts load (font-display: swap, B50), or a re-wrapped title leaves a control off its compartment edge. */
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => applyLayout());

async function boot() {
  // Boot-order markers: emitted synchronously before their step, ahead of any await; test/boot-order.js pins them.
  applyInitialMode();               // html classes before first render
  // B118: wide boots with the rail collapsed before any layout, migration or render reads the frame.
  if (state.isWide) collapsePane();
  registerRender();                 // toolbar keydown
  registerInteractions();           // pointer/focus/keydown/input listeners
  registerMenus();                  // board-action row fill + click/contextmenu listeners
  registerBoards();                 // calendar + popstate listeners
  console.debug('boot:layout');
  applyLayout();                 // B93: sets LEGACY_H before migration reads it
  console.debug('boot:idb');
  const all = await idbGetAll();
  console.debug('boot:migrate');
  const adopted = await migrateLegacyBoards(all, idbPut);   // B93: straight to IDB, nothing open yet.
  let board;
  // Events share the store (B105) and have no updatedAt: open the most-recent BOARD, one with a title (B112).
  const boards = boardsOf(all);
  if (!boards.length) { board = newBoardRecord(); await idbPut(board); }
  else { board = boards.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a)); }  // launch → most recent
  console.debug('boot:open');
  openBoardObj(board);
  console.debug('boot:pane-rail');
  if (state.isWide) renderPane();
  // B99: the rail renders at boot on wide.
  if (state.isWide) {
    showCalRail();
  }
  // Morning landing (B105, B107, B108): opens today's linked To-Do board.
  checkDayRoll();
}
boot();

/* Test bridge: expose the observable surface to page.evaluate via live getters (static, not eval: CSP forbids it). */
const SURFACE = {
  get ACTION_DELAY() { return ACTION_DELAY; },
  get EXPORT_GEO() { return EXPORT_GEO; },
  get exportBoardPdf() { return exportBoardPdf; },
  get LOGICAL_H() { return LOGICAL_H; },
  get LOGICAL_W() { return LOGICAL_W; },
  get buildBoardPdf() { return buildBoardPdf; },
  get calKey() { return calKey; },
  get calSqueeze() { return calSqueeze; },
  get catOf() { return catOf; },
  get catOrder() { return catOrder; },
  get catPageCap() { return catPageCap; },
  get catView() { return catView; },
  get commitAction() { return commitAction; },
  get deleteNote() { return deleteNote; },
  get drillCat() { return drillCat; },
  get el() { return el; },
  get engaged() { return engaged; },
  get exportNoteBox() { return exportNoteBox; },
  get g() { return g; },
  get goToList() { return goToList; },
  get hideToast() { return hideToast; },
  get idbDelete() { return idbDelete; },
  get idbGet() { return idbGet; },
  get idbGetAll() { return idbGetAll; },
  get idbPut() { return idbPut; },
  get leave() { return leave; },
  get linkSource() { return linkSource; },
  get listOpen() { return listOpen; },
  get lotH() { return lotH; },
  get lotMenuOpen() { return lotMenuOpen; },
  get newBoardRecord() { return newBoardRecord; },
  get newCalEvent() { return newCalEvent; },
  get noteEls() { return noteEls; },
  get pdfTextW() { return pdfTextW; },
  get persist() { return persist; },
  get renderBoard() { return renderBoard; },
  get renderCal() { return renderCal; },
  get renderPane() { return renderPane; },
  get renderX() { return renderX; },
  get returnToBoard() { return returnToBoard; },
  get selected() { return selected; },
  get state() { return state; },
  get swapBoard() { return swapBoard; },

  get updateLinks() { return updateLinks; }
};
Object.defineProperties(window, Object.getOwnPropertyDescriptors(SURFACE));


// Register at top level, not in async boot: its IDB awaits can resolve after
// 'load' has fired and the listener would miss.
// Self-update (B79): reg.update() on load and on every foreground (a relaunched PWA fires visibilitychange, not load).
if ('serviceWorker' in navigator) {
  // B102: updateViaCache:'none' bypasses the HTTP cache for sw.js (assets still ride SWR).
  const register = () => navigator.serviceWorker.register('sw.js',
    { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

/* Build handshake (B102): compare OWN_BUILD (must match sw.js's CACHE suffix,
   test/tokens.js) with sw.js fetched cache:'reload'. On the second consecutive
   mismatch, delete the app caches, unregister the worker and reload once. Two
   strikes protect against a bad response; IndexedDB is never touched. Runs 20s
   after launch; offline it does nothing. */
const HANDSHAKE_MS = 20000;
const OWN_BUILD = 'v167';
if ('serviceWorker' in navigator && 'caches' in window) {
  const handshake = () => {
    fetch('sw.js', { cache: 'reload' }).then((res) => {
      if (!res.ok) return;
      return res.text().then((text) => {
        const m = text.match(/zeved-boards-v(\d+)/);
        if (!m) return;                       // unparseable: never act blind
        const served = 'v' + m[1];
        if (served === OWN_BUILD) {
          sessionStorage.removeItem('boards-build-mismatch');
          return;                             // healthy: device matches deploy
        }
        const seen = sessionStorage.getItem('boards-build-mismatch');
        if (seen === served) {
          // twice in a row, same wrong answer: self-heal.
          caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k.startsWith('zeved-boards-v') || k.startsWith('todo-boards-v'))
              .map((k) => caches.delete(k)))
          ).then(() => navigator.serviceWorker.getRegistration())
           .then((reg) => reg && reg.unregister())
           .then(() => location.reload());
        } else {
          sessionStorage.setItem('boards-build-mismatch', served);
        }
      });
    }).catch(() => {});                     // offline: nothing to compare, do nothing
  };
  setTimeout(handshake, HANDSHAKE_MS);
}
