/**
 * The drawer label's text: the inlay that fills the pocket in the clip's top
 * face, flush with it, printed in a second colour. See ./label.ts, which builds
 * both bodies; this is the brep CLI's entry to the second, at the defaults.
 */
import { registerFontsFromDisk } from './fonts-node.js';
import { defaults, design } from './label.js';

await registerFontsFromDisk();

const standard = design(defaults);

export default function labelText() {
  return standard.text();
}

export const expected = standard.expected.text;
