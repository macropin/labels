/**
 * The keyring label's back text: the inlay that fills the pocket in the face
 * on the bed, mirrored to read once the label is turned over. See
 * ./keyring.ts, which builds every body; this is the brep CLI's entry to the
 * back text, at the defaults with the back's text turned on.
 */
import { registerFontsFromDisk } from './fonts-node.js';
import { defaults, design } from './keyring.js';

await registerFontsFromDisk();

const standard = design({ ...defaults, back: 1 });

export default function keyringBack() {
  return standard.back!();
}

export const expected = standard.expected.back!;
