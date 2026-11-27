/**
 * The keyring label's front text: the inlay that fills the pocket in the
 * tag's front face, flush with it, printed in a second colour. See
 * ./keyring.ts, which builds every body; this is the brep CLI's entry to the
 * front text, at the defaults.
 */
import { registerFontsFromDisk } from './fonts-node.js';
import { defaults, design } from './keyring.js';

await registerFontsFromDisk();

const standard = design(defaults);

export default function keyringText() {
  return standard.text();
}

export const expected = standard.expected.text;
