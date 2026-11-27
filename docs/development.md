# Development

[← Labels](../README.md)

Modelled in [brepjs](https://github.com/andymai/brepjs), code-first B-rep CAD in TypeScript, with OpenCascade compiled to WebAssembly as the kernel. Requires Node 24+ (`brew install node`).

```bash
make install
```

## Make targets

```bash
make            # list the targets and parts
make verify     # kernel validity + assert declared dimensions, for every body at the defaults
make labels TEXT='M3 NUTS'          # the STL pair for your own text, into out/labels/
make labels FILE=drawers.txt        # ...for a label a line
make labels TYPE=keyring TEXT=SHED  # ...for a keyring
make export     # STEP + STL of each default body into out/<part>/
make sweep      # build each label at the limits of every setting, and every character in every typeface
make media      # render media/label.png from the web generator's preview (needs Chrome)
make render     # brep CLI snapshots into out/<part>/shots (needs Puppeteer's browser)
make preview PART=label-body       # live viewer, re-evaluates on save
make web        # run the STL generator locally
make web-build  # type-check and build the STL generator into web/dist
make clean      # drop out/ and the generator's build output
```

Targets act on every body, or on one with `PART=<name>`. `verify` exits non-zero unless each body is a valid solid and matches its `expected` block, and `export` runs the same validity gate first.

There are two kinds of label, each a module of its own: the drawer label, [src/label.ts](../src/label.ts), and the keyring, [src/keyring.ts](../src/keyring.ts). [src/labels.ts](../src/labels.ts) names them, `drawer` and `keyring`, for the generator and the scripts. Each `design` returns its `bodies`: an id for the file name, a name for the download button, which filament it prints in, a function that builds it, and its declared intent.

## The drawer label

[src/label.ts](../src/label.ts) builds the label. At the top, a `defaults` block holds every dimension it's built from, and a `schema` names the ones the [STL generator](stl-generator.md) lets a user change, each with a range. Below them, `design(params)` builds the label from any set of parameters. It returns two models, `body` (the clip) and `text` (the inlay), and the declared intent of each, `expected`. See [src/params.ts](../src/params.ts).

The label builds as two bodies because it prints in two colours. The text is extruded from the font's outlines to the inlay depth, cut from the clip as a pocket, and kept as the body that fills it. They share one coordinate frame, so a slicer that loads them together puts the text exactly in its pocket.

The brep CLI builds one shape per module, so each body has an entry of its own that builds the label at its defaults and returns that body:

| Body | Entry | What it is |
| --- | --- | --- |
| Clip | [src/label-body.brep.ts](../src/label-body.brep.ts) | The U, with the text's pocket in its top face |
| Text | [src/label-text.brep.ts](../src/label-text.brep.ts) | The inlay: one solid per outline, filling the pocket flush |

The model is drawn the right way up, as fitted: the U's section in the YZ plane, extruded along X, and the text on the top face at z = 0. Both bodies are then turned over about X to lie as they print, text face down on the bed.

The section is drawn with its chamfers already cut: the edge chamfer on each outside corner, the lead-in on the inside of each leg's tip, nothing in the U's inside corners. That chamfers every edge along the label. The edges round the two end faces are then chamfered in 3D, before the text's pocket is cut, so the pocket stays sharp. Thin walls or a very short leg can't take the full edge chamfer; `design` cuts the largest that leaves every face at least 0.15 mm (or two fifths of itself, for a chamfer's own facets), and says so in its `notes`.

### Declared intent

Each body's `expected` gives its volume and bounding box, which `brep verify --check`, `make sweep` and the generator assert:

- **The clip's volume** is the U's section along the length, less the chamfers round the ends, less the pocket. The section is the top and two legs, its outside corners and the legs' inner tips chamfered in the profile itself, so its area is a polygon's. The ends are chamfered in 3D, and cutting a face's outline back by c at 45° takes P·c²/2 − K·c³/3, P the outline's perimeter and K the sum of cot(α/2) over its corners' inside angles: √2 − 1 for each 135° corner a chamfer leaves, −1 for the U's inside corners.
- **The text's volume** is the area its outlines enclose, times the inlay depth. The area is measured from the font's own glyph outlines by the shoelace formula ([src/typeset.ts](../src/typeset.ts)), apart from the kernel. So a glyph the kernel drops, or a hole it fills in, shows as a volume mismatch.
- **The bounds** come from the same layout: the clip's from its dimensions, the text's from the extent of its ink.

### Text

[src/fonts.ts](../src/fonts.ts) is the catalogue of typefaces: plain data, so the web page can draw its choices without loading the geometry code. [src/typeset.ts](../src/typeset.ts) loads a font's bytes into brepjs (which parses them with opentype.js) and measures a line of text in it: the font size for a given cap height, the ink's extent, the enclosed area, and the stem width of a capital I, for the thin-stroke warning.

Nothing in `src/` but [src/fonts-node.ts](../src/fonts-node.ts) reads a file. The CLI entries and the scripts load the fonts from [fonts/](../fonts) through it; the generator fetches them instead.

Some of D-DIN's composite glyphs carry zero-length pieces in their outlines: Å's ring has a line from a point to itself, and a contour that is nothing but one point. brepjs can't trace those into a blueprint, so `registerFont` wraps the font's `getPath` to drop them. They enclose nothing, so the outlines are unchanged. `make sweep` builds every character in every typeface to keep it that way.

## The keyring

[src/keyring.ts](../src/keyring.ts) builds the keyring: the OpenSCAD keyring label (`keyring_label.scad`) rebuilt in brepjs, with the same outline, bevel, hole and text placement, and its parameters in the same `defaults`, `schema` and `design` form as the drawer label. The fields follow the OpenSCAD label's interactive renderer: front text and size, back text and size, then the width, fitted to the text or fixed.

It builds as up to three bodies: the tag, its front text, and its back text when the back has some. Unlike the drawer label they are built as they print, flat, front up, so nothing is turned over: the back face is on the bed at z = 0 and the front at z = thickness.

| Body | Entry | What it is |
| --- | --- | --- |
| Tag | [src/keyring-body.brep.ts](../src/keyring-body.brep.ts) | The outline, double-bevelled, with the ring hole and the text's pockets |
| Front text | [src/keyring-text.brep.ts](../src/keyring-text.brep.ts) | The front's inlay |
| Back text | [src/keyring-back.brep.ts](../src/keyring-back.brep.ts) | The back's inlay, built with the back's text turned on |

The outline is a pentagon, the rectangle and its triangular point, with every corner rounded to one radius. That is the pentagon taken in by the radius, the polygon of the corners' centres, grown back out by it, as OpenSCAD's `offset(r) offset(-r)` makes it. Taken in by d it is the same with the radius less d, so the double bevel is a ruled loft through three of them: taken in by the bevel at the bottom face, full size at mid-thickness, and taken in again at the top. Its arcs loft to cones and its sides to flat faces. The text is cut as pockets, 0.4 mm into each face; the OpenSCAD text sat in the faces too, but overlapping the tag rather than cut from it.

Each side's text body is built afresh, apart from the shape its pocket was cut with. A boolean shares its tool's faces with the result, so meshing the tag for its STL would otherwise mesh the text's faces too, and the text's measured bounds would then be the mesh's.

### Declared intent

- **The tag's volume.** Grown from a convex polygon by ρ, the outline's area is the polygon's area, plus its perimeter times ρ, plus πρ². The bevel takes ρ linearly from the corner radius r at mid-thickness to r less the bevel b at each face, so the tag is its thickness times the mean of that area: the polygon's area, plus its perimeter times r − b/2, plus π(r² − rb + b²/3). Less the ring hole and the pockets.
- **The text's volume** is its enclosed area times the inlay depth, as on the drawer label.
- **The bounds** come from the same outline and layout. The tag's length is the corners' centres' extent plus a radius at each end: the rounded point stops short of the triangle's tip.

### What it checks

Every text is measured by its ink box, and each of the box's corners must be 0.5 mm inside the flat of its face, where the bevel starts, and the box 1 mm clear of the ring hole. The wall round the hole must be 1.5 mm on the faces, and 0.6 mm must be left between the pockets. The distances are measured to the polygon of the corners' centres, less the radius: exact for a convex outline grown from it.

## Checks

- **`make verify`** checks every body at the defaults with the brep CLI.
- **`make sweep`** ([scripts/sweep-params.mjs](../scripts/sweep-params.mjs)) checks every setting the generator offers, for each kind of label. `node scripts/sweep-params.mjs keyring` sweeps one.
  - It builds the label with each dimension at its minimum and at its maximum, everything else at its defaults, under every combination of the choices: each typeface, fitted and fixed length, a keyring's back on and off and both ways of turning it. It builds the text's samples (accents, tails, punctuation, a long line) under each combination too.
  - It checks every body as `make verify` does, with brepjs-cad's own `evaluateExpected`: valid solids, the label's own body in one piece, volumes and bounds as declared.
  - A limit the default text can't be built at, such as a 15 mm fixed length or a 1 mm width, is built again with `sweepFallback`, the least text there is: one capital I, 3 mm high. Text is the user's to fit, and the page says why it doesn't. Any other refusal (a `DesignError`) fails the sweep: the range is too wide.
  - Then it builds each of the 197 characters the fonts cover, alone, in each typeface, and checks each is a valid solid of the area its outline encloses.
  - It runs in one process on one kernel: 176 drawer labels in about a minute and a half, 656 keyrings in about five minutes (four typefaces, fitted and fixed, the back off and turned both ways), and 788 characters.

## Pictures

`make media` ([scripts/render-preview.mjs](../scripts/render-preview.mjs)) renders the README's picture: it serves the generator, opens it in headless Chrome, waits for the label to build, and screenshots the preview, then trims it with ImageMagick. So the picture is the generator's own two-colour preview. It uses Puppeteer's browser if it's installed, and Google Chrome otherwise.

`make render` takes the brep CLI's own snapshots of each body. It needs the browser version Puppeteer expects: `npx puppeteer browsers install chrome`.

## STL generator

[web/](../web) is the STL generator, published at <https://macropin.github.io/labels/>. It builds either kind of label in the browser from the same modules. [STL generator](stl-generator.md) describes what it lets you change, how it works, and publishing.
