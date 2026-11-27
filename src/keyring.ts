/**
 * Keyring label.
 *
 * A flat tag: a rectangle with a triangular point on its left end, every
 * outside corner rounded, and a ring hole at the triangle's centroid. Its edge
 * is a double bevel: full size at mid-thickness, sloping in to the top and
 * bottom faces, with no upright wall. The wording is inlaid flush in the front
 * face and, optionally, the back, in a second colour.
 *
 * As printed: a 20 mm tall rectangle as long as its text plus 2 mm each end, a
 * 12 mm point, a 4 mm hole, 3 mm corners, 2 mm thick with a 0.5 mm bevel. The
 * text is D-DIN Condensed Bold, 10 mm capitals, sunk 0.4 mm into its face.
 *
 * It builds as up to three bodies: the tag, with the text cut into it as
 * pockets; the front text; and the back text, which fill their pockets flush.
 * Print them together as one object in two colours.
 *
 * This is the OpenSCAD keyring label (keyring_label.scad) rebuilt in brepjs:
 * the same outline, double bevel, hole and text placement. Its text slugs sat
 * 0.4 mm into the faces and 0.01 mm proud of them, leaving the slicer to
 * resolve the overlap; here the pockets are cut, so the bodies don't overlap.
 *
 * Units are mm. The bodies come out as they print: the back face down on the
 * bed at z = 0, the front face up at z = thickness. X runs along the label,
 * centred on its extent, the point at -X; Y across it, centred.
 */
import {
  cut,
  cylinder,
  draw,
  drawText,
  mirror,
  unwrap,
  type Shape3D,
  type ValidSolid,
} from 'brepjs';

import { fontInfo, fonts } from './fonts.js';
import { layout, type Layout } from './typeset.js';
import { DesignError, on, round, type Body, type Schema, type Values } from './params.js';
import { single } from './solid.js';

// ---------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------

export const defaults = {
  /** The front's wording, on one line. */
  text: 'FRONT',

  /** The typeface, on both sides: a value in ./fonts.ts. 2 is D-DIN Condensed Bold. */
  font: 2,

  /** Height of the front's capitals. */
  textHeight: 10,

  /** How far the text is sunk into each face. */
  textDepth: 0.4,

  /** 1: wording on the back too. 0: a plain back. */
  back: 0,

  /** The back's wording, on one line. */
  backText: 'BACK',

  /** Height of the back's capitals. */
  backTextHeight: 10,

  /**
   * How the label is turned over to read the back, and so how the back text is
   * mirrored. 0: over its long edge, so the point stays on the left and the
   * back text starts by the hole, as the front does. 1: end over end, so the
   * point swaps sides and the back text ends by the hole.
   */
  backFlip: 0,

  /** 0: as long as the wording needs. 1: a fixed width, the wording shrunk to fit if it must. */
  widthMode: 0,

  /** The rectangle's length, not counting the point, when fixed. */
  width: 40,

  /** Clear space from each end of the wording to the end of the rectangle: exactly that when fitted, at least that when fixed. */
  padding: 2,

  /** The rectangle's height, across the label. */
  height: 20,

  /** How far the triangular point reaches past the rectangle, before its corner is rounded. */
  tip: 12,

  /** The ring hole's diameter. */
  hole: 4,

  /** The rounding on every outside corner, at mid-thickness. */
  cornerRadius: 3,

  /** Total thickness. */
  thickness: 2,

  /** How far the edge slopes in from mid-thickness to each face. */
  bevel: 0.5,
} as const;

export type Params = Values<typeof defaults>;

const fontOptions = fonts.map((f) => ({ value: f.value, label: f.label }));

