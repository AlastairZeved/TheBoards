/* --- 4. Layout / scale-to-fit --- */
import { HIT_FLOOR, HIT_FLOOR_DESKTOP, KB_HIDE_SLOP, LIST_PANEL_FRAC, NOTE_MIN_W, PANE_W, REF_W, REF_H, anchorEls, el, BAND_GAP, BAND_LINE, BAND_TOP, LOT_FLOOR, LOT_HEAD, LOT_MAX_FRAC, clamp, noteRec, state } from './state.js';
import { lotEls, noteEls, updateLinks } from './render.js';
import { selected, updateSelectionUI } from './interactions.js';

/* --- Legacy-frame adoption (B93) ---
   One-time boot migration: a note without `rh` (pre-B32) adopts the frame it
   already renders in, the same fold rebaseNote performs at every grab. B93
   waives the stored-y rule for this write alone. writeRecord is injected by boot
   so geometry has no persistence dependency. */
export async function migrateLegacyBoards(all, writeRecord) {
  const adopt = (n) => {
    const wRatio = LOGICAL_W / (n.rw || REF_W);
    return {
      ...n,
      x: n.x * wRatio,
      y: clamp(n.y * (LOGICAL_H / LEGACY_H), 0, Math.max(0, LOGICAL_H - HIT_FLOOR)),
      scale: (n.scale || 1) * wRatio,
      rw: LOGICAL_W,
      rh: LOGICAL_H,
    };
  };
  let adopted = 0;
  for (const rec of all) {
    if (!Array.isArray(rec.notes)) continue;
    const legacy = rec.notes.filter((n) => n && !Number.isFinite(n.rh));
    if (!legacy.length) continue;
    rec.notes = rec.notes.map((n) => (n && !Number.isFinite(n.rh)) ? adopt(n) : n);
    await writeRecord(rec);
    adopted += legacy.length;
  }
  return adopted;
}

// Module-scope layout state, written only from this region's layout math.
export let LOGICAL_W = REF_W;        // mobile: = vw (B32); wide: derived (B20)
export let LOGICAL_H = REF_H;                // responsive: recomputed each layout to fill the viewport
// The pre-B32 frame height; read ONLY by migrateLegacyBoards (B93).
export let LEGACY_H = REF_H;
export let renderScale = 1;
let offX = 0, offY = 0;
export let calSqueeze = false;
let paneCollapsed = false;   // the All-Boards rail's collapsed face (B118)
const frameUi = {
  LOGICAL_W_TRUE: null,               // set only while squeezed

  /* Frame-reflow hook registered by boards (geometry cannot import boards: cycle). */
  frameReflow: null,
};
export function onFrameReflow(fn) { frameUi.frameReflow = fn; }


/* CAL_RAIL_W is reserved from the wide frame at all times; when expanded, CAL_PANEL_W replaces it. */
const CAL_RAIL_W = 40;               // the collapsed rail (B99)
const CAL_PANEL_W = 320;             // unscaled CSS px the panel takes
export function applyLayout(vw, vh) {
  if (deferLayoutIfEditing()) return true;    // never move the board under a focused editor (B28)
  // The environment pass passes the viewport it read; bare applyLayout() reads the live viewport.
  computeFrame(vw ?? window.innerWidth, vh ?? window.innerHeight);
  applyFrame();
  return false;                      // applied: nothing held (B152)
}

/* The scale-to-fit half of applyLayout. */
function computeFrame(vw, vh) {
  if (state.isWide) {
    // Wide (B20, B96): the rail takes PANE_W unscaled, the sheet the rest; min-anchored scale keeps notes fitting.
    // Calendar squeeze (R6): the open panel's width is removed; nothing is written (B64); B99's 40px rail is reserved either way.
    const calW = calSqueeze ? CAL_PANEL_W : CAL_RAIL_W;
    // B118: the collapsed left rail is the calendar rail's own 40px.
    const paneW = paneCollapsed ? CAL_RAIL_W : PANE_W;
    renderScale = Math.min(vh / REF_H, (vw - paneW - calW) / REF_W);
    LOGICAL_H = vh / renderScale;
    LOGICAL_W = (vw - paneW - calW) / renderScale;
    frameUi.LOGICAL_W_TRUE = (calSqueeze || paneCollapsed)
      ? (vw - PANE_W - CAL_RAIL_W) / renderScale   // the resting frame
      : null;
    offX = paneW;
    offY = 0;
    LEGACY_H = LOGICAL_H;
  } else {
    // Mobile (B32): the sheet IS the viewport at scale 1.
    LOGICAL_W = vw;
    LOGICAL_H = vh;
    renderScale = 1;
    offX = 0;
    offY = 0;
    LEGACY_H = REF_W * vh / vw;      // (B93)
  }
}

