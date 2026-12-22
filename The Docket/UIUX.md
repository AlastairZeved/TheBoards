# UIUX.md — Zeved Boards

**Status:** v2. This is the rendering authority — the document `app.js`,
`styles.css` and `DECISIONS.md` have cited as `UIUX §x` since the first commit,
written down for the first time.

**Reader and purpose.** Written for whoever is about to change `styles.css`,
`app.js` or one of the modules, or to judge a render against the record — the
owner, or an agent working this repository. That reader knows CSS, the DOM the
modules build and `PRD.md`'s intent; they do not know which value a surface must
render, or why it holds that value. This document pins every rendered value —
hex, ratio, size, radius, duration, threshold, ARIA contract — so a change can
be checked against it. Its values come from the owner's rulings (`DECISIONS.md`,
cited as `B<n>`) and from the renders those rulings ratified.

**How to read this with the other records.** `PRD.md` says what the product is
and what it must do; this says what it looks like and how it behaves under the
hand. Where the two disagree about a rendering decision, **this document wins** —
that is what "rendering authority" means, and `DECISIONS.md` A1 already resolved
one such conflict that way. `DECISIONS.md` remains the v1 reasoning history;
where §§ below supersede a numbered ruling, they say so by number.

Sections §1–§12 keep the meanings the code already cites. New v2 material is
numbered §13 and up, so no existing citation moves.

**Where this document and the shipped code disagree, the disagreement is a defect in one of them — filed as an issue and resolved by an owner ruling (B177).** The proof render that once held this sentence's place was removed from the repo by B156.

---

## §1 Governing law

> **If you have to think about the interface, it failed.
> Every pixel earns its place.**

And its corollary, which predates this document and survives it:

> **Identity comes from structure — frame, scratch-out, surface tone — never
> costume.**

**A gradient earns its place only by doing a job.** The water sections' falloff (§2.8) gives their field depth; the sheet itself has no edge falloff.
**Anything that cannot name its job in one sentence is costume and comes out.**

Two consequences hold throughout, without exception:

- **Never colour alone.** Every state distinguished by colour is also
  distinguished by geometry, position or texture. Completion is a texture. Focus
  is a ring. Destructive is last, behind a hairline. The toast's Undo is
  underlined. Selection is an outline.
- **Elevation means "temporary, above the page."** Shadow is reserved for
  transient surfaces — menu, toast, drag ghost. **Notes carry no shadow.** A note
  is *on* the page, not floating over it.

### §1.1 Emotional identity

The emotional identity is specified in PRD §1.1.

---

## §2 Design tokens

### §2.1 One theme

**The app is dark-only.** The light/dark pair driven by `prefers-color-scheme`
(B16) is retired — the whole light `:root` and the `prefers-color-scheme: dark`
block are **removed, not overridden**.

This is not a default with an escape hatch. `PRD §1.2` forbids the setting: the
app asks nothing of the person, and a theme is a question. One identity, no
choice to make.

### §2.2 The surface ladder

**One of these is not a value.** The water is a *field* (§2.8), grounding the
two sections that close the sheet. It is given as a range, and **every ratio in
this document is stated against the worst extreme of its range**, never against
a midpoint.

| Token | Value | What it is | Rel. luminance |
|---|---|---|---|
| `--deep` | `#020812` | the canvas — the deepest surface on the page (B58) | 0.0023 |
| `--chrome` | `#020812` | the room behind the page — the ground under the menu, the toast, the board list and the desktop rail. The deep's value doing a second job, off the page (B52/B58) | 0.0023 |
| `--card` | `#08152c` | the title compartment, sitting just above the deep | 0.0077 |
| `--water` | `#34697f` → `#255265` → `#163646` | **the water, as a field** — the band and the Parking Lot, closing both ends of the sheet (§2.8) | 0.1237 … 0.0325 |
| `--frame` | `#698ebf` | the card's border and both full-width rules — §2.5, B61 | 0.2611 |
| `--note` | `#a0d4da` | the note | 0.5962 |

**The hexes above are the To-Do board's.** Since B67 (and B74, issue #112; and
issue #168) the ladder has five bindings — one per board type, plus the
Calendar view — the same seven rungs at five hues, each rung holding the
luminance in the right-hand column exactly. §2.2.2 gives the other four. Every
ratio in this document is computed from that column, so every ratio in this
document holds on all five; where a number is genuinely per-ladder, it is
printed per-ladder (§4.3 is the only such table).

`--line` is deleted (§2.3).

**The page reads top to bottom as one scene:** water at the top, closing the
band; the deep through the middle, where everything the person makes lives;
water again at the foot, closing the Parking Lot. The canvas is the deepest
thing on the page, and the card sits fractionally above it at 1.10:1,
separated by its border rather than by its fill (§2.5).

