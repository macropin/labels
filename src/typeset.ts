/**
 * The loaded fonts, and the text measurements the label is sized from.
 *
 * Nothing here reads a file: whoever runs the part hands each font's bytes to
 * `registerFont`. The CLI reads them from disk (./fonts-node.ts) and the web
 * generator fetches them (web/src/worker.ts).
 */
import { loadFont, unwrap } from 'brepjs';

import { fontInfo } from './fonts.js';
import { DesignError } from './params.js';

// ---------------------------------------------------------------------------
// The loaded fonts
// ---------------------------------------------------------------------------

/** The parts of an opentype.js Font used here. brepjs parses each with opentype.js. */
interface PathCommand {
  type: 'M' | 'L' | 'Q' | 'C' | 'Z';
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}
interface Glyph {
  index: number;
  getBoundingBox(): { x1: number; y1: number; x2: number; y2: number };
}
interface Font {
  unitsPerEm: number;
  tables: { os2?: { sCapHeight?: number } };
  charToGlyph(char: string): Glyph;
  getPath(
    text: string,
    x: number,
    y: number,
    fontSize: number,
  ): {
    commands: PathCommand[];
    getBoundingBox(): { x1: number; y1: number; x2: number; y2: number };
  };
}

const loaded = new Map<number, Font>();

/**
 * Parses a font's file and registers it with brepjs, under its family.
 *
 * Its glyph paths are tidied on the way out (see `tidy`), for brepjs's
 * `drawText` and for the measurements here alike: brepjs reads them through
 * this same font object.
 */
export async function registerFont(value: number, bytes: ArrayBuffer): Promise<void> {
  const info = fontInfo(value);
  const font = unwrap(await loadFont(bytes, info.family, true)) as unknown as Font;
  const getPath = font.getPath.bind(font);
  font.getPath = (text, x, y, fontSize) => {
    const path = getPath(text, x, y, fontSize);
    path.commands = tidy(path.commands);
    return path;
  };
  loaded.set(value, font);
}

/**
 * Drops the zero-length pieces of a glyph path. Some of D-DIN's composite
 * glyphs carry them: Å's ring leaves a line from a point to itself, and a
 * contour that is nothing but one point. brepjs can't trace either into a
 * blueprint and throws, so they go. They enclose nothing, so the outlines are
 * unchanged.
 */
function tidy(commands: PathCommand[]): PathCommand[] {
  const EPS = 1e-9;
  const same = (ax: number, ay: number, bx: number, by: number) =>
    Math.abs(ax - bx) < EPS && Math.abs(ay - by) < EPS;

  const out: PathCommand[] = [];
  let contour: PathCommand[] = [];
  let at = { x: 0, y: 0 };
  let start = { x: 0, y: 0 };
  const flush = () => {
    // A contour keeps its move, at least two real segments, and its close.
    const segments = contour.filter((c) => c.type !== 'M' && c.type !== 'Z');
    const closes = segments.length && !same(at.x, at.y, start.x, start.y) ? 1 : 0;
    if (segments.length + closes >= 2) out.push(...contour);
    contour = [];
  };
  for (const c of commands) {
    switch (c.type) {
      case 'M':
        flush();
        at = start = { x: c.x!, y: c.y! };
        contour.push(c);
        break;
      case 'Z':
        contour.push(c);
        flush();
        at = start;
        break;
      default: {
        // A line to where it already is draws nothing; a curve may still bulge.
        const flat =
          c.type === 'L' ||
          (same(c.x1!, c.y1!, at.x, at.y) && (c.type === 'Q' || same(c.x2!, c.y2!, at.x, at.y)));
        if (flat && same(c.x!, c.y!, at.x, at.y)) break;
        contour.push(c);
        at = { x: c.x!, y: c.y! };
      }
    }
  }
  flush();
  return out;
}

export const isRegistered = (value: number): boolean => loaded.has(value);

function font(value: number): Font {
  const found = loaded.get(value);
  if (!found) throw new Error(`${fontInfo(value).label} hasn't been loaded: call registerFont first`);
  return found;
}

