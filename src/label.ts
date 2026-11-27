/**
 * Drawer label.
 *
 * A U-shaped clip that hangs over the top edge of a drawer front, with its
 * wording inlaid in the top face. Seen end on, the U is upside down: the top
 * sits on the edge of the board, a short leg runs down the outside of the
 * drawer front, and a longer one down the inside. The wording reads from in
 * front of the drawer, looking down at its top edge.
 *
 * As printed: 16.2 mm between the legs, with a 2 mm leg in front, an 8 mm
 * leg behind, and 2 mm walls. The wording is D-DIN Bold, 10 mm capitals,
 * sunk 0.6 mm into the top face. The label is as long as the wording plus
 * 4 mm at each end. Every outside edge has a 0.4 mm chamfer.
 *
 * It builds as two bodies: the clip, with the wording cut into it as a pocket,
 * and the wording itself, which fills the pocket flush. Print them together as
 * one object in two colours.
 *
 * Units are mm. Both bodies come out as they print: the top face down on the
 * bed at z = 0, the legs standing up in +Z, the wording reading the right way
 * round from below. X runs along the label, centred; Y across it, centred,
 * with the front leg at +Y. The model is drawn the right way up, as fitted,
 * then turned over about X: there, z = 0 is the top face and the front leg at
 * -Y.
 */
import {
  chamfer,
  curvePointAt,
  cut,
  draw,
  drawText,
  edgeFinder,
  rotate,
  unwrap,
  type AnyShape,
  type Edge,
  type Shape3D,
  type ValidSolid,
} from 'brepjs';

import { fontInfo, fonts } from './fonts.js';
import { layout, type Layout } from './typeset.js';
import { atLeast, DesignError, round, type Body, type Schema, type Values } from './params.js';
import { single } from './solid.js';

// ---------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------

export const defaults = {
  /** The wording, on one line. */
  text: 'M4 SCREWS',

  /** The typeface: a value in ./fonts.ts. 0 is D-DIN Bold. */
  font: 0,

  /** Height of the capitals. Lower-case tails hang below the baseline. */
  textHeight: 10,

  /** How far the wording is sunk into the top face. */
  textDepth: 0.6,

  /** 0: as long as the wording needs. 1: a fixed length, the wording shrunk to fit if it must. */
  lengthMode: 0,

  /** The label's length along the drawer, when fixed. */
  length: 60,

  /** Clear space from each end of the wording to the end of the label: exactly that when fitted, at least that when fixed. */
  endMargin: 4,

  /** Inside the U, between the legs: the drawer front it fits over. Used as it is: nothing is added for fit. */
  width: 16.2,

  /** How far the front leg reaches down the outside of the drawer front, below the top. */
  front: 2,

  /** How far the back leg reaches down the inside of the drawer front, below the top. */
  back: 8,

  /** The wall thickness, of the top and both legs. */
  thickness: 2,

  /** A chamfer on the inside of each leg's tip, to guide it onto the board. */
  leadIn: 0.5,

  /**
   * A small chamfer on every outside edge: along the label, and round both
   * ends. The U's two inside corners stay sharp, so the label seats on a
   * square-edged board, and so do the pocket's edges, so the text fills it
   * flush.
   */
  edgeChamfer: 0.4,
} as const;

export type Params = Values<typeof defaults>;

