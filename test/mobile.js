const { URL, ok, summary, launch, tap, tapWithMove, touchDragTo, newMobilePage, newDesktopPage, waitBoard, withErrors, run } = require('./lib');
const fs = require('fs');
// Point at a specific Chromium with CHROMIUM_PATH; otherwise Playwright's own.


// reopen() puts the board under test back on the sheet after a reload (by id or title).
async function reopen(page, idOrTitle) {
  await page.reload();
  await page.waitForTimeout(600);
  await page.evaluate(async (k) => {
    if (state.current && (state.current.id === k || state.current.title === k)) return;
    const b = (await idbGetAll()).find(r => r.title !== undefined && (r.id === k || r.title === k));
    if (b) swapBoard(b.id);
  }, idOrTitle);
  await page.waitForTimeout(700);          // SWAP_MS + render
}


// Real CDP touch helpers: tap, and press-and-drag stopping with the finger down so mid-drag state can be asserted.
const noteCount = page => page.evaluate(() => document.querySelectorAll('.note').length);
const activeIsNoteText = page => page.evaluate(() =>
  !!document.activeElement && document.activeElement.classList.contains('note-text'));

// Issue #281: count effective layout applications by wrapping #board.style.setProperty('--logical-w'); each record carries the tier.
const countPasses = page => page.evaluate(() => {
  const board = document.querySelector('#board');
  window.__passes = [];
  const orig = board.style.setProperty.bind(board.style);
  board.style.setProperty = (p, v) => {
    if (p === '--logical-w') {
      window.__passes.push({ w: String(v), wide: state.isWide, vw: innerWidth, vh: innerHeight });
    }
    return orig(p, v);
  };
});
const clearPasses = page => page.evaluate(() => { window.__passes.length = 0; });
const passes = page => page.evaluate(() => window.__passes.slice());
const logicalW = page => page.evaluate(() =>
  getComputedStyle(document.querySelector('#board')).getPropertyValue('--logical-w').trim());

// Mobile All-Boards is a 2x2 category picker (B74) with per-category drilled screens (#list-view); openCat opens a category the way a tap would.
async function openCat(page, cat) {
  await page.evaluate((c) => { if (!listOpen) goToList(); drillCat(c); }, cat);
  await page.waitForTimeout(300);
}

