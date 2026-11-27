# Labels

3D-printable labels with the wording inlaid flush in a second colour:

- [**Drawer labels**](#drawer-labels) clip over the top edge of a drawer front. Nothing is glued or screwed on: the label hangs on the board and lifts off again.
- [**Keyrings**](#keyrings) are flat tags for a set of keys, with wording on the front and, if you like, the back.

**[Open the STL generator](https://macropin.github.io/labels/)** to pick one, type your text, size it, preview it in 3D and download the label and its text as STL files, all in your browser.

## Drawer labels

![A drawer label reading M4 SCREWS: black text inlaid in a pale grey U-shaped clip](media/label.png)

### The label

Seen end on, the label is an upside-down U. Its top sits on the edge of the drawer front, a short leg runs down the outside, and a longer one down the inside. The wording is on the top face, reading from in front of the drawer as you look down at it.

| | As printed | Change it in the generator |
| --- | --- | --- |
| Width | 16.2 mm inside, between the legs | 1–40 mm |
| Front leg | 2 mm below the top, down the outside of the drawer front | 0–30 mm |
| Back leg | 8 mm below the top, down the inside | 0–40 mm |
| Thickness | 2 mm, the top and both legs | 1.2–4 mm |
| Text | D-DIN Bold, 10 mm capitals, centred | Any line of Western European text, four typefaces, 3–16 mm |
| Inlay | Text sunk 0.6 mm into the top face, filled flush by the text body | 0.2–1.4 mm |
| Edges | A 0.4 mm chamfer on every outside edge | 0–0.6 mm |
| Length | The text plus 4 mm at each end: 80.9 mm for "M4 SCREWS" | Fixed 15–250 mm, for a matching set |

The outside of the top face is the width plus both walls: 20.2 mm as printed. Each leg has a 0.5 mm chamfer on the inside of its tip, to guide it onto the board. The small edge chamfer breaks every other outside edge, round the ends too, and on the face that prints against the bed it takes up any elephant's foot. The U's two inside corners stay sharp, so the label seats on a square-edged board, and so do the edges of the text's pocket, so the text fills it flush.

A fixed length makes a set of labels the same size whatever they say. Text too long for it is set smaller to fit, and the generator says by how much. Capitals are centred across the face whatever the wording, so a set shares a baseline: lower-case tails hang below it.

[STL generator](docs/stl-generator.md) lists every setting and what the generator checks.

### Printing

The download is two files, `…-label.stl` and `…-text.stl`, in the same position. Print them together in two colours:

1. Load both files at once. Most slicers ask whether to treat them as one object with several parts: say yes. Otherwise, select both and assemble them, keeping their positions.
2. Give the label one filament and the text another.
3. Slice and print as they lie: text face down on the bed, legs up. Nothing overhangs, so no supports.

The text is the first 0.6 mm of the print, three layers at 0.2 mm. Keep the inlay depth a multiple of your layer height so the colour change falls on a layer. A smooth or textured bed gives the label's face that finish.

The text shares its layers with the label, so it needs a printer that can change filament within a layer: a multi-material unit, an AMS, or a tool changer. On a single-filament printer, print the label alone: the text is a 0.6 mm deep pocket you can fill with paint or wax.

Text thinner than a 0.4 mm nozzle can lay down may not print. The generator warns when the strokes are under 0.45 mm wide: raise the text height, or pick a bold typeface.

### Fitting

Push the label down over the top edge of the drawer front, the short leg on the outside. The gap between the legs is exactly the width you set, with nothing added for fit, so set it to suit your drawer front.

## Keyrings

![A keyring tag reading FRONT: black text inlaid in a pale grey tag with a pointed end and a ring hole](media/keyring.png)

### The tag

A rectangle with a triangular point on its left end and a ring hole in the point, every outside corner rounded. The edge is a double bevel: full size at mid-thickness, sloping in to both faces. The front's wording is inlaid in the face that prints on top, and the back's, if it has any, in the face on the bed, so the tag prints flat either way.

| | As printed | Change it in the generator |
| --- | --- | --- |
| Rectangle | The wider side's text plus 2 mm at each end, 20 mm tall: 34.4 mm for "FRONT", 44.7 mm long with its point | Fixed 10–150 mm, for a matching set; 14–40 mm tall |
| Point | 12 mm past the rectangle, before its corner is rounded | 8–40 mm |
| Ring hole | 4 mm across, at the centroid of the point's triangle | 2–6 mm |
| Corners | 3 mm radius, on every outside corner | 1.5–6 mm |
| Thickness | 2 mm | 1.5–4 mm |
| Bevel | 0.5 mm in from mid-thickness to each face | 0–1 mm |
| Front text | D-DIN Condensed Bold, 10 mm capitals, centred on the rectangle | Any line of Western European text, four typefaces, 3–16 mm |
| Back text | Off. On, 10 mm capitals, mirrored to read once the tag is turned over | 3–16 mm, turned over its long edge or end over end |
| Inlay | Text sunk 0.4 mm into its face, filled flush by the text body | 0.2–0.6 mm |

The back text is mirrored for how you turn the tag over. Over its long edge, the hole stays on the left, so the back reads from the hole as the front does; end over end, the hole goes to the right and the back text ends by it.

A fixed width makes a set of tags the same size whatever they say. Text too long for it is set smaller to fit, each side on its own, and the generator says by how much. Capitals are centred across the face, as on the drawer labels.

The tag is the OpenSCAD keyring label it started as, rebuilt in the same code as the drawer labels: the same outline, bevel, hole and text placement. Two things differ. Text height is the capitals' height, not OpenSCAD's font size. And the text's pockets are cut from the tag, where the OpenSCAD text sat in the tag's faces, overlapping it, for the slicer to sort out.

### Printing

The download is `…-body.stl` and `…-text.stl`, and `…-text-back.stl` with back text, all in the same position. Load them together as one object with several parts, give the body one filament and the text another, and print them as they lie: flat, front up. As printed, the bevel slopes 27° from upright, 0.5 mm over each 1 mm half of the thickness, so nothing needs supports. A deep bevel on a thin tag slopes more: keep it under 45° for a clean underside.

The back text is the first 0.4 mm of the print and the front text the last, two layers each at 0.2 mm. As on the drawer labels, the colour changes within those layers, so it needs a printer that can change filament within a layer, and a single-filament printer can print the body alone, its pockets left to fill with paint.

## Getting the files

The quickest way is the [STL generator](https://macropin.github.io/labels/). Its links keep your settings, so a link to a label brings it back to make another.

The labels are code, so the files can also be built from source. This needs Node 24+ (`brew install node`).

```bash
make install
```

```bash
make labels TEXT='M3 NUTS'
```

The STL files land in `out/labels/`. For a whole set, put one label a line in a text file:

```bash
make labels FILE=drawers.txt ARGS='--lengthMode=1 --length=60'
```

`TYPE=keyring` makes keyrings instead, each line of text the front of one:

```bash
make labels TYPE=keyring TEXT='HOUSE' ARGS="--back=1 --backText='12 YORK ST'"
```

`ARGS` takes any of the label's settings by the names the generator's links use, such as `--textHeight=8` or `--font=2`. See [Development](docs/development.md) for the toolchain and the other make targets.

## Typeface

The text is set in [D-DIN](https://fontlibrary.org/en/font/d-din), Datto's open-source version of DIN 1451, the German standard face for road signs and technical lettering. D-DIN Bold, D-DIN, D-DIN Condensed Bold and D-DIN Condensed are in [fonts/](fonts), unmodified, under the [SIL Open Font License 1.1](fonts/OFL.txt). They cover Western European text: every character of Latin-1 and ISO 8859-15, the euro sign included.

## Licence

The code is [MIT](LICENSE). The fonts are under the [SIL Open Font License 1.1](fonts/OFL.txt).
