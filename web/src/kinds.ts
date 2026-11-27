// The kinds of label the page offers, for its picker, file names and preview.
// Plain data, so the page loads none of the geometry code: the worker builds
// each from src/labels.ts, by the same id.

import type { Kind } from '../../src/labels.js';
import type { Params } from './protocol.js';

export interface KindInfo {
  /** In src/labels.ts, and in the page's links: #keyring?text=SHED. */
  id: Kind;
  title: string;
  /** One line under the picker. */
  summary: string;
  /** Its files' names start with this: drawer-label-m4-screws-label.stl. */
  stem: string;
  /** Under the downloads: how to load and print the files. */
  hint: string;
  /** Its bodies' names, for their download buttons before a build comes back with them. */
  bodies(values: Params): string[];
  /** The files lie as they print; the preview turns them over when they print upside down. */
  turnOver: boolean;
  /** Where the camera looks from, Z up. */
  view: [number, number, number];
}

export const kinds: KindInfo[] = [
  {
    id: 'drawer',
    title: 'Drawer label',
    summary: 'A U-shaped clip that hangs over the top edge of a drawer front, its wording on top.',
    stem: 'drawer-label',
    hint: 'Load both files together as one object, one filament each. They lie text face down, as they print: no supports. Make the inlay depth a multiple of your layer height.',
    bodies: () => ['Label', 'Text'],
    turnOver: true,
    view: [0.95, -1.05, 0.95],
  },
  {
    id: 'keyring',
    title: 'Keyring',
    summary: 'A flat tag with a pointed end and a ring hole, its wording on the front and, if you like, the back.',
    stem: 'keyring',
    hint: 'Load the files together as one object: the body in one filament, the text in another. It prints flat, front up, back text on the bed: no supports. Make the inlay depth a multiple of your layer height.',
    bodies: (values) => (Number(values.back) ? ['Body', 'Front text', 'Back text'] : ['Body', 'Text']),
    turnOver: false,
    view: [0.3, -0.85, 1.35],
  },
];

export function kindInfo(id: string): KindInfo | undefined {
  return kinds.find((k) => k.id === id);
}