run(async () => {
  const browser = await launch();

  // ---- 1. mobile mode is actually active -----------------------------------
  console.log('\n[1] Mobile mode detection');
  {
    const { ctx, page } = await newMobilePage(browser);
    const desktop = await page.evaluate(() => document.documentElement.classList.contains('desktop'));
    ok('isDesktop is false (mobile branch under test)', desktop === false, 'desktop=' + desktop);
    await ctx.close();
  }

  // ---- 2. tap creates a note INSTANTLY and focuses it -----------------------
  console.log('\n[2] Tap empty canvas -> instant note + focus (B27)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 500);
    await page.waitForTimeout(50);           // capture is immediate — no window at all
    const n = await noteCount(page);
    ok('note exists within 50ms', n === 1, 'count=' + n);
    ok('.note-text has focus', await activeIsNoteText(page));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    // typing lands and survives a reload
    await page.keyboard.type('hello board');
    await tap(page, 200, 250);               // blur onto other paper
    await page.waitForTimeout(300);
    const cur = await page.evaluate(() => state.current.id);
    await reopen(page, cur);
    const txt = await page.evaluate(() => [...document.querySelectorAll('.note-text')].map(n => n.textContent));
    ok('text persisted across reload', txt.includes('hello board'), JSON.stringify(txt));
    await ctx.close();
  }

  // ---- 3. long press on empty canvas: no crash, note created ---------------
  console.log('\n[3] Long-press empty canvas (700ms) -> note, no crash');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 500, 700);
    await page.waitForTimeout(100);
    const n = await noteCount(page);
    ok('exactly one note created', n === 1, 'count=' + n);
    ok('no page errors (was TypeError on rec.state)', errors.length === 0, errors.join(' | '));
    ok('no menu opened', await page.evaluate(() => document.querySelector('#menu').hidden !== false));
    await ctx.close();
  }

  // ---- 4. slop threshold ---------------------------------------------------
  console.log('\n[4] Touch slop (MOVE_THRESHOLD 16)');
  {
    const { ctx, page } = await newMobilePage(browser);
    await tapWithMove(page, 200, 500, 12, 0);
    await page.waitForTimeout(80);
    ok('12px roll still creates a note', (await noteCount(page)) === 1, 'count=' + await noteCount(page));
    await ctx.close();
  }
  {
    const { ctx, page } = await newMobilePage(browser);
    await tapWithMove(page, 200, 500, 40, 0);
    await page.waitForTimeout(80);
    ok('40px drag creates nothing', (await noteCount(page)) === 0, 'count=' + await noteCount(page));
    await ctx.close();
  }

  // ---- 5. rapid double tap -> second tap only dismisses (issue #41) --------
  console.log('\n[5] Impatient double-tap');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 150, 450);
    await tap(page, 250, 550);
    await page.waitForTimeout(150);
    const n = await noteCount(page);
    ok('the empty first note is discarded, no second one created', n === 0, 'count=' + n);
    ok('nothing holds focus (keyboard dismissed)', !(await activeIsNoteText(page)));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 6. landmine purge ---------------------------------------------------
  console.log('\n[6] Whitespace-only husk is swept and leaves no dead zone');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // Seed a whitespace-only note directly into IDB, then reload.
    await page.evaluate(() => new Promise((res, rej) => {
      const rq = indexedDB.open('boards-db');
      rq.onsuccess = () => {
        const db = rq.result;
        const store = db.transaction('boards', 'readwrite').objectStore('boards');
        const all = store.getAll();
        all.onsuccess = () => {
          // B108's day board shares the store now; the husk belongs to the
          // plain board the pre-B108 boot opened (getAll is key-ordered, so
          // result[0] is ambiguous across the two).
          const b = all.result.find(r => !r.cal) || all.result[0];
          b.notes.push({ id: 'husk-1', text: '   ', x: 300, y: 500, rw: 900, rh: 1000, scale: 1, state: 'active' });
          const put = store.put(b);
          put.onsuccess = () => res(b.id);
          put.onerror = () => rej(put.error);
        };
        all.onerror = () => rej(all.error);
      };
      rq.onerror = () => rej(rq.error);
    }));
    // B8/B31's sweep heals a husk when its board is DRAWN — pre-B108 boot drew
    // it, B108's landing draws the day board, so reopen draws the plain board.
    await reopen(page, await page.evaluate(async () =>
      (await idbGetAll()).find(r => r.title !== undefined && !r.cal).id));
    await page.waitForTimeout(500);        // the sweep's debounced save
    const inDom = await page.evaluate(() => !!document.querySelector('[data-id="husk-1"]'));
    ok('husk absent from DOM after boot', inDom === false);
    const inData = await page.evaluate(() => new Promise(res => {
      const rq = indexedDB.open('boards-db');
      rq.onsuccess = () => {
        const all = rq.result.transaction('boards', 'readonly').objectStore('boards').getAll();
        all.onsuccess = () => res(all.result.some(b => b.notes.some(n => n.id === 'husk-1')));
      };
    }));
    ok('husk purged from storage', inData === false);
    // its former patch of paper is live again
    const before = await noteCount(page);
    // rw/rh 900x1000 -> css 300*384/900 = 128 , 500*846/1000 = 423 (B32 renderY)
    await tap(page, 128, 423);
    await page.waitForTimeout(80);
    ok('tap on its former location creates a note', (await noteCount(page)) === before + 1);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 7. keyboard-shrink: layout held still while editing ----------------
  console.log('\n[7] Viewport shrink during edit (keyboard proxy)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // Low on the sheet, where clipping bit — but above the lot, which occupies
    // y 724-846 at this viewport (full-bleed two-row floor, B47).
    await tap(page, 200, 560);
    await page.waitForTimeout(80);
    ok('note created low on the sheet', (await noteCount(page)) === 1);
    await countPasses(page);
    const before = await page.evaluate(() =>
      getComputedStyle(document.querySelector('#board')).getPropertyValue('--logical-h'));
    await page.setViewportSize({ width: 384, height: 450 });   // "keyboard up"
    await page.waitForTimeout(200);
    const during = await page.evaluate(() =>
      getComputedStyle(document.querySelector('#board')).getPropertyValue('--logical-h'));
    ok('--logical-h unchanged while editing', before === during, before + ' -> ' + during);
    ok('note still present', (await noteCount(page)) === 1);
    ok('editor still focused (no flap)', await activeIsNoteText(page));
    // B152 (#360): blur with the room still shrunken holds the frame; it lands when the room is restored, asserted by application count.
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    const heldAfter = await page.evaluate(() => ({
      lh: getComputedStyle(document.querySelector('#board')).getPropertyValue('--logical-h'),
      deferred: state.editVP.deferred,
    }));
    ok('blur with the room still shrunken holds the frame (B152)', heldAfter.lh === during, during + ' -> ' + heldAfter.lh);
    ok('...the deferral survives for the restore', heldAfter.deferred === true);
    clearPasses(page);
    await page.setViewportSize({ width: 384, height: 846 });   // the keyboard's retraction
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => ({
      passes: window.__passes.length,
      deferred: state.editVP.deferred,
    }));
    ok('the restored room lands the deferred layout as ONE application (B152)', after.passes === 1, JSON.stringify(after));
    ok('...and the deferral is discharged', after.deferred === false);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 8. a note's actions live on its toolbar; long-press opens no menu ----
  console.log('\n[8] Mobile: first tap selects (toolbar, no keyboard), second tap edits at the end (B84, B90)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 400);
    await page.waitForTimeout(60);
    await page.keyboard.type('real note');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const r = document.querySelector('.note').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    // First tap on mobile selects a note (toolbar, no keyboard, no edit, B90).
    await tap(page, box.x, box.y);
    await page.waitForTimeout(200);
    // The engaged note shows its toolbar via the .engaged class, not by editing.
    const tb = await page.evaluate(() => {
      const note = document.querySelector('.note');
      const bar = note.querySelector('.note-toolbar');
      const btns = [...document.querySelectorAll('.note-tb-btn')];
      const bg = el => getComputedStyle(el).backgroundColor;
      return {
        engaged: note.classList.contains('engaged'),
        visible: bar ? getComputedStyle(bar).visibility === 'visible' : false,
        editing: document.activeElement === note.querySelector('.note-text'),
        labels: btns.map(b => b.getAttribute('aria-label')),
        lastIsDelete: btns.length ? btns[btns.length - 1].classList.contains('note-tb-delete') : false,
        deleteBg: document.querySelector('.note-tb-delete') ? bg(document.querySelector('.note-tb-delete')) : '',
        completeBg: document.querySelector('.note-tb-complete') ? bg(document.querySelector('.note-tb-complete')) : '',
        highlightBg: document.querySelector('.note-tb-highlight') ? bg(document.querySelector('.note-tb-highlight')) : '',
      };
    });
    ok('the first tap engages the note and shows its toolbar (B90)', tb.engaged && tb.visible, JSON.stringify(tb));
    ok('the first tap does not open the keyboard — no edit yet (B90)', !tb.editing);
    // B43 order on the row (B84); Copy re-homed to the long-press menu (B114);
    // Remind joined per issue #240: Complete · Highlight · Remind · Delete.
    ok('toolbar is Complete · Highlight · Remind · Delete', tb.labels.length === 4 &&
       /Complete/.test(tb.labels[0]) && /Highlight/.test(tb.labels[1]) &&
       /Remind/.test(tb.labels[2]) && /Delete/.test(tb.labels[3]), JSON.stringify(tb.labels));
    ok('Delete is last and distinct — the --danger fill, not the frame fill',
       tb.lastIsDelete && tb.deleteBg !== tb.completeBg,
       JSON.stringify({ last: tb.lastIsDelete, del: tb.deleteBg, comp: tb.completeBg }));
    // Highlight's identity fill is fixed amber (B85; --tab-highlight per B127).
    ok('Highlight wears the fixed --tab-highlight fill (B85/B127)', tb.highlightBg === 'rgb(231, 202, 66)', tb.highlightBg);
    const rot = await page.evaluate(() => {
      const board = document.getElementById('board');
      const prev = board.dataset.cat;
      board.dataset.cat = 'idea';            // a green board: --frame rotates, the identity fill does not
      const bg = s => getComputedStyle(document.querySelector(s)).backgroundColor;
      const out = { hi: bg('.note-tb-highlight'), comp: bg('.note-tb-complete') };
      board.dataset.cat = prev;
      return out;
    });
    ok('the identity fill stays fixed while Complete follows the board (B85/B127)',
       rot.hi === 'rgb(231, 202, 66)' && rot.comp === 'rgb(179, 210, 195)',
       JSON.stringify(rot));
    // Notes carry no Export (that is board-level, on the anchor menu).
    ok('the note toolbar has no Export', !tb.labels.some(l => /Export/i.test(l)), JSON.stringify(tb.labels));
    ok('the note survived, unduplicated', (await noteCount(page)) === 1, 'count=' + await noteCount(page));
    ok('no menu is open anywhere', await page.evaluate(() => document.querySelector('#menu').hidden !== false));

    // The SECOND tap on the engaged note edits it — keyboard up, caret at the END (B90).
    await tap(page, box.x, box.y);
    await page.waitForTimeout(120);
    ok('the second tap enters edit (keyboard up)', await activeIsNoteText(page));
    await page.keyboard.type('!');
    await page.waitForTimeout(80);
    ok('the caret lands at the end of the text (B90)',
       (await page.evaluate(() => document.querySelector('.note-text').textContent)) === 'real note!',
       await page.evaluate(() => document.querySelector('.note-text').textContent));

    // A whitespace-only note shows its row; completing it no-ops after the pre-act blur discards it (B8, B84).
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(150);
    await tap(page, 300, 620);                            // a second note on clear canvas
    await page.waitForTimeout(80);
    await page.keyboard.type('   ');                      // whitespace only
    await page.waitForTimeout(120);
    const wcp = await page.evaluate(() => {
      const b = document.querySelector('.note:focus-within .note-tb-complete');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (wcp) { await tap(page, wcp.x, wcp.y); await page.waitForTimeout(250); }
    ok('Completing a whitespace note discards it without crashing (B84)',
       errors.length === 0 && (await noteCount(page)) === 1,
       'errors=[' + errors.join('|') + '] count=' + await noteCount(page));

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 9. anchors + parking lot still capture ------------------------------
  console.log('\n[9] Anchor and Parking Lot capture');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // B108 lands boot on today's linked board; this block renames whatever is
    // open, so it runs on a plain board (a linked board's title is the species).
    await page.evaluate(async () => {
      const b = (await idbGetAll()).find(r => r.title !== undefined && !r.cal);
      if (b && b.id !== state.current.id) swapBoard(b.id);
    });
    await page.waitForTimeout(500);
    const t = await page.evaluate(() => {
      const r = document.querySelector('#anchor-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, t.x, t.y);
    await page.waitForTimeout(60);
    ok('anchor focused instantly', await page.evaluate(() =>
      document.activeElement && document.activeElement.classList.contains('anchor')));
    await page.keyboard.type('Board title');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(150);
    const lot = await page.evaluate(() => {
      const r = document.querySelector('#lot').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height - 12 };
    });
    await tap(page, lot.x, lot.y);
    await page.waitForTimeout(60);
    ok('lot line focused instantly', await page.evaluate(() =>
      document.activeElement && document.activeElement.classList.contains('lot-text')));
    await page.keyboard.type('a lot line');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    const cur = await page.evaluate(() => state.current.id);
    await reopen(page, cur);
    const state = await page.evaluate(() => ({
      title: document.querySelector('#anchor-title').textContent,
      lot: [...document.querySelectorAll('.lot-text')].map(n => n.textContent),
    }));
    ok('anchor text persisted', state.title === 'Board title', JSON.stringify(state));
    ok('lot line persisted', state.lot.includes('a lot line'), JSON.stringify(state));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 9b. section headers are permanent (B33, issue #38) ------------------
  console.log('\n[9b] Components/Requirements headers survive content');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    for (const [sel, text] of [['#anchor-components', 'widget'], ['#anchor-requirements', 'must ship']]) {
      const p = await page.evaluate(s => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, sel);
      await tap(page, p.x, p.y);
      await page.waitForTimeout(60);
      await page.keyboard.type(text);
      await page.evaluate(() => document.activeElement.blur());
      await page.waitForTimeout(150);
    }
    const labels = await page.evaluate(() => [...document.querySelectorAll('.band-label')].map(n => {
      const r = n.getBoundingClientRect();
      return { text: n.textContent, w: r.width, h: r.height };
    }));
    ok('both headers still rendered', labels.length === 2, JSON.stringify(labels));
    ok('headers still read Components / Requirements',
      labels.map(l => l.text).join('|') === 'Components|Requirements', JSON.stringify(labels));
    ok('headers still have a box', labels.every(l => l.w > 0 && l.h > 0), JSON.stringify(labels));
    ok('anchors captured the text', await page.evaluate(() =>
      document.querySelector('#anchor-components').textContent === 'widget' &&
      document.querySelector('#anchor-requirements').textContent === 'must ship'));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 9c. Headers no longer chase a grown title (B38, issue #51) ---
  // Labels sit under the rule; growing the title grows the card, never the headers.
  console.log('\n[9c] A three-line title grows the card, not the headers');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // B108 lands boot on today's linked board; swap to a plain board first (B133).
    await page.evaluate(async () => {
      const b = (await idbGetAll()).find(r => r.title !== undefined && !r.cal);
      if (b && b.id !== state.current.id) swapBoard(b.id);
    });
    await page.waitForTimeout(500);
    const p = await page.evaluate(() => {
      const r = document.querySelector('#anchor-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, p.x, p.y);
    await page.waitForTimeout(60);
    // Issue #49's board plus a clause: the card's floor (rule-y + 22 = 83 on a
    // blank band, B76) covers a few lines, so growth needs a longer title.
    await page.keyboard.type('LinkedIn Learnings To Do Before The Quarterly Review Lands');
    await page.waitForTimeout(120);
    const g = await page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect();
      const q = s => { const r = document.querySelector(s).getBoundingClientRect();
                       return { top: r.top - b.top, bottom: r.bottom - b.top, height: r.height,
                                left: r.left - b.left, right: r.right - b.left }; };
      const anchorBottom = Math.max(...[...document.querySelectorAll('.band-zone .anchor')]
        .map(n => n.getBoundingClientRect().bottom - b.top));
      return { sheetH: b.height, card: q('#anchor-title'), lot: q('#lot'), anchorBottom,
               rule: q('#band-rule'),
               compLabel: q('#zone-components .band-label'),
               reqLabel: q('#zone-requirements .band-label') };
    });
    // A short title no longer exercises growth; the law under test is B38's.
    ok('the title grew the card past its minimum', g.card.height > g.rule.top + 22 + 1,
      JSON.stringify([g.card.height, g.rule.top]));
    ok('the headers hang on the rule, not chasing the grown card (B76)',
      Math.abs(g.compLabel.top - g.rule.top) < 1 &&
      Math.abs(g.reqLabel.top - g.rule.top) < 1,
      JSON.stringify([g.compLabel.top, g.reqLabel.top, g.rule.top]));
    ok('the headers still clear the compartment horizontally',
      g.compLabel.right <= g.card.left + 0.5 && g.reqLabel.left >= g.card.right - 0.5,
      JSON.stringify([g.compLabel.right, g.card.left, g.card.right, g.reqLabel.left]));
    // The grown card must not eat the board: floor measured off the card and side anchors.
    const free = (g.lot.top - Math.max(g.card.bottom, g.anchorBottom)) / g.sheetH;
    ok('free canvas is still >=64% of the sheet', free >= 0.64, (free * 100).toFixed(1) + '%');
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 10. sustained capture session: no lost taps -------------------------
  console.log('\n[10] Sustained capture (10 notes, mixed hold times)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // Rows 120 apart so taps land on bare canvas, clear of furniture and the lot band.
    const pts = [[80,180],[300,180],[80,300],[300,300],[80,420],[300,420],[80,540],[300,540],[190,360],[190,480]];
    for (let i = 0; i < pts.length; i++) {
      await tap(page, pts[i][0], pts[i][1], i % 3 === 0 ? 600 : 40);   // some are long-presses
      await page.waitForTimeout(40);
      await page.keyboard.type('n' + i);
      await page.waitForTimeout(30);
      // Tap away to dismiss before the next capture (issue #41): a tap onto a
      // new spot while this one is still focused now only deselects it.
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.waitForTimeout(20);
    }
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(400);
    const texts = await page.evaluate(() => [...document.querySelectorAll('.note-text')].map(n => n.textContent).sort());
    ok('all 10 taps captured a note', texts.length === 10, 'got ' + texts.length + ': ' + JSON.stringify(texts));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 11. 1:1 sheet geometry: the furniture is legible (B32, issue #37) ----
  console.log('\n[11] 1:1 sheet + furniture geometry (B32)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    const geo = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('#board'));
      const r = s => document.querySelector(s).getBoundingClientRect();
      const titleStyle = getComputedStyle(document.querySelector('#anchor-title'));
      return {
        rs: cs.getPropertyValue('--rs').trim(),
        lw: cs.getPropertyValue('--logical-w').trim(),
        lh: cs.getPropertyValue('--logical-h').trim(),
        titleFont: titleStyle.fontSize,
        compFont: getComputedStyle(document.querySelector('#anchor-components')).fontSize,
        title: r('#anchor-title'), comp: r('#anchor-components'),
        req: r('#anchor-requirements'), lot: r('#lot'), board: r('#board'),
        rule: r('#band-rule'),
        titleBorderTop: titleStyle.borderTopWidth, titleBorderLeft: titleStyle.borderLeftWidth,
        anchorBottom: Math.max(...[...document.querySelectorAll('.band-zone .anchor')]
          .map(n => n.getBoundingClientRect().bottom)),
      };
    });
    ok('renderScale is 1', geo.rs === '1', 'rs=' + geo.rs);
    ok('sheet width is the viewport', geo.lw === '384px', geo.lw);
    ok('sheet height is the viewport', geo.lh === '846px', geo.lh);
    // Declared sizes reach the screen, not ~43% of them. The title sets at the
    // header size now that the card carries the hierarchy (B33).
    ok('title renders at 15px', geo.titleFont === '15px', geo.titleFont);
    ok('Components renders at 15px', geo.compFont === '15px', geo.compFont);
    ok('title card is 37.7778% of the sheet', Math.abs(geo.title.width - 145.1) < 1, String(geo.title.width));
    ok('three-across header preserved',
      geo.comp.right <= geo.title.left && geo.title.right <= geo.req.left,
      JSON.stringify([geo.comp.right, geo.title.left, geo.title.right, geo.req.left]));
    // B47: band content → rule; B76: header hangs below the rule as a tab.
    const labels = await page.evaluate(() => {
      const sheet = document.querySelector('#board').getBoundingClientRect();
      const card = document.querySelector('#anchor-title').getBoundingClientRect();
      const gut = document.querySelector('#band-rule').getBoundingClientRect();
      return [...document.querySelectorAll('.band-label')].map(n => {
        const r = n.getBoundingClientRect();
        return { text: n.textContent, top: r.top, bottom: r.bottom,
                 left: r.left, right: r.right,
                 zone: n.closest('.band-zone').id,
                 cardLeft: card.left, cardRight: card.right,
                 ruleTop: gut.top, gutL: gut.left, gutR: gut.right,
                 sheetR: sheet.right, clipped: n.scrollWidth > Math.ceil(r.width),
                 fontSize: getComputedStyle(n).fontSize,
                 bg: getComputedStyle(n).backgroundColor };
      });
    });
    ok('the tab hangs below the rule, top edge on it (B76)',
      labels.every(l => Math.abs(l.top - l.ruleTop) < 1),
      JSON.stringify(labels.map(l => [l.text, l.top, l.ruleTop])));
    ok('the tab is filled in the rule\'s own colour, --frame (B76)',
      labels.every(l => l.bg === 'rgb(105, 142, 191)'),
      JSON.stringify(labels.map(l => [l.text, l.bg])));
    ok('labels clear the compartment horizontally',
      labels.every(l => l.zone === 'zone-components'
        ? l.right <= l.cardLeft + 0.5 : l.left >= l.cardRight - 0.5),
      JSON.stringify(labels.map(l => [l.text, l.zone, l.left, l.right, l.cardLeft, l.cardRight])));
    ok('labels render at 13px (B54)', labels.every(l => l.fontSize === '13px'),
      JSON.stringify(labels.map(l => [l.text, l.fontSize])));
    ok('band labels are not clipped', labels.every(l => !l.clipped),
      JSON.stringify(labels.map(l => [l.text, l.clipped])));
    ok('band labels stay inside the gutters',
      labels.every(l => l.left >= l.gutL - 0.5 && l.right <= l.gutR + 0.5),
      JSON.stringify(labels.map(l => [l.text, l.left, l.right, l.gutL, l.gutR])));
    // B38: the card is framed on three sides and overhangs the rule.
    ok('title card is framed on three sides when empty',
      geo.titleBorderTop === '0px' && geo.titleBorderLeft === '2px',
      JSON.stringify([geo.titleBorderTop, geo.titleBorderLeft]));
    ok('the compartment reaches the sheets top edge',
      Math.abs(geo.title.top - geo.board.top) < 0.5,
      JSON.stringify([geo.title.top, geo.board.top]));
    ok('band rule is drawn on a blank board', geo.rule.width > 0 && geo.rule.height >= 1,
      JSON.stringify([geo.rule.width, geo.rule.height]));
    ok('card crosses the band rule', geo.title.bottom > geo.rule.top + 1,
      JSON.stringify([geo.title.bottom, geo.rule.top]));
    // The lot's height is its two-row FLOOR now, not a phone budget: empty,
    // one row and two rows all draw the same 122px shelf (B47, UIUX §3.2).
    ok('empty lot draws the two-row floor, 122px (B47)',
      Math.round(geo.lot.height) === 122, String(geo.lot.height));
    ok('lot is full-bleed to the sheet bottom (UIUX §3.2)',
      Math.round(geo.lot.bottom) === 846, String(geo.lot.bottom));
    // B47 without B54's label term (B76 moved the label below the rule): the
    // band sizes to its tallest zone from a two-line floor — 14 + 2 x 19.5 + 8
    // = 61 on a blank board.
    ok('band rule is at the two-line floor, 61 (B47/B76)',
      Math.abs(geo.rule.top - 61) < 1, String(geo.rule.top));
    // B38's compartment under B47's band: bounded by the sheet's own top
    // edge, overhanging the rule by 22 — 83 on a blank board.
    ok('the compartment bottom is at rule + 22 (B47)',
      Math.abs(geo.title.bottom - (geo.rule.top + 22)) < 1,
      JSON.stringify([geo.title.bottom, geo.rule.top]));
    // The board space between furniture and lot — the lower of card and side anchors.
    {
      const free = (geo.lot.top - Math.max(geo.title.bottom, geo.anchorBottom)) / 846;
      ok('free canvas is >=68% of the sheet', free >= 0.68, (free * 100).toFixed(1) + '%');
    }
    // Issue #53 (B39): no 45% cap — a long line wraps only at the sheet's
    // right edge, spanning most of the viewport where 173px used to stop it.
    await tap(page, 24, 250);
    await page.waitForTimeout(60);
    await page.keyboard.type('The quick brown fox jumps over the lazy dog while the '
      + 'cat watches from the window and the dog barks at the mailman going past');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    const wrap = await page.evaluate(() => {
      const n = document.querySelector('.note');
      return { right: n.getBoundingClientRect().right, w: n.offsetWidth };
    });
    ok('long note wraps at the sheet right edge (issue #53)',
       wrap.right <= 384 + 1, JSON.stringify(wrap));
    ok('and spans past the old 45% cap', wrap.w > 173, String(wrap.w));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 11b. The short-window case (B36, retuned by B37) ---
  // B37 makes the band fixed units; the rule must land at 48 at every sheet height.
  console.log('\n[11b] Free canvas survives a short sheet (B37)');
  // B103: 744+ is tablet; these narrow-but-wide windows stay mobile and the band rule sits at 61.
  {
    for (const [w, h, floor] of [[720, 540, 0.60], [600, 450, 0.50]]) {
      const { ctx, page, errors } = await newMobilePage(browser, { width: w, height: h });
      const g = await page.evaluate(() => {
        const b = document.querySelector('#board').getBoundingClientRect();
        const q = s => { const r = document.querySelector(s).getBoundingClientRect();
                         return { top: r.top - b.top, bottom: r.bottom - b.top }; };
        return { desktop: document.documentElement.classList.contains('desktop'),
                 sheetH: b.height, card: q('#anchor-title'), lot: q('#lot'),
                 label: q('#zone-components .band-label'), rule: q('#band-rule') };
      });
      const free = g.lot.top - g.card.bottom;
      const tag = `${w}x${h}`;
      ok(`${tag} is mobile mode`, !g.desktop, String(g.desktop));
      ok(`${tag} free canvas is >=${floor * 100}% of the sheet`,
        free / g.sheetH >= floor, `${free.toFixed(1)}px of ${g.sheetH} = ${(100 * free / g.sheetH).toFixed(1)}%`);
      // The band is type-sized (B37's law through B47's formula), so it does
      // not move when the sheet does: the two-line floor is 61 everywhere (B76).
      ok(`${tag} band rule is still at the 61 floor (B47/B76)`,
        Math.abs(g.rule.top - 61) < 1, String(g.rule.top));
      // The clearances the band could break.
      ok(`${tag} card still crosses the rule`, g.card.bottom > g.rule.top + 1,
        JSON.stringify([g.card.bottom, g.rule.top]));
      ok(`${tag} tab hangs below the rule and clears the lot (B76)`,
        Math.abs(g.label.top - g.rule.top) < 1 && g.label.bottom <= g.lot.top,
        JSON.stringify([g.rule.top, g.label.top, g.label.bottom, g.lot.top]));
      ok(`${tag} no page errors`, errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }

  // ---- 11b2. The tablet tier (B96; shape gate retuned by B101, issue #164) ---
  // The unfolded Fold takes the tablet arrangement under touch grammar; 904×846 and 1092×1030 are both tablet; 983/984 pins the width leg.
  console.log('\n[11b2] Tablet tier: wide arrangement, touch grammar (B96)');
  {
    const { ctx, page, errors } = await newMobilePage(browser, { width: 984, height: 1450 });
    const g = await page.evaluate(() => ({
      tablet: document.documentElement.classList.contains('tablet'),
      wide: document.documentElement.classList.contains('wide'),
      desktop: document.documentElement.classList.contains('desktop'),
      paneW: document.getElementById('pane').getBoundingClientRect().width,
      offx: getComputedStyle(document.getElementById('board')).getPropertyValue('--offx').trim(),
    }));
    ok('984x1450 is tablet (html.tablet + html.wide, NOT html.desktop)',
      g.tablet && g.wide && !g.desktop, JSON.stringify(g));
    ok('the rail renders beside the sheet (wide arrangement, B118\'s collapsed face)',
      g.paneW === 40, String(g.paneW));
    ok('the sheet origin sits at the collapsed face (B118 offX)', g.offx === '40px', g.offx);
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(500);
    // B99: the tab is hidden on wide; the standing rail is the entry. On a
    // tablet the tab click is a no-op guard — drive the rail itself.
    const tabGone = await page.evaluate(() =>
      getComputedStyle(document.getElementById('action-calendar')).display === 'none');
    const railThere = await page.evaluate(() => {
      const r = document.getElementById('cal-rail').getBoundingClientRect();
      return r.width >= 24 && r.x > 800;
    });
    ok('the tab is retired and the standing rail is wide\'s entry (B99)',
      tabGone && railThere, JSON.stringify({ tabGone, railThere }));
    await page.evaluate(() => document.getElementById('cal-rail').click());
    await page.waitForTimeout(500);
    const cal = await page.evaluate(() => ({
      panel: document.getElementById('cal-view').classList.contains('panel'),
      w: document.getElementById('cal-view').getBoundingClientRect().width,
      squeeze: typeof calSqueeze !== 'undefined' && calSqueeze,
    }));
    ok('the rail expands into the docked panel (B99 + the issue #155 arrangement)',
      cal.panel && cal.w === 320 && cal.squeeze, JSON.stringify(cal));
    await page.evaluate(() => document.getElementById('cal-back').click());
    await page.waitForTimeout(500);
    const back = await page.evaluate(() => ({
      railOpen: document.getElementById('cal-view').classList.contains('rail-open'),
      w: document.getElementById('cal-view').getBoundingClientRect().width,
      squeeze: typeof calSqueeze !== 'undefined' && calSqueeze,
    }));
    ok('Back collapses to the standing rail, squeeze lifted (B99)',
      back.railOpen && back.w === 40 && !back.squeeze, JSON.stringify(back));
    // B101: 904×846 and 1092×1030 are both tablet; the 904 session renders the full tablet path.
    for (const [w, h] of [[904, 846], [1092, 1030]]) {
      const fold = await newMobilePage(browser, { width: w, height: h });
      const fg = await fold.page.evaluate(() => ({
        tablet: document.documentElement.classList.contains('tablet'),
        wide: document.documentElement.classList.contains('wide'),
        paneW: document.getElementById('pane').getBoundingClientRect().width,
        calTabGone: getComputedStyle(document.getElementById('action-calendar')).display === 'none',
        allTabGone: getComputedStyle(document.getElementById('action-boards')).display === 'none',
        calRailShown: !document.getElementById('cal-rail').hidden,
      }));
      ok(`${w}x${h} (unfolded Fold) is tablet: the ${Math.round(fg.paneW)}px collapsed face, calendar tab retired, All tab retired (B119, B118)`,
        fg.tablet && fg.wide && fg.paneW === 40 && fg.calTabGone && fg.allTabGone && fg.calRailShown,
        JSON.stringify(fg));
      // B119: the picker has no door on tablet — the tab is retired and the
      // calendar's All-boards control is gone entirely (B124, issue #237).
      await fold.page.waitForTimeout(300);
      const noDoor = await fold.page.evaluate(() => ({
        boardsGone: !document.getElementById('cal-boards'),
        pickerClosed: document.getElementById('lot-menu').hidden &&
          !document.getElementById('lot').classList.contains('menu-open'),
        listView: document.getElementById('list-view').hidden,
      }));
      ok(`${w}x${h}: the picker has no door on tablet (B119) — the calendar's All-boards control is gone (B124, issue #237), #list-view stays dark`,
        noDoor.boardsGone && noDoor.pickerClosed && noDoor.listView, JSON.stringify(noDoor));
      ok(`${w}x${h} no page errors`, fold.errors.length === 0, fold.errors.join(' | '));
      await fold.ctx.close();
    }

  // ---- 11b3. The orientation-blind width floor (B103, issue #164) ---
  // Tablet mode is one width floor (744 CSS px), orientation-blind.
  console.log('\n[11b3] The orientation-blind floor: width 744+, any orientation (B103)');
  {
    const CASES = [
      // [w, h, expectTablet, why]
      [984, 715, true,  'B96 landscape width'],
      [904, 846, true,  'unfolded Fold landscape, zoom -2 (issue #164)'],
      [846, 904, true,  'unfolded Fold PORTRAIT (B103: orientation-blind)'],
      [1092, 1030, true, 'unfolded Fold landscape, default zoom'],
      [1030, 1092, true, 'unfolded Fold portrait, default zoom'],
      [820, 1180, true,  'iPad Air portrait (B96 said mobile; B103 supersedes)'],
      [1024, 1366, true, 'iPad Pro portrait'],
      [768, 1024, true,  'standard iPad portrait'],
      [744, 1134, true,  'iPad mini portrait — the floor edge itself'],
      [743, 1134, false, 'just under the floor stays mobile'],
      [800, 1280, true,  'Android tablet portrait'],
      [980, 460, true,   'cover screen landscape (B96 mobile ruling superseded by B103)'],
      [980, 715, true,   '[11b] short-wide window takes the tablet arrangement now'],
      [480, 1000, false, 'largest phones stay mobile'],
      [384, 846, false,  'a phone'],
      [366, 880, false,  'cover screen portrait'],
    ];
    for (const [w, h, wantTablet, why] of CASES) {
      const e = await newMobilePage(browser, { width: w, height: h });
      const got = await e.page.evaluate(() =>
        document.documentElement.classList.contains('tablet'));
      ok(`${w}x${h} -> ${wantTablet ? 'tablet' : 'mobile'} (${why})`,
        got === wantTablet, `got ${got ? 'tablet' : 'mobile'}`);
      await e.ctx.close();
    }
    ok('no page errors', errors.length === 0, errors.join(' | '));
  }

  // ---- 11b4. The picker has no door on tablet (B119, issue #212) ---
  // B119 retires the All tab on tablet; the left rail is the one All-Boards surface.
  console.log('\n[11b4] The picker has no door on tablet (B119)');
  {
    const doorTab = await page.evaluate(() =>
      getComputedStyle(document.getElementById('action-boards')).display === 'none');
    await page.waitForTimeout(300);
    const shut = await page.evaluate(() => ({
      boardsGone: !document.getElementById('cal-boards'),
      pickerClosed: document.getElementById('lot-menu').hidden &&
        !document.getElementById('lot').classList.contains('menu-open'),
      listView: document.getElementById('list-view').hidden,
    }));
    ok('the All tab is display:none on tablet — no door on the board (B119)', doorTab);
    ok("the calendar's All-boards control is gone on tablet — the picker never opens, #list-view stays dark (B119; B124 removed it, issue #237)",
       shut.boardsGone && shut.pickerClosed && shut.listView, JSON.stringify(shut));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  }
  // ---- 11c. EXPORT_GEO still draws what the board draws (B47/B54) ---
  // The tripwire recomputes the band formula from EXPORT_GEO's terms and requires the blank board to land on the same pixel.
  console.log('\n[11c] EXPORT_GEO matches what the board draws');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    const m = await page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect();
      const q = s => { const r = document.querySelector(s).getBoundingClientRect();
                       return { top: r.top - b.top, bottom: r.bottom - b.top }; };
      return { rule: q('#band-rule'), card: q('#anchor-title'),
               label: q('#zone-components .band-label'),
               anchor: q('#zone-components .anchor'),
               labelFontSize: getComputedStyle(
                 document.querySelector('#zone-components .band-label')).fontSize };
    });
    // issue #182: EXPORT_GEO now lives in export.js — read the module, not the entry.
    const src = fs.readFileSync(__dirname + '/../export.js', 'utf8');
    const num = k => Number((src.match(new RegExp(k + ':\\s*(\\d+(?:\\.\\d+)?)')) || [])[1]);
    const [bandTop, bandGap, cardTop, cardOverhang, headLH, labelSize, labelLH, radius] =
      ['bandTop', 'bandGap', 'cardTop', 'cardOverhang',
       'headLH', 'labelSize', 'labelLH', 'radius'].map(num);
    const floorRuleY = Math.round(bandTop + 2 * headLH + bandGap);
    ok('EXPORT_GEO formula lands the rule where the board draws it (B47/B76)',
      floorRuleY === Math.round(m.rule.top), JSON.stringify([floorRuleY, m.rule.top]));
    ok('EXPORT_GEO cardTop is where the board draws the card',
      cardTop === Math.round(m.card.top), JSON.stringify([cardTop, m.card.top]));
    ok('EXPORT_GEO card bottom is the boards card bottom (rule + overhang)',
      floorRuleY + cardOverhang === Math.round(m.card.bottom),
      JSON.stringify([floorRuleY + cardOverhang, m.card.bottom]));
    // B76: the label hangs below the rule as a tab, its TOP edge on the rule.
    // The stylesheet says the same (.band-label's top: 100% inside the zone).
    ok('EXPORT_GEO lands the tab top on the rule where the board draws it (B76)',
      floorRuleY === Math.round(m.label.top),
      JSON.stringify([floorRuleY, m.label.top]));
    // Zone content hangs from the band's top at bandTop (B47); the stylesheet
    // says the same (.band-zone .anchor's top: var(--band-top)).
    ok('EXPORT_GEO bandTop agrees with the rendered anchor top',
      bandTop === Math.round(m.anchor.top), JSON.stringify([bandTop, m.anchor.top]));
    ok('EXPORT_GEO labelSize agrees with the rendered labels font-size (B54)',
      labelSize + 'px' === m.labelFontSize, JSON.stringify([labelSize, m.labelFontSize]));
    ok('EXPORT_GEO radius mirrors the notes 3px (B49)', radius === 3, String(radius));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 11d. The cover screen keeps its three lot rows (B57) ---
  // 384×846 draws a three-item lot at 34 + 3×44 = 166; short windows stay two rows.
  console.log('\n[11d] Three lot items draw three rows on the cover screen (B57)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const rec = newBoardRecord();
      rec.title = 'Lot ceiling fixture';
      rec.parkingLot = [
        { id: 'l1', text: 'Measure the alcove', state: 'active' },
        { id: 'l2', text: 'Grout colour undecided', state: 'complete' },
        { id: 'l3', text: 'Tile samples from Dover St', state: 'active' },
      ];
      await idbPut(rec);
    });
    await reopen(page, 'Lot ceiling fixture');
    const g = await page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect();
      const lot = document.querySelector('#lot').getBoundingClientRect();
      return { h: lot.height, bottom: lot.bottom - b.top,
               rows: document.querySelectorAll('.lot-item').length,
               thirdVisible: (() => {
                 const r = [...document.querySelectorAll('.lot-item')][2].getBoundingClientRect();
                 return r.bottom <= lot.bottom + 0.5;
               })() };
    });
    ok('three items grow the lot to 166 (B57)', Math.round(g.h) === 166, String(g.h));
    ok('the lot still ends at the sheet bottom', Math.round(g.bottom) === 846, String(g.bottom));
    ok('the third row is drawn, not clipped', g.rows === 3 && g.thirdVisible, JSON.stringify(g));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 11e. The lot grows to its MEASURED content, unclipped (issue #106, B73) ---
  // lotH() sums rendered row heights from the two-row floor; half the sheet remains the ceiling.
  console.log('\n[11e] The lot grows with wrapped content and caps at half the sheet (B73)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const rec = newBoardRecord();
      rec.title = 'Lot growth fixture';
      rec.parkingLot = [
        { id: 'w1', text: 'This is a deliberately long parking lot entry that will '
          + 'certainly wrap onto several separate lines within the gutter width '
          + 'of a phone sheet, and every one of them must stay visible.', state: 'active' },
        { id: 'w2', text: 'A short second row', state: 'active' },
      ];
      await idbPut(rec);
    });
    await reopen(page, 'Lot growth fixture');
    const g = await page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect();
      const lot = document.querySelector('#lot').getBoundingClientRect();
      const items = [...document.querySelectorAll('.lot-item')];
      return {
        sheetH: b.height,
        lotH: lot.height,
        wraps: items[0].getBoundingClientRect().height > 44,
        // every row's bottom sits within the lot section — nothing is clipped
        allVisible: items.every(n => n.getBoundingClientRect().bottom <= lot.bottom + 0.5),
      };
    });
    ok('a wrapping item grows the lot past the two-row floor (122)',
      g.wraps && g.lotH > 122, JSON.stringify(g));
    ok('every row is drawn within the lot, unclipped', g.allVisible, JSON.stringify(g));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const rec = newBoardRecord();
      rec.title = 'Lot ceiling fixture';
      rec.parkingLot = Array.from({ length: 40 }, (_, i) => ({
        id: 'p' + i, text: 'Row ' + i + ' with enough text to occupy a full '
          + 'single line on the phone sheet gutter', state: 'active',
      }));
      await idbPut(rec);
    });
    await reopen(page, 'Lot ceiling fixture');
    const g = await page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect();
      const lot = document.querySelector('#lot').getBoundingClientRect();
      return { cap: Math.round(b.height * 0.5), lotH: Math.round(lot.height) };
    });
    ok('a runaway lot is held at half the sheet (B73 ceiling)',
      Math.abs(g.lotH - g.cap) <= 1, JSON.stringify(g));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 12. rh keeps y portable across frames (B32) --------------------------
  console.log('\n[12] Note y is frame-relative (rh)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 400);
    await page.waitForTimeout(60);
    await page.keyboard.type('portable');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => {
      const n = document.querySelector('.note').getBoundingClientRect();
      return { top: n.top, h: window.innerHeight };
    });
    await page.setViewportSize({ width: 384, height: 600 });   // not editing: layout applies
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => {
      const n = document.querySelector('.note').getBoundingClientRect();
      return { top: n.top, h: window.innerHeight };
    });
    ok('top stays proportional to the sheet',
      Math.abs(after.top / after.h - before.top / before.h) < 0.01,
      before.top + '/' + before.h + ' -> ' + after.top + '/' + after.h);
    ok('a resize does not rewrite rh', await page.evaluate(() => new Promise(res => {
      const rq = indexedDB.open('boards-db');
      rq.onsuccess = () => {
        const all = rq.result.transaction('boards', 'readonly').objectStore('boards').getAll();
        all.onsuccess = () => {
          const n = all.result.flatMap(b => b.notes).find(n => n.text === 'portable');
          res(!!n && n.rh === 846);          // the frame it was written in, not 600
        };
      };
    })));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 12b. note size is frame-relative too (issue #57, B40) ---
  // Shrinking the sheet shrinks the note by the same ratio; stored scale stays exact without a grab (B21).
  console.log('\n[12b] Note size scales with the sheet width (homothetic, B40)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 150, 400);
    await page.waitForTimeout(60);
    await page.keyboard.type('hi');           // short: never meets --note-max-w
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    const before = await page.evaluate(() =>
      document.querySelector('.note').getBoundingClientRect().width);
    await page.setViewportSize({ width: 300, height: 846 });
    await page.waitForTimeout(200);
    const after = await page.evaluate(() =>
      document.querySelector('.note').getBoundingClientRect().width);
    ok('rendered width shrank by ~300/384',
      Math.abs(after / before - 300 / 384) < 0.02, before + ' -> ' + after);
    ok('stored scale unchanged — no grab, no write (B21)',
      await page.evaluate(() => new Promise(res => {
        const rq = indexedDB.open('boards-db');
        rq.onsuccess = () => {
          const all = rq.result.transaction('boards', 'readonly').objectStore('boards').getAll();
          all.onsuccess = () => {
            const n = all.result.flatMap(b => b.notes).find(n => n.text === 'hi');
            res(!!n && n.scale === 1 && n.rw === 384);
          };
        };
      })));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 12c. fold/rotate is a similarity (issues #65/#75, B64) ---
  // One ratio k maps x, y and size together; stored geometry never moves.
  console.log('\n[12c] Fold/rotate is a similarity: shape held, size uniform, storage untouched, round trip exact (issues #65/#75, B64)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const rec = newBoardRecord();
      rec.title = 'Similarity fixture';
      // Three notes in an L on the 384x846 frame they were authored in.
      rec.notes = [
        { id: 's1', text: 'n1', x: 60,  y: 200, rw: 384, rh: 846, scale: 1, state: 'active' },
        { id: 's2', text: 'n2', x: 300, y: 200, rw: 384, rh: 846, scale: 1, state: 'active' },
        { id: 's3', text: 'n3', x: 60,  y: 700, rw: 384, rh: 846, scale: 1, state: 'active' },
      ];
      await idbPut(rec);
    });
    await reopen(page, 'Similarity fixture');
    const measure = () => page.evaluate(() => {
      const b = document.querySelector('#board').getBoundingClientRect();
      const out = { board: { left: b.left, top: b.top, right: b.right, bottom: b.bottom } };
      for (const id of ['s1', 's2', 's3']) {
        const r = document.querySelector('[data-id="' + id + '"]').getBoundingClientRect();
        out[id] = { cx: r.x + r.width / 2 - b.x, cy: r.y + r.height / 2 - b.y,
                    w: r.width, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }
      return out;
    });
    const dist = (m, a, b) => Math.hypot(m[b].cx - m[a].cx, m[b].cy - m[a].cy);
    const ang = (m, a, b) => Math.atan2(m[b].cy - m[a].cy, m[b].cx - m[a].cx);
    const before = await measure();

    // The fold: 384x846 -> 846x384. k = min(846/384, 384/846) = 384/846.
    await page.setViewportSize({ width: 846, height: 384 });
    await page.waitForTimeout(250);
    const after = await measure();
    const k = 384 / 846;

    const pairs = [['s1', 's2'], ['s1', 's3'], ['s2', 's3']];
    const ratios = pairs.map(([a, b]) => dist(after, a, b) / dist(before, a, b));
    ok('all pairwise distances shrink by the one ratio k ≈ ' + k.toFixed(4),
      ratios.every(r => Math.abs(r / k - 1) < 0.01), JSON.stringify(ratios));
    const angles = [['s1', 's2'], ['s1', 's3']].map(([a, b]) =>
      Math.abs(ang(after, a, b) - ang(before, a, b)) * 180 / Math.PI);
    ok('the figure keeps its angles at n1 (±0.5°)',
      angles.every(d => d < 0.5), JSON.stringify(angles));
    const wRatios = ['s1', 's2', 's3'].map(id => after[id].w / before[id].w);
    ok('every note width scales by k (±2%), and equally',
      wRatios.every(r => Math.abs(r / k - 1) < 0.02) &&
      Math.max(...wRatios) - Math.min(...wRatios) < 0.01, JSON.stringify(wRatios));
    ok('every note stays inside the board (min gives containment)',
      ['s1', 's2', 's3'].every(id =>
        after[id].left >= after.board.left - 0.5 && after[id].top >= after.board.top - 0.5 &&
        after[id].right <= after.board.right + 0.5 && after[id].bottom <= after.board.bottom + 0.5),
      JSON.stringify(after));
    ok('stored geometry untouched — reading is not writing (B21)',
      await page.evaluate(() => new Promise(res => {
        const rq = indexedDB.open('boards-db');
        rq.onsuccess = () => {
          const all = rq.result.transaction('boards', 'readonly').objectStore('boards').getAll();
          all.onsuccess = () => {
            const ns = all.result.flatMap(b => b.notes);
            const want = { s1: [60, 200], s2: [300, 200], s3: [60, 700] };
            res(Object.entries(want).every(([id, [x, y]]) => {
              const n = ns.find(m => m.id === id);
              return !!n && n.x === x && n.y === y && n.scale === 1 && n.rw === 384 && n.rh === 846;
            }));
          };
        };
      })));

    // And back: the inverse similarity lands every centre where it began.
    await page.setViewportSize({ width: 384, height: 846 });
    await page.waitForTimeout(250);
    const back = await measure();
    ok('round trip is lossless (every centre within 0.5px)',
      ['s1', 's2', 's3'].every(id =>
        Math.abs(back[id].cx - before[id].cx) < 0.5 &&
        Math.abs(back[id].cy - before[id].cy) < 0.5),
      JSON.stringify({ s1: [before.s1.cx, back.s1.cx, before.s1.cy, back.s1.cy] }));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 12d. ONE environment pass per flip, from ONE read (issue #281 items 3, 5) ---
  // A flip is one layout application from a tier and viewport read in the same pass; no stale-tier frame.
  console.log('\n[12d] One environment pass per flip, tier and viewport read together (issue #281)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    const flip = async (w, h) => {
      await clearPasses(page);
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400);
      return passes(page);
    };
    await countPasses(page);

    // Unfold: the 384-wide cover screen becomes the 846-wide span (B103: width
    // alone classifies; tablet, so the wide arrangement follows).
    const unfold = await flip(846, 904);
    ok('unfold applies the layout EXACTLY once', unfold.length === 1, JSON.stringify(unfold));
    ok('...and that one pass already read the NEW tier (wide, not the room it left) — the stale-tier frame cannot be written',
      unfold.length === 1 && unfold[0].wide === true && unfold[0].w !== unfold[0].vw + 'px',
      JSON.stringify(unfold));
    const wideFrame = unfold.length === 1 ? unfold[0].w : null;

    const fold = await flip(384, 846);
    ok('fold back applies the layout exactly once', fold.length === 1, JSON.stringify(fold));
    ok('...already on the mobile tier: the sheet IS the viewport again (B32)',
      fold.length === 1 && fold[0].wide === false && fold[0].w === fold[0].vw + 'px',
      JSON.stringify(fold));

    const resize = await flip(384, 700);
    ok('a same-tier resize is one pass too, mobile frame', resize.length === 1 && resize[0].w === '384px',
      JSON.stringify(resize));

    // Furniture as it ships: wide re-enters through the collapsed pane (B118) and keeps the calendar rail (B99).
    await flip(846, 904);
    const wide = await page.evaluate(() => ({
      collapsed: document.getElementById('pane').classList.contains('rail-open'),
      railShown: !document.getElementById('pane-rail').hidden,
      collapseCtlHidden: document.getElementById('pane-collapse').hidden,
      calRailGate: document.documentElement.classList.contains('has-cal-rail'),
      calRailShown: !document.getElementById('cal-rail').hidden,
      frame: getComputedStyle(document.getElementById('board')).getPropertyValue('--logical-w').trim(),
    }));
    ok('a flip to wide collapses the pane (B118) and keeps the calendar rail (B99) — today\'s law, item 4 parked',
      wide.collapsed && wide.railShown && wide.collapseCtlHidden && wide.calRailGate && wide.calRailShown,
      JSON.stringify(wide));
    ok('the settled wide frame is the one the single pass wrote (no correction pass)',
      wide.frame === wideFrame, wideFrame + ' -> ' + wide.frame);

    // ...and the reverse leaves no furniture behind (issue #219, B99).
    await flip(384, 846);
    const mobile = await page.evaluate(() => ({
      calRailGate: document.documentElement.classList.contains('has-cal-rail'),
      calRailHidden: document.getElementById('cal-rail').hidden,
      calViewHidden: document.getElementById('cal-view').hidden,
    }));
    ok('the flip back to narrow tears the rail down: no gate, no rail face, the view hidden (B99, issue #219)',
      !mobile.calRailGate && mobile.calRailHidden && mobile.calViewHidden, JSON.stringify(mobile));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 12e. a flip mid-edit holds the frame; the keyboard law still bites (issue #281) ---
  // A fold holds the frame (zero applications) and lands one on focusout; shrink holds (B28), grow-back without width change blurs (B80).
  console.log('\n[12e] A flip mid-edit holds the frame and lands it once on blur; the keyboard cases are unchanged (issue #281)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 400);                       // instant capture + focus (B27)
    await page.keyboard.type('fold survive');
    await countPasses(page);
    const before = await logicalW(page);

    await page.setViewportSize({ width: 846, height: 904 });   // unfold mid-edit
    await page.waitForTimeout(400);
    const held = await page.evaluate(() => ({
      passes: window.__passes.length,
      wide: state.isWide,
      deferred: state.editVP.deferred,
      frame: getComputedStyle(document.getElementById('board')).getPropertyValue('--logical-w').trim(),
      notes: document.querySelectorAll('.note').length,
    }));
    ok('the tier flips while the frame is HELD: zero applications mid-edit (items 1 and 3)',
      held.passes === 0 && held.wide === true && held.deferred === true, JSON.stringify(held));
    ok('a fold is not a keyboard retraction: the editor keeps focus and its note (item 1)',
      await activeIsNoteText(page) && held.notes === 1, JSON.stringify(held));
    ok('the held frame is still the pre-flip frame', held.frame === before, before + ' -> ' + held.frame);

    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    const landed = await page.evaluate(() => ({
      passes: window.__passes.slice(),
      frame: getComputedStyle(document.getElementById('board')).getPropertyValue('--logical-w').trim(),
      text: (state.current.notes[0] || {}).text,
      rendered: (document.querySelector('.note-text') || {}).textContent,
    }));
    ok('the deferred flip lands as ONE application (B28\'s deferral, item 3)',
      landed.passes.length === 1 && landed.passes[0].wide === true, JSON.stringify(landed.passes));
    ok('...at the wide frame the flip computed, not the held one',
      landed.frame !== before && landed.frame === landed.passes[0].w, before + ' -> ' + landed.frame);
    ok('the typed text survived the fold (no empty-frame discard)',
      landed.text === 'fold survive' && landed.rendered === 'fold survive', JSON.stringify(landed));

    // Back to the cover screen, then the keyboard pair: shrink holds, grow-back puts the note away (B28, B80).
    clearPasses(page);
    await page.setViewportSize({ width: 384, height: 846 });
    await page.waitForTimeout(400);
    ok('the fold back is one application, mobile frame again',
      (await passes(page)).length === 1 && (await passes(page))[0].w === '384px', JSON.stringify(await passes(page)));

    await tap(page, 250, 620);
    await page.keyboard.type('kb');
    ok('a second note is editing before the keyboard case', await activeIsNoteText(page));
    await clearPasses(page);
    await page.setViewportSize({ width: 384, height: 450 });   // keyboard up
    await page.waitForTimeout(300);
    ok('the keyboard\'s shrink still holds the frame: zero applications, focus kept (B28)',
      (await passes(page)).length === 0 && await activeIsNoteText(page), JSON.stringify(await passes(page)));
    await page.setViewportSize({ width: 384, height: 846 });   // keyboard away, width unchanged
    await page.waitForTimeout(300);
    ok('growing back with no width move is still the keyboard leaving: the note is put away (B80)',
      !(await activeIsNoteText(page)));
    ok('...and the held frame lands as one application',
      (await passes(page)).length === 1, JSON.stringify(await passes(page)));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 12f. blur with the keyboard still up holds the frame on engines without navigator.virtualKeyboard (issue #360, B152) ---
  // Simulates Gecko/WebKit shrinking innerHeight: the frame stays deferred and lands on the retraction resize.
  console.log('\n[12f] Blur with the keyboard still up holds the frame where innerHeight shrinks (issue #360, B152)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 250, 620);
    await page.keyboard.type('gecko hold');
    // the baseline focusin recorded, before the keyboard shrinks the room
    await page.evaluate(() => { state.editVP.startH = 846; });
    await countPasses(page);
    await page.setViewportSize({ width: 384, height: 450 });   // keyboard up (Gecko semantics)
    await page.waitForTimeout(300);
    ok('the shrink holds the frame and keeps focus as B28 left it (precondition)',
      (await passes(page)).length === 0 && await activeIsNoteText(page));
    await page.evaluate(() => document.activeElement.blur());  // blur-by-tap, keyboard STILL up
    await page.waitForTimeout(300);
    const held = await page.evaluate(() => ({
      deferred: state.editVP.deferred,
      baseline: state.editVP.startH,
      text: (state.current.notes[0] || {}).text,
    }));
    ok('blur with the keyboard still up COMMITS the note but HOLDS the frame (B152)',
      held.deferred === true && held.text === 'gecko hold', JSON.stringify(held));
    ok('...the baseline survives for the chain (a keyboard already up re-baselines nothing)',
      held.baseline === 846, JSON.stringify(held));
    await page.setViewportSize({ width: 384, height: 846 });   // the keyboard's retraction resize
    await page.waitForTimeout(400);
    const landed = await page.evaluate(() => ({
      passes: window.__passes.map(p => p.vh),
      deferred: state.editVP.deferred,
      baseline: state.editVP.startH,
    }));
    ok('the retraction resize lands the held frame as ONE application, at the restored height (B152)',
      landed.passes.length === 1 && landed.passes[0] === 846, JSON.stringify(landed));
    ok('...and the deferral is discharged and the baseline cleared',
      landed.deferred === false && landed.baseline === 0, JSON.stringify(landed));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  console.log('\n[13] Legacy note (no rh) is adopted onto the single path (B93, issue #141)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(() => new Promise((res, rej) => {
      const rq = indexedDB.open('boards-db');
      rq.onsuccess = () => {
        const store = rq.result.transaction('boards', 'readwrite').objectStore('boards');
        const all = store.getAll();
        all.onsuccess = () => {
          const b = all.result.find(r => !r.cal) || all.result[0];
          // Written on the old ~1983-unit mobile sheet: off the bottom of a 846 page.
          b.notes.push({ id: 'legacy-1', text: 'old', x: 300, y: 1500, rw: 900, scale: 1, state: 'active' });
          const put = store.put(b);
          put.onsuccess = () => res(); put.onerror = () => rej(put.error);
        };
      };
      rq.onerror = () => rej(rq.error);
    }));
    // The legacy note rides the first-run (plain) board, which is what the
    // pre-B108 boot opened — the day board owns boot's landing now (B108).
    await reopen(page, await page.evaluate(async () =>
      (await idbGetAll()).find(r => r.title !== undefined && !r.cal).id));
    // B93 adopts the legacy note at boot, stamping rw/rh; the stored position equals the legacy render.
    const top = await page.evaluate(() => {
      const n = document.querySelector('[data-id="legacy-1"]');
      return n ? n.getBoundingClientRect().top : null;
    });
    ok('legacy note renders on the sheet at the legacy position',
       top !== null && Math.abs(top - 640) < 0.5, String(top));
    ok('note adopted onto the single path — frame stamped, y written',
       await page.evaluate(() => new Promise(res => {
         const rq = indexedDB.open('boards-db');
         rq.onsuccess = () => {
           const all = rq.result.transaction('boards', 'readonly').objectStore('boards').getAll();
           all.onsuccess = () => {
             const n = all.result.flatMap(b => b.notes).find(n => n.id === 'legacy-1');
             const okRatio = (v, want) => Math.abs(v - want) < 1e-6;
             res(!!n && okRatio(n.x, 128) && okRatio(n.y, 640) &&
                 okRatio(n.scale, 384 / 900) && n.rw === 384 && n.rh === 846);
           };
         };
       })));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 14. tap away deselects; a further tap opens a new note (issue #41) --
  console.log('\n[14] Tap away from an editing note only deselects it');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 150, 300);
    await page.waitForTimeout(60);
    await page.keyboard.type('keep me');
    await tap(page, 150, 550);                 // tap away on bare canvas
    await page.waitForTimeout(150);
    ok('no phantom second note appears', (await noteCount(page)) === 1, 'count=' + await noteCount(page));
    ok('nothing holds focus (keyboard dismissed)', !(await activeIsNoteText(page)));
    const textAfterDismiss = await page.evaluate(() =>
      document.querySelector('.note-text').textContent);
    ok('the original note text is unchanged', textAfterDismiss === 'keep me', textAfterDismiss);
    await tap(page, 150, 550);                 // a further tap now creates a new note
    await page.waitForTimeout(60);
    ok('a second note is created on the next tap', (await noteCount(page)) === 2, 'count=' + await noteCount(page));
    ok('the new note holds focus', await activeIsNoteText(page));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 15. long-press a board row exports it (issue #43) -------------------
  console.log('\n[15] Long-press a board row offers Export');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const rec = newBoardRecord();
      rec.title = 'Pocket board';
      rec.notes = [
        { id: 'm1', text: 'TOUCHMARKER', x: 60, y: 300, rw: 900, rh: 1000, scale: 1, state: 'active' },
        { id: 'm2', text: 'TOUCHSECRET', x: 60, y: 450, rw: 900, rh: 1000, scale: 1, state: 'complete' },
      ];
      await idbPut(rec);
    });
    await reopen(page, 'Pocket board');
    // newBoardRecord() seeds 'todo' (B67), so the Pocket board is a To-Do board;
    // its row lives on the drilled To-Do screen (issue #112 / B74).
    await openCat(page, 'todo');

    const row = await page.evaluate(() => {
      const r = [...document.querySelectorAll('#list-rows .board-row')]
        .find(x => x.textContent.includes('Pocket board')).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    const before = await noteCount(page);
    await tap(page, row.x, row.y, 700);                  // long-press, not a tap
    await page.waitForTimeout(200);
    ok('menu opened on row long-press',
       await page.evaluate(() => document.querySelector('#menu').hidden === false));
    const shape = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#menu button')];
      return { labels: b.map(x => x.textContent), danger: b.map(x => x.classList.contains('danger')) };
    });
    ok('row menu is Export then Delete', shape.labels.length === 2 &&
       /Export/.test(shape.labels[0]) && /Delete/.test(shape.labels[1]), JSON.stringify(shape.labels));
    ok('only Delete is danger', shape.danger[0] === false && shape.danger[1] === true);
    ok('the long-press did not also open the board',
       await page.evaluate(() => document.querySelector('#list-view').hidden === false));

    const btn = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#menu button')].find(x => /Export/.test(x.textContent));
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    const [dl] = await Promise.all([page.waitForEvent('download'), tap(page, btn.x, btn.y)]);
    const s = fs.readFileSync(await dl.path()).toString('latin1');
    ok('touch export produced a PDF', s.startsWith('%PDF-') && s.trimEnd().endsWith('%%EOF'));
    ok('filename is the board slug', /^pocket-board-\d{4}-\d{2}-\d{2}\.pdf$/.test(dl.suggestedFilename()),
       dl.suggestedFilename());
    ok('active note text is in the file', s.includes('(TOUCHMARKER)'));
    ok('completed note text is ABSENT', !s.includes('TOUCHSECRET'));
    ok('exporting created no notes', (await noteCount(page)) === before);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 16. long-press an anchor opens no menu (B92, issue #140) ---
  // The anchor menu is retired; the board-action row is the only route.
  console.log('\n[16] Long-press an anchor opens no menu (issue #140, B92)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // B108 lands boot on today's linked board; this block renames whatever is
    // open, so it runs on a plain board (a linked board's title is the species).
    await page.evaluate(async () => {
      const b = (await idbGetAll()).find(r => r.title !== undefined && !r.cal);
      if (b && b.id !== state.current.id) swapBoard(b.id);
    });
    await page.waitForTimeout(500);
    const t = await page.evaluate(() => {
      const r = document.querySelector('#anchor-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, t.x, t.y);
    await page.waitForTimeout(60);
    await page.keyboard.type('Board in hand');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(150);
    const note = await page.evaluate(() => {
      const r = document.querySelector('#board').getBoundingClientRect();
      return { x: r.x + 80, y: r.y + 300 };
    });
    await tap(page, note.x, note.y);
    await page.waitForTimeout(60);
    await page.keyboard.type('ANCHORPATHMARKER');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);

    await tap(page, t.x, t.y, 700);                       // long-press the title card
    await page.waitForTimeout(200);
    ok('long-press on an anchor opens no menu (B92)', await page.evaluate(() =>
      document.querySelector('#menu').hidden !== false));
    ok('the gesture spent itself on nothing: the board is unchanged',
       await page.evaluate(() =>
         document.querySelector('#anchor-title').textContent === 'Board in hand' &&
         [...document.querySelectorAll('.note-text')].some(n => n.textContent === 'ANCHORPATHMARKER')));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 17. Copy from the note's long-press menu (issue #59, B84; B114) -----
  console.log('\n[17] Menu Copy shows the Copied notice');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await tap(page, 200, 400);
    await page.waitForTimeout(60);
    await page.keyboard.type('pocket text');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const r = document.querySelector('.note').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, box.x, box.y, 700);                  // long-press → the note menu (B91; Copy first, B114)
    await page.waitForTimeout(200);
    const menu = await page.evaluate(() =>
      [...document.querySelectorAll('#menu button')].map(b => b.textContent.trim()));
    ok('the long-press menu offers Copy first', menu.length >= 2 && menu[0] === 'Copy',
       JSON.stringify(menu));
    if (menu[0] === 'Copy') {
      await page.evaluate(() =>
        [...document.querySelectorAll('#menu button')].find(b => b.textContent.trim() === 'Copy').click());
      await page.waitForTimeout(300);
      ok('Copied notice shows', await page.evaluate(() => {
        const t = document.querySelector('#toast');
        return t.classList.contains('show') && /Copied/.test(t.textContent);
      }));
      ok('the record text reached the clipboard', await page.evaluate(() =>
        navigator.clipboard.readText().then(t => t === 'pocket text', () => false)));
      ok('copying deleted nothing', (await noteCount(page)) === 1);
    }
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 17b. Toolbar Highlight washes the note, and the label flips (issue #105, B71, B84)
  console.log('\n[17b] Toolbar Highlight washes the note, and toggles back');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 400);
    await page.waitForTimeout(60);
    await page.keyboard.type('mark me');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const r = document.querySelector('.note').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    // A drawn-fresh note is not highlighted.
    ok('a new note is not highlighted', await page.evaluate(() =>
      !document.querySelector('.note').classList.contains('highlight') && !state.current.notes[0].highlighted));

    // The Highlight tab keeps the note engaged (no blur), so it can be toggled
    // twice without re-tapping — spaced past the B81 re-fire guard.
    const hlBtn = () => page.evaluate(() => {
      const b = document.querySelector('.note-tb-highlight');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: b.getAttribute('aria-label') };
    });

    await tap(page, box.x, box.y);                       // engage → the toolbar shows
    await page.waitForTimeout(200);
    let hb = await hlBtn();
    ok('the toolbar offers Highlight', !!hb && /^Highlight$/.test(hb.label), hb && hb.label);
    await tap(page, hb.x, hb.y);
    await page.waitForTimeout(300);
    ok('the note gains the highlight class', await page.evaluate(() =>
      document.querySelector('.note').classList.contains('highlight')));
    ok('and the record carries highlighted', await page.evaluate(() => state.current.notes[0].highlighted === true));
    ok('the tab label flips to Remove highlight', (await hlBtn()).label === 'Remove highlight',
       (await hlBtn()).label);

    // Toggle back off (past the guard); the note is still engaged.
    await page.waitForTimeout(300);
    hb = await hlBtn();
    await tap(page, hb.x, hb.y);
    await page.waitForTimeout(300);
    ok('the wash toggles back off', await page.evaluate(() =>
      !document.querySelector('.note').classList.contains('highlight') && state.current.notes[0].highlighted === false));
    ok('highlighting deleted nothing', (await noteCount(page)) === 1);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 18. screen wrap ≡ export wrap, in authored units (issue #53, B39) ---
  // Both reduce to (rw − x)/scale, so wraps agree across screen and export.
  console.log('\n[18] Screen and export share one wrap law (issue #53)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 100, 300);
    await page.waitForTimeout(60);
    await page.keyboard.type('a long line of perfectly ordinary words that has to wrap '
      + 'well before the right edge arrives because it just keeps going and going');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const note = state.current.notes[state.current.notes.length - 1];
      const node = document.querySelector('[data-id="' + note.id + '"]');
      const box = exportNoteBox(note);
      return { screenW: node.offsetWidth, exportW: box.w,
               cap: (note.rw - note.x) / (note.scale || 1),
               x: note.x, rw: note.rw, lines: box.lines.length };
    });
    // Authored at x=100 on this 384 sheet: the cap is 284 authored units.
    ok('screen wrap width is the authored-unit cap (±1)',
       Math.abs(m.screenW - m.cap) <= 1, JSON.stringify(m));
    ok('export wrap width agrees with the screen (±1)',
       Math.abs(m.exportW - m.screenW) <= 1, JSON.stringify(m));
    ok('the exported note wraps to more than one line', m.lines > 1, String(m.lines));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 18b. the note's text is centred in its frame (issue #82, B62) ---
  // The live editor is .note-text, so editing and rest agree.
  console.log('\n[18b] Note text is centred, editing and at rest (issue #82)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 100, 300);
    await page.waitForTimeout(60);
    await page.keyboard.type('centred words');
    ok('the editor centres as it types', await page.evaluate(() =>
      document.activeElement.classList.contains('note-text') &&
      getComputedStyle(document.activeElement).textAlign === 'center'));
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(300);
    ok('the resting note stays centred', await page.evaluate(() =>
      getComputedStyle(document.querySelector('.note-text')).textAlign === 'center'));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 19. the All-Boards picker + per-category drill (issue #112, B74) ---
  // "All boards" raises a 2x2 category picker; each category has its own drilled screen. Drag-between-categories lives on the desktop rail (test/desktop.js [D16]).
  console.log('\n[19] The All-Boards picker and per-category drill (issue #112, B74)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // Two pre-#58 legacy records with no category: what a record that never had one reads as (B21, B67).
    await page.evaluate(async () => {
      const mk = async (title, ageMs) => {
        const r = newBoardRecord();
        r.title = title;
        delete r.category;
        r.createdAt = r.updatedAt = Date.now() - ageMs;
        await idbPut(r);
      };
      await mk('Legacy one', 50000);
      await mk('Legacy two', 60000);
    });
    await reopen(page, 'Legacy one');

    // -- the picker is the lot-grid: four category tiles, clockwise -----------
    await page.evaluate(() => goToList());
    await page.waitForTimeout(200);
    const pick = await page.evaluate(() => {
      const menu = document.querySelector('#lot-menu');
      const btns = [...menu.querySelectorAll('.cat-button')];
      const boxes = btns.map(b => b.getBoundingClientRect());
      return {
        menuShown: !menu.hidden,
        listHidden: document.querySelector('#list-view').hidden,
        lotDataKept: document.querySelector('#lot-items') !== null,
        cats: btns.map(b => b.dataset.cat),
        labels: btns.map(b => b.textContent),
        cols: getComputedStyle(menu).gridTemplateColumns.split(' ').filter(Boolean).length,
        floor: Math.min(...boxes.map(r => Math.min(r.width, r.height))),
      };
    });
    ok('All boards raises the lot-grid, not the list screen',
       pick.menuShown && pick.listHidden);
    ok('the board\'s own Parking Lot data is untouched beneath it (B74)', pick.lotDataKept);
    ok('the grid is a 2x2 of four tiles', pick.cols === 2 && pick.cats.length === 4,
       JSON.stringify(pick.cats));
    // GRID_ORDER lays them row-major [todo, unsorted, idea, learning] so the
    // clockwise reading from the top-left is To Do, Notes, Learning, Ideas.
    ok('clockwise from top-left: To Do, Notes, Learning, Ideas',
       pick.cats.join(',') === 'todo,unsorted,idea,learning', JSON.stringify(pick.cats));
    ok('each tile names its category (short names, no redundant "Boards" — B78)',
       pick.labels.join('|') === 'To Do|Notes|Ideas|Learning',
       JSON.stringify(pick.labels));
    ok('the tiles clear the 44px touch floor (UIUX §6)', pick.floor >= 44, String(pick.floor));

    // The grid lives in #lot inside #board: a To-Do tile must resolve its own blue even inside a Learning board (B77).
    const leak = await page.evaluate(() => {
      const board = document.getElementById('board');
      const prev = board.dataset.cat;
      board.dataset.cat = 'learning';        // stand the grid over a Learning board
      const todoTile = document.querySelector('#lot-menu .cat-button[data-cat="todo"]');
      const cs = getComputedStyle(todoTile);
      const todoFrame = cs.getPropertyValue('--frame').trim().toLowerCase();
      const todoWater = cs.getPropertyValue('--water-top').trim().toLowerCase();
      const boardFrame = getComputedStyle(board).getPropertyValue('--frame').trim().toLowerCase();
      board.dataset.cat = prev;              // restore
      return { todoFrame, todoWater, boardFrame };
    });
    ok('the To-Do tile keeps its own blue rung under a Learning board scope (B77)',
       leak.todoFrame === '#698ebf' && leak.boardFrame === '#b57a9b', JSON.stringify(leak));
    // The tile's water ground is re-asserted per family too (B89).
    ok('the To-Do tile keeps its own water ground under a Learning board scope (B89)',
       leak.todoWater === '#34697f', JSON.stringify(leak));

    // Tapping a tile drills into that category's own screen.
    const tile = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#lot-menu .cat-button')].find(x => x.dataset.cat === 'unsorted');
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, tile.x, tile.y);
    await page.waitForTimeout(300);
    ok('tapping Notes drills to its screen alone', await page.evaluate(() =>
      document.querySelector('#list-view').hidden === false &&
      document.querySelector('#lot-menu').hidden === true &&
      document.querySelectorAll('#list-rows .board-cat').length === 1 &&
      document.querySelector('#list-rows .board-cat').dataset.cat === 'unsorted'));
    ok('the drilled Notes screen holds the two legacy records', await page.evaluate(() =>
      document.querySelectorAll('.board-cat[data-cat="unsorted"] .board-row').length === 2));

    // Back returns picker <- drill, then board <- picker (B9, the OS back gesture).
    await page.evaluate(() => history.back());
    await page.waitForTimeout(250);
    ok('back returns from the drill to the picker', await page.evaluate(() =>
      document.querySelector('#lot-menu').hidden === false &&
      document.querySelector('#list-view').hidden === true));
    await page.evaluate(() => history.back());
    await page.waitForTimeout(250);
    ok('back again returns from the picker to the board', await page.evaluate(() =>
      document.querySelector('#lot-menu').hidden === true &&
      document.querySelector('#list-view').hidden === true && !listOpen));
    ok('and the board\'s real Parking Lot is back', await page.evaluate(() =>
      !document.querySelector('#lot').classList.contains('menu-open')));

    // -- the seeded board is in To-Do; the legacy two were never written (B21) --
    await openCat(page, 'todo');
    ok('the seeded first-run board sits in To-Do', await page.evaluate(() => {
      // B108's day board is a legitimate second To-Do row now; what this
      // asserts is that the boot-created first-run board is among them.
      const rows = [...document.querySelectorAll('.board-cat[data-cat="todo"] .board-row')];
      return rows.length >= 1 && rows.some(r => !/\/\d\d\/\d\d To Do$/.test(r.textContent));
    }));
    ok('nothing was written to file the legacy records (B21)', await page.evaluate(async () =>
      (await idbGetAll()).filter(b => b.category === undefined && b.catStamp === undefined).length === 2));

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 19b. a drilled category pages its overflow, never scrolls (B44/B74) --
  console.log('\n[19b] A drilled category pages its overflow and never scrolls');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      // A drilled category takes the whole screen, so seed well past its budget to force 3+ pages.
      for (let i = 0; i < 100; i++) {
        const r = newBoardRecord();
        r.title = 'Seed ' + i;
        r.category = 'unsorted';
        r.createdAt = r.updatedAt = Date.now() - (i + 2) * 100000;
        await idbPut(r);
      }
    });
    await page.reload();
    await page.waitForTimeout(500);
    await openCat(page, 'unsorted');

    const pg = await page.evaluate(async () => {
      const un = document.querySelector('.board-cat[data-cat="unsorted"]');
      const pager = un.querySelector('.cat-pager');
      const btns = [...pager.querySelectorAll('.pager-btn')];
      const all = await idbGetAll();
      const cards = un.querySelector('.cat-cards');
      return {
        onlyOne: document.querySelectorAll('#list-rows .board-cat').length === 1,
        visible: !pager.hidden,
        disabled: btns.map(b => b.disabled),
        labels: btns.map(b => b.getAttribute('aria-label')),
        ind: un.querySelector('.cat-pages').textContent,
        onPage: un.querySelectorAll('.board-row').length,
        total: all.filter(b => catOf(b) === 'unsorted').length,
        noScroll: cards.scrollHeight <= cards.clientHeight + 1,
        listNoScroll: (() => { const v = document.querySelector('#list-view'); return v.scrollHeight <= v.clientHeight + 1; })(),
        cols: getComputedStyle(cards).gridTemplateColumns.split(' ').filter(Boolean).length,
        floor: Math.min(...btns.map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height))),
      };
    });
    ok('the drill shows exactly its one category', pg.onlyOne);
    ok('pager visible in Notes', pg.visible);
    ok('pager is first/prev/next/last', pg.labels.join(',') ===
       'First page,Previous page,Next page,Last page', pg.labels.join(','));
    ok('first/prev disabled on page 0; next/last enabled',
       pg.disabled[0] && pg.disabled[1] && !pg.disabled[2] && !pg.disabled[3], JSON.stringify(pg.disabled));
    const pages = Math.ceil(pg.total / pg.onPage);
    ok('indicator reads 1/' + pages, pg.ind === '1/' + pages,
       pg.ind + ' (total=' + pg.total + ' onPage=' + pg.onPage + ')');
    ok('the seed still overflows into 3+ pages', pages >= 3, 'pages=' + pages);
    // B82: the drilled panel is a third of the viewport, and a row carries three cards.
    ok('the cards track is three columns wide (B82)', pg.cols === 3, String(pg.cols));
    ok('the shown page does not overflow its clip', pg.noScroll);
    ok('the drill panel itself does not scroll', pg.listNoScroll);
    ok('pager buttons clear the 44px touch floor', pg.floor >= 44, String(pg.floor));

    // Page turns are inert navigation — instant, no 400ms window (B22).
    const tapPager = async (lbl) => {
      const b = await page.evaluate((l) => {
        const r = document.querySelector('.board-cat[data-cat="unsorted"] .pager-btn[aria-label="' + l + '"]').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, lbl);
      await tap(page, b.x, b.y);
      await page.waitForTimeout(150);
    };
    const unState = () => page.evaluate(() => {
      const un = document.querySelector('.board-cat[data-cat="unsorted"]');
      const btn = (l) => un.querySelector('.pager-btn[aria-label="' + l + '"]');
      return { ind: un.querySelector('.cat-pages').textContent, first: un.querySelector('.board-row').dataset.id,
               nextOff: btn('Next page').disabled, lastOff: btn('Last page').disabled };
    });
    const p0 = await unState();
    await tapPager('Next page');
    let s = await unState();
    ok('next turns to page 2', s.ind === '2/' + pages && s.first !== p0.first, s.ind);
    await tapPager('Last page');
    s = await unState();
    ok('last jumps to the end, next/last disable', s.ind === pages + '/' + pages && s.nextOff && s.lastOff, s.ind);
    await tapPager('Previous page');
    s = await unState();
    ok('prev steps back', s.ind === (pages - 1) + '/' + pages, s.ind);
    await tapPager('First page');
    s = await unState();
    ok('first returns to page 1', s.ind === '1/' + pages && s.first === p0.first, s.ind);
    ok('a page turn opened no board', await page.evaluate(() =>
      document.querySelector('#list-view').hidden === false));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 19c. last touch orders a drilled category (issue #97, B69) ----------
  console.log('\n[19c] A board edited through the app returns to the top of its category (B69)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      for (let i = 0; i < 6; i++) {
        const r = newBoardRecord();
        r.title = 'Order ' + i;
        r.category = 'unsorted';
        r.catStamp = r.createdAt = r.updatedAt = Date.now() - (i + 2) * 100000;
        await idbPut(r);
      }
    });
    await page.reload();
    await page.waitForTimeout(500);
    await openCat(page, 'unsorted');

    const unSorted = () => page.evaluate(async () => {
      const all = await idbGetAll();
      return all.map(b => (state.current && b.id === state.current.id) ? state.current : b)
                .filter(b => catOf(b) === 'unsorted').sort(catOrder).map(b => b.id);
    });
    const unShown = () => page.evaluate(() =>
      [...document.querySelectorAll('.board-cat[data-cat="unsorted"] .board-row')].map(c => c.dataset.id));
    const order0 = await unSorted();
    const shown0 = await unShown();
    // The SECOND card on the page — visible, and not already first.
    const target = shown0[1];
    ok('a non-first card is under test', !!target && target !== order0[0], String(target));
    const tbox = await page.evaluate((id) => {
      const r = document.querySelector('.board-row[data-id="' + id + '"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, target);
    await tap(page, tbox.x, tbox.y);
    await page.waitForTimeout(await page.evaluate(() => ACTION_DELAY + 200)); // past guard; two pops → board
    ok('the second card opened its board', await page.evaluate(() => state.current.id) === target);
    ok('and the nav returned all the way to the board', await page.evaluate(() =>
      !listOpen && document.querySelector('#list-view').hidden === true &&
      document.querySelector('#lot-menu').hidden === true));
    // A genuine edit: capture a note and commit it — the commit's saveNow() stamps updatedAt.
    await tap(page, 200, 500);
    await page.waitForTimeout(80);
    await page.keyboard.type('touched');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(400);
    await openCat(page, 'unsorted');
    const order1 = await unSorted();
    ok('the edited board is now first in its category', order1[0] === target,
       order1.join(',') + ' (edited ' + target + ')');
    ok('and its card is first on the page', (await unShown())[0] === target, (await unShown()).join(','));
    ok('the boards nobody touched keep their relative order',
       order1.filter(id => id !== target).join(',') === order0.filter(id => id !== target).join(','),
       order1.join(',') + ' vs ' + order0.join(','));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 20. per-category creation on the drilled screen (issue #88 / #112) ---
  // Each category's screen carries its own New board control on the head row; the pager sits below.
  console.log('\n[20] Per-category New board on the drilled screen: head row, pager, create-in-category');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      // Past the full-screen single-category budget (B74) so the pager row is
      // under test beneath the cards.
      for (let i = 0; i < 60; i++) {
        const r = newBoardRecord();
        r.title = 'Fill ' + i;
        r.category = 'unsorted';
        r.catStamp = r.createdAt = r.updatedAt = Date.now() - (i + 1) * 100000;
        await idbPut(r);
      }
    });
    await page.reload();
    await page.waitForTimeout(500);
    await openCat(page, 'unsorted');

    ok('the global New board buttons are gone', await page.evaluate(() =>
      !document.querySelector('#new-board') && !document.querySelector('#pane-new')));
    const geo = await page.evaluate(() => {
      const sec = document.querySelector('#list-rows .board-cat');
      const s = sec.getBoundingClientRect();
      const a = sec.querySelector('.cat-add').getBoundingClientRect();
      const h = sec.querySelector('.cat-head').getBoundingClientRect();
      const cards = sec.querySelector('.cat-cards');
      const pager = sec.querySelector('.cat-pager');
      const kids = pager && !pager.hidden ? [...pager.children].map(k => k.getBoundingClientRect()) : null;
      const span = sec.querySelector('.cat-head span');
      return {
        cat: sec.dataset.cat,
        addRight: Math.abs(a.right - s.right),
        headH: h.height, addH: a.height, addW: a.width,
        headOverflow: span.scrollWidth > span.clientWidth + 1,
        pagerVisible: !!kids,
        pagerBelow: kids ? pager.getBoundingClientRect().top >= cards.getBoundingClientRect().bottom : null,
        pagerCentre: kids ? Math.abs((Math.min(...kids.map(k => k.left)) + Math.max(...kids.map(k => k.right))) / 2 - (s.left + s.width / 2)) : null,
        clip: cards.scrollHeight <= cards.clientHeight + 1,
      };
    });
    ok('the New board control is anchored to the section\'s right edge (±1)',
       geo.addRight <= 1, String(geo.addRight));
    ok('the head row is one box: header height = button height',
       Math.abs(geo.headH - geo.addH) < 0.5, JSON.stringify([geo.headH, geo.addH]));
    ok('the control clears the 44px touch floor', geo.addH >= 44 && geo.addW >= 44,
       JSON.stringify([geo.addW, geo.addH]));
    ok('no header truncates beside its control', !geo.headOverflow, String(geo.headOverflow));
    ok('a visible pager is under test', geo.pagerVisible);
    ok('the pager sits below the cards', geo.pagerBelow);
    ok('and centres on its section (±1)', geo.pagerCentre <= 1, String(geo.pagerCentre));
    ok('the section does not overflow its clip', geo.clip);
    ok('the drill screen itself does not scroll', await page.evaluate(() => {
      const v = document.querySelector('#list-view');
      return v.scrollHeight <= v.clientHeight + 1;
    }));
    await ctx.close();
  }

  // The longest category name — "Learning" (B78 dropped the redundant "Boards")
  // — keeps its whole self beside the New board control on its own drilled screen.
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const r = newBoardRecord(); r.title = 'A learning board';
      r.category = 'learning'; r.catStamp = r.createdAt = r.updatedAt = Date.now();
      await idbPut(r);
    });
    await page.reload();
    await page.waitForTimeout(500);
    await openCat(page, 'learning');
    ok('"Learning" head does not truncate beside its control (B74/B78)',
       await page.evaluate(() => {
         const span = document.querySelector('#list-rows .board-cat[data-cat="learning"] .cat-head span');
         return span.textContent === 'Learning' && span.scrollWidth <= span.clientWidth + 1;
       }));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // Tap the drilled category's own New board control: it creates and opens the
  // board IN that category, instantly (B81).
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.reload();
    await page.waitForTimeout(400);
    await openCat(page, 'todo');
    const before = await page.evaluate(() => state.current.id);
    const btn = await page.evaluate(() => {
      const r = document.querySelector('.board-cat[data-cat="todo"] .cat-add').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, btn.x, btn.y);
    await page.waitForTimeout(80);
    ok('no acknowledgment fill: the beat is retired (B81)',
       await page.evaluate(() => !document.querySelector('.cat-add.tapped')));
    await page.waitForTimeout(600);
    ok('it opened onto the new board', await page.evaluate(() =>
      document.querySelector('#list-view').hidden !== false && !listOpen));
    const rec = await page.evaluate(async () => {
      const all = await idbGetAll();
      const newest = all.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
      return { cat: newest.category, stamp: typeof newest.catStamp, opened: newest.id === state.current.id };
    });
    ok('the record is written into To-Do, stamped, and open',
       rec.cat === 'todo' && rec.stamp === 'number' && rec.opened, JSON.stringify(rec));
    ok('and it is a new board, not the one that was open',
       await page.evaluate(() => state.current.id) !== before);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 21. the board-action row: All boards / Export, declared above the lot -
  console.log('\n[21] The board-action row above the Parking Lot (issue #126, B83)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    const geo = await page.evaluate(() => {
      const row = document.querySelector('#board-actions');
      const btns = [...row.querySelectorAll('.board-action')];
      const lot = document.querySelector('#lot').getBoundingClientRect();
      const rs = parseFloat(getComputedStyle(document.querySelector('#board'))
        .getPropertyValue('--rs')) || 1;
      const hit = parseFloat(getComputedStyle(row).getPropertyValue('--hit')) || 0;
      const collar = getComputedStyle(btns[0], '::before');
      const boards = btns[0].getBoundingClientRect(), exp = btns[1].getBoundingClientRect();
      return {
        gone: document.querySelector('#title-menu') === null,
        role: row.getAttribute('role'),
        labels: btns.map(b => b.querySelector('.label').textContent),
        hasGlyph: btns.every(b => !!b.querySelector('.glyph svg')),
        onLight: btns.every(b => b.classList.contains('on-light')),
        lotTop: lot.top, rowBottom: Math.max(boards.bottom, exp.bottom), rs, hit,
        collarTop: collar.top, collarBottom: collar.bottom,
        boards: { x: boards.x + boards.width / 2, y: boards.y + boards.height / 2,
                  w: boards.width, h: boards.height, top: boards.top },
        exp: { x: exp.x + exp.width / 2, y: exp.y + exp.height / 2, w: exp.width, h: exp.height },
      };
    });
    ok('the old #title-menu handle is gone', geo.gone);
    ok('the row is a labelled group of four tabs: All, Export, Import, Calendar (B92 re-grammared by #145 R7.2)',
       geo.role === 'group' && geo.labels.length === 4 &&
       /All/.test(geo.labels[0]) && /Export/.test(geo.labels[1]) &&
       /Import/.test(geo.labels[2]) && /Calendar/.test(geo.labels[3]), JSON.stringify(geo.labels));
    ok('each tab carries its drawn mark and rebinds ink via .on-light',
       geo.hasGlyph && geo.onLight);
    ok('the row sits above the lot\'s top edge', geo.rowBottom <= geo.lotTop + 0.5,
       JSON.stringify([geo.rowBottom, geo.lotTop]));
    // UIUX §6 / B7: the flat tab is under the floor; the collar clears it.
    ok('both tabs clear the 44px touch floor (width on their own, height via the collar)',
       geo.boards.w >= 44 && geo.exp.w >= 44 &&
       geo.boards.h + 2 * geo.hit * geo.rs >= 44 && geo.exp.h + 2 * geo.hit * geo.rs >= 44,
       JSON.stringify([geo.boards.w, geo.boards.h + 2 * geo.hit * geo.rs, geo.hit, geo.rs]));
    // The collar is asymmetric (B83): spent UPWARD, onto the canvas, away from
    // the lot below — the mirror of the handle's downward collar.
    ok('the collar reaches up, never down into the lot',
       geo.collarBottom === '0px' && parseFloat(geo.collarTop) <= 0,
       JSON.stringify([geo.collarTop, geo.collarBottom]));

    // Press the collar above the tab, over bare canvas: the passthrough must fire the tab, not drop a note.
    const before = await noteCount(page);
    await tap(page, geo.boards.x, geo.boards.top - geo.hit * geo.rs);
    await page.waitForTimeout(200);
    const opened = await page.evaluate(() => ({
      grid: document.querySelector('#lot-menu').hidden === false,
      lotMenuOpen, listOpen,
      label: document.querySelector('#action-boards .label').textContent,
    }));
    ok('All boards raised the lot-grid — no note on the canvas beneath the collar',
       opened.grid && opened.lotMenuOpen && (await noteCount(page)) === before,
       JSON.stringify([opened.grid, opened.lotMenuOpen]));
    ok('and the tab flips its label to This board', /This board/.test(opened.label), opened.label);

    // The toggle's other face returns you, however the surface was raised.
    const back = await page.evaluate(() => {
      const r = document.querySelector('#action-boards').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, back.x, back.y);
    await page.waitForTimeout(300);
    ok('This board returns to the board — grid gone, label back to All (R7.2\'s short form)',
       await page.evaluate(() => document.querySelector('#lot-menu').hidden === true &&
         !lotMenuOpen && !listOpen &&
         /^All$/.test(document.querySelector('#action-boards .label').textContent)));

    // history.go is async and not idempotent: the popping guard drops a re-entrant returnToBoard (B83).
    await page.evaluate(() => goToList());
    await page.waitForTimeout(200);
    const pops = await page.evaluate(() => {
      let n = 0; const real = history.go.bind(history);
      history.go = (d) => { n++; real(d); };
      returnToBoard(); returnToBoard();            // the second must be dropped
      history.go = real;
      return n;
    });
    await page.waitForTimeout(300);
    ok('a re-entrant returnToBoard pops once, never past the board (B83)', pops === 1, String(pops));
    ok('and it landed back on the board', await page.evaluate(() =>
      !!document.querySelector('#board') && !listOpen && !lotMenuOpen));

    // Export is now a CHOICE (B92): the tab opens the PDF · JSON menu at the
    // tab, and the PDF leaf commits (a file leaves the device).
    const beforeExport = await noteCount(page);
    await tap(page, geo.exp.x, geo.exp.y);
    await page.waitForTimeout(250);
    const choice = await page.evaluate(() =>
      [...document.querySelectorAll('#menu button')].map(b => b.textContent));
    ok('the Export tab opened the PDF · JSON choice menu (B92)',
       choice.length === 2 && /PDF/.test(choice[0]) && /JSON/.test(choice[1]), JSON.stringify(choice));
    const pdfBtn = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#menu button')].find(x => /PDF/.test(x.textContent));
      const r = b.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      tap(page, pdfBtn.x, pdfBtn.y),
    ]);
    const s = fs.readFileSync(await dl.path()).toString('latin1');
    ok('the choice menu PDF leaf produced a PDF', s.startsWith('%PDF-') && s.trimEnd().endsWith('%%EOF'));
    ok('exporting created no note under the tab', (await noteCount(page)) === beforeExport);

    // The anchor long-press menu is retired (B92): a long-press on the title
    // opens nothing — the row above the lot is the only route.
    const t = await page.evaluate(() => {
      const r = document.querySelector('#anchor-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + 24 };
    });
    await tap(page, t.x, t.y, 700);
    await page.waitForTimeout(200);
    ok('long-press on the title opens no menu (B92)',
       await page.evaluate(() => document.querySelector('#menu').hidden !== false));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 22. the drilled category's budget is measured, never a constant ---
  // catPageCap told one section is drawn; B42's measured law and B70's two-column row hold per drill; an empty drill never scrolls.
  console.log('\n[22] The drilled category takes the whole screen; its budget is measured (B42/B70/B74)');
  {
    // -- a full category: two columns, a measured page, honest pager, no scroll
    {
      const { ctx, page, errors } = await newMobilePage(browser);
      await page.evaluate(async () => {
        for (const b of await idbGetAll()) await idbDelete(b.id);
        // Past the full-screen single-category budget (B74), so the pager shows.
        for (let i = 0; i < 60; i++) {
          const r = newBoardRecord();
          r.title = 'Note ' + i;
          r.category = 'unsorted';
          r.catStamp = r.createdAt = r.updatedAt = Date.now() - (i + 1) * 100000;
          await idbPut(r);
        }
      });
      await page.reload();
      await page.waitForTimeout(500);
      await openCat(page, 'unsorted');
      const s = await page.evaluate(async () => {
        const sec = document.querySelector('#list-rows .board-cat');
        const cards = sec.querySelector('.cat-cards');
        const v = document.querySelector('#list-view');
        const all = await idbGetAll();
        const vr = v.getBoundingClientRect();
        const oneDate = sec.querySelector('.board-row .row-date');
        return {
          only: document.querySelectorAll('#list-rows .board-cat').length,
          cols: getComputedStyle(cards).gridTemplateColumns.split(' ').filter(Boolean).length,
          onPage: sec.querySelectorAll('.board-row').length,
          total: all.filter(b => catOf(b) === 'unsorted').length,
          ind: sec.querySelector('.cat-pager').hidden ? null : sec.querySelector('.cat-pages').textContent,
          cardFloor: Math.min(99, ...[...sec.querySelectorAll('.board-row')].map(c => c.getBoundingClientRect().height)),
          clip: cards.scrollHeight <= cards.clientHeight + 1,
          listNoScroll: v.scrollHeight <= v.clientHeight + 1,
          // The slide-up panel (B82): a bottom third of the viewport, the board
          // visible above it, risen to translateY(0) via .show.
          risen: v.classList.contains('show'),
          panelTop: Math.round(vr.top),
          panelBottom: Math.round(vr.bottom),
          panelH: Math.round(vr.height),
          vh: window.innerHeight,
          // Every card carries a "Last Updated: MM/DD/YY" line (B82).
          dateText: oneDate ? oneDate.textContent : null,
          dateCount: sec.querySelectorAll('.board-row .row-date').length,
        };
      });
      ok('the drill draws exactly one section', s.only === 1, String(s.only));
      ok('the cards track is three columns wide (B82)', s.cols === 3, String(s.cols));
      ok('no card is under the 44px touch floor (UIUX §6)', s.cardFloor >= 44, String(s.cardFloor));
      // The slide-up panel is a bottom third of the viewport, board still behind it (B82).
      ok('the drilled list rose to a bottom panel', s.risen && s.panelBottom >= s.vh - 1,
         JSON.stringify([s.risen, s.panelBottom, s.vh]));
      ok('the panel is about a third of the viewport, the board visible above',
         s.panelTop > s.vh * 0.5 && Math.abs(s.panelH - s.vh / 3) <= 8,
         JSON.stringify([s.panelTop, s.panelH, s.vh]));
      ok('every card carries a Last Updated MM/DD/YY line (B82)',
         s.dateCount === s.onPage && /^Last Updated: \d{2}\/\d{2}\/\d{2}$/.test(s.dateText || ''),
         JSON.stringify([s.dateCount, s.onPage, s.dateText]));
      ok('the third-of-the-viewport panel still clears several cards (B82)', s.onPage >= 6,
         JSON.stringify([s.onPage, s.total]));
      ok('the budget is measured, and the pager says so',
         s.ind === '1/' + Math.ceil(s.total / s.onPage), s.ind + ' onPage=' + s.onPage);
      ok('the section does not overflow its clip', s.clip);
      ok('the panel itself does not scroll', s.listNoScroll);
      // The board behind the risen panel is context, not a capture surface (B82):
      // a tap on the exposed sheet above the panel must not drop a note on it.
      const notesBefore = await page.evaluate(() => (state.current.notes || []).length);
      await tap(page, 190, 200);         // well above panelTop (~564): bare board
      await page.waitForTimeout(120);
      const inert = await page.evaluate(() => {
        const v = document.querySelector('#list-view');
        return { notes: (state.current.notes || []).length, shown: v.hidden === false && v.classList.contains('show') };
      });
      ok('a tap on the board behind the panel captures nothing (B82)',
         inert.notes === notesBefore && inert.shown, JSON.stringify([inert.notes, notesBefore, inert.shown]));
      ok('no page errors', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }

    // -- an empty category: head + New board survive, and nothing scrolls -----
    {
      const { ctx, page, errors } = await newMobilePage(browser);
      await page.reload();
      await page.waitForTimeout(400);
      await openCat(page, 'learning');   // nothing seeded here: an empty drill
      const s = await page.evaluate(() => {
        const sec = document.querySelector('#list-rows .board-cat');
        const v = document.querySelector('#list-view');
        const add = sec.querySelector('.cat-add').getBoundingClientRect();
        return {
          cat: sec.dataset.cat,
          label: sec.querySelector('.cat-head span').textContent,
          cards: sec.querySelectorAll('.board-row').length,
          addBox: [Math.round(add.width), Math.round(add.height)],
          listNoScroll: v.scrollHeight <= v.clientHeight + 1,
        };
      });
      ok('an empty category still names itself and offers New board',
         s.cat === 'learning' && s.label === 'Learning' &&
         s.addBox[0] >= 44 && s.addBox[1] >= 44, JSON.stringify(s));
      ok('an empty drill holds no cards and does not scroll',
         s.cards === 0 && s.listNoScroll, JSON.stringify([s.cards, s.listNoScroll]));

      // Creating in the empty drilled category still works and opens the board.
      const btn = await page.evaluate(() => {
        const r = document.querySelector('.board-cat[data-cat="learning"] .cat-add').getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
      await tap(page, btn.x, btn.y);
      await page.waitForTimeout(600);
      ok('New board in an empty Learning drill creates there and opens it',
         await page.evaluate(async () => {
           const all = await idbGetAll();
           const newest = all.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
           return newest.category === 'learning' && newest.id === state.current.id &&
             document.getElementById('board').dataset.cat === 'learning';
         }));
      ok('no page errors', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
  }

  // ---- 23. dismissing the keyboard puts the note away (issue #119, B80) ---
  // Grow back while the note still holds focus is the keyboard leaving: the note must deselect.
  console.log('\n[23] Dismissing the mobile keyboard deselects the active note');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await tap(page, 200, 300);
    await page.waitForTimeout(60);
    await page.keyboard.type('put me away');
    await page.setViewportSize({ width: 384, height: 450 });   // keyboard up
    await page.waitForTimeout(200);
    ok('editor still focused while the keyboard is up (B28)', await activeIsNoteText(page));
    await page.setViewportSize({ width: 384, height: 846 });   // keyboard dismissed
    await page.waitForTimeout(200);
    ok('the note deselects on keyboard dismissal (#119)', !(await activeIsNoteText(page)));
    ok('the note survives — blur committed, not discarded', (await noteCount(page)) === 1,
       'count=' + await noteCount(page));
    ok('its text is unchanged', await page.evaluate(() =>
       document.querySelector('.note-text').textContent) === 'put me away');
    // The first tap after dismissal is a real action, not spent dismissing.
    await tap(page, 200, 560);
    await page.waitForTimeout(60);
    ok('the next tap creates a new note (no dead first tap)', (await noteCount(page)) === 2,
       'count=' + await noteCount(page));
    ok('the new note holds focus', await activeIsNoteText(page));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 24. Note linking (issue #142, B91) ---
  // Long-press → Link → tap another note draws the line; re-linking removes it; a stray tap cancels; deleting prunes.
  console.log('\n[24] Note linking: long-press → Link → tap target (issue #142, B91)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // B108 lands boot on today's linked board; run the Link grammar on a plain board.
    await page.evaluate(async () => {
      const b = (await idbGetAll()).find(r => r.title !== undefined && !r.cal);
      if (b && b.id !== state.current.id) swapBoard(b.id);
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      state.current.notes.length = 0; if (state.current.links) state.current.links.length = 0;
      state.current.notes.push({ id:'la', text:'Alpha', x:80,  y:250, rw:LOGICAL_W, rh:LOGICAL_H, scale:1, state:'active' });
      state.current.notes.push({ id:'lb', text:'Bravo', x:190, y:600, rw:LOGICAL_W, rh:LOGICAL_H, scale:1, state:'active' });
      renderBoard();
    });
    await page.waitForTimeout(120);
    const c = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.note')].map(n => {
      const r = n.getBoundingClientRect(); return [n.dataset.id, { x: r.x + r.width / 2, y: r.y + r.height / 2 }];
    })));
    const links = () => page.evaluate(() => (state.current.links || []).length);
    const lines = () => page.evaluate(() => document.querySelectorAll('#link-layer line').length);
    const chooseLink = () => page.evaluate(() =>
      [...document.querySelectorAll('#menu button')].find(b => /Link/.test(b.textContent)).click());

    // Long-press Alpha → its Copy · Link menu (Copy first, B114).
    await tap(page, c.la.x, c.la.y, 700);
    await page.waitForTimeout(120);
    ok('a note long-press opens a menu (B91)',
       await page.evaluate(() => document.querySelector('#menu').hidden === false));
    const items = await page.evaluate(() => [...document.querySelectorAll('#menu button')].map(b => b.textContent.trim()));
    ok('its items are Copy, Add Title, then Link (B120)', items.join('|') === 'Copy|Add Title|Link', JSON.stringify(items));

    // Choose Link → the mode arms with a hint; tap Bravo → one link + one line.
    await chooseLink();
    await page.waitForTimeout(80);
    ok('Link arms the mode and shows a hint toast', await page.evaluate(() =>
      linkSource !== null && document.querySelector('#toast').dataset.mode === 'link'));
    await tap(page, c.lb.x, c.lb.y);
    await page.waitForTimeout(120);
    ok('tapping the second note creates one link', (await links()) === 1, 'links=' + await links());
    ok('and draws one line', (await lines()) === 1, 'lines=' + await lines());
    ok('the link records both note ids', await page.evaluate(() => {
      const l = state.current.links[0]; return (l.a === 'la' && l.b === 'lb') || (l.a === 'lb' && l.b === 'la');
    }));
    ok('link mode cleared after completing', await page.evaluate(() => linkSource === null));

    // The line sits BELOW notes, is --frame, non-scaling, and click-through.
    ok('the line is a non-scaling --frame stroke below notes, pointer-events:none',
       await page.evaluate(() => {
         const line = document.querySelector('#link-layer line');
         const layer = document.querySelector('#link-layer');
         const cs = getComputedStyle(line), ls = getComputedStyle(layer);
         const znote = Number(getComputedStyle(document.querySelector('.note')).zIndex);
         return ls.pointerEvents === 'none' &&
                cs.getPropertyValue('vector-effect') === 'non-scaling-stroke' &&
                Number(ls.zIndex) < znote;
       }));

    // Re-linking the same pair removes the link (toggle, B91). Wait out the
    // create's re-fire guard (ACTION_DELAY) first.
    await page.evaluate(() => hideToast());
    await page.waitForTimeout(await page.evaluate(() => ACTION_DELAY + 50));
    await tap(page, c.la.x, c.la.y, 700);
    await page.waitForTimeout(100);
    await chooseLink();
    await page.waitForTimeout(80);
    await tap(page, c.lb.x, c.lb.y);
    await page.waitForTimeout(120);
    ok('re-linking the pair removes the link', (await links()) === 0, 'links=' + await links());
    ok('and its line', (await lines()) === 0, 'lines=' + await lines());

    // A tap on empty paper while armed cancels — and creates no note under it.
    await page.evaluate(() => hideToast());
    await page.waitForTimeout(450);
    await tap(page, c.la.x, c.la.y, 700);
    await page.waitForTimeout(100);
    await chooseLink();
    await page.waitForTimeout(80);
    ok('armed again', await page.evaluate(() => linkSource !== null));
    await tap(page, 40, 460);                              // empty paper between the notes
    await page.waitForTimeout(100);
    ok('an empty-paper tap cancels link mode', await page.evaluate(() => linkSource === null));
    ok('and creates no link', (await links()) === 0, 'links=' + await links());
    ok('and no stray note', (await noteCount(page)) === 2, 'count=' + await noteCount(page));

    // Deleting a linked note prunes its link (persist-level integrity, B91).
    await page.evaluate(() => { state.current.links = [{ id:'lk', a:'la', b:'lb' }]; updateLinks(); });
    ok('link re-seeded', (await links()) === 1);
    await page.evaluate(() => deleteNote(noteEls.get('la')));
    await page.waitForTimeout(150);
    ok('deleting a linked note drops its links', (await links()) === 0, 'links=' + await links());
    ok('and the line goes with it', (await lines()) === 0, 'lines=' + await lines());

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // ---- 25. an existing day-note square is editable in place (issue #152, B97) ---
  // Tap a .cal-note to edit it; commit-on-blur writes the record and re-syncs the mirror (B179); an empty commit discards (B8, B180).
  console.log('\n[25] Calendar: tap an existing day-note square edits it in place (issue #152, B97; re-pinned by B153)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // Seed today's card with a day-note record — the {id, rem, next, day}
    // shape the squares render from (B153: the `day` field binds per card).
    const seeded = await page.evaluate(async () => {
      const key = calKey(new Date());
      const rec = { id: 'rem-25a', rem: 'existing note title', next: 'existing note body', day: key };
      await idbPut(rec);
      return { key, id: rec.id };
    });
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(400);
    const open = await page.evaluate(() => !document.getElementById('cal-view').hidden);
    ok('calendar opened with the seeded square rendered on today\'s card — the one zone shows `next` (issue #365)',
      open &&
      (await page.evaluate(() =>
        [...document.querySelectorAll('#cal-today-board .cal-note-text')]
          .some(b => b.textContent === 'existing note body'))));

    // Blur by tapping the day head (inert title ground above the stack).
    const calBlur = async () => tap(page, 192, (await page.evaluate(() => {
      const r = document.getElementById('cal-dayhead').getBoundingClientRect();
      return Math.round(r.top + r.height / 2);
    })));
    const tapZone = async (sel, text) => {
      const p = await page.evaluate(([s, t]) => {
        const z = [...document.querySelectorAll('#cal-today-board ' + s)]
          .find(z => z.textContent === t);
        const r = z.getBoundingClientRect();
        return { x: r.x + Math.min(20, r.width / 2), y: r.y + r.height / 2 };
      }, [sel, text]);
      await tap(page, p.x, p.y);
    };
    const editingCount = () => page.evaluate(() =>
      [...document.querySelectorAll('.cal-note')]
        .filter(n => n.querySelector('[contenteditable]')).length);
    const editState = () => page.evaluate(() => {
      const n = [...document.querySelectorAll('.cal-note')]
        .find(n => n.querySelector('[contenteditable]'));
      if (!n) return null;
      const ae = document.activeElement;
      return { body: n.querySelector('.cal-note-text').textContent,
               focused: ae && (ae.classList.contains('cal-note-text') ? 'body' : null) };
    });

    // Flow 1: open, focus, caret at the END (the issue's expected behavior).
    await tapZone('.cal-note-text', 'existing note body');
    await page.waitForTimeout(80);
    const editing = await editState();
    ok('the tap opens the existing editor on the square', !!editing, 'none found');
    ok('the tapped zone has focus (keyboard opens, inside the gesture)',
      editing && editing.focused === 'body');
    // The caret-at-end contract is proven behaviorally (the B90 pattern):
    // typing a marker must append — an end-placed caret means the marker
    // lands after the existing text, never inside it.
    await page.keyboard.type('!');
    await page.waitForTimeout(80);
    ok('the caret sits at the end of the text (issue #152 expected behavior — typing appends)',
      (await editState()).body === 'existing note body!');
    await calBlur();
    await page.waitForTimeout(400);

    // Flow 2: a second tap must not re-arm or double-commit; exactly one square carries contenteditable.
    await tapZone('.cal-note-text', 'existing note body!');   // opens the editor (arm 1)
    await page.waitForTimeout(80);
    const armed1 = await editingCount();
    await tapZone('.cal-note-text', 'existing note body!');   // the second tap while editing
    await page.waitForTimeout(120);
    const armed2 = await editingCount();
    ok('a second tap while editing does not re-arm the editor (exactly one editor open)',
      armed1 === 1 && armed2 === 1, 'armed=' + armed1 + '->' + armed2);
    await calBlur();                             // close flow 2's editor
    await page.waitForTimeout(400);

    // Flow 3: type the edit, blur, read back what persisted (the record).
    await tapZone('.cal-note-text', 'existing note body!');
    await page.waitForTimeout(80);
    await page.keyboard.type(' EDITED');
    await calBlur();
    await page.waitForTimeout(400);              // commit + debounced save
    const after = await page.evaluate(async (id) => {
      const all = await idbGetAll();
      const rec = all.find(r => r.id === id);
      return { rem: rec && rec.rem, next: rec && rec.next, day: rec && rec.day };
    }, seeded.id);
    ok('the edit persisted `next` to the day-note record — `rem` untouched (issue #365: one zone, one field)',
      after.rem === 'existing note title' && after.next === 'existing note body! EDITED'
        && after.day === seeded.key, JSON.stringify(after));

    // Flow 4: empty commit discards (B8); seed an empty record, open its square, blur.
    const doomed = await page.evaluate(async () => {
      const r = { id: 'rem-25doom', rem: '', next: '', day: calKey(new Date()) };
      await idbPut(r);
      renderCal();
      await new Promise(res => setTimeout(res, 300));
      return r.id;
    });
    await page.waitForTimeout(200);
    await tapZone('.cal-note-text', '');
    await page.waitForTimeout(80);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await calBlur();
    await page.waitForTimeout(400);
    const gone = await page.evaluate(async (id) => {
      const all = await idbGetAll();
      return { record: all.some(r => r.id === id) };
    }, doomed);
    ok('an empty commit discards the day-note record and its square (B8)',
      !gone.record, JSON.stringify(gone));

    // Flow 4b: clearing the visible text deletes the square even when its
    // hidden `rem` holds an old title (B180) — the title goes with it.
    const doomedRem = await page.evaluate(async () => {
      const r = { id: 'rem-25old', rem: 'OLD TITLE', next: 'gone soon', day: calKey(new Date()) };
      await idbPut(r);
      renderCal();
      await new Promise(res => setTimeout(res, 300));
      return r.id;
    });
    await page.waitForTimeout(200);
    await tapZone('.cal-note-text', 'gone soon');
    await page.waitForTimeout(80);
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await calBlur();
    await page.waitForTimeout(400);
    const goneRem = await page.evaluate(async (id) => {
      const all = await idbGetAll();
      return { record: all.some(r => r.id === id),
               square: [...document.querySelectorAll('.cal-note')].some(n => n.dataset.id === id) };
    }, doomedRem);
    ok('clearing a square\'s visible text deletes the record and its square even when its hidden `rem` holds text (B8, B180)',
      !goneRem.record && !goneRem.square, JSON.stringify(goneRem));

    // Flow 5: the one zone seats the caret on a fresh tap (issue #365); re-locate after render.
    await tapZone('.cal-note-text', 'existing note body! EDITED');
    await page.waitForTimeout(80);
    ok('a tap on the square seats the caret in its one zone',
      (await editState()).focused === 'body');
    await page.keyboard.type(' updated');
    await calBlur();
    await page.waitForTimeout(400);
    const bodyAfter = await page.evaluate(async (id) => {
      const rec = (await idbGetAll()).find(r => r.id === id);
      return { rem: rec.rem, next: rec.next };
    }, seeded.id);
    ok('the zone edit commits `next` with `rem` carried through untouched',
      bodyAfter.rem === 'existing note title' &&
      bodyAfter.next === 'existing note body! EDITED updated', JSON.stringify(bodyAfter));

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 25b. Non-today cards shrink to their content; the face flows from the top of the view (issue #170 + #191 + #293; B153) ---
  // Non-today cards are content-sized; today keeps the stack's dominant share; slack falls below the month view, above the exit row.
  console.log('\n[25b] Calendar: non-today cards shrink; the face flows from the top, the slack below the month view (issue #170 + #191 + #293, re-seated by B153)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      const tk = calKey(new Date());
      const tm = new Date(); tm.setDate(tm.getDate() + 1);
      await idbPut({ id: 'rem-25b-long', rem: 'LONG NOTE',
        next: 'a long body of text that must wrap onto two comfortable lines', day: tk });
      await idbPut({ id: 'rem-25b-short', rem: 'SHORT NOTE', next: '', day: calKey(tm) });
    });
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(400);
    const g = await page.evaluate(() => {
      const stack = document.getElementById('cal-stack').getBoundingClientRect();
      const days = [...document.querySelectorAll('#cal-stack .cal-day')];
      const note = [...document.querySelectorAll('#cal-today-board .cal-note')]
        .find(n => n.querySelector('.cal-note-text').textContent.startsWith('a long body'));
      const nr = note && note.getBoundingClientRect();
      const month = document.getElementById('cal-month').getBoundingClientRect();
      const top = document.getElementById('cal-top').getBoundingClientRect();
      return {
        board: +document.getElementById('cal-today-board').getBoundingClientRect().height.toFixed(1),
        others: days.map(d => +d.getBoundingClientRect().height.toFixed(1)),
        noteH: nr ? +nr.height.toFixed(1) : null,
        noteInCard: note ? !!note.closest('#cal-today-board') : false,
        monthBottomGap: +(top.top - month.bottom).toFixed(1),
        monthBelowStack: +(month.top - stack.bottom).toFixed(1),
        vh: window.innerHeight,
        fits: +(month.bottom).toFixed(1) <= window.innerHeight,
      };
    });
    ok('the Today board body is the stack\'s dominant surface (the full-width board; the 1.6 card cap retired with today\'s stack seat — #384)',
      g.board >= 60 && g.others.every(h => h <= g.board), JSON.stringify(g));
    ok("the long day-note body renders inside the Today board's row, wrapped and readable, unclipped",
      g.noteInCard && g.noteH >= 30, 'inCard=' + g.noteInCard + ' h=' + g.noteH);
    ok('the future day cards shrink to their content (the empty cards at the row\'s floor, the square-bearing card fit to its square)',
      // Issue #397 (B165) re-pins the empty-card floor: the date compartment's "+" moves it ~57 → ~65px.
      g.others.every(h => h >= 40 && h <= 110) && g.others.some(h => h < 70), JSON.stringify(g.others));
    ok('the face flows from the top: the month view follows the stack and the slack falls below it, above the exit row (B153 re-seats #293)',
      g.monthBelowStack >= -1 && g.monthBottomGap > 0 && g.fits, JSON.stringify(g));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 30. a day note created THIS SESSION can be re-edited (issue #304) ---
  // addCalNote births through paintCal (the render path), so a square written this session stays editable; drive the real touch UI.
  console.log('\n[30] Calendar: a day note created this session re-opens its editor (issue #304; re-pinned by B153)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(400);
    // Create through the real add control on today's day card; the editor arms on arrival (issue #365).
    const at = await page.evaluate(() => {
      const r = document.getElementById('cal-band-add').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, at.x, at.y);
    await page.waitForTimeout(150);
    ok('the add control opened a fresh square in edit, caret in the square\'s one zone',
      await page.evaluate(() => {
        const card = document.getElementById('cal-today-board');
        const n = [...card.querySelectorAll('.cal-note')]
          .find(n => n.querySelector('[contenteditable]'));
        if (!n) return false;
        const zone = n.querySelector('.cal-note-text');
        return zone.textContent === '' && document.activeElement === zone;
      }));
    await page.keyboard.type('created on mobile');
    await page.keyboard.press('Enter');            // R6.4: Enter ends the entry
    await page.waitForTimeout(400);
    ok('the commit persisted the day-note record, dated to the card (the `day` field)',
      await page.evaluate(async () => {
        const all = await idbGetAll();
        return all.some(r => r.next === 'created on mobile' &&
          r.rem === '' && r.day === calKey(new Date()));
      }));
    // Tap away on the day head's inert ground — the same clear-of-the-stack
    // blur point block 25 uses (the exit row now carries Today, B148).
    await tap(page, 192, (await page.evaluate(() => {
      const r = document.getElementById('cal-dayhead').getBoundingClientRect();
      return Math.round(r.top + r.height / 2);
    })));
    await page.waitForTimeout(400);
    ok('after tapping away, no square is editing and the text stayed',
      await page.evaluate(() => {
        const note = [...document.querySelectorAll('#cal-today-board .cal-note')]
          .find(n => n.querySelector('.cal-note-text').textContent === 'created on mobile');
        return !!note && !note.querySelector('[contenteditable]');
      }));
    // THE regression: tap the created square again — it must reopen its
    // editor with the committed text intact.
    const lp = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#cal-today-board .cal-note-text')]
        .find(b => b.textContent === 'created on mobile');
      const r = b.getBoundingClientRect();
      return { x: r.x + Math.min(20, r.width / 2), y: r.y + r.height / 2 };
    });
    await tap(page, lp.x, lp.y);
    await page.waitForTimeout(150);
    const reedit = await page.evaluate(() => {
      const n = [...document.querySelectorAll('#cal-today-board .cal-note')]
        .find(n => n.querySelector('[contenteditable]'));
      if (!n) return null;
      const zone = n.querySelector('.cal-note-text');
      return { text: zone.textContent, focused: document.activeElement === zone };
    });
    ok('tapping the created square re-opens its editor with the text intact (issue #304)',
      !!reedit && reedit.text === 'created on mobile' && reedit.focused,
      JSON.stringify(reedit));
    // And the reopen is a real editor: a further edit commits too.
    await page.keyboard.type(' RE-EDITED');
    await page.keyboard.press('Enter');            // R6.4: Enter ends the entry
    await page.waitForTimeout(400);
    const after = await page.evaluate(async () => {
      const rec = (await idbGetAll()).find(r => r.next === 'created on mobile RE-EDITED');
      return rec ? { rem: rec.rem, next: rec.next, day: rec.day, today: calKey(new Date()) } : null;
    });
    ok('the re-opened editor commits (the record carries the second edit, `rem` and day intact)',
      !!after && after.rem === '' && after.day === after.today,
      JSON.stringify(after));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 26. the calendar's exit row is filled and meets the floor (issue #156, B98; B134) ---
  // The buttons ship filled (glyph + label), with a §6 hit collar.
  console.log('\n[26] Calendar exit row: filled, floor-clearing controls (issue #156, B98)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(400);
    const geo = await page.evaluate(() => {
      const ids = ['cal-back'];   // B148 (issue #342): Today joins the row as its right anchor — this assertion re-pinned deliberately; the row is no longer ONE control
      return ids.map((id) => {
        const b = document.getElementById(id);
        const r = b.getBoundingClientRect();
        return { id, w: r.width, h: r.height,
                 hasSvg: !!b.querySelector('svg'),
                 label: (b.querySelector('.label') || {}).textContent || '',
                 glyphW: b.querySelector('svg') ? b.querySelector('svg').getBoundingClientRect().width : 0 };
      });
    });
    for (const g of geo) {
      // B151 (issue #353): Go Back renders text alone — no arrow glyph (the
      // B98 glyph pins retire with the mark; the floor and label pins stand).
      ok(`${g.id} renders its label, text-only — no arrow glyph (B151, issue #353)`,
        !g.hasSvg && g.label === 'Go Back', JSON.stringify(g));
      ok(`${g.id} clears the 44px touch floor AS DRAWN (§6, B98)`,
        g.h >= 44 && g.w >= 44, `${g.w}x${g.h}`);
    }
    // The collar: a tap below the visual box still fires Go Back.
    const hit = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.getElementById('cal-top')).getPropertyValue('--hit')) || 0);
    ok('the exit row carries its §6 hit collar (--hit set)', hit > 0, String(hit));
    const fired = await page.evaluate(() => {
      let n = 0;
      document.getElementById('cal-back').addEventListener('click', () => n++);
      const b = document.getElementById('cal-back');
      const r = b.getBoundingClientRect();
      const e = new MouseEvent('click', { bubbles: true,
        clientX: r.x + r.width / 2, clientY: r.bottom + 10 });   // 10px below the frame — collar territory
      b.dispatchEvent(e);
      return n;
    });
    ok('a tap in the collar below the visual frame fires Go Back', fired === 1, String(fired));
    // B151: the row renders last, below the month view, and Go Back is text alone.
    ok('the exit row renders below the month view, and reads `Go Back` text-only (issue #353, B151)',
      await page.evaluate(() => {
        const top = document.getElementById('cal-top'), month = document.getElementById('cal-month');
        const precedes = month.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING;
        const b = document.getElementById('cal-back');
        const l = b.querySelector('.label').getBoundingClientRect();
        const svg = !!b.querySelector('.glyph svg');
        return { ok: !!precedes && b.textContent.trim() === 'Go Back' && !svg && l.width > 0,
                 text: b.textContent.trim(), svg, lw: l.width, precedes: !!precedes };
      }));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n[27] Wide→narrow flip tears the calendar-rail furniture down (issue #219)');
  {
    const { ctx, page, errors } = await newMobilePage(browser, { width: 390, height: 846 });
    await page.setViewportSize({ width: 800, height: 846 });   // cross TABLET_MQ: tablet arrangement
    await page.waitForTimeout(400);
    ok('at 800 the rail is up (furniture, B99)', await page.evaluate(() => {
      const v = document.getElementById('cal-view'), r = document.getElementById('cal-rail');
      return !v.hidden && v.classList.contains('rail-open') && !r.hidden &&
        document.documentElement.classList.contains('has-cal-rail');
    }));
    await page.setViewportSize({ width: 390, height: 846 });   // the landscape→portrait round trip
    await page.waitForTimeout(400);
    ok('back at 390 the view is hidden by attribute', await page.evaluate(() =>
      document.getElementById('cal-view').hidden === true));
    ok('no rail-open class survives the flip', await page.evaluate(() =>
      !document.getElementById('cal-view').classList.contains('rail-open')));
    ok('the rail face is hidden', await page.evaluate(() =>
      document.getElementById('cal-rail').hidden === true));
    ok('the board is full-width again', await page.evaluate(() => {
      const b = document.getElementById('board').getBoundingClientRect();
      return Math.abs(b.width - 390) < 1 && Math.abs(b.left) < 1;
    }));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n[25] The note Title (issue #173, B120): long-press menu arms it; toolbar at the bottom edge');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // B108 lands boot on today's linked board; this grammar is a plain-board
    // contract — swap to a plain board first (section 24's precedent).
    await page.evaluate(async () => {
      const b = (await idbGetAll()).find(r => r.title !== undefined && !r.cal);
      if (b && b.id !== state.current.id) swapBoard(b.id);
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      state.current.notes.length = 0;
      state.current.notes.push({ id:'tt', text:'Titled', x:80, y:250, rw:LOGICAL_W, rh:LOGICAL_H, scale:1, state:'active' });
      renderBoard();
    });
    await page.waitForTimeout(150);
    const c = await page.evaluate(() => {
      const r = document.querySelector('.note').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    // Long-press → the menu carries Add Title (B120); choosing it focuses the
    // title with the keyboard ready — the mobile parallel of D28's (a)/(b).
    await tap(page, c.x, c.y, 700);
    await page.waitForTimeout(150);
    ok('long-press menu offers Add Title (B120)', await page.evaluate(() =>
      [...document.querySelectorAll('#menu button')].some(b => b.textContent.trim() === 'Add Title')));
    await page.evaluate(() =>
      [...document.querySelectorAll('#menu button')].find(b => b.textContent.trim() === 'Add Title').click());
    await page.waitForTimeout(150);
    ok('Add Title focuses the title for typing (B120)', await page.evaluate(() =>
      document.activeElement.classList.contains('note-title') &&
      document.activeElement.hasAttribute('contenteditable')));
    await page.keyboard.type('My Title');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    ok('the committed title renders the behind-tab and persists', await page.evaluate(() =>
      state.current.notes[0].title === 'My Title' && !!document.querySelector('.note .note-title')));
    // The engaged note's toolbar hangs from the bottom edge, centred (B120) —
    // the long-press path's own grammar (first tap engages, B90).
    await tap(page, c.x, c.y);
    await page.waitForTimeout(250);
    if (!(await page.evaluate(() => !!document.querySelector('.note.engaged')))) {
      await tap(page, c.x, c.y);                           // an edit consumed the first tap (B90)
      await page.waitForTimeout(250);
    }
    const tb = await page.evaluate(() => {
      const n = document.querySelector('.note.engaged');
      if (!n) return null;
      const r = n.getBoundingClientRect(), t = n.querySelector('.note-toolbar').getBoundingClientRect();
      return { flush: t.top >= r.bottom - 2,
               centred: Math.abs((t.left + t.width / 2) - (r.left + r.width / 2)) < 3 };
    });
    ok('the engaged note toolbar sits flush at the bottom edge, centred (B120)',
       tb && tb.flush && tb.centred, JSON.stringify(tb));
    // Issue #298: the engaged row never paints over the note's text; the note is raised.
    const nearBottom = await page.evaluate(async () => {
      const n = state.current.notes[0];
      n.y = LOGICAL_H - 30;
      renderBoard();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const el = document.querySelector('.note');
      const r = el.getBoundingClientRect(), t = el.querySelector('.note-toolbar').getBoundingClientRect();
      const txt = el.querySelector('.note-text').getBoundingClientRect();
      const sheet = document.getElementById('board').getBoundingClientRect();
      const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { raised: n.y < LOGICAL_H - 30,
               flush: t.top >= r.bottom - 2,
               centred: Math.abs((t.left + t.width / 2) - (r.left + r.width / 2)) < 3,
               noTextOverlap: !overlaps(t, txt),
               withinSheet: t.bottom <= sheet.bottom + 1 };
    });
    ok('near the sheet bottom the note is raised so the row sits flush below, never over the text (issue #298)',
       nearBottom.flush && nearBottom.centred && nearBottom.noTextOverlap && nearBottom.raised && nearBottom.withinSheet,
       JSON.stringify(nearBottom));
    // Stale-class coverage (issue #298): the frame changes after the row is shown; the seat is re-derived.
    await page.setViewportSize({ width: 360, height: 560 });
    await page.waitForTimeout(500);      // environment pass + frame reflow
    const reSeat = await page.evaluate(() => {
      const el = document.querySelector('.note');
      const r = el.getBoundingClientRect(), t = el.querySelector('.note-toolbar').getBoundingClientRect();
      const txt = el.querySelector('.note-text').getBoundingClientRect();
      const sheet = document.getElementById('board').getBoundingClientRect();
      const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { flip: el.classList.contains('tb-flip'),
               flush: t.top >= r.bottom - 2,
               noTextOverlap: !overlaps(t, txt),
               withinSheet: t.bottom <= sheet.bottom + 1 };
    });
    ok('a viewport change after the row is shown re-seats the note (no stale flip, no text overlap) (issue #298)',
       reSeat.flush && reSeat.noTextOverlap && reSeat.withinSheet && !reSeat.flip, JSON.stringify(reSeat));
    await page.setViewportSize({ width: 384, height: 846 });
    await page.waitForTimeout(400);
    const noteCenter = await page.evaluate(() => {
      const r = document.querySelector('.note').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, noteCenter.x, noteCenter.y);
    await page.waitForTimeout(200);
    const completeButton = await page.evaluate(() => {
      const r = document.querySelector('.note-tb-complete').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, completeButton.x, completeButton.y);
    await page.waitForTimeout(150);
    const completionA11y = await page.evaluate(() => {
      const note = document.querySelector('.note');
      return { complete: note.classList.contains('complete'),
        textHidden: note.querySelector('.note-text').getAttribute('aria-hidden'),
        titleHidden: note.querySelector('.note-title').getAttribute('aria-hidden'),
        title: note.querySelector('.note-title').textContent };
    });
    ok('completion hides note text, not its title tab', completionA11y.complete &&
      completionA11y.textHidden === 'true' && completionA11y.titleHidden !== 'true', JSON.stringify(completionA11y));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 28. the linked To-Do board's title seat is pinned (issue #273, B133) --
  console.log('\n[28] The linked To-Do board is titled "Today\'s To Do" with the date pinned beneath it (issue #273, B133)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // B108 lands boot on today's linked board — this section's subject IS that
    // species, so no swap here (sections 9/16 swap away from it deliberately).
    ok('boot lands on the linked board (B108)', await page.evaluate(() =>
      !!state.current.cal));
    const seat = () => page.evaluate(() => {
      const s = document.querySelector('#anchor-title');
      const name = s.querySelector('.title-pinned');
      const date = s.querySelector('.title-date');
      const p = state.current.cal.split('-');            // [YYYY, MM, DD]
      return { name: name && name.textContent, date: date && date.textContent,
               expected: p[1] + '/' + p[2] + '/' + p[0].slice(2),
               contenteditable: s.hasAttribute('contenteditable'),
               textbox: s.getAttribute('role') === 'textbox',
               shown: s.textContent, stored: state.current.title };
    });
    const a = await seat();
    ok('the title anchor reads exactly "Today\'s To Do"', a.name === "Today's To Do", JSON.stringify(a));
    ok('the date line beneath it reads the cal key as MM/DD/YY', a.date === a.expected, JSON.stringify(a));
    ok('the pinned seat is not a textbox and takes no editor',
       !a.textbox && !a.contenteditable, JSON.stringify(a));
    // A tap on the pinned title opens nothing, and typing at it writes nothing
    // back — the store's title field is untouched.
    const t = await page.evaluate(() => {
      const r = document.querySelector('#anchor-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, t.x, t.y);
    await page.waitForTimeout(120);
    ok('a tap on the pinned title opens no editor', await page.evaluate(() =>
      !document.querySelector('#anchor-title').hasAttribute('contenteditable')));
    await page.keyboard.type('HACKED');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(200);
    const b = await seat();
    ok('no edit writes back: the seat still reads the pinned name + date',
       b.name === "Today's To Do" && b.date === b.expected && !b.shown.includes('HACKED'), JSON.stringify(b));
    ok('a linked board with a stored title of its own still renders the pinned seat — derived, not stored',
       await page.evaluate(() => {
         state.current.title = 'Kitchen remodel'; renderBoard();
         const s = document.querySelector('#anchor-title');
         return s.querySelector('.title-pinned').textContent === "Today's To Do" &&
                !!s.querySelector('.title-date') && !s.textContent.includes('Kitchen remodel');
       }));
    // Every OTHER board keeps the editable title exactly as it was — and the
    // pinned name appears nowhere on it (B133's species clause).
    await page.evaluate(async () => {
      const p = (await idbGetAll()).find(r => r.title !== undefined && !r.cal);
      if (p && p.id !== state.current.id) swapBoard(p.id);
    });
    await page.waitForTimeout(600);
    const before = await page.evaluate(() => ({
      pinned: !!document.querySelector('#anchor-title .title-pinned'),
      textbox: document.querySelector('#anchor-title').getAttribute('role') === 'textbox',
    }));
    ok('a plain board carries no pinned name and no date line (B133)', !before.pinned);
    ok('a plain board\u2019s title anchor is a textbox again', before.textbox);
    const pt = await page.evaluate(() => {
      const r = document.querySelector('#anchor-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, pt.x, pt.y);
    await page.waitForTimeout(80);
    ok('a plain board\u2019s title still opens the editor on a tap', await page.evaluate(() =>
      document.querySelector('#anchor-title').hasAttribute('contenteditable') &&
      document.activeElement === document.querySelector('#anchor-title')));
    await page.keyboard.type('Plain title');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(250);
    ok('and the edit writes back to the record, as before', await page.evaluate(() =>
      state.current.title === 'Plain title'));
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 29. the row's hit collar never reaches above the card's bottom edge (issue #301, B86/B139) ---
  // The collar is a ::before pseudo-element; its box is computed from the button's rect + offsets.
  console.log('\n[29] The note row collar never overlaps the note text (issue #301)');
  {
    const { ctx, page, errors } = await newMobilePage(browser, { width: 360, height: 790 });
    await tap(page, 180, 400);                       // create a note
    await page.waitForTimeout(80);
    await page.keyboard.type('last line under test');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(200);
    const mid = await page.evaluate(() => {
      const r = document.querySelector('.note').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await tap(page, mid.x, mid.y);                   // first tap: engage, row shown
    await page.waitForTimeout(250);

    // (a) Collar-box geometry: a full 44px target (B86) that never reaches above the note's bottom edge.
    const VIEWPORTS = [[360, 790], [1080, 2370], [820, 1180], [1280, 900]];
    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(450);                // frame reflow + re-seat
      const g = await page.evaluate(() => {
        const note = document.querySelector('.note');
        const card = note.getBoundingClientRect();
        const btns = [...note.querySelectorAll('.note-tb-btn')];
        return btns.map(b => {
          const r = b.getBoundingClientRect();
          const cs = getComputedStyle(b, '::before');
          // offsets are relative to the button's padding box
          const t = parseFloat(cs.top), bo = parseFloat(cs.bottom);
          const top = cs.top === 'auto' ? r.top : r.top + t;
          const bottom = cs.bottom === 'auto' ? r.bottom : r.bottom - bo;
          return { top, bottom, h: bottom - top, cardBottom: card.bottom };
        });
      });
      const minTap = Math.min(...g.map(x => x.h));
      const maxReach = Math.max(...g.map(x => x.cardBottom - x.top));
      console.log(`  viewport ${w}x${h}: tap-target height ${minTap.toFixed(1)}px, collar reach above card bottom ${maxReach.toFixed(1)}px`);
      ok(`[${w}x${h}] collar keeps the 44px tap target (B86)`, minTap >= 44, minTap.toFixed(1));
      ok(`[${w}x${h}] collar never reaches above the card's bottom edge (issue #301)`,
         maxReach <= 0.5, maxReach.toFixed(1) + 'px into the card');
    }

    // (b) The destructive tap itself: a tap aimed at the note's own last text
    // line (6px above the card bottom, on Delete's span) must NOT delete.
    const aim = await page.evaluate(() => {
      const note = document.querySelector('.note');
      const card = note.getBoundingClientRect();
      const del = note.querySelector('.note-tb-delete').getBoundingClientRect();
      return { x: del.x + del.width / 2, y: card.bottom - 6 };
    });
    const before = await noteCount(page);
    await tap(page, aim.x, aim.y);
    await page.waitForTimeout(250);
    const after = await noteCount(page);
    ok('a tap on the note\'s last text line does not fire Delete (issue #301)', after === before,
       `count ${before} -> ${after}`);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 26. mobile sync: the covered board never repaints; hideCal still does (issue #305) ---
  // With the full-screen calendar up the board is hidden: its anchor keeps pre-commit text, and cal-back still lands the mirror's current text.
  console.log('\n[26] Mobile: the hidden board skips the repaint; hideCal still repaints it (issue #305)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      for (const r of await idbGetAll()) await idbDelete(r.id);
      const key = calKey(new Date());
      const b = newBoardRecord();
      b.title = '09/02/26 To Do'; b.cal = key; b.calReq = 1;
      b.requirements = 'mobile seed line';
      await idbPut(b);
      await idbPut({ id: 'rem-a-seed', rem: '', next: 'mobile seed line', day: key });
    });
    await page.reload();
    await page.waitForFunction(() =>
      state.current && state.current.title === '09/02/26 To Do' &&
      document.getElementById('anchor-requirements').textContent ===
        state.current.requirements, null, { timeout: 10000 });
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(400);

    // Commit a square edit while the board is covered: the mirror record syncs, the hidden board isn't repainted.
    await page.evaluate(async () => {
      await idbPut({ id: 'rem-b-cov', rem: '', next: 'mobile seed note', day: calKey(new Date()) });
      renderCal();
    });
    await page.waitForTimeout(400);
    const noteBox = await page.evaluate(() => {
      const b = [...document.querySelectorAll('#cal-today-board .cal-note-text')]
        .find(b => b.textContent === 'mobile seed note');
      const r = b.getBoundingClientRect();
      return { x: r.x + Math.min(20, r.width / 2), y: r.y + r.height / 2 };
    });
    await tap(page, noteBox.x, noteBox.y);
    await page.waitForTimeout(150);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('#cal-today-board .cal-note-text')]
        .find(b => b.hasAttribute('contenteditable'));
      b.textContent = 'mobile seed note VIA-CAL';
    });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.waitForTimeout(800);
    ok('no repaint fired for the covered board — the anchor keeps its pre-commit text',
       await page.evaluate(() =>
         document.getElementById('anchor-requirements').textContent === 'mobile seed line'),
       'anchor: ' + await page.evaluate(() =>
         JSON.stringify(document.getElementById('anchor-requirements').textContent)));
    ok('the day-note commit wrote the RECORD (the store is the durable thing now, not a rendered line)',
       await page.evaluate(async () =>
         (await idbGetAll()).some(r => r.id === 'rem-b-cov' &&
           r.rem === '' && r.next === 'mobile seed note VIA-CAL' && r.day === calKey(new Date()))),
       'records: ' + await page.evaluate(async () =>
         JSON.stringify((await idbGetAll()).filter(r => r.id === 'rem-b-cov'))));
    ok('the covered commit synced the board record (B179)',
       await page.evaluate(async () => {
         const board = (await idbGetAll()).find(r => r.cal === calKey(new Date()));
         return board.requirements === 'mobile seed line\nmobile seed note VIA-CAL' &&
           board.calReq === 2;
       }),
       'board: ' + await page.evaluate(async () => {
         const board = (await idbGetAll()).find(r => r.cal === calKey(new Date()));
         return JSON.stringify({ req: board.requirements, calReq: board.calReq });
       }));

    // The navigation back still repaints the board from the settled store.
    await page.evaluate(() => document.getElementById('cal-back').click());
    await page.waitForTimeout(700);
    // Re-pinned deliberately for issue #484 (B179): the covered commit synced
    // the mirror, so hideCal's repaint now lands the new square as a chip.
    ok('hideCal still repaints the board on the way back (the covered commit\'s square is now a chip)',
       await page.evaluate(() =>
         JSON.stringify([...document.querySelectorAll('#anchor-requirements .req-square')]
           .map(n => n.textContent)) ===
           JSON.stringify(['mobile seed line', 'mobile seed note VIA-CAL'])),
       'chips: ' + await page.evaluate(() =>
         JSON.stringify([...document.querySelectorAll('#anchor-requirements .req-square')]
           .map(n => n.textContent))));

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // ---- 29b. issue #393: mirrored Requirements render as squares in read state; hand lines stay text; editing restores plain text. ---
  console.log('\n[29b] Mobile: the linked board\'s mirrored Requirements lines render as calendar-species squares (issue #393)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    await page.evaluate(async () => {
      for (const r of await idbGetAll()) await idbDelete(r.id);
      const key = calKey(new Date());
      const b = newBoardRecord();
      b.title = '09/02/26 To Do'; b.cal = key; b.calReq = 2;
      b.requirements = 'mirror one\nmirror two\nhand line';
      await idbPut(b);
      await idbPut({ id: 'rem-a1', rem: '', next: 'mirror one', day: key });
      await idbPut({ id: 'rem-a2', rem: '', next: 'mirror two', day: key });
    });
    await page.reload();
    await page.waitForFunction(() =>
      state.current && state.current.title === '09/02/26 To Do' &&
      document.querySelectorAll('#anchor-requirements .req-square').length === 2,
      null, { timeout: 10000 });

    // The read state (B164): chips take the calendar orange fill and ink, at 12px/400, one full-width line tall on the phone.
    const squares = await page.evaluate(() => {
      const anchor = document.getElementById('anchor-requirements');
      const a = anchor.getBoundingClientRect();
      return [...document.querySelectorAll('#anchor-requirements .req-square')].map(n => {
        const r = n.getBoundingClientRect(); const cs = getComputedStyle(n);
        return { text: n.textContent, w: r.width, h: r.height, aw: a.width,
                 bg: cs.backgroundColor, ink: cs.color, frame: cs.outlineColor,
                 fs: cs.fontSize, fw: cs.fontWeight };
      });
    });
    ok('two mirrored lines render as chips, in square order',
      squares.length === 2 && squares[0].text === 'mirror one' && squares[1].text === 'mirror two',
      JSON.stringify(squares));
    ok('every chip fills with the calendar\'s orange #e3c6aa, inks #031019 and frames #b48158 — the LITERAL calendar palette, not the board\'s own ladder (the blue-frame defect the owner caught on review)',
      squares.every(s => s.bg === 'rgb(227, 198, 170)' && s.ink === 'rgb(3, 16, 25)' && s.frame === 'rgb(180, 129, 88)'),
      JSON.stringify(squares));
    ok('every chip takes up ONE line of the section: the section\'s full width (w == the anchor\'s own width), one text line tall — not a square (B164)',
      squares.every(s => Math.abs(s.w - s.aw) < 3 &&
        s.h > 15 && s.h < 30 && Math.abs(s.w - s.h) > 20),
      JSON.stringify(squares));
    ok('the chip\'s type is the species\' own 12px/400 — not the anchor\'s 15px/600',
      squares.every(s => s.fs === '12px' && s.fw === '400'),
      JSON.stringify(squares));
    // B164 overflow: a long name is cut with "…" and the chip stays one line tall.
    const cut = await page.evaluate(() => {
      const n = document.querySelector('#anchor-requirements .req-square');
      const cs = getComputedStyle(n);
      const long = n.cloneNode(true);
      long.textContent = 'a calendar event name far too long for the phone column';
      n.parentNode.appendChild(long);
      const out = { ws: cs.whiteSpace, to: cs.textOverflow,
                    overflows: long.scrollWidth > long.clientWidth,
                    h: long.getBoundingClientRect().height, h0: n.getBoundingClientRect().height };
      long.remove();
      return out;
    });
    ok('a long name is cut off with an ellipsis and the chip stays exactly one line tall (B164)',
      cut.ws === 'nowrap' && cut.to === 'ellipsis' && cut.overflows && Math.abs(cut.h - cut.h0) < 1,
      JSON.stringify(cut));
    // The hand line rides AFTER the grid, in the anchor's own plain pre-wrap
    // grammar — outside any square.
    const hand = await page.evaluate(() => {
      const anchor = document.getElementById('anchor-requirements');
      const last = [...anchor.childNodes]
        .filter(n => n.nodeType === 3 || !n.classList || !n.classList.contains('req-squares'))
        .pop();
      return { text: last.textContent, insideSquare: !!(last.closest && last.closest('.req-square')) };
    });
    ok('the hand line renders as plain text outside any square',
      hand.text === 'hand line' && !hand.insideSquare, JSON.stringify(hand));

    // The editing grammar is unchanged: tapping the anchor enters the editor
    // on the PLAIN \n-string (text mode restored before focus), and the blur
    // commit returns the squares.
    const aim = await page.evaluate(() => {
      const r = document.getElementById('anchor-requirements').getBoundingClientRect();
      return { x: r.x + 20, y: r.y + 20 };
    });
    await tap(page, aim.x, aim.y);
    await page.waitForTimeout(200);
    const editMode = await page.evaluate(() => {
      const n = document.getElementById('anchor-requirements');
      return { ce: n.hasAttribute('contenteditable'),
               flag: n.classList.contains('req-mirrored'),
               text: n.textContent,
               squares: n.querySelectorAll('.req-square').length };
    });
    ok('tap enters the editor on the plain \\n-string — no squares, the flag cleared (the grammar is unchanged)',
      editMode.ce && !editMode.flag && editMode.squares === 0 &&
      editMode.text === 'mirror one\nmirror two\nhand line',
      JSON.stringify(editMode));
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(800);           // the write-through + the read-state repaint
    const after = await page.evaluate(() => {
      const n = document.getElementById('anchor-requirements');
      return { squares: n.querySelectorAll('.req-square').length,
               flag: n.classList.contains('req-mirrored'),
               ce: n.hasAttribute('contenteditable'),
               req: state.current.requirements };
    });
    ok('blur commits through the write-through and the squares return',
      after.squares === 2 && after.flag && !after.ce &&
      after.req === 'mirror one\nmirror two\nhand line',
      JSON.stringify(after));

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('\n[30] The Today control resets the month and week views (issue #342, B148)');
  {
    const { ctx, page, errors } = await newMobilePage(browser);
    // Seed per-day day-notes: two today, four tomorrow (tomorrow's card pages at three).
    await page.evaluate(async () => {
      const tk = calKey(new Date());
      const tm = new Date(); tm.setDate(tm.getDate() + 1);
      await idbPut({ id: 'rem-t0', rem: 'TODAY NOTE A', next: '', day: tk });
      await idbPut({ id: 'rem-t1', rem: 'TODAY NOTE B', next: '', day: tk });
      for (let i = 0; i < 4; i++)
        await idbPut({ id: 'rem-w' + i, rem: 'TOMORROW NOTE ' + i, next: '', day: calKey(tm) });
    });
    await page.evaluate(() => document.getElementById('action-calendar').click());
    await page.waitForTimeout(400);

    // The row: Go Back anchored left, Today anchored right, same species.
    const row = await page.evaluate(() => {
      const ids = ['cal-back', 'cal-today'];
      const top = document.getElementById('cal-top').getBoundingClientRect();
      return ids.map((id) => {
        const b = document.getElementById(id);
        const r = b.getBoundingClientRect();
        return { id, w: r.width, h: r.height, left: r.left - top.left,
                 label: (b.querySelector('.label') || {}).textContent || '',
                 hasSvg: !!b.querySelector('svg') };
      });
    });
    const [back, today] = row;
    ok('the exit row carries Go Back left and Today right (issue #342, B148; renamed by B151, issue #353)',
      back.label === 'Go Back' && today.label === 'Today' &&
      back.left < 20 && today.left > back.w, JSON.stringify(row));
    ok('Today renders text alone — no drawn mark, as ruled (issue #342, B148)',
      !today.hasSvg, JSON.stringify(today));
    ok('both controls clear the 44px touch floor AS DRAWN (§6, B98)',
      back.h >= 44 && back.w >= 44 && today.h >= 44 && today.w >= 44,
      JSON.stringify(row));

    // Today's card squares are undisturbed by the reset; tomorrow's pager returns to page one.
    const notesBefore = await page.evaluate(() =>
      document.querySelectorAll('#cal-today-board .cal-note').length);
    await page.evaluate(() => {
      const tm = document.querySelectorAll('#cal-stack .cal-day')[0];   // issue #384: the stack's first card is tomorrow
      [...tm.querySelectorAll('.cal-notes-nav')].find(b => b.textContent === '\u203a').click();
    });
    await page.waitForTimeout(300);
    const paged = await page.evaluate(() => {
      const tm = document.querySelectorAll('#cal-stack .cal-day')[0];
      return { shown: tm.querySelectorAll('.cal-note').length,
               prevShown: [...tm.querySelectorAll('.cal-notes-nav')]
                 .some(b => b.textContent === '\u2039' && !b.hidden) };
    });
    ok("precondition: tomorrow's card is paged to its second page (one square, \u2039 showing)",
      paged.shown === 1 && paged.prevShown, JSON.stringify(paged));

    // Drift both anchors: page the month back twice, then tap a non-today
    // cell — the week view swaps to that week (the month view's one act).
    await page.evaluate(() => {
      document.querySelector('#cal-month .mo-nav').click();
      document.querySelector('#cal-month .mo-nav').click();
    });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const c = [...document.querySelectorAll('#cal-month .mo-cell')]
        .find(c => !c.classList.contains('today'));
      c.click();
    });
    await page.waitForTimeout(300);
    const drifted = await page.evaluate(() => {
      const now = new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      return {
        label: document.querySelector('#cal-month .mo-label').textContent,
        monthOffToday: document.querySelector('#cal-month .mo-label').textContent !== now,
      };
    });
    ok('precondition: the anchors drifted (month off today, week off the window)',
      drifted.monthOffToday, JSON.stringify(drifted));

    // Today resets both, in one act.
    await page.evaluate(() => document.getElementById('cal-today').click());
    await page.waitForTimeout(300);
    const thisMonth = await page.evaluate(() =>
      new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }));
    ok('Today restores the month view to the current month (issue #342, B148)',
      (await page.evaluate(() =>
        document.querySelector('#cal-month .mo-label').textContent)) === thisMonth,
      'label: ' + await page.evaluate(() =>
        document.querySelector('#cal-month .mo-label').textContent));
    ok('Today restores the rolling stack — the 30 days after today, one row per day (issues #342/#398)',
      await page.evaluate(() => {
        const days = [...document.querySelectorAll('#cal-stack .cal-day')];
        if (days.length !== 30) return false;
        if (days.some(d => d.classList.contains('today'))) return false;
        // Consecutive keys: the first card is tomorrow; each label advances one day.
        const md = (d) => String(d.getMonth() + 1).padStart(2, '0') + '/' +
                         String(d.getDate()).padStart(2, '0');
        let prev = new Date(); prev.setHours(12, 0, 0, 0);
        prev = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1);
        for (let i = 0; i < 30; i++) {
          const got = days[i].querySelector('.cal-d2').textContent;
          if (got !== md(prev)) return false;
          prev = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1);
        }
        return true;
      }));
    ok('the in-card day-note squares are untouched by the reset (issue #342: not impacted; B153 seats them in the cards)',
      (await page.evaluate(() =>
        document.querySelectorAll('#cal-today-board .cal-note').length)) === notesBefore);
    ok("the per-day pager returns to its first page with the anchors (B153: a reset shows every card's first page)",
      await page.evaluate(() => {
        const tm = document.querySelectorAll('#cal-stack .cal-day')[0];   // issue #384: the stack's first card is tomorrow
        return tm.querySelectorAll('.cal-note').length === 3 &&
          [...tm.querySelectorAll('.cal-notes-nav')]
            .every(b => b.textContent === '\u2039' ? b.hidden : true);
      }));
    ok('the seeded day-note records survive the reset in the store',
      await page.evaluate(async () => {
        const tk = calKey(new Date());
        const tm = new Date(); tm.setDate(tm.getDate() + 1);
        const all = await idbGetAll();
        return all.filter(r => r.day === tk).length === 2 &&
               all.filter(r => r.day === calKey(tm)).length === 4;
      }));

    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  await browser.close();

});
