/**
 * Loads the fonts from fonts/ for the brep CLI and the scripts. Node only: the
 * web generator fetches the same files instead (web/src/worker.ts).
 */
import { readFile } from 'node:fs/promises';

import { fonts } from './fonts.js';
import { isRegistered, registerFont } from './typeset.js';

export async function registerFontsFromDisk(): Promise<void> {
  for (const info of fonts) {
    if (isRegistered(info.value)) continue;
    const bytes = await readFile(new URL(`../fonts/${info.file}`, import.meta.url));
    await registerFont(info.value, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  }
}
