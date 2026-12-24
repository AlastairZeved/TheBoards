/* --- 10. Long-press menu --- */
import { COPY, GLYPH, el, histPush, noteRec, state } from './state.js';
import { beginLink, completeSurfaced, copyNoteTexts, linkSource, surfacedMap } from './render.js';
import { commitAction, editNoteTitle, isEditing } from './interactions.js';
import { exportAllJson, exportBoardPdf, importBoardsJson } from './export.js';
import { goToList, listOpen, lotMenuOpen, returnToBoard, showCal, swapBoard } from './boards.js';

export let menuOpen = false;
let menuKeyHandler = null, menuOutsideHandler = null;
export let menuReturnFocus = false;         // true only inside closeMenu's synchronous focus return

/* Note menu: Copy, Title, Link; a surfaced echo has Complete / Go to Board. */
export function openMenuFor(target, clientX, clientY) {
  if (target.type !== 'note') return;   // anchors (B92), lot and canvas have no menu
  const id = target.node.dataset.id;
  const note = noteRec(id);
  // Surfaced echo (B109): Complete acts on the source board, Go to Board swaps; no Link (it arms against state.current).
  const surf = !note && surfacedMap.get(id);
  const items = [];
  if (surf) {
    items.push({ label: COPY.complete, glyph: GLYPH.complete, action: () => completeSurfaced(id) });
    items.push({ label: COPY.gotoBoard, glyph: GLYPH.boards, action: () => swapBoard(surf.boardId) });
    buildMenu(items, clientX, clientY);
    return;
  }
  if (!note) return;                    // a stale id (the record was discarded mid-press)
  // Copy (B114), first; not raw — it commits under the drop-guard and copies a live multi-selection.
  items.push({ label: COPY.copy, glyph: GLYPH.copy, action: () => copyNoteTexts(id) });
  // Title (B120): Add or Edit; raw (B81) since entering edit is navigation.
  items.push({ label: note.title ? COPY.editTitle : COPY.addTitle,
               glyph: GLYPH.title, action: () => editNoteTitle(target.node), raw: true });
  // Link (B91): arms link mode; raw (B81), arming is navigation.
  items.push({ label: COPY.link, glyph: GLYPH.link, action: () => beginLink(id), raw: true });
  buildMenu(items, clientX, clientY);
}

/* The board-action row (B83): flat tabs above the Parking Lot; anchors carry no menu (B92). */

/* Fill a tab with its drawn mark (UIUX §13.3) and label. */
export function fillBoardAction(btn, glyph, label) {
  const g = document.createElement('span');
  g.className = 'glyph'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = glyph;
  const l = document.createElement('span'); l.className = 'label'; l.textContent = label;
  btn.append(g, l);
}
/* Toggle wears the act it will perform (B43/B71): "All" on the board, "This board" in the list; only the label flips. */
export function syncBoardActions() {
  const away = listOpen || lotMenuOpen;
  const l = el.actionBoards.querySelector('.label');
  if (l) l.textContent = away ? COPY.thisBoard : COPY.calBoardTab;
}

/* Context-menu position; a keyboard summon fires at 0,0, so fall back to the target's centre. */
export function menuPoint(ev, node) {
  if (ev.clientX || ev.clientY) return { x: ev.clientX, y: ev.clientY };
  const r = node.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function buildMenu(items, clientX, clientY) {
  closeMenu();
  el.menu.textContent = '';
  const buttons = [];
  for (const it of items) {
    if (it.sep) { const s = document.createElement('div'); s.className = 'sep'; el.menu.appendChild(s); continue; }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    if (it.danger) b.className = 'danger';
    // Drawn marks (UIUX §13.3): GLYPH holds app-owned SVG markup, not text.
    const g1 = document.createElement('span'); g1.className = 'glyph'; g1.setAttribute('aria-hidden', 'true'); g1.innerHTML = it.glyph;
    const lb = document.createElement('span'); lb.textContent = it.label;
    b.appendChild(g1); b.appendChild(lb);
    // Click closes and acts under the drop-guard; raw items (Link, Title) skip it (B81).
    b.addEventListener('click', () => {
      if (it.raw) { closeMenu(); it.action(); }
      else commitAction(() => { closeMenu(); it.action(); });
    });
    el.menu.appendChild(b); buttons.push(b);
  }
  el.menu.hidden = false;
  // Position adjacent to the press point, flipped to stay on-viewport.
  const mw = el.menu.offsetWidth, mh = el.menu.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight, pad = 8;
  let x = clientX, y = clientY + 8;
  if (x + mw > vw - pad) x = clientX - mw;
  if (x < pad) x = pad;
  if (y + mh > vh - pad) y = clientY - mh - 8;
  if (y < pad) y = pad;
  el.menu.style.left = x + 'px';
  el.menu.style.top = y + 'px';
  requestAnimationFrame(() => el.menu.classList.add('show'));
  menuOpen = true;
  if (buttons[0]) buttons[0].focus();

  menuKeyHandler = (ev) => {
    // Escape pops only the menu (B91); stopPropagation keeps the desktop grammar from clearing a selection.
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeMenu(); }
    else if (ev.key === 'Tab') {                        // trap focus while open
      ev.preventDefault();
      const i = buttons.indexOf(document.activeElement);
      const next = ev.shiftKey ? (i <= 0 ? buttons.length - 1 : i - 1) : (i + 1) % buttons.length;
      buttons[next].focus();
    } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      const i = Math.max(0, buttons.indexOf(document.activeElement));
      const next = ev.key === 'ArrowDown' ? (i + 1) % buttons.length : (i <= 0 ? buttons.length - 1 : i - 1);
      buttons[next].focus();
    }
  };
  document.addEventListener('keydown', menuKeyHandler, true);
  // Dismissal is inert (B30): capture-phase, and swallowTap drops the closing press.
  menuOutsideHandler = (ev) => {
    if (el.menu.contains(ev.target)) return;
    if (el.board.contains(ev.target)) {
      state.swallowTap = true;
      setTimeout(() => { state.swallowTap = false; }, 0);   // never outlives this press
    }
    closeMenu();
  };
  setTimeout(() => document.addEventListener('pointerdown', menuOutsideHandler, true), 0);
}

