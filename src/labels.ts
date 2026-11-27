/**
 * The kinds of label, by the name the generator's links and `make labels` use.
 *
 * Each is a module exporting `defaults`, `schema`, `sweepFallback` and
 * `design(params)` (./params.ts), and its design lists the bodies it prints
 * as. This loads the geometry code: the web page imports only the worker, and
 * draws its picker from web/src/kinds.ts.
 */
import * as drawer from './label.js';
import * as keyring from './keyring.js';
import type { Body, ParamSpec, Value } from './params.js';

export interface Built {
  /** Each body, in its own STL: the label's first, then its text. */
  bodies: readonly Body[];
  /** Things worth knowing about this label, such as text set smaller to fit. */
  notes: readonly string[];
  /** As built, in mm: its length, its width across, and its height or thickness. */
  size: { length: number; width: number; height: number };
  /** The capitals' height, as set: the front's, and the back's if it has text there. */
  capHeight: number;
  backCapHeight?: number | undefined;
}

export interface LabelModule {
  defaults: Readonly<Record<string, Value>>;
  schema: Readonly<Record<string, ParamSpec | undefined>>;
  sweepFallback: Readonly<Record<string, Value>>;
  design(params: Record<string, Value>): Built;
}

/**
 * Each module's `design` takes its own parameters. The worker and the scripts
 * pass them by name, merged over the module's defaults, so widen it: this
 * checks the module's shape, not its parameter names.
 */
function widen(module: {
  defaults: Readonly<Record<string, Value>>;
  schema: Readonly<Record<string, ParamSpec | undefined>>;
  sweepFallback: Readonly<Record<string, Value>>;
  design(params: never): Built;
}): LabelModule {
  return module as unknown as LabelModule;
}

export const labels = {
  drawer: widen(drawer),
  keyring: widen(keyring),
} as const satisfies Record<string, LabelModule>;

export type Kind = keyof typeof labels;

export const isKind = (name: string): name is Kind => Object.hasOwn(labels, name);
