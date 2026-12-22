/* Keyboard and labelling contract (issue #511): every note, lot, link,
 * board and calendar act runs from keys alone, on both tiers, and every
 * editable region has a name. No mouse or touch call in this file: a pointer
 * would let a missing key path pass.
 *
 * Run: node test/a11y.js   (serve the repo root on 8000)
 */
'use strict';
const { ok, launch, newMobilePage, newDesktopPage, run } = require('./lib');

const at = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return a.id || a.className || a.tagName;
});
const notes = (page) => page.evaluate(() => state.current.notes.map((n) => ({ ...n })));
const tabTo = async (page, sel, key = 'Tab', max = 80) => {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(key);
    if (await page.evaluate((s) => document.activeElement.matches(s), sel)) return true;
  }
  return false;
};
const plainBoard = async (page) => {
  await page.evaluate(async () => { const b = newBoardRecord(); await idbPut(b); swapBoard(b.id); });
  await page.waitForFunction(() => state.current && !state.current.cal);
  await page.waitForTimeout(500);
};
const unnamed = (page) => page.evaluate(() =>
  [...document.querySelectorAll('[role="textbox"], input:not([hidden]), button')]
    .filter((n) => !(n.getAttribute('aria-label') || (n.tagName === 'BUTTON' && n.textContent.trim())))
    .map((n) => n.id || n.className));

async function board(page, tier) {
  await plainBoard(page);
  ok(`${tier}: the creation control is invisible until focused`, await page.evaluate(() =>
    getComputedStyle(document.querySelector('#key-note')).clipPath === 'inset(50%)'));
  ok(`${tier}: Tab reaches New note`, await tabTo(page, '#key-note'));
  ok(`${tier}: and it shows while focused, inside the viewport`, await page.evaluate(() => {
    const n = document.querySelector('#key-note'), r = n.getBoundingClientRect();
    return getComputedStyle(n).clipPath === 'none' && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  }));
  await page.keyboard.press('Enter');
  await page.keyboard.type('alpha');
  await page.keyboard.press('Escape');
  ok(`${tier}: Escape commits and rests on the note's frame`,
    (await notes(page))[0]?.text === 'alpha' && /^note /.test(await at(page)), await at(page));

  const n0 = (await notes(page))[0];
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const n1 = (await notes(page))[0];
  ok(`${tier}: arrows move the note, Shift moves it further`,
    Math.abs(n1.x - n0.x - 8) < 0.01 && Math.abs(n1.y - n0.y - 40) < 0.01, JSON.stringify([n0, n1]));
  for (let i = 0; i < 60; i++) await page.keyboard.press('Shift+ArrowLeft');
  ok(`${tier}: the sheet edge stops it`, (await notes(page))[0].x === 0);
  await page.keyboard.press('+');
  const up = (await notes(page))[0].scale;
  await page.keyboard.press('-');
  ok(`${tier}: + and - scale it`, up > n1.scale && Math.abs((await notes(page))[0].scale - n1.scale) < 1e-9);
  await page.waitForTimeout(500);
  ok(`${tier}: the move is stored`, await page.evaluate(async () =>
    (await idbGet(state.current.id)).notes[0].x === 0));

  await page.keyboard.press('Enter');
  await page.keyboard.type('!');
  ok(`${tier}: Enter edits, caret at the end`, (await notes(page))[0].text === 'alpha!');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  ok(`${tier}: Shift+Tab leaves a note (no trap)`,
    !(await page.evaluate(() => !!document.activeElement.closest('.note'))), await at(page));

  await tabTo(page, '#key-note');
  await page.keyboard.press('Enter');
  await page.keyboard.type('beta');
  await page.keyboard.press('Escape');
  ok(`${tier}: a second note opens clear of the first`, await page.evaluate(() => {
    const [a, b] = [...document.querySelectorAll('.note-text')].map((n) => n.getBoundingClientRect());
    return a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
  }));

  await page.keyboard.press('Shift+F10');
  ok(`${tier}: Shift+F10 opens the note menu`, await page.evaluate(() =>
    !document.querySelector('#menu').hidden && document.activeElement.textContent === 'Copy'));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  ok(`${tier}: Link arms with a keyboard hint`, await page.evaluate(() =>
    linkSource !== null && /Tab to another note/.test(document.querySelector('#toast').textContent)));
  const src = await page.evaluate(() => linkSource);
  let found = false;
  for (let i = 0; i < 40 && !found; i++) {
    await page.keyboard.press('Shift+Tab');
    found = await page.evaluate((s) => document.activeElement.matches('.note') && document.activeElement.dataset.id !== s, src);
  }
  await page.keyboard.press('Enter');
  ok(`${tier}: Enter on another note links it`, found &&
    await page.evaluate(() => (state.current.links || []).length === 1 && linkSource === null));
  await page.waitForTimeout(450);

  await page.keyboard.press('Delete');
  ok(`${tier}: Delete removes the focused note`, (await notes(page)).length === 1);
  await page.waitForTimeout(450);
  await page.keyboard.press('Control+z');
  ok(`${tier}: Ctrl+Z undoes while the toast is up`, (await notes(page)).length === 2 &&
    await page.evaluate(() => state.current.links.length === 1));
  await page.waitForTimeout(450);

  for (const [sel, name, key] of [['.note-tb-highlight', 'highlights', 'highlighted'], ['.note-clock', 'reminds', 'reminder']]) {
    await tabTo(page, sel);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(450);
    ok(`${tier}: the toolbar ${name} a note`, (await notes(page)).some((n) => n[key] === true));
  }
  await tabTo(page, '.note-tb-complete');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(450);          // the drop-guard (B81)
  ok(`${tier}: the toolbar completes a note`, (await notes(page)).some((n) => n.state === 'complete'));

  ok(`${tier}: Tab reaches New Parking Lot line`, await tabTo(page, '#key-lot'));
  await page.keyboard.press('Enter');
  await page.keyboard.type('why');
  await page.keyboard.press('Escape');
  ok(`${tier}: and writes one`, await page.evaluate(() => state.current.parkingLot[0]?.text === 'why'));
  if (tier === 'desktop') {              // the row's buttons are the desktop tier's
    await tabTo(page, '.lot-item .sel-complete');
    await page.keyboard.press('Enter');
    ok('desktop: a Parking Lot line completes from its own button',
      await page.evaluate(() => state.current.parkingLot[0].state === 'complete'));
  }
  ok(`${tier}: every field and button on the board is named`, (await unnamed(page)).length === 0,
    (await unnamed(page)).join(', '));
}