export const schema: Schema<Params> = {
  text: {
    kind: 'text',
    label: 'Text',
    maxLength: 40,
    placeholder: 'M4 SCREWS',
    help: 'One line. Western European letters, figures and punctuation.',
    group: 'Text',
    samples: ['I', 'Ågjpqy ÉÑÜ', 'O-RINGS 6×1.5 & #8', 'Washers, spring'],
  },
  font: {
    kind: 'choice',
    label: 'Typeface',
    options: fonts.map((f) => ({ value: f.value, label: f.label })),
    help: 'D-DIN, an open-source DIN 1451. Condensed fits more on a short label.',
    group: 'Text',
  },
  textHeight: {
    label: 'Text height',
    unit: 'mm',
    min: 3,
    max: 16,
    step: 0.5,
    help: 'Of the capitals.',
    group: 'Text',
  },
  textDepth: {
    label: 'Inlay depth',
    unit: 'mm',
    min: 0.2,
    max: 1.4,
    step: 0.1,
    help: 'How far the text is sunk into the top face. A multiple of your layer height.',
    group: 'Text',
  },
  lengthMode: {
    kind: 'choice',
    label: 'Length',
    options: [
      { value: 0, label: 'Fit the text' },
      { value: 1, label: 'Fixed' },
    ],
    help: 'A fixed length makes a set of labels match. Text too long for it is set smaller.',
    group: 'Length',
  },
  length: {
    label: 'Label length',
    unit: 'mm',
    min: 15,
    max: 250,
    step: 1,
    group: 'Length',
    when: { lengthMode: [1] },
  },
  endMargin: {
    label: 'End margin',
    unit: 'mm',
    min: 1,
    max: 20,
    step: 0.5,
    help: 'Clear space at each end of the text.',
    group: 'Length',
  },
  width: {
    label: 'Width',
    unit: 'mm',
    min: 1,
    max: 40,
    step: 0.1,
    help: 'Inside, between the legs: the drawer front it fits over. Used as it is, with nothing added for fit.',
    group: 'Clip',
  },
  front: {
    label: 'Front leg',
    unit: 'mm',
    min: 0,
    max: 30,
    step: 0.5,
    help: 'How far it reaches down the outside of the drawer front. 0 leaves it off.',
    group: 'Clip',
  },
  back: {
    label: 'Back leg',
    unit: 'mm',
    min: 0,
    max: 40,
    step: 0.5,
    help: 'How far it reaches down the inside. 0 leaves it off.',
    group: 'Clip',
  },
  thickness: {
    label: 'Thickness',
    unit: 'mm',
    min: 1.2,
    max: 4,
    step: 0.1,
    help: 'Of the top and both legs.',
    group: 'Clip',
  },
  edgeChamfer: {
    label: 'Edge chamfer',
    unit: 'mm',
    min: 0,
    max: 0.6,
    step: 0.05,
    help: 'On every outside edge. The inside corners stay sharp to seat on the board, and the pocket’s edges to keep the text flush.',
    group: 'Clip',
  },
};

/**
 * What `make sweep` builds a limit with when the default text doesn't fit it,
 * such as the shortest fixed length: the least text there is.
 */
export const sweepFallback: Partial<Params> = { text: 'I', textHeight: 3 };

/** Least solid under the inlay, and between the text and the long edges of the top face. */
const MIN_FLOOR = 0.6;
const MIN_EDGE = 1;

/** The smallest a fixed length may shrink the text to: the slider's minimum. */
const MIN_TEXT_HEIGHT = 3;

/** Narrower strokes than this get a warning: a 0.4 mm nozzle lays a line about 0.45 mm wide. */
const THIN_STROKE = 0.45;

/** Least of any face left once every chamfer is cut: less and the kernel's chamfers can fail. */
const MIN_FACE = 0.15;

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