/* Publish the frame computeFrame chose. */
function applyFrame() {
  el.board.style.setProperty('--logical-w', LOGICAL_W + 'px');
  el.board.style.setProperty('--logical-h', LOGICAL_H + 'px');
  el.board.style.setProperty('--rs', renderScale);
  el.board.style.setProperty('--offx', offX + 'px');
  el.board.style.setProperty('--offy', offY + 'px');
  // Both sections size to their content (B47); a width change re-wraps them.
  updateBoardGeometry();
  // List panel height (B82), set before the capacity check measures #list-rows inside it.
  el.listView.style.setProperty('--list-panel-h', listPanelH() + 'px');
  // Re-derive each note's position, size and hit area (B64); the wrap cap reads stored fields and is re-asserted on x/scale/rw changes.
  noteEls.forEach((node, id) => {
    const note = noteRec(id);
    if (note) {
      placeNote(node, note);
      setHitInset(node, note);
    }
  });
  if (selected) updateSelectionUI();
  updateLinks();                     // (B91)
  // A resize must re-render and re-paginate the card budget; boards owns that.
  if (frameUi.frameReflow) frameUi.frameReflow();
}

/* B28/B80 keyboard deferral: while an editor inside the board has focus a layout
   change is REMEMBERED, never applied — the Android keyboard resizing the sheet
   would drag the page out from under the note and corrupt stored geometry. A
   rotation or fold is postponed; the held frame lands on focusout
   (interactions.js:onFocusOut). Desktop has no soft keyboard and is unguarded. */
export function deferLayoutIfEditing() {
  if (state.isDesktop || !editingInBoard()) return false;
  state.editVP.deferred = true;
  return true;
}

/* During an environment pass the squeeze/collapse setters must not lay out; the pass applies one frame. */
let envPass = false;
export function inEnvironmentPass(on) { envPass = on; }

function editingInBoard() {
  const a = document.activeElement;
  return !!(a && a.hasAttribute && a.hasAttribute('contenteditable') && el.board.contains(a));
}

/* Keyboard departure (B80): growth past the edit's floor by KB_HIDE_SLOP while the
   width is unchanged and the keyboard isn't still up means the keyboard is leaving:
   blur() commits and lands the deferred layout. A fold also grows the viewport,
   so blur is gated on width unchanged. */
function keyboardStillUp() {
  const vk = navigator.virtualKeyboard;
  return !!(vk && vk.boundingRect && vk.boundingRect.height > 0);
}

/* Reports whether the resize was consumed (frame held or editor blurred); anything else schedules the environment pass. */
export function onViewportResize() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  if (!state.isDesktop && editingInBoard()) {
    const w = vv ? vv.width : window.innerWidth;
    // window and visualViewport listeners carry one change; a repeated size must not read as a retraction.
    if (w === state.editVP.width && h === state.editVP.height) return true;
    const widthMoved = w !== state.editVP.width;   // a fold, never a keyboard
    state.editVP.width = w;
    state.editVP.height = h;
    if (h <= state.editVP.floor) { state.editVP.floor = h; state.editVP.deferred = true; return true; }
    if (h > state.editVP.floor + KB_HIDE_SLOP && !widthMoved && !keyboardStillUp()) {
      document.activeElement.blur(); return true;
    }
    state.editVP.deferred = true; return true;   // sub-threshold jitter, or a fold: keep holding
  }
  return false;
}

/* --- 5. Coordinate + caret helpers --- */
export const toLogical = (clientX, clientY) => {
  const x = (clientX - offX) / renderScale;
  const y = (clientY - offY) / renderScale;
  // Squeeze (R6): un-map x into the TRUE frame so a grab stamps coordinates that survive the squeeze lifting.
  return { x: frameUi.LOGICAL_W_TRUE ? x * (frameUi.LOGICAL_W_TRUE / LOGICAL_W) : x, y };
};

/* The calendar squeeze (R6): on wide the open panel's width is removed from the frame; every k changes with the frame (B64), so nothing is written. Export ignores the squeeze. */
export function setCalSqueeze(on) {
  if (calSqueeze === on) return;
  calSqueeze = on;
  if (state.current && !envPass) applyLayout();
}

/* B118: the pane collapse mirrors the squeeze; LOGICAL_W_TRUE holds the resting frame. */
export function setPaneCollapsed(collapsed) {
  if (paneCollapsed === collapsed) return;
  paneCollapsed = collapsed;
  if (state.current && !envPass) applyLayout();
}

/* The similarity transform (B64): ONE ratio k = min(W/rw, H/rh) maps x, y and size
   together, anchoring top-left. Stored geometry is never mutated by a viewport
   change (B21/B32); only rebaseNote folds k into storage, at grab.
   Screen uses noteK, export uses exportK (one law, B64). */
export const noteKFor = (n, frameW, frameH) =>
  Math.min(frameW / (n.rw || REF_W), frameH / n.rh);

export const noteK = (note) => noteKFor(note, LOGICAL_W, LOGICAL_H);
export const renderX  = (note) => note.x * noteK(note);
export const effScale = (note) => (note.scale || 1) * noteK(note);
export const renderY  = (note) => note.y * noteK(note);