export const schema: Schema<Params> = {
  text: {
    kind: 'text',
    label: 'Front text',
    maxLength: 40,
    placeholder: 'FRONT',
    help: 'One line. Western European letters, figures and punctuation.',
    group: 'Front',
    samples: ['I', 'Ågjpqy', 'O-RING & #8', 'Shed, gate'],
  },
  font: {
    kind: 'choice',
    label: 'Typeface',
    options: fontOptions,
    help: 'On both sides. Condensed Bold is the DIN Condensed the original used.',
    group: 'Front',
  },
  textHeight: {
    label: 'Text height',
    unit: 'mm',
    min: 3,
    max: 16,
    step: 0.5,
    help: 'Of the capitals.',
    group: 'Front',
  },
  textDepth: {
    label: 'Inlay depth',
    unit: 'mm',
    min: 0.2,
    max: 0.6,
    step: 0.1,
    help: 'How far the text is sunk into each face. A multiple of your layer height.',
    group: 'Front',
  },
  back: {
    kind: 'toggle',
    label: 'Text on the back',
    min: 0,
    max: 1,
    help: 'Inlaid in the face on the bed, so the label still prints flat.',
    group: 'Back',
  },
  backText: {
    kind: 'text',
    label: 'Back text',
    maxLength: 40,
    placeholder: 'BACK',
    group: 'Back',
    when: { back: [1] },
    samples: ['I', 'Ågjpqy ÉÑÜ', '0412 345 678'],
  },
  backTextHeight: {
    label: 'Text height',
    unit: 'mm',
    min: 3,
    max: 16,
    step: 0.5,
    help: 'Of the back’s capitals.',
    group: 'Back',
    when: { back: [1] },
  },
  backFlip: {
    kind: 'choice',
    label: 'Turned over',
    options: [
      { value: 0, label: 'Over its long edge' },
      { value: 1, label: 'End over end' },
    ],
    help: 'How you turn it to read the back. Over its long edge keeps the hole on the left, so the back starts by it as the front does.',
    group: 'Back',
    when: { back: [1] },
  },
  widthMode: {
    kind: 'choice',
    label: 'Width',
    options: [
      { value: 0, label: 'Fit the text' },
      { value: 1, label: 'Fixed' },
    ],
    help: 'Fitted, the rectangle is the wider side’s text plus the padding. A fixed width makes a set match: text too long for it is set smaller.',
    group: 'Width',
  },
  width: {
    label: 'Rectangle width',
    unit: 'mm',
    min: 10,
    max: 150,
    step: 0.5,
    help: 'Not counting the point.',
    group: 'Width',
    when: { widthMode: [1] },
  },
  padding: {
    label: 'Padding',
    unit: 'mm',
    min: 1,
    max: 10,
    step: 0.5,
    help: 'Clear space at each end of the text.',
    group: 'Width',
  },
  height: {
    label: 'Height',
    unit: 'mm',
    min: 14,
    max: 40,
    step: 0.5,
    help: 'Of the rectangle, across the label.',
    group: 'Shape',
  },
  tip: {
    label: 'Point',
    unit: 'mm',
    min: 8,
    max: 40,
    step: 0.5,
    help: 'How far the triangle reaches past the rectangle, before its corner is rounded.',
    group: 'Shape',
  },
  hole: {
    label: 'Ring hole',
    unit: 'mm',
    min: 2,
    max: 6,
    step: 0.1,
    help: 'Diameter, at the triangle’s centroid.',
    group: 'Shape',
  },
  cornerRadius: {
    label: 'Corner radius',
    unit: 'mm',
    min: 1.5,
    max: 6,
    step: 0.1,
    help: 'On every outside corner, the point’s too.',
    group: 'Shape',
  },
  thickness: {
    label: 'Thickness',
    unit: 'mm',
    min: 1.5,
    max: 4,
    step: 0.1,
    group: 'Shape',
  },
  bevel: {
    label: 'Bevel',
    unit: 'mm',
    min: 0,
    max: 1,
    step: 0.05,
    help: 'How far the edge slopes in from mid-thickness to each face. 0 leaves it square.',
    group: 'Shape',
  },
};

/**
 * What `make sweep` builds a limit with when the default text doesn't fit it,
 * such as the shortest fixed width: the least text there is.
 */
export const sweepFallback: Partial<Params> = { text: 'I', textHeight: 3, backText: 'I', backTextHeight: 3 };

/** Least solid left between the pockets, or under the front's when the back is plain. */
const MIN_FLOOR = 0.6;

/** Least clear space between the text and the edge of its face, where the bevel starts. */
const MIN_EDGE = 0.5;

/** Least clear space between the text and the ring hole. */
const HOLE_CLEAR = 1;

/** Least wall round the ring hole, measured on the faces: it takes the ring's pull. */
const MIN_WALL = 1.5;