export function design(params: Params = defaults) {
  const t = params.thickness;
  const depth = params.textDepth;
  /** Across the top face, outside: 16.2 + 2 * 2 = 20.2. */
  const outerWidth = params.width + 2 * t;
  const notes: string[] = [];

  atLeast('The top under the text', t - depth, MIN_FLOOR);
  const text = params.text.trim();
  if (text === '') throw new DesignError('The label needs some text');
  if (text.length > (schema.text as { maxLength: number }).maxLength) {
    throw new DesignError(`The text is ${text.length} characters long, over the 40 that fit on one line`);
  }

  // The text: at the height asked for, or smaller to fit a fixed length.
  let lay: Layout = layout(text, params.font, params.textHeight);
  let capHeight = params.textHeight;
  let length: number;
  const inkWidth = () => lay.ink.x2 - lay.ink.x1;
  if (params.lengthMode === 0) {
    length = inkWidth() + 2 * params.endMargin;
  } else {
    length = params.length;
    const room = length - 2 * params.endMargin;
    if (room <= 0) {
      throw new DesignError(
        `The end margins take up the whole ${round(length)} mm label: lower them, or lengthen the label`,
      );
    }
    if (inkWidth() > room) {
      capHeight = (params.textHeight * room) / inkWidth();
      if (capHeight < MIN_TEXT_HEIGHT - 1e-9) {
        throw new DesignError(
          `The text is too long for a ${round(length)} mm label: it would have to be set ${round(capHeight)} mm high, under the ${MIN_TEXT_HEIGHT} mm minimum. Shorten it, lengthen the label or pick a condensed typeface`,
        );
      }
      lay = layout(text, params.font, capHeight);
      notes.push(`The text is set ${round(capHeight)} mm high, not ${round(params.textHeight)} mm, to fit the label.`);
    }
  }

  // Across the face, the capitals are centred, so a set of labels shares a
  // baseline whatever their wording. Tails and accents must still clear the
  // long edges.
  const dx = -(lay.ink.x1 + lay.ink.x2) / 2;
  const dy = -capHeight / 2;
  const reach = {
    below: outerWidth / 2 + (lay.ink.y1 + dy),
    above: outerWidth / 2 - (lay.ink.y2 + dy),
  };
  if (Math.min(reach.below, reach.above) < MIN_EDGE - 1e-9) {
    const which = reach.below < reach.above ? 'bottom' : 'top';
    const gap = Math.min(reach.below, reach.above);
    const where =
      gap < 0
        ? `reaches ${round(-gap)} mm past the edge`
        : `comes ${round(gap)} mm from the edge, under the ${MIN_EDGE} mm minimum`;
    throw new DesignError(
      `The text is too tall for the top face: its ${which} ${where}. Lower the text height, or widen the label`,
    );
  }

  if (lay.stroke < THIN_STROKE) {
    notes.push(
      `Its strokes are about ${round(lay.stroke)} mm wide: a 0.4 mm nozzle may drop some. Raise the text height, or pick a bold typeface.`,
    );
  }

  // The lead-in chamfers, kept within each leg.
  const lead = (leg: number) => (leg > 0 ? Math.min(params.leadIn, leg / 2, t / 2) : 0);
  const frontLead = lead(params.front);
  const backLead = lead(params.back);

  /**
   * The U, end on, as fitted: Y across, front leg at -Y; Z up, the top face at
   * z = 0. Its corners, each with the chamfer cut off it: `edge` on the outside
   * corners, the lead-in on the inside of each leg's tip, none in the U's
   * inside corners.
   */
  function corners(edge: number): Corner[] {
    const w = outerWidth / 2;
    const under = -t;
    // Round from the top face's front edge, down the front leg's outside and
    // back up its inside, across under the top, and down and up the back leg.
    const list: Corner[] = [{ at: [-w, 0], cut: edge }];
    if (params.front > 0) {
      const tip = under - params.front;
      list.push({ at: [-w, tip], cut: edge }, { at: [-w + t, tip], cut: frontLead }, { at: [-w + t, under], cut: 0 });
    } else {
      list.push({ at: [-w, under], cut: edge });
    }
    if (params.back > 0) {
      const tip = under - params.back;
      list.push({ at: [w - t, under], cut: 0 }, { at: [w - t, tip], cut: backLead }, { at: [w, tip], cut: edge });
    } else {
      list.push({ at: [w, under], cut: edge });
    }
    list.push({ at: [w, 0], cut: edge });
    return list;
  }

  // The edge chamfer, as much of what's asked for as the narrowest faces take:
  // every face must keep some width once its own chamfers, and the chamfers
  // round the ends, are cut from it.
  const fits = (edge: number) => {
    const list = corners(edge);
    const sharp = list.every((corner, i) => {
      const next = list[(i + 1) % list.length]!;
      return distance(corner.at, next.at) - corner.cut - next.cut >= MIN_FACE - 1e-9;
    });
    return sharp && (edge === 0 || endsFit(chamfered(list), edge));
  };
  let edge = params.edgeChamfer;
  if (!fits(edge)) {
    let [low, high] = [0, edge];
    for (let i = 0; i < 30; i++) {
      const mid = (low + high) / 2;
      if (fits(mid)) low = mid;
      else high = mid;
    }
    edge = Math.floor(low * 100) / 100;
    notes.push(
      `The edges are chamfered ${round(edge)} mm, not ${round(params.edgeChamfer)} mm: as much as the thinnest walls and shortest legs leave room for.`,
    );
  }
  const outline = chamfered(corners(edge));

  function profile() {
    const [first, ...rest] = outline;
    let pen = draw(first);
    for (const point of rest) pen = pen.lineTo(point);
    return pen.close();
  }

  let lettersShape: Shape3D | undefined;
  /** The text as fitted: its pocket in the top face, z from -depth to 0. */
  function letters(): Shape3D {
    lettersShape ??= drawText(text, { fontSize: lay.fontSize, fontFamily: lay.family })
      .translate(dx, dy)
      .sketchOnPlane('XY', [0, 0, -depth])
      .extrude(depth);
    return lettersShape;
  }

  /** Turned over to print: the top face down on the bed. */
  const toPrint = <T extends AnyShape>(shape: T): T => rotate(shape, 180, { axis: [1, 0, 0] });

  /** The clip, its ends chamfered, the text cut into it. */
  function body(): ValidSolid {
    let clip = single(
      profile()
        .sketchOnPlane('YZ', [-length / 2, 0, 0])
        .extrude(length),
    );
    if (edge > 0) {
      // Every edge round both end faces: they are the only edges at the ends.
      const atAnEnd = (e: Edge) => Math.abs(Math.abs(curvePointAt(e, 0.5)[0]) - length / 2) < 1e-6;
      clip = single(unwrap(chamfer(clip, edgeFinder().when(atAnEnd), edge)));
    }
    return toPrint(single(unwrap(cut(clip, letters()))));
  }

  /** The text, filling its pocket. One solid per outline: each letter, or each part of one, like the dot of an i. */
  function inlay(): Shape3D {
    return toPrint(letters());
  }

  // -------------------------------------------------------------------------
  // Declared intent — asserted by `brep verify --check`
  // -------------------------------------------------------------------------

  // The U's section, its corners chamfered, along the length. Less the
  // chamfers round each end: cutting a face's outline back by c at 45° takes
  // P c²/2 - K c³/3, where P is the outline's perimeter and K sums cot(α/2)
  // over its corners' inside angles (1 for a square corner, √2 - 1 for the
  // 135° ones a chamfer leaves, -1 for the U's inside corners). Less the
  // pocket the text leaves. The text's area is measured from the font's own
  // outlines, apart from the kernel (./typeset.ts).
  const shape = measure(outline);
  const ends = edge > 0 ? 2 * ((shape.perimeter * edge ** 2) / 2 - (shape.cots * edge ** 3) / 3) : 0;
  const textVolume = lay.area * depth;
  const height = t + Math.max(params.front, params.back);

  // Turned over, y goes to -y.
  const expected = {
    body: {
      volume: shape.area * length - ends - textVolume,
      bounds: {
        xMin: -length / 2,
        xMax: length / 2,
        yMin: -outerWidth / 2,
        yMax: outerWidth / 2,
        zMin: 0,
        zMax: height,
      },
      tolerancePct: 0.1,
    },
    text: {
      volume: textVolume,
      bounds: {
        xMin: lay.ink.x1 + dx,
        xMax: lay.ink.x2 + dx,
        yMin: -(lay.ink.y2 + dy),
        yMax: -(lay.ink.y1 + dy),
        zMin: 0,
        zMax: depth,
      },
      tolerancePct: 0.5,
    },
  };

  const bodies: Body[] = [
    { id: 'label', name: 'Label', filament: 'body', build: body, expected: expected.body },
    { id: 'text', name: 'Text', filament: 'text', build: inlay, expected: expected.text },
  ];

  return {
    bodies,
    body,
    text: inlay,
    expected,
    notes,
    /** As built: the length along the drawer, the width across the top face, the height of the longer leg. */
    size: { length, width: outerWidth, height },
    capHeight,
    font: fontInfo(params.font).label,
  };
}