// ---------------------------------------------------------------------------
// Measuring a line of text
// ---------------------------------------------------------------------------

/** A line of text set in one of the fonts, measured in mm, Y up, the baseline at y = 0. */
export interface Layout {
  family: string;
  /** The font size, in mm to the em, that gives the cap height asked for. */
  fontSize: number;
  /** Where the outlines reach: the ink, not the advance widths. */
  ink: { x1: number; x2: number; y1: number; y2: number };
  /** The area the outlines enclose, holes taken out: for the declared volumes. */
  area: number;
  /** Width of a capital I's stem: about the narrowest stroke. */
  stroke: number;
}

/** Sets `text` with capitals `capHeight` tall. */
export function layout(text: string, fontValue: number, capHeight: number): Layout {
  const f = font(fontValue);
  const info = fontInfo(fontValue);

  const missing = [...new Set([...text].filter((c) => c.trim() !== '' && f.charToGlyph(c).index === 0))];
  if (missing.length) {
    throw new DesignError(
      `${info.label} has no ${missing.length === 1 ? 'letter' : 'letters'} for ${missing.map((c) => `“${c}”`).join(' ')}: it covers Western European text`,
    );
  }

  const unitsPerEm = f.unitsPerEm;
  const cap = f.tables.os2?.sCapHeight ?? f.charToGlyph('H').getBoundingBox().y2;
  const fontSize = (capHeight * unitsPerEm) / cap;

  // opentype.js draws Y down; flip it so the baseline is at 0 and capitals rise.
  const path = f.getPath(text, 0, 0, fontSize);
  const box = path.getBoundingBox();
  const empty = path.commands.length === 0 || !Number.isFinite(box.x1) || box.x2 - box.x1 <= 0;
  if (empty) throw new DesignError('The label needs some text');

  const stem = f.charToGlyph('I').getBoundingBox();
  return {
    family: info.family,
    fontSize,
    ink: { x1: box.x1, x2: box.x2, y1: -box.y2, y2: -box.y1 },
    area: Math.abs(signedArea(path.commands)),
    stroke: ((stem.x2 - stem.x1) * fontSize) / unitsPerEm,
  };
}

/**
 * The area inside a glyph path, by the shoelace formula over its outlines
 * with each curve cut into short chords. TrueType draws holes the other way
 * round from the outlines they sit in, so their signed areas cancel.
 *
 * This is independent of the geometry kernel, so it checks the kernel's
 * reading of the outlines: a dropped glyph or a filled-in hole shows.
 */
function signedArea(commands: readonly PathCommand[]): number {
  const STEPS = 24;
  let sum = 0;
  let start: [number, number] = [0, 0];
  let at: [number, number] = [0, 0];
  const edge = (to: [number, number]) => {
    sum += at[0] * to[1] - to[0] * at[1];
    at = to;
  };
  for (const c of commands) {
    switch (c.type) {
      case 'M':
        edge(start); // closes the last outline, if its Z was left off
        start = at = [c.x!, c.y!];
        break;
      case 'L':
        edge([c.x!, c.y!]);
        break;
      case 'Q': {
        const [x0, y0] = at;
        for (let i = 1; i <= STEPS; i++) {
          const t = i / STEPS;
          const u = 1 - t;
          edge([
            u * u * x0 + 2 * u * t * c.x1! + t * t * c.x!,
            u * u * y0 + 2 * u * t * c.y1! + t * t * c.y!,
          ]);
        }
        break;
      }
      case 'C': {
        const [x0, y0] = at;
        for (let i = 1; i <= STEPS; i++) {
          const t = i / STEPS;
          const u = 1 - t;
          edge([
            u * u * u * x0 + 3 * u * u * t * c.x1! + 3 * u * t * t * c.x2! + t * t * t * c.x!,
            u * u * u * y0 + 3 * u * u * t * c.y1! + 3 * u * t * t * c.y2! + t * t * t * c.y!,
          ]);
        }
        break;
      }
      case 'Z':
        edge(start);
        break;
    }
  }
  edge(start);
  return sum / 2;
}
