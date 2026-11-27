#!/usr/bin/env node
// Builds each kind of label at the limits of every setting the online
// generator lets a user change, and checks each build as `make verify` does:
// valid solids that match their declared intent. Every body, the label's own
// and its text, each time.
//
//   node scripts/sweep-params.mjs [drawer|keyring]
//
// For each setting in the label's `schema`, it builds with that setting at its
// minimum and at its maximum, everything else at its defaults; a toggle's range
// is off and on. A choice is built with each of its options, and under each
// option (and each combination of the choices) every setting that applies is
// swept as above. So is any setting that others depend on, through `when`. The
// text's samples are built under each combination too.
//
// A limit the default text can't be built at, such as the shortest fixed
// length, is built again with the part's `sweepFallback`: the least text there
// is. Text is the user's to fit, and the page says why it doesn't; the limit
// fails only if even that is refused. Anything else refused (a DesignError)
// means the range in the schema is too wide.
//
// Unlike `make verify` this runs in one process, on one kernel, checking with
// brepjs-cad's own `evaluateExpected`: the drawer label's few hundred builds
// take a minute or two, the keyring's few hundred more about five.

import './ts-hooks.mjs';

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { getBounds, getSolids, isValid, measureVolume, OcctWasmAdapter, registerKernel, unwrap } from 'brepjs';
import { evaluateExpected } from 'brepjs-cad';
import { OcctKernel } from 'occt-wasm';

const require = createRequire(import.meta.url);
const wasm = readFileSync(require.resolve('occt-wasm/dist/occt-wasm.wasm'));
const kernel = await OcctKernel.init({ wasm: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) });
registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));

const { applies, DesignError } = await import('../src/params.ts');
const { registerFontsFromDisk } = await import('../src/fonts-node.ts');
const { labels } = await import('../src/labels.ts');
await registerFontsFromDisk();

const only = process.argv[2];
if (only && !(only in labels)) {
  console.error(`there is no kind of label called ${only}: ${Object.keys(labels).join(', ')}`);
  process.exit(2);
}

let failed = 0;
let total = 0;
let fellBack = 0;
for (const [kind, label] of Object.entries(labels)) {
  if (only && kind !== only) continue;
  sweep(kind, label);
}

