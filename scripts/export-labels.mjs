#!/usr/bin/env node
// Writes the label's two STL files, the clip and its text, for each line of
// text given: the generator's downloads, from source, for a whole set of
// drawers at once.
//
//   node scripts/export-labels.mjs [--name=value ...] [--file=drawers.txt] [--out=dir] "M3 NUTS" "M3 BOLTS"
//
// --name=value sets any of the label's parameters (src/label.ts), the same
// names the generator puts in its links: --textHeight=8 --font=2
// --lengthMode=1 --length=60. --file reads a label a line, skipping blank
// lines and lines starting with #. Each label is checked against its declared
// intent before it's written, as `make verify` checks the defaults.

import './ts-hooks.mjs';

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { exportSTL, getBounds, isValid, measureVolume, OcctWasmAdapter, registerKernel, unwrap } from 'brepjs';
import { evaluateExpected } from 'brepjs-cad';
import { OcctKernel } from 'occt-wasm';

const texts = [];
const overrides = {};
let out = 'out/labels';
for (const arg of process.argv.slice(2)) {
  const option = /^--([A-Za-z]+)=(.*)$/.exec(arg);
  if (!option) {
    texts.push(arg);
    continue;
  }
  const [, name, value] = option;
  if (name === 'out') out = value;
  else if (name === 'file') {
    texts.push(
      ...readFileSync(value, 'utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#')),
    );
  } else overrides[name] = name === 'text' ? value : Number(value);
}
if (overrides.text !== undefined) texts.push(overrides.text);
if (texts.length === 0) {
  console.error('usage: node scripts/export-labels.mjs [--name=value ...] [--file=drawers.txt] "M3 NUTS" ...');
  process.exit(2);
}

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve('occt-wasm/dist/occt-wasm.wasm'));
const kernel = await OcctKernel.init({ wasm: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) });
registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));

const { DesignError } = await import('../src/params.ts');
const { registerFontsFromDisk } = await import('../src/fonts-node.ts');
const { defaults, design, schema } = await import('../src/label.ts');
await registerFontsFromDisk();

for (const name of Object.keys(overrides)) {
  if (!(name in defaults) || name === 'text') continue;
  if (!Number.isFinite(overrides[name])) {
    console.error(`--${name} takes a number`);
    process.exit(2);
  }
  if (!schema[name]) console.warn(`note: ${name} isn't one of the generator's settings, so its range isn't checked`);
}
const unknown = Object.keys(overrides).filter((name) => !(name in defaults));
if (unknown.length) {
  console.error(`unknown settings: ${unknown.join(', ')}. The label takes: ${Object.keys(defaults).join(', ')}`);
  process.exit(2);
}

mkdirSync(out, { recursive: true });
let failed = 0;
for (const text of texts) {
  const stem = `drawer-label-${slug(text)}`;
  try {
    const built = design({ ...defaults, ...overrides, text });
    const files = [];
    for (const [which, suffix] of [
      ['body', 'label'],
      ['text', 'text'],
    ]) {
      const shape = which === 'body' ? built.body() : built.text();
      if (!isValid(shape)) throw new Error(`the ${which} isn't a valid solid`);
      const measured = { volume: unwrap(measureVolume(shape)), bounds: getBounds(shape) };
      const off = evaluateExpected(built.expected[which], measured).filter((a) => !a.passed);
      if (off.length) throw new Error(`the ${which} doesn't match its design: ${off.map((a) => a.name).join(', ')}`);
      const file = join(out, `${stem}-${suffix}.stl`);
      writeFileSync(file, Buffer.from(await unwrap(exportSTL(shape, { binary: true })).arrayBuffer()));
      files.push(file);
    }
    const { length, width, height } = built.size;
    console.log(`  ${text}: ${length.toFixed(1)} × ${width.toFixed(1)} × ${height.toFixed(1)} mm → ${files.join(', ')}`);
    for (const note of built.notes) console.log(`    ${note}`);
  } catch (error) {
    failed++;
    const why = error instanceof DesignError ? error.message : `couldn't build it: ${error instanceof Error ? error.message : error}`;
    console.error(`  ${text}: ${why}`);
  }
}

/** The label's name, from its text: m4-screws. As the generator names its downloads. */
function slug(text) {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'text'
  );
}

if (failed) process.exit(1);
