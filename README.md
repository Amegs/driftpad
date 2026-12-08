# Driftpad

Handwritten notes for iPad: infinite canvases, notebooks, and PDF annotation. Works offline once installed.
Everything is stored on the device (IndexedDB). Nothing is sent anywhere.

**Want it as a real app instead?** See [SIDELOADING.md](SIDELOADING.md): a cloud Mac builds `Driftpad.ipa`
and Sideloadly installs it from your Windows PC.

## What's inside
- Library with folders, filters (canvases / notebooks / PDFs), search, recents, share and import
- Infinite canvas (zoom about a billion times either way, two-finger rotation) and page-based notebooks
- PDF import as an annotatable document or onto the canvas; slides stay sharp at any zoom
- Pens: fountain, ballpoint, brush, pencil (grain), marker; highlighter; precise/whole/highlighter eraser
- Shapes (10 kinds, hold-to-snap from handwriting), lasso with move/resize/rotate, text, pictures, laser pointer
- Ruler and protractor that you move and twist with your fingers; the Pencil draws along the ruler and at exact angles from the protractor
- Pen presets (tap + to save the current pen), icon pen picker, study tape (tap to reveal), sticky notes, eyedropper
- Backgrounds: dots, grid, lines, graph, isometric, music or blank in nine colours (incl. blueprint and chalkboard); notebook pages in ruled, narrow, grid, graph, dots, isometric, Cornell, music or blank
- Layers: add, rename, reorder, hide, lock, opacity, move selected items between layers
- Export: what's on screen, the whole drawing, one page or all pages · PNG, JPG or PDF · three quality levels
- Share through the iPad share sheet, or as a `.driftpad` file another Driftpad user can open and edit

## Math (like Desmos, with Symbolab style steps)
- **Math panel** (√x tool, or press M): a Desmos style list on the left, one line per row. Typed math works like Desmos
  (`/` makes a fraction, `^` a power, `sqrt`, `int`, `lim`, `pi` turn into symbols). Enter adds a line, ↑/↓ move between lines.
  ••• → Use plain text input if you prefer typing (or Scribble with the Pencil) in plain text.
- **Live graph:** lines you can graph get a coloured dot and show up in the graph at the bottom of the panel (drag, pinch, zoom).
  Unknown letters offer **add slider** buttons, and a line like `a = 2` gets a slider. Put on canvas places it as a graph.