/** Builds one kind of label at every limit, and checks every body. */
function sweep(kind, label) {
  const { defaults, schema, sweepFallback } = label;
  const entries = Object.entries(schema).filter(([, spec]) => spec);

  // Every combination of the choices' options, and of the values of settings
  // others depend on.
  const dependedOn = new Set(entries.flatMap(([, s]) => Object.keys(s.when ?? {})));
  const optionsOf = (spec) => (spec.kind === 'choice' ? spec.options.map((o) => o.value) : [spec.min, spec.max]);
  const contextNames = entries
    .filter(([name, s]) => s.kind === 'choice' || (dependedOn.has(name) && s.kind !== 'text'))
    .map(([name]) => name);
  let contexts = [{}];
  for (const name of contextNames) {
    const spec = schema[name];
    contexts = contexts.flatMap((context) =>
      applies(spec, { ...defaults, ...context }) ? optionsOf(spec).map((v) => ({ ...context, [name]: v })) : [context],
    );
  }

  /** Each case: the overrides, and whether it may fall back to the least text. */
  const cases = [];
  for (const context of contexts) {
    cases.push({ overrides: context, fallback: false });
    const values = { ...defaults, ...context };
    for (const [name, spec] of entries) {
      if (contextNames.includes(name) || !applies(spec, values)) continue;
      if (spec.kind === 'text') {
        for (const sample of spec.samples) cases.push({ overrides: { ...context, [name]: sample }, fallback: false });
        continue;
      }
      cases.push({ overrides: { ...context, [name]: spec.min }, fallback: true });
      cases.push({ overrides: { ...context, [name]: spec.max }, fallback: true });
    }
  }

  console.log(`sweep ${kind}: ${cases.length} labels`);
  total += cases.length;

  for (const { overrides, fallback } of cases) {
    const name = Object.entries(overrides)
      .map(([k, v]) => `${k} = ${typeof v === 'string' ? JSON.stringify(v) : v}`)
      .join(', ');
    let result = attempt(overrides);
    if (result.refused && fallback) {
      const first = result.refused;
      result = attempt({ ...overrides, ...sweepFallback });
      if (result.ok) {
        fellBack++;
        console.log(`  ok    ${name || 'defaults'}  (with the least text: ${first})`);
        continue;
      }
    }
    if (result.ok) {
      console.log(`  ok    ${name || 'defaults'}`);
    } else {
      failed++;
      console.log(`  FAIL  ${name || 'defaults'}\n        ${result.refused ?? result.why}`);
    }
  }

  /** Builds the label with `overrides` and checks each of its bodies. */
  function attempt(overrides) {
    let built;
    try {
      built = label.design({ ...defaults, ...overrides });
    } catch (error) {
      if (error instanceof DesignError) return { ok: false, refused: error.message };
      return { ok: false, why: String(error) };
    }
    const problems = [];
    for (const body of built.bodies) {
      const which = body.id;
      try {
        const shape = body.build();
        const solids = getSolids(shape);
        // The label's own body is one piece; its text is a solid per outline.
        if (body.filament === 'body' && solids.length !== 1) problems.push(`${which}: ${solids.length} solids`);
        if (!isValid(shape) || solids.some((s) => !isValid(s))) problems.push(`${which}: not a valid solid`);
        const measured = { volume: unwrap(measureVolume(shape)), bounds: getBounds(shape) };
        for (const a of evaluateExpected(body.expected, measured)) {
          if (!a.passed) problems.push(`${which} ${a.name}: expected ${round(a.expected)}, got ${round(a.actual)}`);
        }
      } catch (error) {
        if (error instanceof DesignError) return { ok: false, refused: error.message };
        problems.push(`${which}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return problems.length ? { ok: false, why: problems.join('; ') } : { ok: true };
  }
}

function round(v) {
  return typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
}

// Every character the fonts cover, alone, in each typeface: some glyphs carry
// degenerate outlines (./src/typeset.ts, `tidy`), so check each traces into a
// valid solid of the area its outline encloses.
const { fonts } = await import('../src/fonts.ts');
const { layout } = await import('../src/typeset.ts');
const { drawText } = await import('brepjs');
const charset = [];
for (let c = 0x21; c <= 0xff; c++) if (c < 0x7f || c > 0xa0) charset.push(String.fromCharCode(c));
charset.push(...'€ŠšŽžŒœŸ'); // ISO 8859-15's additions
for (const info of fonts) {
  const bad = [];
  for (const c of charset) {
    try {
      const lay = layout(c, info.value, 10);
      const solid = drawText(c, { fontSize: lay.fontSize, fontFamily: lay.family }).sketchOnPlane('XY').extrude(1);
      const off = Math.abs(unwrap(measureVolume(solid)) - lay.area) / lay.area;
      if (!isValid(solid) || off > 0.005) bad.push(`“${c}” (${(off * 100).toFixed(2)}% off)`);
    } catch (error) {
      bad.push(`“${c}” (${error instanceof Error ? error.message : error})`);
    }
  }
  if (bad.length) {
    failed++;
    console.log(`  FAIL  ${info.label}: ${bad.length} of ${charset.length} characters\n        ${bad.join(', ').slice(0, 400)}`);
  } else {
    console.log(`  ok    ${info.label}: all ${charset.length} characters`);
  }
}

if (failed) {
  console.error(`sweep: ${failed} of ${total} labels, or typefaces, failed`);
  process.exit(1);
}
console.log(
  `sweep: every limit builds and verifies${fellBack ? ` (${fellBack} with the least text, as the default text doesn't fit them)` : ''}`,
);