async function calendar(page, tier) {
  await page.keyboard.type('dentist');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.classList.contains('cal-note-text'), null, { timeout: 3000 }).catch(() => {});
  ok(`${tier}: a calendar note commits and keeps focus`, /cal-note-text/.test(await at(page)), await at(page));
  await page.keyboard.press('Enter');
  await page.keyboard.type('!');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  ok(`${tier}: Enter edits it again`, await page.evaluate(async () =>
    (await idbGetAll()).some((r) => r.next === 'dentist!')));
  await page.keyboard.press('Enter');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  ok(`${tier}: emptying a calendar note deletes it and rests on its day's +`, await page.evaluate(async () =>
    !(await idbGetAll()).some((r) => r.next === 'dentist!') && document.activeElement.matches('#cal-band-add')), await at(page));
  ok(`${tier}: Tab reaches the month's next arrow`, await tabTo(page, '.mo-nav[aria-label="Next month"]', 'Tab', 160));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  ok(`${tier}: paging the month keeps the place`, await page.evaluate(() =>
    document.activeElement.getAttribute('aria-label') === 'Next month'));
  ok(`${tier}: every calendar field and button is named`, (await unnamed(page)).length === 0,
    (await unnamed(page)).join(', '));
}

run(async () => {
  const browser = await launch();
  try { await Promise.all([(async () => {
    const { ctx, page, errors } = await newDesktopPage(browser);
    await page.waitForTimeout(800);
    await board(page, 'desktop');
    await tabTo(page, '#pane-rail');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const id = await page.evaluate(() => state.current.id);
    await tabTo(page, `.pane-card[data-id="${id}"]`);
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForTimeout(400);
    ok('desktop: Alt+Down moves a board to the next category and keeps focus',
      await page.evaluate((i) => catOf(state.current) === 'unsorted' && document.activeElement.dataset.id === i, id),
      await page.evaluate(() => catOf(state.current)));
    await tabTo(page, '.cat-add');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    ok('desktop: Enter on New board creates and opens one',
      await page.evaluate((i) => state.current.id !== i, id));
    await tabTo(page, '#cal-rail');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    await tabTo(page, '#cal-band-add');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await calendar(page, 'desktop');
    ok('desktop: no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  })(), (async () => {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.waitForTimeout(800);
    await board(page, 'mobile');
    await tabTo(page, '#action-boards');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    ok('mobile: the picker takes focus', await page.evaluate(() => document.activeElement.matches('.cat-button')));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    ok('mobile: the drilled category takes focus', await page.evaluate(() => document.activeElement.matches('.board-row')));
    await page.keyboard.press('Shift+F10');
    ok('mobile: Shift+F10 opens the board menu', await page.evaluate(() => !document.querySelector('#menu').hidden));
    await page.keyboard.press('Escape');
    const row = await page.evaluate(() => document.activeElement.dataset.id);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    ok('mobile: Enter opens a board from the list', !!row &&
      await page.evaluate((id) => !listOpen && state.current.id === id, row));
    await tabTo(page, '#action-calendar');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    ok('mobile: the board behind the calendar is out of the tab order',
      await page.evaluate(() => document.querySelector('#board-view').inert));
    await tabTo(page, '#cal-band-add');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await calendar(page, 'mobile');
    await tabTo(page, '#cal-back');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    ok('mobile: Go Back returns the board to the tab order',
      await page.evaluate(() => !document.querySelector('#board-view').inert && !state.calOpen));
    ok('mobile: no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  })()]); } finally { await browser.close(); }
});