**The room behind the page is the same deep.** `--chrome` is not a new rung:
chrome touches neither the water nor the card (the menu and the toast float on
elevation, the list replaces the page, the rail sits beside it), so a new
value would be a rung with no adjacency to earn it. It shares the canvas's
value — a summoned surface over the deep separates by its elevation, which is
elevation's whole job (§2.4) — a rail card's fill (the water's own top stop)
holds 3.32:1 behind its 0.40 hairline edge, and light ink reads at 18.33:1.
**`--chrome` does not rotate with the board type** (B67): there is one room,
and it is behind all four boards at once, so it keeps `#020812` — the To-Do
deep's value — whichever board is open. Taken deliberately, the consequence is
that a green board's OS chrome, menu, toast and board list are still the blue.
**The platform edge is the same
room** (B55): the one `theme-color` meta and `manifest.json`'s
`background_color`/`theme_color` all wear `#020812`.

> **The note is the brightest surface on the page — without qualification,
> for the first time.** B46 had to scope the claim to the water because the
> sand outshone the note at 0.6576; B58 retired the sand, and at 0.5962 over
> the deep's 0.0023 the note reads at **12.36:1** — the strongest the note
> has ever been. The old sentence — "the note is the brightest thing on the
> board because it is the only thing the person *placed*" — is simply true
> now (`PRD §1.4`, `PRD §9.2`). Transient chrome is above the page, not part
> of the scene (B52), so nothing summoned counts against it.

**The desk is not a surface, and there is no desk token.** Earlier drafts
carried one, with an OLED rationale — and it described a condition that does not
occur: `applyLayout()` derives both logical dimensions by dividing the viewport
by the render scale, on *both* paths, so the sheet fills its area exactly at
every viewport. The code says so in its own comments twice. The desk appears for
260ms during a desktop board swap, when `#board` crossfades to `opacity: 0`, and
nowhere else; the page behind it keeps a plain black background, which is a
one-line fact about `html`, not a rung on this ladder. The token and every row
it occupied are **retired**.

### §2.2.1 The generative law

Seven hand-picked values with verified ratios are seven assertions; they say
nothing about what an eighth surface would be. The ladder is therefore stated as
a law, and the values above are its output:

1. **One axis: luminance.** A surface's position in the app is its position on
   the ladder. **Within one scene, nothing is distinguished from another
   surface by hue alone.** The qualifier is B67's, and it narrows nothing this
   rule ever governed: the rule is about *rungs* — what tells the card from the
   deep, the water from the canvas — and the answer must stay luminance,
   because hue is the one channel a person's eyes may not deliver. §2.2.2
   rotates the whole ladder at once, every rung together, holding each rung's
   luminance to the 4dp printed above; it therefore distinguishes *scenes*,
   not surfaces, and no reading of the page depends on it.
2. **One hue family for the page, with a job per depth** (B58 collapsed the
   second). Everything on the page is one blue family: the deep and the card
   as the recessed ground, the water as the sections that close the sheet, the
   note as the lit thing. Sand held the second family while the shelf was
   *ground for things at rest*; the swap made the water that ground, and the
   family left with its job. A new family must bring a new job with it;
   `--danger` (§2.6) is the single warm value and it is not a ground.
3. **Rungs are separated by their function, not by an interval.** The dark rungs
   sit inside one luminance decade because they are all "behind": the card reads
   at 1.10:1 against the deep *deliberately* — one recessed mass with a seam in
   it, separated by linework, not by depth (§2.5). The note sits an order of
   magnitude above because it is "in front". The largest gap in the ladder is
   between the water's top stop (0.1237) and the note (0.5962), and it is where
   the ink flips (§2.3.1).
4. **A new rung must clear the crossover test before it exists** (§2.3.1,
   §2.3.2). Adding a surface means computing its luminance, reading its ink pole
   off the crossover, and confirming it is outside the forbidden band. A value
   that cannot carry text is not a ground; it is a line.

Deriving the rungs from an interval — an even luminance ladder, a fixed OKLCH
step — was considered and is wrong here: it would push the deep and the card far
enough apart to read as two depths, when their job is to read as one.

**Impermanent:** the hex values. The law is not.

### §2.2.2 The ladder rotates with the board type

**A board type is a whole scene, not a rung on one** (B67, issue #96; a fourth
scene added by B74, issue #112; a fifth binding added by issue #168). To-Do
boards keep the water blue above. Idea boards take a deep hunter green, Note
boards a deep violet, Learning boards a pale rose — and each is *the same
ladder*, rotated in hue and in nothing else. The Calendar view (§3.4) wears a
fifth binding of the same ladder, rotated to orange and bound on `#cal-view`
the way To-Do binds on `:root` — it is a body-level section, so the rebinding
re-scopes exactly the calendar chrome and nothing else. (B130, issue #249:
the All-Boards rail wears the current board's ladder the same way — the
collapsed face reads `--card`/`--frame`, so `applyBoardCat` mirrors the
board's `data-cat` onto `#pane` and the same rungs rebind under
`#pane[data-cat=...]`; `--chrome` still does not rotate.)

| Rung | To-Do | Idea | Note | Learning | Calendar | Rel. luminance |
|---|---|---|---|---|---|---|
| `--deep` | `#020812` | `#000a06` | `#0c0512` | `#11040b` | `#110501` | 0.0023 |
| `--card` | `#08152c` | `#001a0e` | `#1e0f28` | `#260e12` | `#251002` | 0.0077 |
| `--water-top` | `#34697f` | `#486b49` | `#6d5b83` | `#855562` | `#815a42` | 0.1237 |
| `--water-mid` | `#255265` | `#345439` | `#534769` | `#6a414c` | `#694432` | 0.0737 |
| `--water-bot` | `#163646` | `#1f3825` | `#382e47` | `#472a35` | `#462d1a` | 0.0325 |
| `--water-bot-a` | `22 54 70` | `31 56 37` | `56 46 71` | `71 42 53` | `70 45 26` | (the bottom stop, as channels) |
| `--frame` | `#698ebf` | `#52997f` | `#9d80b9` | `#b57a9b` | `#b48158` | 0.2611 |
| `--note` | `#a0d4da` | `#b9d2b2` | `#cec6ed` | `#e6c2c9` | `#e3c6aa` | 0.5962 |

Each ladder preserves the To-Do ladder's luminance at every rung. Consequently, the contrast ratios in §§2.3, 2.5 and 2.7 hold across all five ladders; `test/tokens.js` checks each scope.

**What does not rotate:** `--chrome` (§2.2 — one room, B55), the two ink poles
(§2.3 — ink is per surface, not per app, and rotating it would move the
crossover), and the three accents (§2.6 — they live on chrome). Rotating the
ink would also break §2.7's ring, whose whole claim is that the two poles are
complementary on every ground.

**Bound by rebinding, never by overriding.** The board is drawn by four layers
— the flat `var(--deep)` fill, the dither over it, the band's radial vignette
over its three-stop fall, and the Parking Lot mirroring it — and all four read
the tokens through `var()`. Rebinding the *names* under a `[data-cat]` scope
therefore carries the hue into all four at once, which is what issue #96's
"same stylization and graphic effects" asks for; pointing a background at a new
`--board-bg` token would have recoloured the fill and left the furniture blue.
The list and rail cards rotate with the section they sit in, since a card is a
small rendering of what it names (§10); since B72 the section's own tray rotates
too, drawing its `--card` rung as its ground and its `--frame` rung as an inset
frame, so these two rungs now have a render site in the list and rail and not
only on the board (§10).

**A board with no category reads as a Note board**, violet — because `catOf()`
is a read-site default and a record without a category *is* the third bucket
everywhere (B21's idiom, storage key `unsorted`). That is the same bucket the
list files it in, and the agreement is the point: a card that opens a violet
board must itself be violet. It applies to every pre-#58 legacy record and to
the board `newBoardRecord()` makes on a fresh install, neither of which writes
a category. To-Do is what the page shows for the instant *before* app.js has
spoken, because To-Do is `:root` and carries no `[data-cat]` block.

### §2.3 Ink — one per surface, not one per app

Two poles:

| Token | Value | Bound on |
|---|---|---|
| `--ink-light` | `#f4f5f1` | `--deep`, `--card`, `--water`, `--chrome` |
| `--ink-dark` | `#031019` | `--note` |

Verified contrast for every text-bearing surface, **each at the worst extreme of
its range**:

| Ground | Ink | Ratio | Level |
|---|---|---|---|
| `--deep` `#020812` | light | **18.33:1** | AAA |
| `--card` `#08152c` | light | **16.62:1** | AAA |
| `--water`, lightest stop `#34697f` | light | **5.52:1** | AA |
| `--water`, darkest stop `#163646` | light | **11.62:1** | AAA |
| `--note` `#a0d4da` | dark | **11.84:1** | AAA |

Every pairing clears AA; every one but the water's lightest stop clears AAA.
The two sections are the only surfaces where the field's extreme matters to
text, and 5.52:1 is that extreme rather than an average. **The hexes named are
the To-Do ladder's; every ratio holds unchanged on the Idea and Note ladders**,
whose rungs sit at the same luminances (§2.2.2).

**`--ink` is no longer a single value.** v1 used one `var(--ink)` for note text,
lot text, band labels, rules, hairlines and borders alike, which worked only
because there was one ground per theme. With a seven-rung ladder the ink pole
flips at the surface, so ink is **rebound at each surface boundary** and
inherited downward:

```css
:root        { --ink-light: #f4f5f1; --ink-dark: #031019; }
.on-dark     { --ink: var(--ink-light); --ink-a: 244 245 241; }
.on-light    { --ink: var(--ink-dark);  --ink-a:   3  16  25; }
```

`#board`, `#menu`, `#toast`, `#pane`, `#anchor-title`, the band zones and —
since B58 put it on the water — `#lot` carry `.on-dark`; the note is the one
`.on-light` island left. Everything downstream — text, caret, rules,
hairlines, borders, the scratch-out — keeps reading `var(--ink)` and
`var(--ink-a)` unchanged.

This matters beyond tidiness: it means the v1 stylesheet was **already written
for this**, and the change is a rebinding rather than a rewrite. `--ink-a` stays
channel-synced to `--ink` for the scratch-out's buried text (§4.3).

**`--line` is deleted.** v1's mid-grey had four jobs — rules, hairlines, disabled
states, the tap-ghost — and it failed the first two on the grounds they are
actually drawn on (1.64:1 on v1's board, 1.99:1 on its shelf); its luminance
sits dead centre in the forbidden band (§2.3.2). Each job
now resolves to the surface's own ink at a different weight: rules at full ink
(§2.5), hairlines at an alpha (§2.5), disabled at `opacity`, the tap-ghost at a
low alpha. **One ink per surface, expressed at three weights** — fewer tokens,
and every one of them legible where it lands.

### §2.3.1 The crossover

The two poles are equal-contrast against a ground whose luminance is their
geometric mean, offset by WCAG's 0.05. The poles are unchanged from the first
derivation, so the number carries:

```
L_cross = √((L_light + 0.05) × (L_dark + 0.05)) − 0.05
        = √(0.9589 × 0.0546) − 0.05
        = 0.1788        (both poles land on 4.19:1 there)
```

> **Below `L = 0.1788` a ground takes `--ink-light`. Above it, `--ink-dark`.**

This is the rule; §2.3's table is its output, not its source. Two margins are
worth naming. The field's top stop (`L = 0.1237`) is the closest any ground
comes to the boundary, 0.039 below it — the sheet cannot get much lighter
without changing its ink. And `--frame` (`L = 0.2611`) sits *above* the
crossover on grounds that take light ink — which is legal because it is a
line, not a text ground; see §2.3.2's 3:1 close.

### §2.3.2 The forbidden band

Solving each pole for 4.5:1 gives the range where **neither** pole can carry
body text:

```
light ink holds to   L ≤ 0.1631
dark  ink holds from L ≥ 0.1957
forbidden band:      0.163 < L < 0.196
```

> **No text-bearing surface may have a relative luminance between 0.163 and
> 0.196.** There is no ink in the palette that works there.

This is not hypothetical: v1's retired `--line` sat dead centre in that band
(§2.3), and the band is stated as a law so the next mid-grey is rejected before
it is authored rather than after.

**The band closes at 3:1.** Repeating the solve for non-text contrast gives
light ink holding to `L ≤ 0.270` and dark ink from `L ≥ 0.114` — they
*overlap*. Every ground can carry a line, an icon or a border from one pole or
the other; only *text* has a hole. The asymmetry is load-bearing: it is why a
drawn mark can go where a word cannot (§13.3), and why `--frame` may live above
the crossover while no text ground may.

> **A line takes the same ink pole its ground takes** (§2.5). The crossover is
> not a text rule; it is the rule for anything that must be seen against a
> ground. The one deliberate exception is `--frame`, which is not an ink at all:
> it is the band's own hue lifted until it clears 3:1 on both of its grounds,
> because the card/band seam separates surfaces that share a pole.

### §2.4 Elevation

Transient surfaces only: `#menu`, `#toast`, `.pane-drag-ghost`, and the risen
list panel (§10).

```css
--elevation:    0 2px 8px rgb(0 0 0 / 0.45);
--elevation-up: 0 -2px 8px rgb(0 0 0 / 0.45);   /* the same lift, cast upward */
```

`--elevation-up` is `--elevation` reflected: the mobile list panel is flush to
the viewport floor, where a downward cast would fall off-screen, so its lift
lands on its top seam — the one edge that adjoins the board (§10). The desktop rail is the inverse — an **inset** shadow
(`--elevation-inset`), because it is embedded in the page rather than floating
over it. **Notes take no shadow** (§1).

### §2.5 Edges, rules and hairlines — the separation rule

> **A surface's edge is drawn in that surface's own ink.**

One rule, and it is load-bearing rather than stylistic. Two surfaces that touch
must separate. Either the **fill** does it (≥3:1) or the **edge** does.

Every adjacency that occurs on the sheet, **each at the worst extreme of the
water** — which end of the fall is "worst" depends on the question: a
separation *against the deep* is worst at the water's darkest reach, and a
mark *on the water* is worst at its lightest:

| Touching | Fill | Edge | Separated by |
|---|---|---|---|
| **title card / deep** | 1.10 | `--frame` **5.39** / **5.95** | **edge** |
| **band / canvas, at the rule** (water's darkest stop) | **1.58** | `--frame` **5.95** / **3.77** | **edge** |
| **note / note** (overlap) | 1.00 | dark ink **11.84** | **edge** |
| note / Parking Lot (water's lightest stop) | **3.72** | — | fill |
| lot / canvas (water's lightest stop, at the lot's top edge) | **3.32** | — | fill |
| note / canvas | **12.36** | — | fill |
| note / water (lightest stop) | **3.72** | — | fill |

**Every row holds on all five ladders** (§2.2.2). An adjacency is always
between two rungs of the *same* scene — a board never mixes ladders — and the
two rungs sit at the same pair of luminances whichever hue the board wears.

Three consequences worth stating out loud:

- **The note's 2px frame is the only thing separating two overlapping notes**
  (1.00:1 fill — they are the same colour). Free overlap with no snapping is a
  core behaviour (`PRD §1.2`, P2), so the frame is not chrome around the note; it is
  what makes overlap legible. This is §1's "identity from structure" doing real
  work rather than asserting itself.
- **The card's border is the second load-bearing edge.** At 1.10:1 the card does
  not separate from the deep by fill at all, by design — it is meant to be quiet.
  Its border carries the whole separation, which is why `--frame` is a token and
  not a decoration.
- **The band's rule became the third load-bearing edge** (B58 inverted this
  clause). The band's water darkens to its bottom stop at the rule, meeting
  the deep at 1.58:1 — under the fill floor — so the rule now *carries* that
  seam, clearing 5.95:1 on the deep and 3.77:1 on the water's darkest stop.
  The lot's rule keeps the section-mark reading: the lot's top edge is the
  water's lightest stop, and that seam separates by fill at 3.32:1.

**`--frame` `#698ebf`.** One token for the card's border and both full-width
rules (B61): the two ends of the sheet close with the same line, the same
idiom at both ends (UIUX §3.1). It is a lift of the deep's own hue, so the linework
belongs to the page rather than being applied to it. Clears 5.39:1 on the
card, 5.95:1 on the deep, 3.77:1 on the water's darkest stop.

**Hairlines.** A separator is that surface's ink at the lowest alpha clearing
3:1 on it — `0.40` on `--chrome`, where the only separators in the app live
(the menu's destructive divider, §7). v1's `0.14` was 1.43:1 there: invisible,
and therefore not earning its place at that weight.

```css
--hairline: rgb(var(--ink-a) / 0.4);
```

### §2.6 Accents

| Token | Value | Role | on `--chrome` | on `--card` (the lightest near-black ground) | label when filled |
|---|---|---|---|---|---|
| `--accent-restore` | `#b6dee2` | Complete / Restore / Undo | 13.90:1 | 12.60:1 | 13.31:1 |
| `--danger` | `#E2A08C` | Delete (menu text and the `.sel-btn` fill; since B127 the Delete TAB's fill is `--tab-delete`, §2.6.4) | 9.22:1 | 8.35:1 | 8.83:1 |
| `--accent-page` | `#6d9cb0` | the primary (B59), rail pager, drop target | 6.72:1 | 6.09:1 | 6.44:1 |

> **An accent is text only on a near-black ground — `--chrome`, `--deep` or
> `--card`. Anywhere else it is a fill carrying `--ink-dark`.**

Each value is derived from a family the scene already keeps: `--accent-restore`
is the note's own hue and saturation lifted 74 → 80 — the derivation `--frame`
used on the deep — because what restores is kin to what returns;
`--accent-page` is the water's hue at the old value's depth, because the accent
about boards is cut from the board's own water — which is why B59 put it on
the one control that *makes* a board, when the sand left and took the old
primary fill with it; `--danger` re-derived to its own value and holds it.

This rule is the correction to a real hole. `--danger` is 2.78:1 against the
water's lightest stop and `--accent-page` is 2.11:1 — as text those are below
AA and below the 3:1 non-text floor respectively. As *fills* they work where
they land: a filled Delete button separates from the water by its fill at
3.90:1 from the mid stop down and by its `--ink-dark` border at 3.18:1 at the
top, with its label riding at 8.83:1 (the fill/border handover dips to ~2.99
over a narrow reach of the fall — recorded in §16.1); a Complete fill clears
4.19:1 against the water's worst extreme; the primary, the pager and the
drop-target frame live on `--chrome` at 6.72:1. The placement rule keeps
every accent on a ground where it works.

`--danger` is **the only warm hue in the application** — B58 returned the
sentence to its original, unqualified form. B46 had to add "saturated" because
the sand was warm ground; the sand is retired, so among everything the app
draws, the one thing that destroys is the one thing that isn't cool water,
full stop.

### §2.6.1 The highlight wash (B71)

| Token | Value | Role | text on it (`--ink-dark`) | vs. the note families (hue) |
|---|---|---|---|---|
| `--highlight` | `#F2D64B` | a note the user has toggled Highlight | 13.27:1 | amber vs. cool blue/green/violet |

A highlight is **not an accent.** Accents live on chrome and signal *the app's*
verbs (§2.6). A highlight is a fill the *user* asserts on one note — a new axis,
the first per-note appearance state the board has (every other note surface is
set by board *type*, not by the note). So the rule that keeps accents off the
board surface does not reach it: the highlight is *made* to sit on the board, on
exactly one note at a time, at the user's command.

It is the one **warm** surface a note can wear. The five note families are all
cool pastels (§2.2.2); `#F2D64B` is a bright amber that reads as "marked" against
every one of them — the separation is **hue**, not luminance. That is deliberate:
the note is the brightest surface on the page (§2.2), and the wash keeps that rung
(luminance 0.675, a hair above `--note`'s 0.596) while turning warm, so a
highlighted note still reads as a note, only lit. Its dark ink and 2px border are
unchanged — the note already binds `--ink` to `--ink-dark` on its `.on-light`
surface (§2.3), which holds on amber at 13.27:1. Unlike the ladder, `--highlight`
does **not** rotate with board type: an emphasis the user places means the same
thing on a To-Do, a Note, a Learning and an Idea board, so it is one constant value.
Since B85, `--highlight` also served as the Highlight tab's **identity fill** on
the note toolbar (§4.5) — fixed like this wash, and chrome that names *which
action*, never the note's state. Since B127 the tab's fill is its own token
`--tab-highlight` (§2.6.4) at the shared note rung 0.5962 — the wash itself
keeps its 0.675 rung and its role as the note's state surface.

### §2.6.2 The reminder glow (B109; the card-frame bloom, issue #240/B132)

| Token | Value | Role | text on it (`--ink-dark`) | vs. the note families (hue) |
|---|---|---|---|---|
| `--reminder-glow` | `#c6a400` | a note the user has toggled a reminder on (the card frame's border + soft bloom, §4.7) — the yellow the owner ruled, issue #240/B132 | 7.98:1 | the carried amber's hue held, one more rung down (B132) |

A reminder is **not an accent** — it belongs to the same class as the highlight
wash (§2.6.1): a per-note appearance state the *user* asserts, sitting on the
board at the user's command, so the accent placement rule does not reach it.
The owner ruled (issue #240, B132) that the glow is the **card's**, not the
button's: with the reminder active the note card itself wears a soft yellow
bloom on its frame — the same border + bloom grammar as the carried status
(§2.6.3/§4.8) — and the active Remind tab keeps only its legible pink fill
(§2.6.4), never a bloom. The yellow is the palette's own amber dropped a
further rung, derived exactly the way `--carried` was derived (§2.6.3): the
carried amber's hue held (OKLCH h ≈ 94.7°) while the luminance drops from
0.5297 to **0.3847** — a full rung below the carried status, so a reminded
note guides the eye without shouting, matching the palette's luminescence as
the owner's ruling asks. Above the ink crossover, so the card's dark ink is
correct through the frame's edge (**7.98:1** on `--ink-dark`). Like `--carried`
it does **not** rotate with board type: a reminder means the same thing on
every board. The glow is the bloom: one `box-shadow` of the token around the
card's 2px frame — never a second colour, never the wash, never on the tab.
The class is the record's shadow, recomputed at render (`setReminderUi`);
a completed note never wears it.

### §2.6.3 The carried glow (B110)

| Token | Value | Role | text on it (`--ink-dark`) | vs. the note families (hue) |
|---|---|---|---|---|
| `--carried` | `#E1BE26` | a note carried onto its board today (the card's border + soft bloom, §4.8) | 10.62:1 | the highlight's amber family, dropped a rung |

The carried state is **not an accent** and **not the highlight** (§2.6.1): it is
B104's status layer — border + soft glow, the one status state beyond
normal/complete since B107 retired the red past-due. Like the highlight and the
reminder it does **not** rotate with board type: a carry means the same thing
on every board. It is the highlight's own hue (~49°) held while the luminance
drops from 0.6748 to 0.5297 — a full rung below the wash, so attention (the
user's fill) outranks status (the record's frame), the issue's own priority
order — and above the ink crossover, so the card's dark ink is correct through
the frame's edge. The glow is the bloom: one `box-shadow` of the token around
the card's 2px frame — never a second colour, never the wash.

### §2.6.4 The note toolbar's tab fills (B127)

| Token | Value | Role | on it (`--ink-dark`) | rung |
|---|---|---|---|---|
| `--tab-complete` | To-Do `#becce2` · Idea `#b3d2c3` · Note `#d3c6e0` · Learning `#dfc4ce` · Calendar `#dbc8b3` | the Complete tab's fill (§4.5) | the icon outline, on every fill | 0.5962 |
| `--tab-highlight` | `#e7ca42` | the Highlight tab's identity fill (§4.5) | the icon outline | 0.5962 |
| `--tab-remind` | `#e6c2c9` | the Remind tab's fill (B126) | the icon outline | 0.5962 |
| `--tab-delete` | `#ebc2b6` | the Delete tab's fill (§4.5) | the icon outline | 0.5962 |

The derived fills (implementation PR, B127): `--tab-complete` carries the
ladder's own frame-family hue lifted to the shared rung, keeping B67's rotation;
`--tab-highlight` is the amber family dropped from the wash's 0.675; `--tab-delete`
is the warm danger family moved up from 0.43. Each carries `--ink-dark` at
**11.84:1** — except the Idea and Note ladders' `--tab-complete`, where 8-bit
quantisation of the derived hex leaves **11.83:1** (the rung itself is exact at
4dp on all five). Live-measured in Chromium on one note per board type (rung
0.5962 at 4dp, per-type Complete) at PR merge; `test/tokens.js` §[5c] pins all
of it from the shipped hexes.

Since B127 (issue #241) all four note-toolbar tab fills — Complete · Highlight ·
Remind · Delete — share ONE luminance rung: the note rung **0.5962** (4dp), the
same rung the Remind pink `#e6c2c9` already carries (B126). Each fill keeps its
own hue family; the icon outline on every fill is `--ink-dark`. This supersedes
ONLY the tab-fill luminance aspects of the earlier declarations — §2.6's
identity-fill table rows, §2.6.1's B85 tab sentence, §4.5's CSS snippet — which
had the tabs borrowing double-duty tokens (`--frame` is the card border/rules
token B61, `--highlight` is the wash, `--danger` is menu text and the
`.sel-btn` fill). The highlight WASH (§2.6.1 — the note's per-note state
surface) and the reminder note-state glow (§2.6.2) keep their own rungs: this
ruling governs the toolbar row's chrome, not the note states. `--tab-complete`
keeps B67's per-type rotation, now at the shared rung. The exact hexes landed
with the implementation PR (which carries the `test/tokens.js` pin and the sw.js
bump — table above); `--tab-remind`'s `#e6c2c9` is the rung's reference value. Source: issue #241, B127.

### §2.7 Focus

**The ring is two-tone**, and that is structural rather than stylistic:

```css
outline: 2px solid var(--ink-light);
box-shadow: 0 0 0 4px var(--ink-dark);
outline-offset: 2px;
```

The ring is written **once per variant**, as one grouped rule each, at the end
of `styles.css` (issue #439):

| Variant | Who wears it | Differs from the block above by |
|---|---|---|
| outward | editing surfaces (`:focus`) and the controls that stand clear of their neighbours (`:focus-visible`) | nothing |
| inset | `#menu` rows, `.board-row`, `.pane-card`, `.pane-del`, `.cat-fold`, `.cal-note-text` — neighbours sit flush, so the ring draws inside the box | `outline-offset: -2px; box-shadow: inset 0 0 0 4px var(--ink-dark)` |
| primary | `.primary-btn`, `.pager-btn`, `.sel-btn` | the ring **plus** the control's own `0.1em 0.1em var(--ink-dark)` press-shadow (§14), so focus never erases it |

The group sits last in the stylesheet so each ring keeps winning the cascade
ties it won in place — the primary controls' `:active` shadow precedes their
ring.

No single colour works on every ground — `--ink-light` is 1.48:1 on the note,
`--ink-dark` is 1.04:1 on the deep. The two are exactly complementary, so the
doubled ring clears 3:1 on every ground **by construction**, not by tuning.
Both extremes of the water are checked, since the ring can land anywhere on
the two sections:

| Ground | light tone | dark tone | best |
|---|---|---|---|
| `--deep` | 18.33 | 1.04 | **18.33** |
| `--chrome` | 18.33 | 1.04 | **18.33** |
| `--card` | 16.62 | 1.06 | **16.62** |
| `--water`, lightest stop | 5.52 | 3.18 | **5.52** |
| `--water`, darkest stop | 11.62 | 1.51 | **11.62** |
| `--note` | 1.48 | 11.84 | **11.84** |

This is B15's "robustness from geometry, not hue," carried into the new palette
and made total. The water's lightest stop is the only ground where *both* tones
clear 3:1 at once, which is a margin rather than a problem. **Geometry, not
hue, is also why the table survives B67 untouched:** the ring is built from the
two poles, the poles do not rotate, and the grounds keep their luminances — so
every row above holds identically on the Idea and Note ladders (§2.2.2).

### §2.8 The water is a field, not a value

Since B58 the field belongs to the two sections that close the sheet — the
band and the Parking Lot — while the canvas between them is the flat deep.
A flat fill could not carry §1.1's register alone; the water carries the
depth, and each of its layers holds a job or it comes out (§1):

1. **The vertical fall** — `#34697f` → `#255265` → `#163646`, top to bottom in
   each section. Light from above, depth downward — and at the band it darkens
   into the rule, which is what hands that seam to the rule's edge (§2.5).
2. **The sections' falloff** — the radial darkening each section carries
   toward its reach. The *sheet-bound* job this layer held in the pre-swap
   scene died with the water canvas (a near-black ground has nothing darker
   to fall to); within the sections it keeps the water reading as depth
   rather than as two flat strips.

   ```css
   --water-falloff: radial-gradient(118% 76% at 50% 24%, rgb(0 0 0 / 0) 32%, rgb(var(--water-bot-a) / 0.72) 128%);
   ```

   One token, read by `#band-fill`, `#lot` and `#cal-band` (issue #439). It is
   declared on the ladder roots (`#board`, `#cal-view`), **not** `:root`: a
   `var()` inside a custom property resolves where that property is declared,
   so a `:root` declaration would carry the To-Do stop onto every ladder
   (§2.2.2).
3. **Dither** — noise at anti-banding amplitude over the sections' ramps,
   which an 8-bit panel would otherwise band. On the deep between, it is the
   grain the ratified render carries (B58) — the canvas is flat by value,
   textured by repair.

**The field is authored as opaque stops**, so its extremes are exactly the
declared colours rather than something to sample. The falloff and the dither
can only *darken or perturb below the threshold of a ratio*, so each
adjacency in §2.5 is asserted against the stop that is worst **for that
question** — the lightest where a mark must read on the water, the darkest
where the water must part from the deep.

### §2.9 Ramp texture

The water field uses texture to prevent banding where ramps meet a quantiser:

> **Banding comes from long monotonic ramps, not from amplitude.** A smooth
> run gives the quantiser something to step through; irregular overlapping
> texture does not band at *higher* amplitude, because no run is long or
> smooth enough to step.

---

## §3 Board geometry

The board is a fixed, bounded logical coordinate space rendered through a single
uniform `transform: scale()`. It never pans and never zooms; browser pinch-zoom
is disabled at the platform level because the two-finger pinch belongs to the
note (B12).

| | Touch | Fine pointer ≥1024px |
|---|---|---|
| `LOGICAL_W` | `vw` | `(vw − 300) / renderScale` |
| `LOGICAL_H` | `vh` | `vh / renderScale` |
| `renderScale` | `1` | `min(vh/1000, (vw − 300)/900)` |
| `offX` | `0` | `300` (the rail) |
| Floor | — | Neither logical dimension below 900×1000 |

**The reference sheet is 900×1000** — what band and lot proportions are derived
against and what the export draws, distinct from the live viewport-derived
dimensions.

Two rendering facts belong alongside it:

- **The scale is uniform.** Note frames stay square and the decoupled hit maths
  (§6) stays exact. A *cover* fit would crop edge furniture; an axis-decoupled
  *stretch* would distort the frame. Neither is available.
- **Band geometry is sized by the type it holds, not by the sheet** (B37).
  Across is a fraction of the sheet, because it holds the sheet's own divisions.
  Down is set by the type.

> The band has been ruled on five times: B33 → B35 → B36 → B37 → B38. Read that
> chain before changing band geometry. Each ruling corrected a regression the
> previous one caused. **§13.2's measurement gate is now discharged** — the
> results are there.

### §3.1 The band, and the two sections that bound the sheet

**The section sits above the rule.** The rule is the band's *bottom edge*, not a
division inside it — which makes the band the exact mirror of the Parking Lot at
the other end: a section closed by a full-width rule at each end of the sheet,
with the free canvas between them.

Reading down: **Components / Requirements content, then the rule, then the
header hanging just below it.** The header is **centred in its zone as a tight
tab whose top edge lands on the rule** (`top: 100%`), filled in the rule's own
colour (`--frame`) so the line and the label read as one cohesive unit, at
13px/600 (B76, issue #111; supersedes B47/B54's label-*above*-the-rule, closing
§13.2's question). The tab is `width: max-content` with `padding: 2px 6px` and
`border-radius: 0 0 3px 3px` (only the corners that exist below the rule); its
ink rebinds to `--ink-dark` via `.on-light` at **5.70:1** on the `--frame`
fill — the same pairing the board-action tab wears at the sheet's other end
(§2.5, §3.3/B83; it was the compartment handle's, B65, until B83 retired it). In the PDF export the
rule is dark (`PDF_INK`, not the mid-light screen `--frame`), so the tab fills
`PDF_INK` and its label reverses to the paper tone (`PDF_PAPER`).

**Both rules run the full width of the sheet** — `left: 0; right: 0`, not inset
to the gutter. **This supersedes B35 and B38's gutter-inset rule.**

**The band sizes to its tallest zone, from a two-line floor:**

```
rule-y = 14 + max(2, lines) × 19.5 + 8
       = 61px at the floor, 81px at three lines
```

The label term (`+ 16.9 + 10`) is gone from the budget: since B76 the header
hangs below the rule, so it no longer reserves height above it.

A fill has to have a bottom edge and the band's content does not have a fixed
height — at 384 wide the Requirements column is ~101px, so "Under 2k, keep the
window" sets to three lines. A fixed band left the third line on open water. This
is deliberately **the same law the Parking Lot uses**, stated once and applied to
both pieces of furniture rather than two schemes that drift apart.

**The title compartment overhangs the band by 22px and occludes the rule.** That
is B38 and it has never been in question. The sheet's own top edge is its fourth
side, so only three are drawn. It is the one deliberate exception to "no empty
frames" (§4) — that rule protects the free canvas; the compartment is permanent
furniture and is always drawn.

**On the linked To-Do board the compartment's title is generated, not the
reader's** (B133, issue #273): it reads **"Today's To Do"** at the compartment's
own `15px/600`, and the board's `MM/DD/YY` date — read off its `cal` key,
zero-padded month and day, two-digit year — rides **beneath it** in the
secondary rung the legible stamps wear: the ground's own pole (`var(--ink)`,
the retired v1 mid-grey) at **10px**, `line-height: 1.2`. Both are drawn at
render and neither is a control: the seat is not a textbox (no `role`, no
`tabindex`, no caret) and no edit reaches it. Every other board's compartment is
the ordinary editable title, unchanged — the placeholder, the ink and the
`15px/600` set above all stand.

**On the linked board the mirrored Requirements lines render in read state as
the calendar's squares on desktop, one-line chips on the phone (B163/B164,
issue #393).** The mirror's span — the first `calReq` lines, B106's own law,
one line per calendar square of that date in the calendar's own order, a
square's line breaks read as single spaces (B179) —
paints one block per line in a `.req-squares` grid beneath the band's top edge.
**The tier splits the shape (B164):** on the **phone** tier each block is a
*chip* — one line of the section, full-width (`grid-template-columns: 1fr`),
one text line tall (`white-space: nowrap`), a name too long for the
phone's ~101px column cut off with an ellipsis (`text-overflow: ellipsis`) so
the chip stays exactly one line, stacked
down the section at the `.cal-notes` gap (`6px`); on **desktop**
(`html.desktop`) each block is B163's *square* — the day-note species
(§3.4) verbatim in geometry: `aspect-ratio: 1/1`, `border-radius: 4px`, the
2px `--frame` inset outline (`outline-offset: -2px`), `overflow: hidden`,
the two-line clamp — on `53px` tracks (`repeat(auto-fill, 53px)`), measured
against the calendar's own squares at the 1440 viewport. The fill and ink are
**literals on both tiers, not the board's own rungs**: `#e3c6aa` — the
Calendar ladder's `--note` rung (§2.2.2) — with `#031019` ink (§2.3), the
calendar's orange on the To Do blue *on purpose* (the owner: "visually
distinct and attract the user's eye to today's required events"),
and so is the **frame**: `#b48158` — the Calendar ladder's `--frame` rung
(§2.2.2) — the whole block in the calendar's orange palette on both tiers. On
To-Do, `var(--frame)` is its blue `#698ebf`. Hand-written lines after the span
stay plain pre-wrap text beneath the grid; a non-linked
board or an empty span paints exactly the plain text it always did. The
blocks are a read state, not a surface: `pointer-events: none`, no per-block
editing — the anchor stays the one contenteditable surface, entering edit
restores the plain `\n`-string and blur repaints after the B106 write-through
commits.

### §3.2 The Parking Lot is a section, not a box

**Full-bleed**: `left: 0; right: 0; bottom: 0`, with its *content* still on the
gutter. It lives as a section of the page rather than a box bolted onto it.
**This supersedes B32's "the sheet keeps one left margin"** as it applied to the
lot.

**Its height follows its *measured* contents, from a two-row floor:**

```
lot-h = min( 34 + max(2 × 44, Σ rowHeightᵢ),  ⌈0.5 × logical-h⌉ )
```

`rowHeightᵢ` is each row's *rendered* height (`≥ 44`, taller when its text
wraps). Empty, one row and two single lines all draw the same two-row section —
furniture, not a by-product of content. Beyond that the lot grows *upward*
(the section is anchored to the sheet's bottom edge) to fit whatever its rows
occupy, wrapped lines included — the same law the band already follows by
measuring its tallest zone, so a multi-line item is never cut off (issue #106).
A **ceiling of half the sheet** survives so a runaway lot cannot swallow the
canvas; content past it is clipped (`#lot-items { overflow: hidden }`). **This
supersedes B37's whole-row budget and B47/B57's row-count ceiling** (B73),
which sized the lot by item *count* at a fixed 44px each and cut wrapped lines.

### §3.3 The board-action row

The row sits flush above the Parking Lot and exposes only actions available at the current tier.

| Control | Current value | Ruling |
|---|---|---|
| All boards | Mobile only; opens the 2×2 category picker | B100, B119 |
| Export / Import | Visible on mobile, tablet and desktop | B92, B100 |
| Calendar | Mobile only; wide enters from the standing rail | B99 |
| Placement | Full-width, left-anchored; flush to lot top; follows `--lot-h` | B87, B88 |
| Tabs | `--frame` fill; `--ink-dark` label; 14px/600; 8px 6px padding | B76, B86, B95 |

The container is inert except for its tabs and spends its decoupled hit collar upward, onto the canvas. The **All boards ⇄ This board** label states the toggle; no `aria-pressed` is used.

**The Export choice menu (B92).** Export opens the menu (§7) at the pressed tab, with PDF (current board) and JSON (whole-library backup). Choosing is raw navigation; each file-producing action uses `commitAction`'s drop-guard.

**The import input is a mechanism, not a control.** Import opens the platform
file explorer through a hidden `<input type="file"
accept=".json,application/json">`. The input is never visible, never focusable
as a route, and never named in copy — the visible tab declares the act, the
dialog is what "Import" does (B92).

**The Export choice menu (B92).** Pressing **Export** opens the app's one menu
species (`buildMenu`/`#menu`, §7) **anchored at the pressed tab** — the tab's
own bounding box (`r.left`, `r.bottom`), not the pointer, because the menu is
the tab's next state rather than a context menu that happens to be nearby. Two
leaves, the menu's one-word grammar: **PDF** (the board you're looking at, as
§15's sheet) and **JSON** (the whole-library backup). The choice itself
commits nothing (it runs raw, B81's navigation side); each leaf commits — a
file leaves the device — and takes `commitAction`'s drop-guard itself.

**The hit collar.** The flat tab is well under §6's floor, so it carries the
note's decoupled `--hit` collar (B7) — set on `#board-actions` in
`updateBoardGeometry`, measured off the row (its width spans the sheet, so only
the height term binds), sized so `(tab-height + 2 × hit) × renderScale` clears
**44px on touch and 24px on desktop**. The collar is **asymmetric — spent
entirely upward**, onto the canvas, because downward is the Parking Lot's own
furniture; where a note (`z-2`) overlaps it the note wins, and a bare-canvas tap
into it fires the tab (the same reading B65's collar had). Interactive states
are visible without the tactile shadow: a transient `filter: brightness` on
hover/press on §8's curve (the kill-switch drops it to instant), and §2.7's
two-tone ring on focus. State is never colour (§1) — the **All boards ⇄ This
board** toggle states its act in its label (B43/B71's grammar), so no
`aria-pressed` rides alongside.

### §3.4 Calendar layout

The calendar wears the app's **fifth ladder** (issue #168): the same seven
rungs at an orange arc (~47°–66°), bound on `#cal-view` the way To-Do binds
on `:root` — a rebinding, never an override, so the rail, the exit control,
the day cards' water fall and date compartments, and the month view's today
cell all carry the hue through `var()` (§2.2.2). Linked boards opened from a day card
keep their own category scopes — nothing inside `#cal-view` carries
`data-cat`.

The calendar is full-screen on mobile. On wide screens it is standing furniture (B99): a 40px rail at the viewport's right edge, with a vertical label, today's date and a 6px dot that stays dim — the squares are the only marker (B179). It reserves its width at all times. One tap expands it into a 320px panel and the board reflows beside it; on collapse the board returns to its prior position. The rail commits nothing and pushes no history (B81). The Calendar tab is mobile-only; wide screens enter through the rail. The 744px tablet tier uses the same rail and panel arrangement in either orientation; wide has no All tab.

**The calendar's exit control.** One `--frame` flat tab in the row-control
species: **`Go Back`**, text alone with no arrow glyph, anchored **left at the
very bottom of the calendar view below the month view** (B151). The month view
renders above it and the control renders last in every mode; it pops the view's
pushed History state (`goCalBack`) and is the
always-visible exit, with the OS gesture as the second route, never
the only one. All Boards and Export are not in this row: they left the
calendar view in B124. **Today joins the row as its second control, anchored
right** (B148, issue #342): the same `.cal-act` species, filled at boot by the
same `fillBoardAction`; **text alone** — `Today`, via `COPY.calToday`, with no
drawn mark (B148). One tap resets the month view and rolling stack to their
current-date views. The control uses the §6 decoupled collar (`--hit`) to meet
the touch floor where its drawn width is tight; at the bottom of the view the collar is
spent **edge-ward and downward, never upward** — the month view sits directly
above the control and an upward collar would steal the month grid's taps
(B134, superseding B98's upward spend). Hover, press, and keyboard focus state
themselves (brightness 1.1 / 0.92, §2.7's two-tone ring) — state is never colour.

**The day head.** `#cal-dayhead` is today's weekday and month-day with an
ordinal `<sup>` (B149), centered inside the title card above the stack (B150).
It uses the board title's 15px/600 type (§13.1), with `--ink-light` on
`--chrome` (UIUX §2.3).

**The weekly stack.** `#cal-stack` renders the next 30 dates after today; today is the separate body above it. The window is computed at render and flows from the top of the view with a 10px gap; remaining space falls below the month view.
**Overflow (issue #391, B161): the stack scrolls vertically when its content
overflows — the exception to the one-bounded-page law.** `overflow-y: auto`
with `overflow-x: hidden` (horizontal scrollbars are never included); the
bar itself is styled thin in the Calendar ladder's palette — 6px webkit
width, `scrollbar-width: thin`, thumb `var(--frame)` (#b48158, the ladder's
frame rung) at radius 3px over a transparent track (`scrollbar-color`
carries the same pair for Firefox). The scrollbar belongs to the stack
alone: the band, the Today board body, the month view and the bottom-seated
exit row sit outside `#cal-stack` and never move; `#cal-view` itself stays
a fixed, bounded page. A day card is a
two-column grid: the date card (`--card`, the day's name over MM/DD — with
the card's `+` seated UNDER the date lines, centered in the compartment's
own column, issue #397) beside the day's notes zone on the water's fall. Attention recedes with distance
from now — days with notes near, empty days far (`brightness .6`). Scale and
luminance, never icons. The date compartment's fill recedes with the day too —
`--deep` lightened for `near`, `--deep` darkened for `far` (B175); the literals
`#050b18` and `#030813` ship today and are restated as a derivation from `--deep`
in issue #457.

**The face's header — the boards' top band in the calendar's own orange
(issue #382, B157).** The expanded face opens with the boards' §3 band
anatomy, no Components/Requirements zones and no band label: `#cal-band` —
the full-width bar over the ladder's water fall (the `#band-fill`
construction verbatim, `var(--water-top/mid/bot)` + `--water-bot-a` under
`#cal-view`), 61px tall (the `--rule-y` two-line floor, UIUX §3.1) and
edge-to-edge on every tier (mobile's 10/12 and the panel's 12 padding spent
as negative margins); `#cal-band-rule` — the 1px full-width rule at the
bar's bottom edge, `var(--frame)`; `#cal-band-card` — the title card centred
on the rule, overhanging it 22px and occluding it (z 2 over the rule's
z 1 — B38), three-sided (the face's own top edge is its fourth), 2px
`--frame` border without the top, radius `0 0 3px 3px`, `var(--card)`
#251002 fill, min-height `calc(61px + 22px)`, width `max-content` around the
type (B37). The day head (`#cal-dayhead`, the B149 composition) renders
inside the card as its title in the boards' title-card type — **15px/600/1.3,
`#anchor-title`'s very format, one line** (`white-space: nowrap`), the card
scaling to the line (issue #382;
supersedes B153's 21px display step for THIS title) — with `--ink-light` on
the deep fill (16.62:1 on #251002, recomputed per §2.3's method), render-only;
the card carries `pointer-events: none` (the bar and rule are inert ground
already).
Issue #384 adds ONE element to the band: the row's `+` (`#cal-band-add`,
the `.cal-add` treatment) — today's adder, seated absolute at the bar's
right, "to the right of today's date title card", above the card in z,
writing the same `day`-field record (B153's binding; B153's per-card seat
superseded for the today card — every other day card keeps its own, B168).
The band's own anatomy is otherwise untouched by #384.

**Today board body.** Today's date and day-note squares form a full-width deep-orange board directly below the calendar band. The title card overhangs its top by 22px; the body has a 2px `--frame` bottom border. Squares use the weekly view's size and left-to-right order, and the collapsed rail hides the band and body.

**Weekend cards.** Saturday and Sunday cards use the Calendar ladder's `--card` fill edge-to-edge; their day-note squares, date/event divider, spacing and near/far receding treatment remain unchanged.

**The rolling weekly stack (issue #398, B168).** The default stack shows the
next 30 dates after today; today remains in its separate body above. A date
whose weekday is Sunday carries a 2px full-card-width bottom rule in the
Calendar ladder's `--frame` orange, separating the weekly groups while
scrolling. Month-selected Sunday-first weeks retain their existing seven-day
window; the Today control restores the rolling window.

### §3.5 Calendar day cards

The day-note strip is retired; one-zone square notes render inside each day card. They use the Calendar `--note` fill, `--ink-dark`, a 2px inset `--frame` outline, 4px radius and 12px/400/1.4 type; three render per day, with `‹`/`›` paging beyond three and a two-line clamp. The `+` for each of the 30 future cards (B168) sits centered below its date; today's `+` sits at the right of the band. Buttons are 28px with a 2px `--frame` border.

The squares write the record's `next` field; the `+` creates a `day` field keyed to that card's `calKey`. A square shows its `next` text as stored, a bare `YYYY-MM-DD` date included (B181); `rem` remains stored but unread, and records without `day` remain stored but unreachable. The squares are the date's events (B179): in the card's own order they are the lines of that date's linked To-Do board's Requirements mirror (§3.1), and an edit or deletion on either surface reaches the other. The month grid draws no dots (B179).

**Capture.** Tapping a card's `+` opens its square for immediate typing. Commit-on-blur writes the record and re-syncs that date's linked To-Do board (B179); a commit leaving the square's visible text empty is discarded even when its hidden `rem` holds text (B8, B180), and its chip goes with it.

---

## §4 The note component

```css
.note-text {
  background: var(--note);            /* #a0d4da */
  color: var(--ink);                  /* rebound dark here — 11.84:1 */
  border: 2px solid var(--ink);       /* §2.5 — dark on this surface */
  border-radius: 3px;
  padding: 10px 12px;
  font-size: 17px; line-height: 1.4;
  text-align: center;
}
.note-text:empty { background: transparent; border-color: transparent; }
```

**The text is centred in its frame** (B62, issue #82). Alignment moves glyphs,
not the box: the note is `width: max-content` capped at the sheet's right edge
(B39), so `text-align` changes no dimension — the wrap cap, the hit collar and
every stored position measure exactly as before. A single-line note
shrink-wraps to its own text and centres invisibly; the change is legible
wherever a line falls short of the box's widest — a cap-wrapped note's soft
lines, or a short hard line beside a longer one — each held in the middle of
the frame. The export draws the same centring in the same content box
(§15, B34/B39), measured sans trailing spaces because `pre-wrap` hangs them.

**No empty frame ever exists.** The frame draws itself on the first character and
is transparent before it — enforced at blur (B8) and again on every render (B31).
A note earns its frame the way it earns persistence.

**The radius stays near-square.** Notes scale `MIN_SCALE` 0.5 to `MAX_SCALE` 2.0
(B174) and `NOTE_MIN_W` is 132 (§4.5), so a large radius inside `transform: scale()`
turns a minimum-width note
into a capsule. 3px is a geometric constraint, not a taste: it reads as *drawn* at
every size the note can be. It `EXPORT_GEO.radius` mirrors it by hand (§15).

### §4.1 Transform origin

`transform-origin: top left` throughout, so stored `x`/`y` stay truthful and
there is no drift to compensate (B4). Positions are data (`PRD §1.2`, P3); a
rendering choice that required correcting them would be rewriting them.

### §4.2 States

| State | Drawn as |
|---|---|
| empty | no frame, no fill |
| resting | 2px frame, `--note` fill |
| pressed (drag/pinch engaged) | frame 3px, padding compensates so nothing reflows |
| tapped (the action window is open) | same as pressed — one state, two moments |
| editing | §2.7 focus ring + visible caret |
| selected (desktop) | outline, not a fill — a fill is the completion mark |
| complete | §4.3 |
| carried (B110) | the frame takes `--carried` + a soft bloom of the same token (§4.8) |

Nothing here is colour alone (§1): every state has a geometry.

### §4.3 The scratch-out

Completing does not delete and does not hide. Three families of ruled strokes at
≥90% coverage (93.6% measured) — **texture, not colour** — in the surface's own
ink at **0.62**, with the underlying text destroyed to **12% ink** so no
screenshot or zoom recovers it. The radius tracks the note's. B53's pair
proved pole-independent under B58's swap: the note strikes in dark ink at
4.53:1; the lot now strikes in light ink on the water at 3.19:1 / 4.08:1 /
5.47:1 against the fall's three stops — a mark above the 3:1 floor at every
extreme, on either pole, and no longer a bar anywhere.

**This is the one published table B67 moves, and it moves in the second
decimal.** A strike is an *alpha composite*, so its ratio is a function of the
ground's three channels rather than of its luminance alone: rotating the hue
(§2.2.2) re-quantises the mix at 8 bits and the number shifts. The values are
stated per ladder rather than averaged, because a range stated as a midpoint is
the thing §2.2 forbids:

| Mark | To-Do | Idea | Note | Learning |
|---|---|---|---|---|
| note strike — dark ink at 0.62 | 4.53 | 4.51 | 4.54 | 4.54 |
| lot strike on the water's lightest stop | 3.19 | 3.22 | 3.20 | 3.19 |
| lot strike on the water's mid stop | 4.08 | 4.11 | 4.12 | 4.11 |
| lot strike on the water's darkest stop | 5.47 | 5.49 | 5.50 | 5.50 |
| buried text on the note | 1.28 | 1.27 | 1.27 | 1.27 |
| buried text on the water's lightest stop | 1.29 | 1.30 | 1.28 | 1.28 |

The law is unchanged and is what is actually asserted: **every mark clears 3:1
on every stop of every ladder, and every burial stays a smudge.** The largest
movement is 0.04, against a floor the smallest value clears by 0.19.

The sections' radial falloff (§2.8) is the *other* alpha composite in the app,
and its luminance moves for the same reason. No published ratio is computed
from the vignetted ground — §2.8 asserts each adjacency against the fall's
declared stops precisely because the falloff can only darken below the
threshold of a ratio — so nothing above depends on it. Named here so the next
value derived from the band's real ground is derived per ladder.

**The veil and the burial are one decision** (B53). The old 0.97/0.40 pair was
tuned for a mid ground: a near-opaque veil destroyed what was under it, and the
burial only had to kill the 10% showing in the gaps. Thin the veil and the words
come back *through* the strokes — so as the strike's alpha fell to 0.62, the
burial deepened to 0.12. The buried text lands at 1.28:1 on the note and
1.29:1 at the water's worst extreme — a smudge where words were. **That is
the target, not a failure:** the content is deliberately illegible, and
legibility minima do not apply to something the person has asked the app to
strike out.

Completion is reversible. In the PDF export a completed item is drawn scratched
out and **emits no text object at all** — the on-screen promise becomes a
property of the bytes (B34).

### §4.4 Lot lines are never framed

Parking Lot items are unframed stacked text lines: the one place in the app where
text carries no frame. That is the visual expression of the structural fact that
a lot item has no coordinates (`PRD §4`).

The one override is narrow and scoped: on desktop, a selected row draws an
`outline` with its actions inline at the row's right edge (B25). Selected, on
desktop, and nowhere else.

### §4.5 The note's action toolbar

*New in v2 (B84, issue #126); Copy re-homed to the note's long-press/right-click
menu in B114 (issue #171); the Remind tab joined in issue #240 (B126).* A note's
four actions — Complete/Restore ·
Highlight · Remind · Delete — sit on a row the note wears, in the menu's order
(§7): the destructive tab last, in `--danger`. It replaces the note long-press
menu and the desktop right-click note menu; on desktop it also replaces the
`#selection` overlay's own action buttons, which the overlay no longer carries
(it is the resize frame only).

**A minimum note width.** `NOTE_MIN_W` is **132** — a real minimum *rendered*
width, not only the wrap-cap floor it was at 60. It is the width that seats the
row, and one number carries three jobs so they cannot drift apart: the CSS
`min-width` on a non-empty `.note-text`, the wrap-cap floor (`noteMaxW`), and the
drag/resize width floor. A note can never be *sized* narrower than its own row. An
empty note is exempt (it keeps no frame, §6, and shows no row), so it stays free
to be its true width; `createNote` floors a new note's `x` `NOTE_MIN_W` back from
the right edge so its frame never spills off the sheet.

**The tabs are flat, in the band-label's hand** (§3.1 — the same tab that names
Components and Requirements), not pills and not the `.sel-btn` raised control:

```css
.note-tb-btn {
  padding: 7px 6px;                    /* the band-label tab (UIUX §3.1), finger-size (B86) */
  border-radius: 3px;                  /* tracks the note's own (§4) */
  background: var(--tab-complete);     /* the shared note rung 0.5962, rotates per type (B67, B127) */
  color: var(--ink);                   /* .on-light → --ink-dark, the icon outline on every fill (B127) */
  font-size: 13px; font-weight: 600;
}
.note-tb-btn svg   { width: 18px; height: 18px; }        /* the mark, grown from 16px (B86) */
.note-tb-delete    { background: var(--tab-delete); }    /* warm danger family at the shared rung (§2.6.4, B127) */
.note-tb-highlight { background: var(--tab-highlight); } /* amber family at the shared rung (§2.6.4, B127) */
.note-clock        { /* the Remind tab (issue #240): .note-tb-btn metrics + this class; active: fill only, no glow (B132) */ }
```

The marks are `GLYPH`'s own drawn SVG (§13.3), each SVG `aria-hidden` with the
label on the button for AT. The row is a **child of the note**, so it scales with the note and is never wider than it. It sits below the card, horizontally centred, with button tops flush to its bottom edge (B139); it never overlays note text, including near the sheet bottom. Each tab keeps a 44px-tall hit target expanded downward into bare canvas, never over the note text (B139; UIUX §6). Focus wears the two-tone ring (§2.7).

**Shown only on select/focus** (the owner's call — not always drawn), by the same
state that raises the resize frame: `.note.selected` on desktop (B22); on mobile a
first tap adds `.note.engaged` — the select step, toolbar shown with no keyboard
(B90) — and editing (a second tap) then makes the note `:focus-within`. It
hides while the note is picked up (`.pressed`). The show/hide is the §8 fade —
`opacity`/`visibility`, `200ms` on §8's curve — and degrades under the reduced-motion
kill-switch. **State is never colour alone (§1):** the Complete tab flips its mark
(check ⇄ undo) and label; the Highlight tab flips its label and shows an inset border
while the note wears the `--highlight` wash (B71) — the wash is the state, the tab
only triggers and names it. The Highlight tab also carries its own **fixed identity fill** the way Delete
carries its fill: the fill says *which action* — chrome, not state — so the tabs
are told apart by fill **and** glyph. Since B127 all four fills are dedicated
tokens at the shared note rung 0.5962 (§2.6.4) — `--tab-highlight` (amber family,
dropped from the wash's 0.675) and `--tab-delete` (warm danger family) here,
`--tab-complete` with B67's per-type rotation, `--tab-remind` the B126 pink.
Unlike `--tab-complete`, `--tab-highlight` does not change with board type.

### §4.6 Note links (B91)

A **link** is a relationship the user asserts between two notes (issue #142): a
thin line between their centres, no label and no arrowhead. It is the board's first
inter-note structure — *relationships asserted not inferred* (PRD §1) made visible.

**The line.** 1px `--frame` — the board's own rule idiom (§2.5), so it rotates hue
per board type for free (B67, `#board[data-cat]`). It is held to a crisp 1px at any
render scale by `vector-effect: non-scaling-stroke`, so it does not thin out under
the desktop scale the way an ordinary scaled hairline would. No fill, no cap
decoration, no marker.

**Where it sits.** On one `<svg>` layer (`#link-layer`), a sibling of the notes in
`#board` space, so it rides the single render transform (§11) and its endpoints are
plain board-logical note centres. The layer is `pointer-events: none` — it must
never take a hit, because a link is asserted by tapping the *notes*, not the *line*
(the recognizer hit-tests by `target.closest()`, §5). It draws **below the notes and
above the board furniture**: `z-index: 1` (notes are `z-index: 2`) plus DOM order
after the static furniture. The issue's "z-index: 1.5" is that intent; a literal
`1.5` is invalid CSS and is not used.

**Arming and completing** (the gesture, B91): a note's long-press (mobile) or
right-click (desktop) opens a one-item menu, **Link** (§7); the next tap on a
*different* note connects it, a tap on an already-linked note removes it (toggle),
and a tap elsewhere / a drag / Escape cancels. While armed, a persistent hint toast
(§9) states the act. Creating or removing a link offers the 5s Undo (§9).

**Export.** The line travels into the PDF (page 1, beneath the cards) as a neutral
`PDF_SHADE` hairline (`EXPORT_GEO.linkWidth = 1.5` sheet units), between the same
export-geometry centres the notes use — neutral, not the screen's `--frame` hue,
because the export palette stays off `:root` (§15).

**Copy.** `Link` (menu item); `Tap another note to link` / `Click another note to
link` (the armed hint, mobile / desktop); `Linked` / `Unlinked` (the undo captions).

### §4.7 The reminder clock and the surfaced echo (B109; the Remind tab, issue #240/B126)

The clock is a drawn dial in the note toolbar's Remind tab (UIUX §4.5). One tap
sets or clears the reminder — no time picker, dialog or due time is stored
(B104). When active, the tab uses the pink `--tab-remind` fill (UIUX §2.6.4), with
no bloom; the card's frame wears `--reminder-glow` instead (B132).
The card itself wears the glow: with the reminder on, its frame takes the
yellow `--reminder-glow` border + soft bloom (§2.6.2 — `#c6a400`, the carried
amber dropped a rung), the same border + bloom grammar as the carried status
(§4.8), recomputed at render from the record (`setReminderUi`) — nothing
stored, and a completed note never wears it. Tapping the reminder off deletes
the key (B104/B21) and the glow goes with it. The tab's
`aria-label` states the act the tap will perform (`Remind me` ⇄ `Remove
reminder`), so the state never rides colour alone. An empty note keeps no
frame (§6) and shows no toolbar row — no clock with it.

**The surfacing.** A note whose reminder is set renders an **echo** of itself
on today's linked To-Do board (B95's species, `board.cal` = the today key) —
at render time, computed, never stored: the record never leaves its board, so
there is one source of truth and nothing to diverge. The echo is the note
card's own anatomy minus the toolbar: same text, same scratch-out geometry,
same clock (tapping it there writes the *source* record and unsurfaces), and
it wears the **source board's note hue** — a `data-src-cat` attribute rebinds
`--note` for the echo alone, the ladder's own §2.2.2 discipline. A reminder
note on today's board itself simply glows; it does not surface to itself.
On every frame change, re-seat each echo from its source note’s current rendered
position and scale; render-only, never write stored records (B170).
The surfacing set is **active** reminder notes: completing the note anywhere
(completing an echo completes the source, B109) unsurfaces it, as does
clearing its clock. The echo's long-press/right-click menu carries **Complete**
and **Go to Board** (the source board, the plain swap route, B9) — Link is
absent there, because it arms against records this board does not hold, and
Copy is absent for the same stranding (B114): an echo has no record of its own
to copy. The echo carries the Remind tab on its own one-tab row (issue #240),
shown always — the echo engages like no other note, and the corner clock it
replaced was always visible.
Completing a reminder note just completes it: nothing recreates anything
(recurring reminders stay open, B104/B107). Echoes are render-time references
and do not travel into the PDF export (which draws board records, not echoes).

### §4.8 The carried indicator (B110)

*New in v2 (issue #169, B104/B110).* A note whose `carriedOn` (B108's carry
field) equals the today key renders with its frame in `--carried` (§2.6.3) and
a soft bloom of the same token — B104's border + glow grammar, never the
whole-card fill (owner-rejected in #169 §3) and never the highlight layer. The
treatment is recomputed at render from the record — the `.carried` class is the
field's shadow, never stored style state: render derives it from the field
against the today key, and completing the note clears `carriedOn` under B108's
law, so a completed note never glows (complete treatment wins). The date
comparison is what makes the marker self-clearing: a note carried on an earlier
day and left where it landed renders plain, and the next carry re-sets the
field if it carries again. The highlight wash (§2.6.1) and the carried frame
are different layers and may sit on one card — the wash fills the text surface,
the status dresses the frame, in the issue's priority order (highlight →
status → plain). As with the highlight wash (B71), the state has no control of
its own, so it carries no aria lever — the record is the truth and this table's
geometry (frame + bloom) is the drawn form. §4.2's pressed still owns a held
card: while the note is engaged the frame reasserts the ink, and the status
returns on release.

---

## §5 Gestures

One custom recognizer drives both grammars, branching inline on `isDesktop` — a
live capability test, never a width or UA test (B19). There is no separate
desktop code path.

| | Mobile | Desktop |
|---|---|---|
| Create | tap empty canvas | click empty canvas (nothing selected) |
| Select | tap (reveals the toolbar, no keyboard, B90) | click |
| Move | drag | drag |
| Scale | two-finger pinch | drag the selection frame |
| Edit | tap again, on the engaged note (B90) | double-click, or `Enter` |
| Menu | long-press (500ms) | right-click |
| Caret on edit | at the end (B90 — was the touch point, B14) | at the end (B26) |
| Boards | Parking Lot grid + category panel | collapsible rail |

**The keyboard** (issue #511) — both tiers, on whatever holds focus:

| Focus on | Key | Does |
|---|---|---|
| `New note` / `New Parking Lot line` | `Enter` | creates it in the first open spot and opens its editor |
| a note | arrows · `Shift` + arrows | move it 8 · 40 logical px (`KEY_STEP`, `KEY_STEP_FAR`), to a drag's bounds |
| a note | `+` · `-` | scale by 1.1 (`KEY_SCALE`), clamped as a pinch is |
| a note, a lot line, a calendar note | `Enter` | edits it |
| a note, a lot line | `Delete` | deletes it |
| a note, a board card | `Shift` + `F10` | opens its menu |
| a note, while Link is armed | `Enter` | links it |
| a note's toolbar button | `Enter` | completes or restores, highlights, reminds, deletes (§4.5) |
| a Parking Lot line's button, desktop | `Enter` | completes or restores, copies, deletes, as the pointer's row does |
| a board card | `Enter` | opens the board |
| a category's `New board` | `Enter` | creates a board there and opens it |
| a day's `+` in the calendar | `Enter` | adds a calendar note and opens its editor |
| a calendar note's editor, emptied | `Enter` or `Esc` | deletes the note; focus goes to that day's `+` |
| a menu item or board action | `Enter` | copies, titles or links a note; exports or deletes a board |
| a board card on the rail | `Alt` + `↑` / `↓` | moves the board one category |
| an open editor | `Esc` | commits; focus returns to its note, line or calendar note. On phone and tablet `Tab` onto an active note or line opens its editor, so `Esc` comes before that note's other keys |
| anywhere but an open editor, while the Undo toast is up | `Ctrl`/`Cmd` + `Z` | undoes |

`MOVE_THRESHOLD = 16px` of slop before a drag begins or a long-press cancels
(B29). `LONGPRESS_MS = 500`; any release before that with movement under
threshold commits as a tap (B5). `SAVE_DEBOUNCE = 300ms` — keystrokes debounce at
300ms, while blur, drag-end, pinch-end, complete, delete and z-order changes
commit immediately (B174).

**Instant commit, guarded against re-fire.** Every committing action lands on
release with no latency (B81) — the instant result is its own acknowledgement.
What survives from the retired 400ms window (B18) is only its drop-guard: a
*consequence* (Complete/Restore, Copy, Delete, Undo, a menu item, board
create/delete) commits at once and then holds a re-fire guard for `ACTION_DELAY`
(400ms), so an impatient double-tap is **dropped, not doubled**. First tap wins.

Navigation (opening a menu, swapping boards, entering an editor) and **capture**
(a note or lot line) commit nothing a stray second tap could duplicate — a
double-create self-heals when the second blurs the first empty frame (B8) — so
they take no guard at all and run raw, on desktop as on mobile.

There is no window left to fill: the `.tapped` weight/fill on content and
controls, and the empty-canvas `.tap-ghost`, are **retired**.

---

## §6 The touch floor

**44 CSS px physical on mobile** (WCAG 2.5.5 AAA). Because notes scale, this
cannot be a fixed padding: each note carries a computed `--hit` inset on a
transparent `::before`, sized so that `inset × scale × renderScale ≥ 44px`
physical (B7). **The hit area expands; the visual frame does not.**

```css
--hit-floor: 44px;        /* = HIT_FLOOR in state.js */
```

Every row and control that *is* the floor by ruling reads the token (issue
#439): the list's head and pager rows (B68), `.primary-btn`, `.cat-button`,
`.board-row`, `.pager-btn`, `.pane-del`, the lot's rows, the calendar's day
cards and note rows, and the anchors' empty-state height (PRD §6.1).

On desktop the floor is 24px (WCAG 2.5.8 AA, pointer-appropriate) — a 44px collar
swallows dismiss clicks (B23). The 44px floor stands on touch.

**The soft keyboard is a viewport event, not a layout one.** The page declares
`interactive-widget=resizes-visual`, and a JS guard skips mobile re-layout while a
`contenteditable` inside `#board` holds focus, re-applied on `focusout` (B28,
B174) — without it the keyboard changed `vh`, collapsing the sheet mid-sentence.

**A collar is not obliged to be symmetric.** The note's is, because a note is
surrounded by paper on all sides. The board-action row (§3.3, B83) spends its
whole collar *upward*, onto the canvas, because downward is the Parking Lot's
own furniture — the direction a collar grows in is part of the decision, not a
consequence of `inset`.

---

## §7 The menu

Long-press (mobile) or right-click (desktop). The anchor menu's two items —
**All boards** and **Export** — are *also* the **board-action row** (§3.3, B83):
two flat tabs above the Parking Lot that invoke them directly, on both
platforms. That row replaces the `Menu` handle of B65, and is why removing the
handle costs desktop nothing — no long-press is armed there (B19/issue #4), and
desktop `contextmenu` now opens a **note's** Link menu (B91, §4.6). Since B100
desktop's route to All boards is the **rail** (the tab is retired); Export
stays a tab there. There is no anchor long-press menu; board-level routes live in the visible action row.

| Menu | Items |
|---|---|
| Note (B91, B114) | Copy · Link |
| Board row / rail card | Export · Delete |
| Desktop selection | Complete/Restore · Highlight/Remove highlight · Delete |

Ordering is **navigation first, then the item's own actions in rising severity**
(B43, superseding A1). The destructive action is **always last, in `--danger`,
behind a hairline** — and never distinguished by colour alone (§1): position and
the divider carry the meaning independently.

**Copy** (B114, issue #171) re-homed here from the note's on-select toolbar
(§4.5) and is the menu's **first item** — the note's own state act before the
relational act, the same lead the echo menu takes with Complete. Its semantics
are the toolbar's copy branch verbatim: a single note copies that note's text;
on a desktop multi-selection that includes the tapped note, it copies the
**joined text of the whole selection, primary first, one `\n` between**. The
item is a real button (`GLYPH.copy`, labelled `Copy`), so keyboard access rides
the menu. A surfaced echo carries no Copy (§4.7) — its record lives on the
source board.

**Highlight** (issue #105, B71) is a note-only toggle: it washes the whole note
in `--highlight` (§2.6.1) and, chosen again, returns it to the board's default
note surface. Its label states the act it will perform — **Highlight** on a plain
note, **Remove highlight** on a lit one — the same Complete→Restore grammar it
sits beside, never a fixed noun. On a desktop multi-selection the flip is on the
whole set (it removes only when *every* selected note is already lit, exactly as
the Complete item flips), with the plural **Highlight all** / **Remove
highlights**. The Parking Lot has no surface to wash, so it is not offered there.

Every menu says "All boards", and that is now the only place the word is
written: the list view carries no visible page heading (B66 supersedes B43's
heading clause) — its three category heads say where you are, and the screen's
accessible name lives on `#list-view`'s `aria-label`.

No long-press timer is armed over bare canvas or lot background — the release
still captures — and the `pointerdown` that dismisses an open menu is inert and
creates nothing, because dismissal is a retraction, not a choice of what was
underneath (B30).

---

## §8 Motion

**A closed, justified set. Nothing else animates.**

| What | Property | Duration |
|---|---|---|
| `#menu` | opacity | 200ms |
| `.note-scratch` / `.lot-scratch` | opacity | 200ms |
| `#toast` | opacity + transform | 200ms |
| `.leaving` (note, lot, row, card) | opacity | 200ms |
| `html.desktop #board.swapping` | opacity | 260ms |
| `.note-toolbar` | opacity (+ `visibility 0s`) | 200ms |
| The controls' press-filter — `.board-action`, `.cal-act`, `.cal-add`, `.mo-nav` | filter | 200ms |
| `#list-view` (the risen panel) | transform | 200ms |

Curve: a long deceleration — `cubic-bezier(0.22, 0.61, 0.36, 1)`. The durations
lengthen from v1's 120/150ms because §1.1 argues for a water-like settle, and a
120ms fade reads as a flicker rather than a movement.

```css
--ease:     cubic-bezier(0.22, 0.61, 0.36, 1);
--leave-ms: 200ms;        /* = LEAVE_MS in state.js */
--swap-ms:  260ms;        /* = SWAP_MS in state.js */
```

Every transition in the table reads these three tokens, named after the JS
constants they are paired with (PRD §9.5; issue #439).

**The set grew once, by ruling, and is closed at eight (B173).** Nothing else
animates. Two things stay instant and are not candidates:

- **Note capture** (§5, B27) — the caret must arrive with the tap.
- **The control press-translate** (§14) — a control that lags feels broken, not
  calm.

**`prefers-reduced-motion: reduce` is a mandatory global kill-switch.** The
board-swap crossfade is sequenced by timeout in JS specifically so it degrades to
an instant swap rather than breaking.

---

## §9 The undo toast

Delete is undoable for **5 seconds** via a `role="status"` toast that restores
exact prior state, including a note's original index in its collection. A batch
delete is **one** window, one save and one Undo. A new destructive action
finalizes or cancels the prior undo.

The toast sits on `--chrome` with `--elevation` (§2.4) and a light edge (§2.5).
Its Undo is `--accent-restore` text distinguished by **underline** — not colour
(§1).

A save-failure toast must never clobber a pending Undo (B13). Its copy is exactly
**"Couldn't save — retrying."**, on `role="status"` (B174).

**The copy notice holds 1500ms** (B176) — long enough to read, short enough that it
never sits over the board it is speaking about.

---

## §10 The board list and the rail

**"All boards" is a category picker, not the boards themselves** (B74, issue
#112). Choosing "All boards" raises the four category buttons — To Do, Notes,
Learning, Ideas — and a board list lives on that category's **own drilled
screen**, reached by choosing its button. Routing is two levels of History API
state (`{v:'list'}` the picker, `{v:'cat',cat}` a drill, `{v:'cal'}` the calendar
(B95)) specifically so the OS back gesture returns through every level
(drill → picker → board; calendar → board). Back is never intercepted,
shadowed or disabled — and the calendar's visible exit control makes its route clear, with the OS gesture as a second path. **The picker is
the Parking Lot turned into the 2×2 grid wherever it exists** (B100, issue
#157): on mobile and tablet, the two surfaces that carry the All-boards tab.

**Mobile and tablet:** the picker is not a screen of its own — it is the
**Parking Lot turned into a 2×2 grid** of the four category buttons, drawn over
the lot at its current height (expanded with it) and dismissed back to the lot
without ever touching the board's parking-lot data (B74; tablet joined by
B100, its tier admitted by B103's one width floor — 744px, any orientation). The grid reads clockwise from the
top-left: To Do, Notes, Learning, Ideas. A drilled category is then a **panel
that rises from the Parking Lot to a third of the viewport** (B82, issue #125),
most recently updated first, opening straight onto that one section — the board
stays visible above it. **There is no
page heading** (B66): the category head says where you are. The panel's height is
`⌊viewport / 3⌋`, measured in JS off `window.innerHeight` and published as
`--list-panel-h` — never a CSS `vh`, so the soft keyboard (which moves only the
visual viewport, B28) does not drag it. The rise is the toast's `translateY`
idiom on §8's one 200ms curve, degrading to instant under reduced-motion; its
top edge is the Parking Lot's own `--frame` rule, rounded and on `--elevation-up`
as the transient surface it is (§2.4).

**Desktop:** a collapsible 300px rail (B24, B118) — **sunken, not floating** (§2.4),
sitting outside `#board` so the recognizer never sees its events, listing all
four categories at once. Cards are the water's upper fall on `--chrome`, compact.
**The rail IS desktop's all-boards surface** (B100, issue #157): the All-boards
tab is retired there — `display:none` on both the board-action row and the
calendar's exit row, the rail already naming every category with every board —
so `#list-view` has no entry path on desktop and never shows. The drill's
B82 split survives as code (rising panel under `html:not(.desktop)`), simply
unreachable on desktop; wide's board row is **two tabs** (Export · Import) and
the calendar panel has its own exit control.

**Both surfaces order a section by last touch, newest first** (B69, superseding
B24's immutable slot): the key is the later of `updatedAt` (written on every
committing action) and `catStamp` (written by a drop or a create), floored at
`createdAt`, with `createdAt` desc + an `id` tiebreak closing it so the sort is
total and no card can change slots between two renders of the same data. A card's
slot therefore **does** move — editing a board returns it to the top of its
section, which is the cost B69 accepted.

The four categories are **To-Do / Notes / Learning / Ideas** (B74, issue #112;
"Notes" keeps its storage key `unsorted` and its B63 relabel, Learning is the
new bucket, §2.2.2). On the **desktop rail** — the one surface that still shows
every category at once — a pointer-drag moves a card between sections with the
target section framing itself in `--accent-page` (over its resting frame,
below). The mobile drill shows one category alone, so it re-files by opening a
board rather than by dragging between sections. **A card wears its own
section's water** (B67): the cards are the water's upper fall, and since B67
that fall is per board type, so a card previews the board it opens rather than
describing a board that no longer looks like it. Since B72 the section itself is
a framed, tinted tray in the same family (its `--card` ground, its `--frame`
frame — see below), so each category reads as its own enclosed place; the drag
ghost carries the scope too, so a card does not change hue in the air. `--chrome`
remains the one room behind all four trays — it does not rotate (B55) — showing
through the list's padding and the gaps between sections. Overflow **pages**
rather than scrolling, and a single page hides its own pager: no state, no
statement (B42).

**Each section lays out as one grid, on both surfaces** (B63): a head row —
the category's display label left, and the section's **own `New board`
control** right, the two boxes one height — then the cards, then the pager
row **below the cards, centred**. The header sits at §13.1's display step —
**21px on mobile, 15px on the rail**, at `letter-spacing: 0.02em` (B74 re-tuned
these down from B63's 24/18 at 0.05em: the fourth, longest name, "Learning
Boards", would not otherwise keep its whole self beside the control in the
narrow rail — B63's own criterion, extended to the fourth category). The
furniture rows are **44px** on mobile — §6's floor exactly, the
control *is* the row — with the control's label at 14px, and **32px** on
desktop (a 32px control, its label at 13px). The global New board controls
are **removed** — creation lives in the categories: a section's control
writes `category` (+ `catStamp`, so the new card lands first, like a drop)
and **opens the new board at once**.

**A card is 44px and the gaps are two values** (B68). The row height is
`§6`'s touch floor and stops there: a card is a tap target, and what makes it
read as a discrete object with its own edge is the hairline and the water
fill, never the height. **4px** separates card from card inside a section;
**8px** separates section from section. The card stands **76px** on every
surface — the rail's included (B129, below) — for the two things B82 puts on
it (below).

**Every board card — the rail's included — carries a two-line title and a
Last Updated stamp** (B82, issue #125; the rail card joined it by B129, issue
#254). In the third-height slide-up panel the card gives up the sheet's width —
**three to a row** (below) — so the title **clamps to two lines** and then
indicates truncation with `…`, and a **`Last Updated: MM/DD/YY`** line sits
**bottom-right** of every card (zero-padded month and day, two-digit year).
B129 gives the rail card the same shape: inline at the card's right, the stamp
starved long titles to ellipsis on the 300px rail, and with the header text
sitting flush against the tray's inset frame every section label lost its left
edge — so the rail card restacks (title over a mini bottom-right stamp), takes
**16px** of left padding before the title text, and the calendar mark moves to
the card's top-right corner. The card is **76px** (`LIST_CARD_H`) on both
surfaces and `catPageCap` budgets each against it.

**Each section is a framed, tinted tray in its own family** (B72, issue #107).
The 8px gap alone left the categories reading as one run of buttons, so a
section now draws its own scene, not only its cards': its **`--card`** rung as
the tray ground and its **`--frame`** rung as a **2px inset frame**, both
rotated with the board type (§2.2.2). The card fill still sits **3.01:1** above
the `--card` tray (§2.5), so a card stays a discrete raised object on it, and
the frame reads **5.39:1** on the tray, **5.95:1** on the chrome around it
(§2.5). `--chrome` stays the one room behind — it does not rotate (B55) and
still shows through the list's padding and the section gaps — so the trays are
four enclosed places *within* one room. To-Do's tray is the quietest (its
`--card` is the chrome's own hue, one step up at 1.10:1); the frame is what
separates it, by design (§2.5 — its border separates, not its fill). The three
of ground, frame and radius are all layout-free, so the measured card budget
below is unchanged.

**The All-Boards picker button wears the board's water field** (B89, issue #135).
A category button — a tile in the lot-grid picker (the one picker, B100) —
grounds in its family's water gradient `linear-gradient(180deg,
var(--water-top), var(--water-mid))` — the same fill the board's own list cards wear
— inside its `--frame` inset frame, the category name centred on it. Its ground was
the section tray's near-black `--card` before, which read dull; the water lets a tile
preview its board. The `--water-*` stops are re-asserted per family on
`.cat-button[data-cat]` so a tile carries its OWN board's water, not the surrounding
board's (the mobile grid lives inside `#board[data-cat]`) — the B77 leak, closed for
the tiles too. So the picker, the drill and the rail still read as one design
language, four families told apart by hue exactly as the boards are.

**An empty category collapses to its head row** (B68): its label and its own
New board control stay — it is still somewhere to create, and still a target
to drop onto, one furniture row tall (44px on mobile, §6's floor; 32px on the
rail, past §6's B23 pointer floor) — and its cards and pager slots go to the
sections that have boards. The pager's slot is reserved wherever cards are
drawn, even when a single page hides the pager, so the budget cannot flap
between one- and many-page states.

**The per-page budget is measured, never a constant** (B42, restated B68,
B74, B82): the surface's real content height, less every *drawn* section's
furniture, in whole rows — **times the cards a row holds**. The mobile list
puts **three** to a row (B82 took it from B70's two); the rail keeps one,
because `PANE_W` is 300 and two would be narrower than the titles they name.
Since B74 a mobile drill shows **one** category; since B82 it shows it in a
panel a third of the viewport tall, so `catPageCap` is told one section is drawn
and measures the panel's real height — roughly **six** cards on a 384×846 phone
(three across, two rows), the density the shorter panel trades for keeping the
board in view. The desktop rail still stacks all four categories, splitting the
height and reclaiming a collapsed section's rows for the ones with boards. Where
the measurement falls short of what is asked for, the pager states it — a number
that clipped off the bottom of a short phone would be a lie about the height.

**Truncation is always indicated** — a **two-line `-webkit-line-clamp`** on
every board card (B82; the rail card joined it in B129), never a hard cut.

A rail board swap is a 260ms crossfade (§8) with **no history push** — B9 is
bypassed, not touched.

---

## §11 Scale to fit

One logical page, one render scale. Stored coordinates are converted for display
and **never mutated by a layout change** — a rotation, a fold or a window drag
changes how a position renders, never what it is.

**The mapping is a similarity transform (ruled B64; issues #65, #75).** Each
note renders through one uniform ratio `k = min(LOGICAL_W/rw, LOGICAL_H/rh)`
— the smaller of the two frame ratios — applied to `x`, `y` **and** size, so
a fold, a rotation or a window drag maps the arrangement as a figure: pairwise
angles and distance ratios are preserved, and `min` keeps every authored
position on the page by construction. The figure is anchored top-left, never
centred; slack falls to the right and bottom as open canvas. Pre-B32 notes
carry no legacy branch: B93's one-time boot migration adopts every rh-less
note onto this path by writing the position it already renders, so no note
reaching the renderer lacks `rh` (B93).

---

## §12 Accessibility

Non-negotiable. The target is **WCAG 2.2 AA**, with AAA where the product already
reaches it. This section is the specification; `PRD §9.6` states only the parts
a test can prove.

- Every editable region carries `role="textbox"` / `aria-multiline`.
- The toast is a polite `role="status"`.
- Focus is visible on every interactive element via §2.7's ring, at
  `outline-offset: 2px` on free-standing controls and `-2px` on inset rows.
- **Never colour alone** (§1), everywhere, without exception.
- Truncation is always indicated (§10).
- The desktop rail is hidden from assistive technology off-desktop.
- Every act a pointer can do to a note, a Parking Lot line, a link, a board or a
  calendar note has a key (issue #511); §5's keyboard table lists them. One exception:
  selecting several notes at once is a pointer shortcut, and each act on a set is
  reachable one note at a time.
- Every editable region and every button has an accessible name. A note and a
  Parking Lot line are a named `role="group"` described by their own text.
- `New note` and `New Parking Lot line` (`.key-action`) are the board-action
  species (§3.3), clipped to nothing until focused, then drawn 48px above the
  Parking Lot's top edge.
- Receded text still clears 4.5:1: the calendar's `MM/DD` line and its day-card
  `+` sit at `opacity: .8`, the header band's `+` at 1, measured through the
  `.far` card's own `.74`.
- Focus never walks behind a covering screen: the board is `inert` under the
  phone calendar. The picker and the category panel take focus when a key
  opened them.
- Known exception: the board page blocks browser pinch-zoom (B12), which WCAG
  1.4.4 asks for. The policy pages (issue #511) do not.
- `prefers-reduced-motion: reduce` kills all motion (§8).
- Touch targets meet §6.

---

## §13 Typography and marks

*New in v2.*

### §13.1 The typeface

**Montserrat Alternates**, self-hosted, **no CDN**.

A CDN font is a network dependency and an uncacheable hole in an offline-first
shell (`PRD §3.2`, `PRD §3.3`). The three weight files are committed in
`fonts/`, extracted from proof sheet 7's embedded faces, declared with
`@font-face`, listed in `sw.js`'s `ASSETS`, and subject to the cache bump —
wired when the system shipped, exactly as this section ordered.

**Three weights** — 400, 600, 800 — as Latin-subset `woff2`, with
`font-display: swap` so capture is never blocked on a font load. Montserrat
Alternates has no variable version, so each weight is a separate file; three is
the smallest set covering body, the existing 600 emphasis, and the button's heavy
label.

Size scale is retained: 11 · 12 · 13 · 14 · 15 · 16 · 17 · 18px; line-heights
1.3 / 1.4 / 1.45 — and one display step above it: **21px** (the mobile category
header, B63's step re-tuned down by B74; the rail's header takes the scale's own
**15**, likewise down from 18). The category names are short (B78 — "To Do",
"Notes", "Learning", "Ideas"), so the header clears its control with room to
spare; the re-tuned sizes are kept.

### §13.2 Band measurement

The band is sized to its tallest zone from a two-line floor (UIUX §3.1). The shipped Montserrat Alternates 13px/600 Requirements label fits the 100px column; the two-line title fits the 82px band-plus-card allowance, and the 11px pager fits its 32px row. The current band is 61px at the floor and 81px at three lines. `test/mobile.js` pins the live geometry.

### §13.3 Marks

v1's glyph set — `✓ ↺ ▦ ⇩ ⧉ 🗑 « ‹ › »` — is **retired as type and redrawn as
inline SVG** in `currentColor`.

The reasoning is the one `state.js` already applies to `🗑` and then does not
follow through on. Montserrat Alternates is a Latin display face: of those ten
marks, the four guillemets are plausibly in a Latin subset. **The other six —
`✓ ↺ ▦ ⇩ ⧉ 🗑` — fall back** to whatever the platform supplies, which is exactly
the objection raised against the colour-emoji bin, multiplied by six, and it
means the app's symbols are drawn by Android, iOS and Windows in three different
voices.

Interrogating what a menu glyph actually *is* settles it. It is not text — it is
a symbol being asked to do something type cannot do: render identically
everywhere, in one hand. Type is the wrong medium for that job. Drawing them:

- puts every mark in the app rather than on the platform, which is the identity
  claim §13.1 is making in the first place;
- solves the bin structurally instead of by substitution;
- costs no dependency and no build step — inline SVG in `state.js`'s existing
  `GLYPH` map;
- and lets the marks be drawn **at the note's own stroke weight and corner
  radius**, so the icon set is literally in the same hand as the board. That is
  function borrowing from form, and it is not available to a typeface.

The set is drawn whole, including the guillemets, which type would also have
served. One voice beats one saved path. *Impermanent:* if a mark proves
unreadable at 16px, it is redrawn — not swapped back to a code point.

Semantics carried forward, unchanged: `⇩` is "out of the app, down to the
device," not `↓` (a borrowed browser-download convention) and not `📄` (which
restates the noun). `⧉` is "this, again, elsewhere" — two frames, one content.
Guillemets read as "page", not "play".

The **link** mark (B91, §4.6) joins the set: two small nodes joined by a diagonal
line — the mark *is* the thing it makes, a connection between two notes, in the
same hand and stroke weight as the rest (no arrowhead, matching the line itself).

### §13.4 The icon

B1's motif, unchanged — the note-frame, two text lines, the completion
stroke — drawn in what a note now *is*: `--note` `#a0d4da` behind its 2px
`--ink-dark` frame, **on the deep** (B60, re-ruled when B58 moved the notes'
ground; supersedes B56's water). The launcher is where the identity claim
meets the person first, and the claim is the canvas the note actually lives
on — at 12.36:1, the strongest it has ever read. Generated by the committed,
dependency-free `icons/make-icons.js` (the water kept as a `--ground` flag);
the maskable variant keeps the motif inside the ~80% safe zone with the deep
bleeding to the mask's edge.

---

## §14 Controls

*New in v2.*

Four species. All share one tactile signature; each keeps its own fill.

**Primary** (`New board` — the per-category create control, one on every
section's head row since B63; refilled by B59 when the sand retired — the
accent about boards, on the controls that make one; the construction below is
unchanged, except that the category instance sizes its label to its row:
14px mobile, 13px desktop, B63):

```css
.primary-btn {
  background: var(--accent-page);
  color: var(--ink-dark);              /* 6.44:1 */
  border: 2px solid var(--ink-dark);   /* §2.5 */
  border-radius: 0.4em;
  box-shadow: 0.1em 0.1em var(--ink-dark);
  font-size: 16px; font-weight: 800;
  min-height: 44px; padding: 0 18px;   /* §6 */
}
@media (hover: hover) {
  .primary-btn:hover { transform: translate(-0.05em, -0.05em);
                       box-shadow: 0.15em 0.15em var(--ink-dark); }
}
.primary-btn:active  { transform: translate(0.05em, 0.05em);
                       box-shadow: 0.05em 0.05em var(--ink-dark); }
```

The offset shadow and press-translate are the **shared tactile signature** across
all four species — the thing that makes a control feel like a control. It is
instant (§8).

**Lot-row actions** (`.sel-btn` — Complete · Copy · Delete, inline on a selected
Parking Lot row, desktop only, B25): accent fill per §2.6, or `--chrome` for Copy,
`--ink-dark` label, ink border, same shadow geometry. Copy takes plain chrome
because it changes nothing — accents mark state changes. Since B84 this is the only
place `.sel-btn` is drawn — a *note's* actions are the flat tabs of §4.5, not this
raised control.

**Pager** (`.pager-btn`): `--accent-page`, same construction, `opacity: 0.4`
when disabled.

**Menu rows and the toast's Undo** carry no fill: rows are bare on `--chrome` and
fill on tap; Undo is underlined text (§9).

**The board-action row is specified in UIUX §3.3; that section is its sole current-value authority.**

---

**Duplicate copy of UIUX §3.3 — §3.3's values are the authority (B171); this copy is kept in step with it, never as a second opinion.**

**The board-action row** (`.board-action` — the `All boards` and `Export` tabs above the Parking Lot, B83, UIUX §3.3): the one control that **does not** wear §14's tactile signature. It is the band label's flat box — `--frame` fill, `--ink-dark` label at **5.70:1** (rebound by `.on-light`), `14px/600`, `padding: 8px 6px`, symmetric `border-radius: 3px`.

```css
.board-action {
  padding: 8px 6px; border: none; border-radius: 3px;
  background: var(--frame); color: var(--ink);
  font-size: 14px; font-weight: 600; line-height: 1.3;
}
```

## §15 Where the identity does not reach

**The PDF export stays paper-light.** A dark board prints as a slab of near-black
and costs a cartridge to discover. The export is a reference sheet *for paper*,
and paper is the ground it is designed against — so §2's ladder does not apply
to it, by intent rather than omission.

Montserrat Alternates **does** reach the export: the PDF embeds it, so the
document is typographically the app's even though it is not chromatically the
app's.

**The text page's type and spacing (B176).** The prose page sets its title at
`18/24` bold, the created date at `9/13` in the shade, and body copy at `10/14`;
a section heading is `11/15` bold over a hairline, with `30` reserved before it,
`12` above and `6` below. The reference sheet is centred on the page with a
**36pt margin** (B174). The board's copy notice is not paper — its 1500ms lives in
§9.

---

## §16

### §16.1 Open questions

- **The Delete button's boundary on the field has a narrow handover.** Its fill
  separates below the field's mid stop (3.90:1) and its `--ink-dark` border at
  the top (3.18:1); across a narrow reach of the fall the two cross at ~2.99 —
  a hair under the 3:1 component floor. This lives in §14's construction
  meeting §2.8's field, not in any accent value. Surfaced by round 8's
  verification; not yet ruled.

### §16.3 What pins this document

Per surface, what would actually fail if the words above were violated today:

| Clause | Pinned by |
|---|---|
| §2 — every token, every ratio | `test/tokens.js` (`PRD §9.6`): every table here recomputed from the shipped hexes, each range at its worst extreme, plus the sync points, the accent placement rule, self-hosting and B53's pair |
| §2.2.2 — five ladders, one axis | `test/tokens.js` [1b] parses the palette **per scope** (`:root`, `#board[data-cat="idea"]`, `#board[data-cat="unsorted"]`, `#board[data-cat="learning"]`, `#cal-view`), asserts each rung's luminance against the shared column, asserts the two spellings of the darkest stop agree (`--water-bot` / `--water-bot-a`), asserts nothing inside `#cal-view` re-scopes the ladder (issue #168), and asserts `--chrome`, the ink poles and the accents are *not* rebound. §2.3/§2.5/§2.7's tables are then run against all five ladders with one expected number each |
| §3 — band and lot geometry | `test/mobile.js` [9c]/[11b]/[11c] and `test/desktop.js` [D8] — moved with recomputing rule-y from the current formula (61px floor / 81px at three lines); `test/mobile.js` [21] and `test/desktop.js` [D21] pin the board-action row above the lot, prove its live tabs clear the touch/pointer floor (B95's re-grammar; B100's desktop retirement means the row's two visible tabs), export a PDF, and confirm the `#title-menu` handle is gone (B83); §3.4's calendar is pinned by `test/tokens.js`'s issue-#145 block (window computed at render, one mirror writer, link coercion, squeeze as render-time state) |
| §3 — `EXPORT_GEO` agreement | `test/mobile.js` [11c] pins export geometry to the rendered board — the intended tripwire |
| §4 — wrap, similarity render, centred text | `test/mobile.js` (B39 scenarios; [12c] pins B64's fold/rotate similarity — shape held, size uniform, storage untouched, round trip exact; [18b] computes the alignment, editing and at rest) and `test/desktop.js` [D13] (the silent cross-frame grab folds k) and [D17b] — the computed style, plus the centring inset parsed out of page 1's content stream (B62) |
| §5 — the recognizer, both grammars | `test/mobile.js`, `test/desktop.js` |
| §7 — menu contents and order | `test/mobile.js` [8]; the current board-action row by `test/mobile.js` [21] and `test/desktop.js` [D21] |
| §8 motion, §12 accessibility beyond floors | **nothing** |
| §13.2 — the band under the new face | measured from `hmtx` here; the live gate is `test/mobile.js`'s geometry, now running against the shipped face |
| §16 — that shipped CSS reaches an installed PWA | `test/sw-update.js` (B36) — its marker reads `--band-top: 14px` from `styles.css`, and `test/tokens.js` asserts the marker matches the shipped stylesheet |

---
