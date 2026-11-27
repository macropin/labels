/**
 * The keyring label's tag: the double-bevelled outline with its ring hole, the
 * text's pocket cut into its front face. See ./keyring.ts, which builds every
 * body; this is the brep CLI's entry to the first, at the defaults.
 */
import { registerFontsFromDisk } from './fonts-node.js';
import { defaults, design } from './keyring.js';

await registerFontsFromDisk();

const standard = design(defaults);

export default function keyringBody() {
  return standard.body();
}

export const expected = standard.expected.body;