/** The smallest a fixed width may shrink the text to: the slider's minimum. */
const MIN_TEXT_HEIGHT = 3;

/** Narrower strokes than this get a warning: a 0.4 mm nozzle lays a line about 0.45 mm wide. */
const THIN_STROKE = 0.45;

/** Least length of any straight side of the outline, between its rounded corners. */
const MIN_SIDE = 0.5;

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

/** One side's text, as set and placed. */
interface Side {
  which: 'front' | 'back';
  text: string;
  lay: Layout;
  capHeight: number;
}

export function design(params: Params = defaults) {
  const t = params.thickness;
  const depth = params.textDepth;
  const r = params.cornerRadius;
  const bevel = params.bevel;
  const h = params.height;
  const holeR = params.hole / 2;
  const notes: string[] = [];
  const hasBack = on(params.back);
  const maxLength = (schema.text as { maxLength: number }).maxLength;

  atLeastFloor(t - depth * (hasBack ? 2 : 1), hasBack);
  if (bevel >= r) {
    throw new DesignError(`The ${round(bevel)} mm bevel needs corners rounder than ${round(r)} mm: raise the corner radius`);
  }

  // The text on each side, at the height asked for.
  const word = (text: string, where: string) => {
    const trimmed = text.trim();
    if (trimmed === '') {
      throw new DesignError(where === 'front' ? 'The label needs some text' : 'Type the back’s text, or turn the back’s text off');
    }
    if (trimmed.length > maxLength) {
      throw new DesignError(`The ${where} text is ${trimmed.length} characters long, over the ${maxLength} that fit on one line`);
    }
    return trimmed;
  };
  const sides: Side[] = [{ which: 'front', text: word(params.text, 'front'), lay: undefined!, capHeight: params.textHeight }];
  if (hasBack) sides.push({ which: 'back', text: word(params.backText, 'back'), lay: undefined!, capHeight: params.backTextHeight });
  for (const side of sides) side.lay = layout(side.text, params.font, side.capHeight);
  const inkWidth = (side: Side) => side.lay.ink.x2 - side.lay.ink.x1;

  // The rectangle's width: the wider side's text plus the padding, or fixed,
  // the text set smaller to fit if it must. Fitted, it is never shorter than
  // its corners need.
  const shortest = r * (1 + Math.tan(Math.atan(h / 2 / params.tip) / 2)) + MIN_SIDE;
  let w: number;
  if (params.widthMode === 0) {
    const fitted = Math.max(...sides.map(inkWidth)) + 2 * params.padding;
    w = Math.max(fitted, shortest);
    if (fitted < shortest - 1e-9) {
      notes.push(`The rectangle is ${round(w)} mm wide, more than the text needs, to make room for its corners.`);
    }
  } else {
    w = params.width;
    if (w < shortest - 1e-9) {
      throw new DesignError(
        `A ${round(w)} mm rectangle is too short for ${round(r)} mm corners: it needs ${round(shortest)} mm. Widen it, or lower the corner radius`,
      );
    }
    const room = w - 2 * params.padding;
    if (room <= 0) {
      throw new DesignError(`The padding takes up the whole ${round(w)} mm rectangle: lower it, or widen the rectangle`);
    }
    for (const side of sides) {
      if (inkWidth(side) <= room) continue;
      const asked = side.capHeight;
      side.capHeight = (asked * room) / inkWidth(side);
      if (side.capHeight < MIN_TEXT_HEIGHT - 1e-9) {
        throw new DesignError(
          `The ${side.which} text is too long for a ${round(w)} mm rectangle: it would have to be set ${round(side.capHeight)} mm high, under the ${MIN_TEXT_HEIGHT} mm minimum. Shorten it, widen the rectangle or pick a condensed typeface`,
        );
      }
      side.lay = layout(side.text, params.font, side.capHeight);
      notes.push(`The ${side.which} text is set ${round(side.capHeight)} mm high, not ${round(asked)} mm, to fit the label.`);
    }
  }

  // The outline, in OpenSCAD's frame first: the rectangle from x = 0 to w, the
  // point at x = -tip. It is the polygon with each corner rounded, which is the
  // polygon taken in by r (the corners' centres, `core`) and grown back out by
  // r. Then everything moves along X to centre the label's extent.
  const polygon0: Point[] = [
    [-params.tip, 0],
    [0, -h / 2],
    [w, -h / 2],
    [w, h / 2],
    [0, h / 2],
  ];
  const core0 = inset(polygon0, r);
  const xs = core0.map(([x]) => x);
  const shift = -(Math.min(...xs) + Math.max(...xs)) / 2;
  const move = ([x, y]: Point): Point => [x + shift, y];
  const core = core0.map(move);
  const length = Math.max(...xs) - Math.min(...xs) + 2 * r;
  const rectCentre = w / 2 + shift;
  const holeAt = move([-params.tip / 3, 0]);

  /** Clear space from a point to the edge of either face, where the bevel starts: negative outside it. */
  const onFace = (p: Point) => r - bevel - signedDistance(core, p);

  const wall = onFace(holeAt) - holeR;
  if (wall < MIN_WALL - 1e-9) {
    throw new DesignError(
      `The wall round the ring hole would be ${round(Math.max(wall, 0))} mm, under the ${MIN_WALL} mm minimum: make the hole smaller, the point longer or the label taller`,
    );
  }

  // Each side's text: centred along the rectangle, its capitals centred across
  // it, so a set of labels shares a baseline. The back's is mirrored to read
  // the right way round once the label is turned over.
  const placed = sides.map((side) => {
    const dx = rectCentre - (side.lay.ink.x1 + side.lay.ink.x2) / 2;
    const dy = -side.capHeight / 2;
    const x1 = side.lay.ink.x1 + dx;
    const x2 = side.lay.ink.x2 + dx;
    let y1 = side.lay.ink.y1 + dy;
    let y2 = side.lay.ink.y2 + dy;
    // Over its long edge mirrors it in Y; end over end mirrors it in X, about
    // the rectangle's centre, which leaves its extent where it was.
    if (side.which === 'back' && params.backFlip === 0) [y1, y2] = [-y2, -y1];
    return { ...side, dx, dy, ink: { x1, x2, y1, y2 } };
  });

  for (const side of placed) {
    const { x1, x2, y1, y2 } = side.ink;
    const corners: Point[] = [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ];
    const margin = Math.min(...corners.map(onFace));
    if (margin < MIN_EDGE - 1e-9) {
      const flat = h / 2 - bevel;
      const tooTall = Math.max(-y1, y2) > flat - MIN_EDGE + 1e-9;
      const where =
        margin < 0
          ? `reaches ${round(-margin)} mm past the edge of its face`
          : `comes ${round(margin)} mm from the edge of its face, under the ${MIN_EDGE} mm minimum`;
      throw new DesignError(
        `The ${side.which} text is too ${tooTall ? 'tall' : 'long'} for the label: it ${where}. ${
          tooTall ? 'Lower the text height, or make the label taller' : 'Raise the padding, or lower the text height'
        }`,
      );
    }
    const gap = distanceToBox(holeAt, side.ink) - holeR;
    if (gap < HOLE_CLEAR - 1e-9) {
      throw new DesignError(
        `The ${side.which} text comes ${round(Math.max(gap, 0))} mm from the ring hole, under the ${HOLE_CLEAR} mm minimum: raise the padding, or lengthen the point`,
      );
    }
    if (side.lay.stroke < THIN_STROKE) {
      notes.push(
        `The ${side.which} text’s strokes are about ${round(side.lay.stroke)} mm wide: a 0.4 mm nozzle may drop some. Raise its height, or pick a bold typeface.`,
      );
    }
  }

  /** The outline taken in by `by` from mid-thickness, at height z. */
  function outline(by: number, z: number) {
    const points = rounded(core, r - by);
    let pen = draw(points[0]!.to);
    for (const piece of points.slice(1)) {
      pen = piece.via ? pen.threePointsArcTo(piece.to, piece.via) : pen.lineTo(piece.to);
    }
    return pen.close().sketchOnPlane('XY', [0, 0, z]);
  }

  /**
   * A side's text, in its pocket: the front's at the top face, the back's at
   * the bottom. Built afresh each time it's asked for: the tag's pocket is cut
   * with one, and the text body is another. The cut shares its tool's faces
   * with the tag, so meshing the tag for its STL would mesh the text's faces
   * too, and the text's measured bounds would then be the mesh's, a little off.
   */
  function letters(side: (typeof placed)[number]): Shape3D {
    const z = side.which === 'front' ? t - depth : 0;
    const shape = drawText(side.text, { fontSize: side.lay.fontSize, fontFamily: side.lay.family })
      .translate(side.dx, side.dy)
      .sketchOnPlane('XY', [0, 0, z])
      .extrude(depth);
    if (side.which === 'front') return shape;
    return params.backFlip === 0
      ? mirror(shape, { normal: [0, 1, 0], at: [0, 0, 0] })
      : mirror(shape, { normal: [1, 0, 0], at: [rectCentre, 0, 0] });
  }

  /** The tag: its double-bevelled edge, the ring hole, the text's pockets. */
  function body(): ValidSolid {
    let tag =
      bevel > 0
        ? single(outline(bevel, 0).loftWith([outline(0, t / 2), outline(bevel, t)], { ruled: true }))
        : single(outline(0, 0).extrude(t));
    tag = single(unwrap(cut(tag, cylinder(holeR, t + 2, { at: [holeAt[0], holeAt[1], -1] }))));
    for (const side of placed) tag = single(unwrap(cut(tag, letters(side))));
    return tag;
  }

  // -------------------------------------------------------------------------
  // Declared intent — asserted by `brep verify --check`
  // -------------------------------------------------------------------------

  // The outline at mid-thickness is the core polygon grown by r, so its area
  // is the core's, plus its perimeter times r, plus π r². Taken in by d it is
  // the same with r - d. The bevel takes it in linearly from 0 at mid-height
  // to the bevel at each face, so the tag's volume is its thickness times the
  // mean of that area over r - bevel to r. Less the hole and the pockets. The
  // text's area is measured from the font's own outlines, apart from the
  // kernel (./typeset.ts).
  const { area: coreArea, perimeter: corePerimeter } = measure(core);
  const meanRho = r - bevel / 2;
  const meanRho2 = r * r - r * bevel + (bevel * bevel) / 3;
  const tagVolume = t * (coreArea + corePerimeter * meanRho + Math.PI * meanRho2);
  const textVolume = (side: Side) => side.lay.area * depth;

  const expectedText = (side: (typeof placed)[number]) => ({
    volume: textVolume(side),
    bounds: {
      xMin: side.ink.x1,
      xMax: side.ink.x2,
      yMin: side.ink.y1,
      yMax: side.ink.y2,
      zMin: side.which === 'front' ? t - depth : 0,
      zMax: side.which === 'front' ? t : depth,
    },
    tolerancePct: 0.5,
  });

  const expected = {
    body: {
      volume: tagVolume - Math.PI * holeR * holeR * t - placed.reduce((sum, side) => sum + textVolume(side), 0),
      bounds: {
        xMin: -length / 2,
        xMax: length / 2,
        yMin: -h / 2,
        yMax: h / 2,
        zMin: 0,
        zMax: t,
      },
      tolerancePct: 0.1,
    },
    text: expectedText(placed[0]!),
    back: placed[1] ? expectedText(placed[1]) : undefined,
  };

  const bodies: Body[] = [
    { id: 'body', name: 'Body', filament: 'body', build: body, expected: expected.body },
    {
      id: 'text',
      name: hasBack ? 'Front text' : 'Text',
      filament: 'text',
      build: () => letters(placed[0]!),
      expected: expected.text,
    },
  ];
  if (placed[1] && expected.back) {
    bodies.push({ id: 'text-back', name: 'Back text', filament: 'text', build: () => letters(placed[1]!), expected: expected.back });
  }

  return {
    bodies,
    body,
    text: () => letters(placed[0]!),
    back: placed[1] ? () => letters(placed[1]!) : undefined,
    expected,
    notes,
    /** As built: the length along the label, point included; the height across it; the thickness. */
    size: { length, width: h, height: t },
    capHeight: placed[0]!.capHeight,
    backCapHeight: placed[1]?.capHeight,
    font: fontInfo(params.font).label,
  };
}