/* A note's on-sheet seat: left, top and scale (B64). */
export function placeNote(node, note) {
  node.style.left = renderX(note) + 'px';
  node.style.top = renderY(note) + 'px';
  node.style.transform = 'scale(' + effScale(note) + ')';
}

export function rebaseNote(note) {
  // Fold k into the authored scale (B64): effScale before equals note.scale after; the folded scale may leave [MIN_SCALE, MAX_SCALE] (B40).
  const m = noteK(note);
  note.x = renderX(note);
  note.y = renderY(note);
  note.scale = (note.scale || 1) * m;  // ‖1 mirrors effScale: no NaN stored
  // Squeeze (R6): stamp the TRUE frame.
  note.rw = frameUi.LOGICAL_W_TRUE || LOGICAL_W;
  note.rh = LOGICAL_H;
  // Re-assert the wrap cap (it can widen when the height ratio binds, B64); a stale cap would snap wide at the drop.
  const node = noteEls.get(note.id);
  if (node) applyNoteWidth(node, note);
}

/* A note's text wraps only at the sheet's right edge (B39): (rw − x)/scale in
   authored units; frame-invariant (exportNoteBox reuses it); floored at NOTE_MIN_W. */
export const noteMaxW = (note) =>
  Math.max(NOTE_MIN_W, ((note.rw || REF_W) - note.x) / (note.scale || 1));

/* The cap lives on the note element; set it before anything measures offsetWidth (B7). */
export function applyNoteWidth(node, note) {
  node.style.setProperty('--note-max-w', noteMaxW(note) + 'px');
}

/* Sheet ends size to content from a floor (B47, UIUX §3.1/§3.2); CSS cannot step
   by lines or rows. Band closes at BAND_TOP + lines×BAND_LINE + BAND_GAP; shared
   by screen bandRuleY and exportRuleY. */
export const bandRuleYFor = (lines) => Math.round(BAND_TOP + lines * BAND_LINE + BAND_GAP);
function bandRuleY() {
  let lines = 2;                       // the two-line floor
  for (const key of ['components', 'requirements']) {
    const node = anchorEls[key];
    // No padding, so scrollHeight is whole line boxes.
    if (node) lines = Math.max(lines, Math.round(node.scrollHeight / BAND_LINE));
  }
  return bandRuleYFor(lines);
}

/* Parking Lot height: LOT_HEAD + max(LOT_FLOOR, sum of row offsetHeight) (UIUX §3.2, B73); capped at half the sheet, rest clipped. */
export const lotH = () => {
  let sum = 0;
  for (const node of lotEls.values()) sum += node.offsetHeight;
  return Math.min(
    LOT_HEAD + Math.max(LOT_FLOOR, Math.round(sum)),
    Math.round(LOGICAL_H * LOT_MAX_FRAC)
  );
};

/* Drilled list panel height (B82, UIUX §10): a third of window.innerHeight, not CSS vh, so the soft keyboard never moves it. Physical CSS px, outside the scaled board. */
const listPanelH = () => Math.round(window.innerHeight * LIST_PANEL_FRAC);

/* The one site that sets both sections' geometry; call it wherever their
   content changes. The board-action row rides the lot's top edge (B83), so its
   hit collar is set here too: only renderScale moves its physical size. */
export function updateBoardGeometry() {
  el.board.style.setProperty('--rule-y', bandRuleY() + 'px');
  el.board.style.setProperty('--lot-h', lotH() + 'px');
  // offsetHeight, not the rect: transform-independent, so LOGICAL units.
  el.board.style.setProperty('--card-bottom', anchorEls.title.offsetHeight + 'px');
  // Collar the tabs to the hit floor (UIUX §6, B7); +0.5 covers fractional-box rounding.
  el.boardActions.style.setProperty('--hit', (hitInset(el.boardActions, renderScale) + 0.5) + 'px');
}

/* UIUX §6/B7: expand a hit area to the floor without growing the visual frame. */
export function hitInset(node, k) {
  const physW = node.offsetWidth * k, physH = node.offsetHeight * k;   // logical x draw scale
  const floor = state.isDesktop ? HIT_FLOOR_DESKTOP : HIT_FLOOR;
  return Math.max(0, (floor - physW) / 2, (floor - physH) / 2) / (k || 1);
}

export function setHitInset(node, note) {
  node.style.setProperty('--hit', hitInset(node, effScale(note) * renderScale) + 'px');
}

export function placeCaretAtPoint(node, clientX, clientY) {
  let range = null;
  if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(clientX, clientY);
  else if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(clientX, clientY);
    if (p) { range = document.createRange(); range.setStart(p.offsetNode, p.offset); range.collapse(true); }
  }
  const sel = window.getSelection();
  sel.removeAllRanges();
  if (range && node.contains(range.startContainer)) { sel.addRange(range); }
  else { const r = document.createRange(); r.selectNodeContents(node); r.collapse(false); sel.addRange(r); }
}
export function caretToEnd(node) {
  const sel = window.getSelection(), r = document.createRange();
  r.selectNodeContents(node); r.collapse(false);
  sel.removeAllRanges(); sel.addRange(r);
}
