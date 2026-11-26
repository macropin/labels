/**
 * The drawer label's clip: the U, with the text's pocket cut into its top
 * face. See ./label.ts, which builds both bodies; this is the brep CLI's entry
 * to the first, at the defaults.
 */
import { registerFontsFromDisk } from './fonts-node.js';
import { defaults, design } from './label.js';

await registerFontsFromDisk();

const standard = design(defaults);

export default function labelBody() {
  return standard.body();
}

export const expected = standard.expected.body;
