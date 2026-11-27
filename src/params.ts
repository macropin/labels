/**
 * Parameters a user may change, for the online generator (web/).
 *
 * A part exports:
 *
 * - `defaults`: every dimension the part is built from, as printed from this
 *   repo.
 * - `schema`: which of those a user may change, and within what range. Every
 *   value in range should build a valid, printable part; `make sweep` checks
 *   each limit.
 * - `design(params)`: the part built from any set of parameters, returning its
 *   models and their declared intent, `expected`.
 *
 * Every parameter but the label's text is a number. A feature that is either
 * there or not is a toggle: 1 to include it, 0 to leave it off. A choice
 * between a few forms numbers its options. Either way a set of them goes in a
 * URL as it is.
 */
import type { Shape3D } from 'brepjs';

interface CommonSpec {
  /** Field label, in sentence case. */
  readonly label: string;
  /** One line under the field. */
  readonly help?: string;
  /** The form section it goes in: Dimensions unless set. */
  readonly group?: string;
  /**
   * Shown, and used, only while each named parameter has one of the listed
   * values, or lies in the given range: the label's length only while it is
   * fixed rather than fitted to the text.
   */
  readonly when?: Readonly<Record<string, Condition>>;
}

/** The values of another parameter under which one applies: a list, or a range. */
export type Condition = readonly number[] | { readonly min?: number; readonly max?: number };

/** A dimension, set on a slider within its range. */
export interface DimensionSpec extends CommonSpec {
  readonly kind?: 'dimension';
  /** None for a count, which also takes whole numbers only: a `step` of 1. */
  readonly unit: 'mm' | '°' | '';
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** A feature that is either included (1) or left off (0). */
export interface ToggleSpec extends CommonSpec {
  readonly kind: 'toggle';
  /** Its range, so `make sweep` builds the part with it off and on. */
  readonly min: 0;
  readonly max: 1;
}

/** One of a few forms of a feature, each numbered. */
export interface ChoiceSpec extends CommonSpec {
  readonly kind: 'choice';
  readonly options: readonly { readonly value: number; readonly label: string }[];
}

/** A line of text, such as the label's wording. */
export interface TextSpec extends CommonSpec {
  readonly kind: 'text';
  readonly maxLength: number;
  readonly placeholder?: string;
  /**
   * Strings `make sweep` builds the part with, besides the default: the
   * characters most likely to trip the geometry up.
   */
  readonly samples: readonly string[];
}

export type ParamSpec = DimensionSpec | ToggleSpec | ChoiceSpec | TextSpec;

/** A parameter's value: a number, or text. */
export type Value = number | string;

/** Whether a parameter applies, given the values of the others. */
export function applies(spec: ParamSpec, values: Readonly<Record<string, Value>>): boolean {
  return Object.entries(spec.when ?? {}).every(([name, condition]) => {
    const value = values[name];
    if (typeof value !== 'number') return false;
    if (Array.isArray(condition)) return condition.includes(value);
    const { min = -Infinity, max = Infinity } = condition as { min?: number; max?: number };
    return value >= min && value <= max;
  });
}

/** A part's parameters: the shape of its defaults, text kept as text and the rest numbers. */
export type Values<T> = { readonly [K in keyof T]: T[K] extends string ? string : number };

/** The parameters of `P` that a user may change, each with its range. */
export type Schema<P> = { readonly [K in keyof P]?: ParamSpec };

/** Whether a toggle is on. */
export const on = (value: number): boolean => value !== 0;

/** A body's declared intent, as `brep verify --check` asserts it. */
export interface Expected {
  readonly volume: number;
  readonly bounds: Readonly<Record<'xMin' | 'xMax' | 'yMin' | 'yMax' | 'zMin' | 'zMax', number>>;
  readonly tolerancePct: number;
}

/**
 * One of the bodies a label prints as: an STL file of its own, in one of the
 * two filaments. They share one coordinate frame, so a slicer that loads them
 * together puts each in its place.
 */
export interface Body {
  /** In its file name: drawer-label-m4-screws-<id>.stl. */
  readonly id: string;
  /** On its download button, and in the STEP file. */
  readonly name: string;
  /** Which filament it prints in: the label's own, or the text's. */
  readonly filament: 'body' | 'text';
  readonly build: () => Shape3D;
  readonly expected: Expected;
}

/** A parameter combination that would build an unprintable or broken part. */
export class DesignError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DesignError';
  }
}

/** Throws a `DesignError` unless `value` is at least `min`. */
export function atLeast(what: string, value: number, min: number): void {
  if (!(value >= min - 1e-9)) {
    throw new DesignError(`${what} would be ${round(value)} mm, under the ${min} mm minimum`);
  }
}

export const round = (v: number) => Math.round(v * 100) / 100;