export function closeMenu() {
  if (!menuOpen && el.menu.hidden) return;
  el.menu.classList.remove('show');
  el.menu.hidden = true;
  menuOpen = false;
  if (menuKeyHandler) document.removeEventListener('keydown', menuKeyHandler, true);
  if (menuOutsideHandler) document.removeEventListener('pointerdown', menuOutsideHandler, true);
  menuKeyHandler = menuOutsideHandler = null;
  if (state.menuInvoker) {
    const m = state.menuInvoker; state.menuInvoker = null;
    // focus() fires focusin synchronously; the flag scopes the exemption to this call.
    menuReturnFocus = true; m.focus(); menuReturnFocus = false;
  }
}


/* Region init, called from boot(). */
export function registerMenus() {
  fillBoardAction(el.actionBoards, GLYPH.boards, COPY.calBoardTab);
  fillBoardAction(el.actionExport, GLYPH.export, COPY.export);
  fillBoardAction(el.actionImport, GLYPH.import, COPY.import);
  fillBoardAction(el.actionCalendar, GLYPH.calendar, COPY.calendar);

  /* Calendar exit row (B151): text alone; fill at boot so the button is operable. */
  fillBoardAction(el.calBack, '', COPY.calBack);
  // Today wears no mark (B148): text-only, so its glyph span is empty.
  fillBoardAction(el.calToday, '', COPY.calToday);
  fillBoardAction(el.paneCollapse, '', COPY.paneCollapse);

  /* All Boards is pure navigation: raw, no commitAction (B81). */
  el.actionBoards.addEventListener('click', () => {
    if (listOpen || lotMenuOpen) returnToBoard();
    else goToList();
  });

  /* Export choice (B92): the tab opens the menu; file-producing leaves take the drop-guard (B81). */
  el.actionExport.addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    buildMenu([
      { label: COPY.exportPdf, glyph: GLYPH.export, action: () => exportBoardPdf(state.current) },
      { label: COPY.exportJson, glyph: GLYPH.boards, action: exportAllJson },
    ], r.left, r.bottom);
  });

  /* Import opens the hidden file picker; reset first so the same file fires change again. */
  el.actionImport.addEventListener('click', () => {
    commitAction(() => {
      el.importFile.value = '';
      el.importFile.click();
    });
  });
  el.importFile.addEventListener('change', () => {
    const file = el.importFile.files && el.importFile.files[0];
    if (file) importBoardsJson(file);
  });

  /* Calendar is the fourth mobile tab (B95); wide enters through the standing rail (B99). */
  el.actionCalendar.addEventListener('click', () => {
    if (state.calOpen) return;
    // Mobile pushes history so the OS back gesture returns (B9); B124 embed uses replaceState.
    if (state.isWide) { showCal(); return; }
    histPush({ v: 'cal' });
    showCal();
  });

  /* Tabs are focusable inside #board; swallow keys the desktop grammar would act on, so Delete can't reach a selected note. */
  el.boardActions.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Delete' && e.key !== 'Backspace') return;
    e.stopPropagation();
    if (e.repeat) e.preventDefault();
  });

  /* Desktop right-click opens the note menu; anchors, canvas, lot rows and editing notes keep the native menu. */
  el.board.addEventListener('contextmenu', (ev) => {
    if (!state.isDesktop) return;                           // off desktop, long-press arms Link
    if (linkSource) { ev.preventDefault(); return; }  // already arming: left-click a note to finish
    const noteNode = ev.target.closest('.note');
    if (!noteNode || isEditing(ev.target)) return;    // non-note / text edit keeps the native menu
    ev.preventDefault();
    const { x, y } = menuPoint(ev, noteNode);
    // No menuInvoker: closeMenu's focus return would stray-select the source note via the focusin rule.
    openMenuFor({ type: 'note', node: noteNode }, x, y);
  });
}