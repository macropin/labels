// Messages between the page and the geometry worker.

import type { ParamSpec, Value } from '../../src/params.js';

export type Params = Record<string, Value>;

/** What the page needs to draw the form: the defaults and what may change. */
export interface Catalogue {
  defaults: Params;
  schema: Record<string, ParamSpec>;
}

/**
 * Build the label: both bodies as STL, for the preview and the downloads; or
 * both in one STEP, from the same parameters.
 */
export interface BuildRequest {
  type: 'stl' | 'step';
  id: number;
  params: Params;
  /** For the STEP's colours. */
  colours?: { body: string; text: string };
}

/** The label as built, in mm. */
export interface BuiltSize {
  length: number;
  width: number;
  height: number;
  capHeight: number;
}

export type WorkerMessage =
  /** Sent first, before the kernel loads, so the page can draw its form. */
  | { type: 'catalogue'; catalogue: Catalogue }
  /** Kernel download progress, in bytes of the uncompressed file. */
  | { type: 'loading'; loaded: number; total: number }
  | { type: 'ready'; ms: number }
  /** The kernel can't load or run here. */
  | { type: 'unavailable'; message: string }
  | {
      type: 'built';
      id: number;
      ms: number;
      size: BuiltSize;
      /** Things worth knowing about this label, such as text set smaller to fit. */
      notes: string[];
      /** Set when a body doesn't match its declared intent. */
      warning?: string;
      body: ArrayBuffer;
      text: ArrayBuffer;
    }
  | { type: 'step'; id: number; file: ArrayBuffer }
  | {
      type: 'failed';
      id: number;
      message: string;
      /** A parameter combination the label refuses, rather than a kernel failure. */
      design: boolean;
    };
