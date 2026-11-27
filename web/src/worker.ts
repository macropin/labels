// The geometry worker. Loads the OpenCascade kernel and the fonts, then builds
// a label of any kind on request and returns each of its bodies as an STL
// file, or all of them in one STEP. Everything here runs off the page's main
// thread: a build can take a second or more.

import {
  exportAssemblySTEP,
  exportSTL,
  getBounds,
  measureVolume,
  OcctWasmAdapter,
  registerKernel,
  unwrap,
  type Shape3D,
} from 'brepjs';
import { OcctKernel } from 'occt-wasm';
import kernelUrl from 'occt-wasm/dist/occt-wasm.wasm?url';

import { fonts } from '../../src/fonts.js';
import { registerFont } from '../../src/typeset.js';
import { isKind, labels, type Built as Design } from '../../src/labels.js';
import { DesignError, type Expected } from '../../src/params.js';
import { fontUrl } from './fonts.js';
import type { BuildRequest, BuiltBody, Catalogue, WorkerMessage } from './protocol.js';

function send(message: WorkerMessage, transfer: Transferable[] = []): void {
  postMessage(message, { transfer });
}

// The forms first, so the page can draw them while the kernel downloads.
send({
  type: 'catalogue',
  catalogue: {
    kinds: Object.fromEntries(
      Object.entries(labels).map(([kind, module]) => [
        kind,
        {
          defaults: { ...module.defaults },
          schema: Object.fromEntries(
            Object.entries(module.schema).filter((entry): entry is [string, NonNullable<(typeof entry)[1]>] =>
              Boolean(entry[1]),
            ),
          ),
        },
      ]),
    ),
  } satisfies Catalogue,
});

const ready: Promise<boolean> = Promise.all([loadKernel(), loadFonts()]).then(
  ([ms]) => {
    send({ type: 'ready', ms });
    return true;
  },
  (error: unknown) => {
    send({
      type: 'unavailable',
      message: `The geometry kernel didn't start in this browser: ${describe(error)}`,
    });
    return false;
  },
);

async function loadKernel(): Promise<number> {
  const started = performance.now();
  const wasm = await fetchKernel();
  const kernel = await OcctKernel.init({ wasm });
  registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
  return performance.now() - started;
}

async function loadFonts(): Promise<void> {
  await Promise.all(
    fonts.map(async (info) => {
      const response = await fetch(fontUrl(info.file));
      if (!response.ok) throw new Error(`${info.file} didn't download: HTTP ${response.status}`);
      await registerFont(info.value, await response.arrayBuffer());
    }),
  );
}

// ---------------------------------------------------------------------------
// The kernel download
// ---------------------------------------------------------------------------

/** Cache Storage holds the kernel across visits; its URL carries a content hash. */
const CACHE = 'occt-wasm';

async function openCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE);
  } catch {
    return undefined; // no Cache Storage here: an insecure origin, or storage blocked
  }
}

async function fetchKernel(): Promise<ArrayBuffer> {
  const url = new URL(kernelUrl, location.href).href;
  const cache = await openCache();
  try {
    const hit = await cache?.match(url);
    if (hit) return await hit.arrayBuffer();
  } catch {
    // fall through to the network
  }

  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`download failed: HTTP ${response.status}`);
  }

  // Read it in chunks to report progress. Content-Length counts compressed
  // bytes when it is served compressed, so measure against the file's own size.
  const total = __KERNEL_BYTES__;
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let reported = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (performance.now() - reported > 100) {
      send({ type: 'loading', loaded, total });
      reported = performance.now();
    }
  }
  send({ type: 'loading', loaded, total });

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (cache) {
    try {
      // Drop any earlier kernel, then keep this one.
      for (const key of await cache.keys()) if (key.url !== url) await cache.delete(key);
      await cache.put(
        url,
        new Response(bytes.slice(), { headers: { 'Content-Type': 'application/wasm' } }),
      );
    } catch {
      // Not cached: the next visit downloads it again.
    }
  }
  return bytes.buffer;
}

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------

interface Built {
  key: string;
  /** Each of the design's bodies, built, in the same order. */
  shapes: Shape3D[];
  design: Design;
  warning: string | undefined;
}

/** The last label built, so asking for its STEP doesn't build it again. */
let last: Built | undefined;

onmessage = async (event: MessageEvent<BuildRequest>) => {
  const request = event.data;
  if (!(await ready)) {
    send({
      type: 'failed',
      id: request.id,
      design: false,
      message: 'The geometry kernel is not available in this browser.',
    });
    return;
  }
  await handle(request);
};

function build(kind: string, params: BuildRequest['params']): Built {
  const key = JSON.stringify([kind, params]);
  if (last?.key === key) return last;
  if (!isKind(kind)) throw new Error(`there is no kind of label called ${kind}`);
  const module = labels[kind];
  const built = module.design({ ...module.defaults, ...params });
  const shapes = built.bodies.map((body) => body.build());
  let warning: string | undefined;
  for (const [i, body] of built.bodies.entries()) warning ??= check(shapes[i]!, body.expected);
  last = { key, shapes, design: built, warning };
  return last;
}

async function handle(request: BuildRequest): Promise<void> {
  const started = performance.now();
  try {
    const built = build(request.kind, request.params);
    const { bodies } = built.design;

    if (request.type === 'step') {
      const colours = request.colours ?? { body: '#f2f2ee', text: '#1d1f24' };
      const blob = unwrap(
        exportAssemblySTEP(
          bodies.map((body, i) => ({ shape: built.shapes[i]!, name: body.name, color: colours[body.filament] })),
          { unit: 'MM' },
        ),
      );
      const file = await blob.arrayBuffer();
      send({ type: 'step', id: request.id, file }, [file]);
      return;
    }

    const stl = async (shape: Shape3D) => (await unwrap(exportSTL(shape, { binary: true })).arrayBuffer());
    const files = await Promise.all(built.shapes.map(stl));
    const out: BuiltBody[] = bodies.map((body, i) => ({
      id: body.id,
      name: body.name,
      filament: body.filament,
      file: files[i]!,
    }));
    const { size, capHeight, backCapHeight, notes } = built.design;
    send(
      {
        type: 'built',
        id: request.id,
        ms: performance.now() - started,
        size: { ...size, capHeight, backCapHeight },
        notes: [...notes],
        warning: built.warning,
        bodies: out,
      },
      files,
    );
  } catch (error) {
    const isDesign = error instanceof DesignError;
    send({
      type: 'failed',
      id: request.id,
      design: isDesign,
      message: isDesign
        ? describe(error)
        : `The geometry kernel couldn't build this combination. Try nudging one of the values. (${describe(error)})`,
    });
  }
}

/**
 * Checks a body against its declared intent, as `brep verify --check` does,
 * and words any mismatch for the page.
 */
function check(shape: Shape3D, expected: Expected): string | undefined {
  const volume = unwrap(measureVolume(shape));
  const off = Math.abs(volume - expected.volume) / expected.volume;
  if (off > expected.tolerancePct / 100) {
    return `Its volume is ${(off * 100).toFixed(1)}% off what its design predicts. Check it in your slicer before printing.`;
  }
  const bounds = getBounds(shape);
  for (const [name, value] of Object.entries(expected.bounds)) {
    const actual = bounds[name as keyof typeof bounds];
    if (Math.abs(actual - value) > 0.01) {
      return `Its size is off what its design predicts. Check it in your slicer before printing.`;
    }
  }
  return undefined;
}

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
