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

## Math (inspired by Derive)
- **Math blocks** (√x tool, or press M): write with Apple Pencil (iPad turns it into text) or use the math keyboard.
  Results appear beside each line: arithmetic, fractions, variables (`a = 5`), functions (`f(x) = x² − 4`, then `f(5)`),
  units (`60 mi/h to m/s`), matrices (`det([1,2;3,4])`), complex numbers.
- **Solving:** `2x + 3 = 11` → x = 4; `x² − 4 = 0` → x = −2, 2; two equations in x and y → the system's solution; `solve …`.
- **Calculus:** `d/dx x³ sin x`, `integral(x², x, 0, 3)`, `limit(sin(x)/x, x, 0)`, `series(1/2^n, n, 0, 30)`.
- **Step checking:** each line is checked against the one above (✓ or ✗ "doesn't follow"). A blank line starts a new problem.
- **Graphs:** select a block → Graph, or New graph. y = f(x), x = f(y), any equation in x and y, inequalities (shaded),
  r = f(θ), parametric (x(t), y(t)), points with curve fits (linear, quadratic, exponential, power, log) and vectors <3,4>.
  Extra letters become sliders. Drag the graph to pan, scroll or use the buttons to zoom.
- **3D graphs:** `z = f(x, y)` surfaces and `(x(t), y(t), z(t))` space curves; drag to turn, zoom with the buttons.
- **Why ✗?** Wrong steps get an offline explanation: sign slips, terms moved across the = without flipping, factors, lost or extra solutions.
- **AI tutor (optional):** Ask tutor in a math block sends that block to an AI service using your own key (a free Google AI Studio key, or any OpenAI-style service). Set it up under ••• → AI tutor. The key stays on the device.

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
- `vendor/` – pdf.js 3.11.174 and pdf-lib 1.17.1 (Apache-2.0 / MIT)
- `package.json`, `capacitor.config.json`, `scripts/`, `resources/`, `.github/workflows/ios.yml` – native iPad app build (Capacitor 8)
