/**
 * The typefaces a label can be set in.
 *
 * All four are D-DIN, Datto's open-source DIN 1451 (SIL Open Font License 1.1,
 * from the Open Font Library: https://fontlibrary.org/en/font/d-din). The files
 * are in fonts/, unmodified, with the licence.
 *
 * This is the catalogue only, plain data the web page can load without the
 * geometry code. ./typeset.ts loads the fonts and measures text in them.
 */
import { DesignError } from './params.js';

export interface FontInfo {
  /** The `font` parameter's value. */
  readonly value: number;
  readonly label: string;
  /** In fonts/. */
  readonly file: string;
  /** brepjs's registry key. */
  readonly family: string;
}

export const fonts: readonly FontInfo[] = [
  { value: 0, label: 'D-DIN Bold', file: 'D-DIN-Bold.ttf', family: 'd-din-bold' },
  { value: 1, label: 'D-DIN', file: 'D-DIN.ttf', family: 'd-din' },
  { value: 2, label: 'Condensed Bold', file: 'D-DINCondensed-Bold.ttf', family: 'd-din-condensed-bold' },
  { value: 3, label: 'Condensed', file: 'D-DINCondensed.ttf', family: 'd-din-condensed' },
];

export function fontInfo(value: number): FontInfo {
  const info = fonts.find((f) => f.value === value);
  if (!info) throw new DesignError(`There is no font number ${value}`);
  return info;
}