export type Design = ReturnType<typeof design>;

// ---------------------------------------------------------------------------
// The section's outline
// ---------------------------------------------------------------------------

type Point = [number, number];

/** A corner of the section, and how far back along each of its sides a chamfer cuts it: 0 leaves it sharp. */
interface Corner {
  at: Point;
  cut: number;
}

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The outline with each corner's chamfer cut: two points where it had one. */
function chamfered(corners: readonly Corner[]): Point[] {
  const n = corners.length;
  return corners.flatMap(({ at, cut }, i) => {
    if (cut <= 0) return [at];
    const toward = (other: Point): Point => {
      const d = distance(at, other);
      return [at[0] + ((other[0] - at[0]) * cut) / d, at[1] + ((other[1] - at[1]) * cut) / d];
    };
    return [toward(corners[(i + n - 1) % n]!.at), toward(corners[(i + 1) % n]!.at)];
  });
}

/**
 * Each side of an outline, with cot(α/2) at each of its corners, α the inside
 * angle there: how fast the side shortens, at each end, as the outline is
 * offset inward. Chamfering a face's outline back by c leaves each side c
 * times their sum shorter.
 */
function sides(points: readonly Point[]) {
  const n = points.length;
  let signed = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [points[i]!, points[(i + 1) % n]!];
    signed += a[0] * b[1] - b[0] * a[1];
  }
  const orientation = Math.sign(signed);
  const cot = points.map((p, i) => {
    const prev = points[(i + n - 1) % n]!;
    const next = points[(i + 1) % n]!;
    const [ax, ay] = [p[0] - prev[0], p[1] - prev[1]];
    const [bx, by] = [next[0] - p[0], next[1] - p[1]];
    const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    const inside = Math.PI - orientation * turn;
    return 1 / Math.tan(inside / 2);
  });
  return {
    area: Math.abs(signed) / 2,
    list: points.map((p, i) => ({
      length: distance(p, points[(i + 1) % n]!),
      shrink: cot[i]! + cot[(i + 1) % n]!,
    })),
    cot,
  };
}

/** Area, perimeter and the sum of cot(α/2) over the corners: for the declared volume. */
function measure(points: readonly Point[]) {
  const { area, list, cot } = sides(points);
  return {
    area,
    perimeter: list.reduce((sum, side) => sum + side.length, 0),
    cots: cot.reduce((sum, c) => sum + c, 0),
  };
}

/**
 * Whether chamfering the outline back by `c` leaves every side its share: the
 * least face there may be, or for a side shorter than that to begin with,
 * like a chamfer's own facet, two fifths of itself.
 */
function endsFit(points: readonly Point[], c: number): boolean {
  return sides(points).list.every(
    (side) => side.length - c * side.shrink >= Math.min(MIN_FACE, 0.4 * side.length) - 1e-9,
  );
}