export type Design = ReturnType<typeof design>;

function atLeastFloor(floor: number, hasBack: boolean): void {
  if (floor < MIN_FLOOR - 1e-9) {
    throw new DesignError(
      `${hasBack ? 'Between the two pockets' : 'Under the text'} would be ${round(floor)} mm of solid, under the ${MIN_FLOOR} mm minimum: make the label thicker, or the inlay shallower`,
    );
  }
}

// ---------------------------------------------------------------------------
// The outline
// ---------------------------------------------------------------------------

type Point = [number, number];

/** A convex polygon, anticlockwise, taken in by `by` on every side. */
function inset(points: readonly Point[], by: number): Point[] {
  const n = points.length;
  // Each side moved in along its inward normal, as a point and a direction.
  const lines = points.map((a, i) => {
    const b = points[(i + 1) % n]!;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dx, dy);
    const inward: Point = [-dy / len, dx / len];
    return { at: [a[0] + inward[0] * by, a[1] + inward[1] * by] as Point, dir: [dx / len, dy / len] as Point };
  });
  // Each corner where its two sides' moved lines cross.
  const out = points.map((_, i) => {
    const p = lines[(i + n - 1) % n]!;
    const q = lines[i]!;
    const cross = p.dir[0] * q.dir[1] - p.dir[1] * q.dir[0];
    const s = ((q.at[0] - p.at[0]) * q.dir[1] - (q.at[1] - p.at[1]) * q.dir[0]) / cross;
    return [p.at[0] + p.dir[0] * s, p.at[1] + p.dir[1] * s] as Point;
  });
  // Each side must keep some length, the same way round, between its corners' rounding.
  out.forEach((a, i) => {
    const b = out[(i + 1) % n]!;
    const along = (b[0] - a[0]) * lines[i]!.dir[0] + (b[1] - a[1]) * lines[i]!.dir[1];
    if (along < MIN_SIDE - 1e-9) {
      throw new DesignError(`${round(by)} mm corners are too round for a label this size: lower the corner radius, or enlarge the label`);
    }
  });
  return out;
}