- **Steps:** integrals, derivatives, limits, equations, systems, factor/expand show a **Steps** button: every step with the rule
  it uses (power rule, chain rule, u-substitution, integration by parts, partial fractions, L'Hôpital, quadratic formula …).
- **Integrals:** `∫ x² sin(x) dx` → F(x) + C, `∫ from 0 to π` → exact answers like π/4 or e − 1. Antiderivatives are
  checked by differentiating them back. **Use** puts the result on a new line as `F(x) = …`, so `F(3) − F(1)` just works.
  `F(x) = ∫ 2x dx` defines F straight away.
- **Equation from a photo:** camera button in the math panel (or Insert → Equation from a photo) → take a photo or pick one
  from Photos, drag a box around the equation, and it's typed into the panel with the steps already open. Several problems
  in one photo each get their own line. Reading the photo uses the optional AI key (same free key as the tutor); without a
  key the photo stays at the top of the panel so you can type it in.
- **Steps on the canvas:** tap **On canvas** next to an answer (or ••• → Show all steps on the canvas) and the worked steps
  are written under the block on the page, so they end up in your notes and exports. Tap again to hide them.
- **Answer formats:** tap any answer (or Answer: … at the top for the whole block) → Auto, Exact (fractions, √, π, ln),
  Decimal, Rounded to n places, Significant figures, Scientific, Engineering (powers of 10³), Fraction, Mixed number.
- **Results** beside each line: arithmetic, variables (`a = 5`), functions (`f(x) = x² − 4`, then `f(5)`),
  units (`60 mi/h to m/s`), matrices (`det([1,2;3,4])`), complex numbers.
- **Solving:** `2x + 3 = 11` → x = 4; `x² + x − 1 = 0` → x = (−1 ± √5)/2; two equations in x and y → the system's solution; `solve …`.
- **Calculus:** `d/dx x³ sin x`, `lim x→0 sin(x)/x`, `series(1/2^n, n, 0, 30)`, `factor x² − 5x + 6`, `expand (x + 1)³`.
- **Step checking:** each line is checked against the one above (✓ or ✗ "doesn't follow"). A blank line starts a new problem.
- **Graphs:** select a block → Graph, or New graph. y = f(x), x = f(y), any equation in x and y, inequalities (shaded),
  r = f(θ), parametric (x(t), y(t)), points with curve fits (linear, quadratic, exponential, power, log) and vectors <3,4>.
  Extra letters become sliders. Drag the graph to pan, scroll or use the buttons to zoom.
- **3D graphs:** `z = f(x, y)` surfaces and `(x(t), y(t), z(t))` space curves; drag to turn, zoom with the buttons.
- **Why ✗?** Wrong steps get an offline explanation: sign slips, terms moved across the = without flipping, factors, lost or extra solutions.
- **AI tutor (optional):** Ask tutor in a math block sends that block to an AI service using your own key (a free Google AI Studio key, or any OpenAI-style service). Set it up under ••• → AI tutor. The key stays on the device.

## Computer engineering tools
- **Matrices:** `rref([1,2,3;4,5,6])`, `det(A)`, `inv(A)`, `eig(A)` with every row operation shown as a step (eigenvectors too).
- **Number bases:** `45 to bin`, `0xFF to dec`, `hex(255)`, `twos(-5, 8)` (two's complement both ways), `AND/OR/XOR/NAND/NOR/XNOR(a, b)`,
  `NOT(a, bits)`, `shl/shr(a, n)`, with division tables and bit-by-bit columns. Any whole-number answer can also be shown as Binary, Hex or Octal.
- **Logic:** `truth A'B + AB` or `kmap m(0,1,2,5,6,7)` → truth table, Karnaugh map, and the simplified expression (Y = …).
  The circuit tool has AND, OR, NOT, NAND, NOR, XOR, XNOR gates plus logic inputs (A, B…) and outputs (Y). Lasso a gate drawing → **Truth table**.
- **Circuit solver:** draw resistors, sources, wires and a ground, lasso them → **Solve**. Enter values once (4.7k, 9, 2m…), and it
  finds the nodes, writes KCL and solves for every voltage, current and power, with steps. **Show on drawing** writes the results next to each part.
  Parts snap to each other's connection points, so circuits join up.
- **Handwritten math:** write an equation with the Pencil, lasso it → **To math**. It turns into a math block with the steps open.
  Free reading (Google's recognizer plus Driftpad working out powers and fractions from where you wrote them), or your AI key for harder ones.

## Lectures
- **Record audio:** the microphone button next to the title records the lecture. Everything you write while recording is linked to that moment.
  ▶ lists the recordings: playback fades in your ink as it was written, and tapping a stroke with your finger jumps the audio there.
  Recordings are saved with the notebook (and in backups / sync); they can be renamed, saved as an audio file or deleted.

## Look
- ••• → Look (or Library → sort button → Appearance): Light, Dark or match the iPad, seven accent colours, and a high contrast mode.
  More paper colours under ••• → Colour (Sand, Sky, Blush added).

## Study & organisation
- **Flashcards:** lasso a question → Flashcard → lasso the answer → Use as answer. Study from the library (cards button, shows how many are due) or ••• → Study flashcards. Spaced repetition (Again / Hard / Good / Easy).
- **Practice mode:** in a math block, Practice makes a new version of the first line with different numbers; the answer stays hidden until Show answer, and every step you write is checked.
- **Focus timer:** ••• → Focus timer (25/50 focus, 5/15 break), chime at the end, keeps running across notebooks.
- **Bookmarks & going back:** the bookmark button saves the current view (position + zoom). A **Back** button appears bottom right after big jumps or zooms, so you can always return to where you were.
- **Undo history:** ••• → Undo history lists every change; tap one to jump back or forward to it.
- **Search:** the magnifier searches typed text, sticky notes, math, circuit labels and PDF text. Turn on **Handwriting → Free** in the search panel and your pen writing gets read automatically a few seconds after you stop writing (Google's free handwriting recognition: only the strokes are sent, needs internet). Pick the language there too. **AI key** reads it with your tutor key instead.
- **Tags & favourites:** long-press a file → Tags… or Add to favourites; filter with the chips at the top of the library.

## Engineering
- **Units in math:** `V = 9 V`, `R = 4.7 kΩ`, `I = V/R` → 1.9149 mA; `R1 ∥ R2` or `par(…)`; `colorcode("yellow violet orange")` → 47 kΩ; constants `eps0`, `mu0`, `qe`, `kB`, `c0`, `hP`, `NA`.
- **Circuit tool** (More tools → Circuit): wires (auto right-angle), resistor, capacitor, inductor, DC/AC/current sources, battery, diode, LED, switch, ground, auto-numbered R1, C1…
- **Sketch cleanup:** draw a zigzag with the pen and hold still → clean resistor; draw loops → inductor.

## Backup & sync
- **Backup file:** library → cloud button → Back up library to a file (save it to Files or iCloud Drive). Restore from the same menu. The footer reminds you when it's been a week.
- **Dropbox sync:** cloud button → Sync with Dropbox… (one-time setup with your own free Dropbox app key, steps shown in the app). Syncs notebooks, PDFs and flashcards between devices.

## Palm rejection
- Two/three-finger tap undo/redo is **off by default once Apple Pencil is used** (••• → Two-finger tap to undo to change). Big palm-sized touches and touches while the Pencil hovers or was just used are ignored.

## Put it on your iPad as a web app (no Mac needed)

The app has to be served from a web address once so Safari can install it. After that it runs offline.

**Option A: Netlify Drop (easiest, about 2 minutes)**
1. On this PC, go to https://app.netlify.com/drop and sign up for a free account (needed so the site doesn't expire).
2. Drag the whole `driftpad` folder onto the page (move the `node_modules` folder out of it first; it is only for the native build and is large). Netlify gives you an address like `https://something.netlify.app`.
3. On the iPad, open that address in **Safari**, tap the **Share** button, then **Add to Home Screen**.
4. Open Driftpad from its new icon. It runs full screen and works without internet from then on.

**Option B: GitHub Pages**
1. Create a free GitHub account and a new public repository (for example `driftpad`).
2. Click "uploading an existing file" and drag in everything *inside* the `driftpad` folder.
3. In the repository: Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
4. After a minute your app is at `https://<your-username>.github.io/driftpad/`. Install it from Safari as in step 3 above.

**Updating later:** upload the changed files the same way, and change `VERSION` in `sw.js` (e.g. `driftpad-v2`).
The app tells you when an update is ready; close and reopen it to switch.

**Important:** notes live inside the installed app on that iPad. Deleting the home-screen app deletes its notes.
Back up anything precious with the Share button (PDF, image or .driftpad file).

## Gestures
- Apple Pencil writes; one finger scrolls (once a Pencil has been used; change in ••• → One finger)
- Pinch to zoom (no limit in practice on canvases); twist with two fingers to rotate the canvas
- Two-finger tap: undo. Three-finger tap: redo
- Hold the Pencil still at the end of a stroke to snap it into a clean line, circle, rectangle or triangle

## Keyboard (Magic Keyboard)
P pen · H highlighter · E eraser · R shapes · S select · T text · L laser · ⌘Z / ⇧⌘Z undo/redo ·
⌘C ⌘V ⌘D copy/paste/duplicate · +/− zoom · 0 = 100% · 1 = fit · [ ] rotate · Space-drag to pan

## Files
- `index.html`, `css/app.css` – layout and styling
- `js/home.js` – library: folders, search, import
- `js/editor.js` – canvas/document engine, tools, gestures, export
- `js/geom.js` – stroke outlines, shapes, shape recognition
- `js/pdfm.js` – PDF rendering (pdf.js) with sharp zoomed-in detail
- `js/db.js` – on-device storage
- `sw.js`, `manifest.webmanifest`, `icons/` – install and offline support
- `js/share.js` – .driftpad files (export/import)
- `js/eng.js` – matrices, bases, logic/K-maps, circuit solving; `js/theme.js` – appearance
- `js/cas.js` – step by step algebra and calculus (derivatives, integrals, limits, equations) + answer formats
- `js/mathx.js` – math blocks, graphs; `js/mqtex.js` – typed math (MathQuill LaTeX) to plain text and back
- `vendor/` – pdf.js 3.11.174 and pdf-lib 1.17.1 (Apache-2.0 / MIT), math.js 15.2.0 (Apache-2.0), MathQuill 0.10.1 (MPL-2.0, with the Symbola font) and jQuery 3.7.1 (MIT)
- `package.json`, `capacitor.config.json`, `scripts/`, `resources/`, `.github/workflows/ios.yml` – native iPad app build (Capacitor 8)
