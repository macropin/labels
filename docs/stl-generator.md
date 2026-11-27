# STL generator

[← Development](development.md)

The [STL generator](https://macropin.github.io/labels/) is a static site, in [web/](../web). You pick a drawer label or a keyring, type its text, change its dimensions, preview it in 3D and download the label and its text as STL files, or all of them in one STEP. It builds the label in your browser from the same [src/label.ts](../src/label.ts) or [src/keyring.ts](../src/keyring.ts), on the same kernel, as `make verify`. There's no server, and nothing is uploaded.

```bash
make web        # http://localhost:5173/labels/, rebuilding on save
make web-build  # type-check, then build web/dist as GitHub Pages serves it
make sweep      # build each label at the limits of everything the generator lets you change
```

## What you can change

The defaults are the labels as printed from this repo.

### Drawer label

| Section | Setting | Range | Default |
| --- | --- | --- | --- |
| Text | Text | One line, up to 40 characters of Western European text | M4 SCREWS |
| | Typeface | D-DIN Bold, D-DIN, Condensed Bold, Condensed | D-DIN Bold |
| | Text height, of the capitals | 3–16 mm | 10 mm |
| | Inlay depth | 0.2–1.4 mm | 0.6 mm |
| Length | Length | Fit the text, or fixed | Fit the text |
| | Label length (fixed only) | 15–250 mm | 60 mm |
| | End margin | 1–20 mm | 4 mm |
| Clip | Width, inside between the legs | 1–40 mm | 16.2 mm |
| | Front leg, below the top | 0–30 mm (0 leaves it off) | 2 mm |
| | Back leg, below the top | 0–40 mm (0 leaves it off) | 8 mm |
| | Thickness, of the top and legs | 1.2–4 mm | 2 mm |
| | Edge chamfer, on every outside edge | 0–0.6 mm (0 leaves the edges sharp) | 0.4 mm |

- **Fitted length** is the text's width plus the end margin at each end. The text is measured by its ink, not its letter spacing, so it sits centred.
- **Fixed length** keeps the label that long. Text longer than fits between the margins is set smaller, down to 3 mm, and the page says what height it used. Shorter text is centred.
- **Capitals are centred across the top face**, whatever the wording, so a set of labels shares a baseline. Tails (g, j, p, q, y) hang below it, and accents rise above.
- **The edge chamfer** breaks every outside edge: along the label and round both ends. The U's inside corners stay sharp, so the label seats on a square-edged board, and so do the pocket's edges, so the text fills it flush. On thin walls or a very short leg there isn't room for the full chamfer: it's cut as large as fits, leaving every face at least 0.15 mm, and the page says what it used.
- **Colours** in the preview bar are only for the preview and the STEP file: an STL has none. The page remembers them in this browser.

The label refuses to build, and the page says why, when:

- the text has a character the typeface doesn't cover, such as an emoji;
- its top or bottom would come within 1 mm of the face's long edges: lower the text height, or widen the label;
- a fixed length would need the text under 3 mm high;
- the end margins take up the whole fixed length;
- less than 0.6 mm of the top would be left under the inlay.

It builds but warns when the strokes are under 0.45 mm wide, which a 0.4 mm nozzle may drop, or when the built bodies don't match their declared volume or size.

### Keyring

The fields follow the OpenSCAD keyring label's own prompts: the front text and its size, the back text and its size, then the width, fitted to the text with some padding or fixed.

| Section | Setting | Range | Default |
| --- | --- | --- | --- |
| Front | Front text | One line, up to 40 characters of Western European text | FRONT |
| | Typeface, on both sides | D-DIN Bold, D-DIN, Condensed Bold, Condensed | Condensed Bold |
| | Text height, of the capitals | 3–16 mm | 10 mm |
| | Inlay depth, on each side | 0.2–0.6 mm | 0.4 mm |
| Back | Text on the back | On or off | Off |
| | Back text (on only) | One line, up to 40 characters | BACK |
| | Text height (on only) | 3–16 mm | 10 mm |
| | Turned over (on only) | Over its long edge, or end over end | Over its long edge |
| Width | Width | Fit the text, or fixed | Fit the text |
| | Rectangle width (fixed only), not counting the point | 10–150 mm | 40 mm |
| | Padding, at each end of the text | 1–10 mm | 2 mm |
| Shape | Height, of the rectangle | 14–40 mm | 20 mm |
| | Point, past the rectangle | 8–40 mm | 12 mm |
| | Ring hole, its diameter | 2–6 mm | 4 mm |
| | Corner radius, every outside corner | 1.5–6 mm | 3 mm |
| | Thickness | 1.5–4 mm | 2 mm |
| | Bevel, in from mid-thickness to each face | 0–1 mm (0 leaves the edge square) | 0.5 mm |

- **Fitted width** is the wider side's text plus the padding at each end: the rectangle alone, the point added to it. It is never shorter than its corners need.
- **Fixed width** keeps the rectangle that long. Text longer than fits between the paddings is set smaller, down to 3 mm, each side on its own, and the page says what height it used.
- **The back text** sits in the face on the bed, mirrored so it reads once the tag is turned over. Over its long edge, the hole stays on the left and the back text starts by it, as the front does; end over end, the hole goes to the right and the back text ends by it.
- **The bevel** is the OpenSCAD label's double bevel: the outline at full size at mid-thickness, taken in by the bevel at each face, with no upright wall between. The text stays on the flat of each face.

The keyring refuses to build, and the page says why, when:

- either side's text has a character the typeface doesn't cover, or the back is on with no text;
- either side's text would come within 0.5 mm of the edge of its face, where the bevel starts, or within 1 mm of the ring hole;
- the wall round the ring hole would be under 1.5 mm, on the faces;
- a fixed width would need the text under 3 mm high, or the padding takes up the whole rectangle;
- less than 0.6 mm would be left under the front's inlay, or between the two inlays;
- the corners are too round for the rectangle or the point, or no rounder than the bevel.

It warns as the drawer label does: strokes under 0.45 mm, or bodies that don't match their declared volume or size.

## How it works

### Parameters

Each kind of label, [src/label.ts](../src/label.ts) and [src/keyring.ts](../src/keyring.ts), exports the same things ([src/params.ts](../src/params.ts)):

- `defaults`: every dimension the label is built from.
- `schema`: the settings a user may change.
- `sweepFallback`: the least text there is, for `make sweep` to build a limit the default text doesn't fit.
- `design(params)`: the label built from any set of parameters, returning its `bodies`, each with a function that builds it and its declared intent, `expected`, and any `notes` for the page.

[src/labels.ts](../src/labels.ts) names them, `drawer` and `keyring`, for the worker and the scripts.

Every parameter but the text is a number, so a set of them goes in a URL as it is. A schema entry is one of four kinds:

| Kind | Values | Drawn as |
| --- | --- | --- |
| Dimension | A `min`, `max` and `step`, in mm | A slider and a number box |
| Toggle | 1 for on, 0 for off | A switch |
| Choice | Numbered options, such as the typeface: 0 for D-DIN Bold | A row of buttons |
| Text | A string, up to `maxLength` | A text box, in the chosen typeface |

An entry's `group` puts it in a section of the form. A `when` makes it apply only while another parameter has certain values: the label length only while it's fixed. The form then shows it only in that case, and the build and the link leave it out otherwise.

`design` throws a `DesignError` for a combination it won't build (see `atLeast`), and the page shows that message in place of the label.

### In the browser

- **[web/src/worker.ts](../web/src/worker.ts)** builds the label, in a Web Worker so the page stays responsive.
  - As soon as it starts, it sends every kind's defaults and schema to the page, so the form draws straight away, and brepjs only ever loads in the worker.
  - It then downloads OpenCascade (`occt-wasm`, 21 MB, 6.9 MB gzipped), reporting progress, and keeps it in the browser's Cache Storage for later visits. It fetches the four fonts (50 kB each) alongside.
  - For each build, it checks every body's volume and bounds against `expected`, as `brep verify` does, and warns if they don't match. It returns each as binary STL, and all of them as one STEP on request, from the same build, each body named and coloured.
- **[web/src/main.ts](../web/src/main.ts)** runs the page: the kind picker, the form, downloads and URL.
  - The kinds are listed in [web/src/kinds.ts](../web/src/kinds.ts), with their titles and printing hints. Each keeps its own changes, so switching back and forth loses nothing.
  - Edits settle for 250 ms before a build. Only one build runs at a time, and only the newest waits behind it.
  - The URL holds the changed values, such as `#text=M3+NUTS&textHeight=8` for a drawer label, as its links always were, and `#keyring?text=SHED&back=1` for a keyring, so a link brings back the same label.
  - There's a download button per body. File names come from the kind and the text: `drawer-label-m3-nuts-label.stl` and `drawer-label-m3-nuts-text.stl`; `keyring-shed-body.stl`, `keyring-shed-text.stl` and `keyring-shed-text-back.stl`.
  - The typeface choices and the text boxes show in their own faces, from the same font files.
- **[web/src/viewer.ts](../web/src/viewer.ts)** draws the STL files with three.js, each in its filament's colour, so the preview is exactly the files you download. The files lie as they print. A drawer label prints text face down, so the preview turns it the right way up, as it sits on a drawer; a keyring prints front up, as it is shown, its back text underneath. It renders on demand, not in a loop.

The kernel needs WebAssembly SIMD, tail calls and exceptions. Where it can't start, the page says so and points to building from source.

## Layout

```
web/
  index.html
  vite.config.ts        base path, kernel size for download progress
  tsconfig.json
  src/main.ts           the page: kind picker, form, build queue, downloads, URL
  src/kinds.ts          the kinds of label: titles, file names, printing hints
  src/worker.ts         the kernel and fonts, builds, checks, STL and STEP export
  src/viewer.ts         three.js preview, in two colours
  src/fonts.ts          where the built site serves each font
  src/protocol.ts       messages between the page and the worker
  src/style.css
src/params.ts           parameter kinds, `applies`, `DesignError`
src/fonts.ts            the typefaces
src/typeset.ts          loading fonts, measuring text
src/label.ts            the drawer label
src/keyring.ts          the keyring
src/labels.ts           both, by name
scripts/sweep-params.mjs
.github/workflows/pages.yml
```

## Libraries and tools

| What | Version | Used for |
| --- | --- | --- |
| [brepjs](https://github.com/andymai/brepjs) | 20.13.2 | Modelling, text outlines, `exportSTL`, `exportAssemblySTEP`, measuring. Pinned to the version brepjs-cad 0.178 uses, so the site and the CLI build the same label |
| [occt-wasm](https://github.com/andymai/occt-wasm) | 5.11.0 | The OpenCascade kernel. LGPL-2.1: served unmodified and credited on the page |
| [D-DIN](https://fontlibrary.org/en/font/d-din) | 1.0 | The typefaces. SIL OFL 1.1: served unmodified and credited on the page |
| [three.js](https://threejs.org) | 0.187.0 | The preview: `STLLoader`, `OrbitControls`, `EdgesGeometry` |
| [Vite](https://vite.dev) | 8.3.6 | Dev server, and the production build with the worker, kernel and fonts as assets |
| TypeScript | 6.0.3 | Type-checking the site in `make web-build` |
| GitHub Actions | | `checkout@v7`, `setup-node@v7` (Node 24), `configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5` |

The page itself uses no UI framework or CSS library: plain TypeScript and CSS, with light and dark themes.

## Publishing

[.github/workflows/pages.yml](../.github/workflows/pages.yml) runs `make verify`, `make sweep` and `make web-build` on every push to `main`, then deploys `web/dist` to GitHub Pages. It needs setting up once, in the repository's Settings → Pages → Build and deployment: set Source to **GitHub Actions**.

The site is built for `/labels/`. The workflow passes the path Pages reports in `BASE_PATH`, so a custom domain or a fork under another name works too.

## Known issues

- **First load.** If Pages serves `occt-wasm.wasm` uncompressed, a first visit downloads 21 MB instead of 6.9 MB. Later visits load it from Cache Storage.
- **One line of text.** A label takes a single line a side. Two lines, or a symbol beside the text, would need laying out in `design`.
- **Not byte for byte.** An STL from the generator isn't byte-identical to one from `make export`: the CLI writes ASCII STL and the site writes binary. The solids are the same.
