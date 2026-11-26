# STL generator

[← Development](development.md)

The [STL generator](https://macropin.github.io/drawerlabels/) is a static site, in [web/](../web). You type the label's text, change its dimensions, preview it in 3D and download the label and its text as two STL files, or both in one STEP. It builds the label in your browser from the same [src/label.ts](../src/label.ts), on the same kernel, as `make verify`. There's no server, and nothing is uploaded.

```bash
make web        # http://localhost:5173/drawerlabels/, rebuilding on save
make web-build  # type-check, then build web/dist as GitHub Pages serves it
make sweep      # build the label at the limits of everything the generator lets you change
```

## What you can change

The defaults are the label as printed from this repo.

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

## How it works

### Parameters

[src/label.ts](../src/label.ts) exports three things ([src/params.ts](../src/params.ts)):

- `defaults`: every dimension the label is built from.
- `schema`: the settings a user may change.
- `design(params)`: the label built from any set of parameters, returning its two models, `body` and `text`, their declared intent, `expected`, and any `notes` for the page.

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
  - As soon as it starts, it sends the defaults and schema to the page, so the form draws straight away, and brepjs only ever loads in the worker.
  - It then downloads OpenCascade (`occt-wasm`, 21 MB, 6.9 MB gzipped), reporting progress, and keeps it in the browser's Cache Storage for later visits. It fetches the four fonts (50 kB each) alongside.
  - For each build, it checks both bodies' volume and bounds against `expected`, as `brep verify` does, and warns if they don't match. It returns both as binary STL, and as one STEP on request, from the same build, the two bodies named and coloured.
- **[web/src/main.ts](../web/src/main.ts)** runs the page: the form, downloads and URL.
  - Edits settle for 250 ms before a build. Only one build runs at a time, and only the newest waits behind it.
  - The URL holds the changed values, such as `#text=M3+NUTS&textHeight=8`, so a link brings back the same label.
  - File names come from the text: `drawer-label-m3-nuts-label.stl` and `drawer-label-m3-nuts-text.stl`.
  - The typeface choices and the text box show in their own faces, from the same font files.
- **[web/src/viewer.ts](../web/src/viewer.ts)** draws the two STL files with three.js, each in its colour, so the preview is exactly the files you download. The files lie text face down, as they print; the preview turns them the right way up, as the label sits on a drawer. It renders on demand, not in a loop.

The kernel needs WebAssembly SIMD, tail calls and exceptions. Where it can't start, the page says so and points to building from source.

## Layout

```
web/
  index.html
  vite.config.ts        base path, kernel size for download progress
  tsconfig.json
  src/main.ts           the page: form, build queue, downloads, URL
  src/worker.ts         the kernel and fonts, builds, checks, STL and STEP export
  src/viewer.ts         three.js preview, in two colours
  src/fonts.ts          where the built site serves each font
  src/protocol.ts       messages between the page and the worker
  src/style.css
src/params.ts           parameter kinds, `applies`, `DesignError`
src/fonts.ts            the typefaces
src/typeset.ts          loading fonts, measuring text
src/label.ts            the label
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

The site is built for `/drawerlabels/`. The workflow passes the path Pages reports in `BASE_PATH`, so a custom domain or a fork under another name works too.

## Known issues

- **First load.** If Pages serves `occt-wasm.wasm` uncompressed, a first visit downloads 21 MB instead of 6.9 MB. Later visits load it from Cache Storage.
- **One line of text.** A label takes a single line. Two lines, or a symbol beside the text, would need laying out in `design`.
- **Not byte for byte.** An STL from the generator isn't byte-identical to one from `make export`: the CLI writes ASCII STL and the site writes binary. The solids are the same.