/**
 * The outline round a core polygon at distance `rho`: each side moved out by
 * rho, joined by an arc round each core corner. As pen moves, from the start
 * of the first side.
 */
function rounded(core: readonly Point[], rho: number): { to: Point; via?: Point }[] {
  const n = core.length;
  const normal = (i: number): Point => {
    const a = core[i]!;
    const b = core[(i + 1) % n]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
  };
  const off = (p: Point, d: Point, by: number): Point => [p[0] + d[0] * by, p[1] + d[1] * by];
  const moves: { to: Point; via?: Point }[] = [{ to: off(core[0]!, normal(0), rho) }];
  for (let i = 0; i < n; i++) {
    const next = core[(i + 1) % n]!;
    const [n1, n2] = [normal(i), normal((i + 1) % n)];
    moves.push({ to: off(next, n1, rho) });
    const bisector: Point = [n1[0] + n2[0], n1[1] + n2[1]];
    const len = Math.hypot(...bisector);
    moves.push({ to: off(next, n2, rho), via: off(next, [bisector[0] / len, bisector[1] / len], rho) });
  }
  // The last arc ends where the first side starts, so the pen closes with no line.
  return moves;
}

/** Signed distance from a point to a convex polygon, anticlockwise: negative inside. */
function signedDistance(points: readonly Point[], p: Point): number {
  const n = points.length;
  let inside = -Infinity;
  let outside = Infinity;
  let isInside = true;
  for (let i = 0; i < n; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(dx, dy);
    // Positive outside this side.
    const beyond = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len;
    if (beyond > 0) isInside = false;
    inside = Math.max(inside, beyond);
    const s = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (len * len)));
    outside = Math.min(outside, Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dy * s));
  }
  return isInside ? inside : outside;
}

/** Distance from a point to a box, 0 inside it. */
function distanceToBox(p: Point, box: { x1: number; x2: number; y1: number; y2: number }): number {
  const dx = Math.max(box.x1 - p[0], 0, p[0] - box.x2);
  const dy = Math.max(box.y1 - p[1], 0, p[1] - box.y2);
  return Math.hypot(dx, dy);
}

/** Area and perimeter of a polygon. */
function measure(points: readonly Point[]) {
  const n = points.length;
  let signed = 0;
  let perimeter = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [points[i]!, points[(i + 1) % n]!];
    signed += a[0] * b[1] - b[0] * a[1];
    perimeter += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return { area: Math.abs(signed) / 2, perimeter };
}
