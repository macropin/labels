// The page: type the label's text, change its dimensions, preview it and
// download its two bodies. Every label, at its defaults too, is built in
// ./worker.ts.

import './style.css';

import { fonts } from '../../src/fonts.js';
import {
  applies,
  on,
  type ChoiceSpec,
  type DimensionSpec,
  type ParamSpec,
  type TextSpec,
  type ToggleSpec,
  type Value,
} from '../../src/params.js';
import { fontUrl } from './fonts.js';
import type { BuildRequest, BuiltSize, Catalogue, Params, WorkerMessage } from './protocol.js';
import { Viewer, type Measured } from './viewer.js';

/** Wait this long after the last change before building. */
const SETTLE_MS = 250;

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing from index.html`);
  return found as T;
}

const ui = {
  form: element<HTMLFormElement>('params'),
  body: element<HTMLAnchorElement>('download-body'),
  text: element<HTMLAnchorElement>('download-text'),
  step: element<HTMLButtonElement>('download-step'),
  reset: element<HTMLButtonElement>('reset'),
  copy: element<HTMLButtonElement>('copy-link'),
  status: element('status'),
  notes: element<HTMLUListElement>('notes'),
  readout: element('readout'),
  resetView: element<HTMLButtonElement>('reset-view'),
  overlay: element('preview-overlay'),
  kernel: element('kernel-status'),
  colourBody: element<HTMLInputElement>('colour-body'),
  colourText: element<HTMLInputElement>('colour-text'),
};

// ---------------------------------------------------------------------------
// The typefaces, so the choices and the text box show in their own faces
// ---------------------------------------------------------------------------

const faceName = (value: number) => `label-face-${value}`;
for (const info of fonts) {
  const face = new FontFace(faceName(info.value), `url(${fontUrl(info.file)})`);
  document.fonts.add(face);
  void face.load().catch(() => undefined); // the system font stands in
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/** The defaults and schema, once the worker has sent them. */
let catalogue: Catalogue | undefined;

/** The values changed from their defaults. */
let changes: Params = {};

type KernelState =
  | { state: 'loading'; loaded: number; total: number }
  | { state: 'ready' }
  | { state: 'unavailable'; message: string };
let kernel: KernelState = { state: 'loading', loaded: 0, total: __KERNEL_BYTES__ };

/** What the preview and the download links show: the label at one set of values. */
let shown: { key: string; measured: Measured } | undefined;

/** The length last framed, so the camera only moves for a big change. */
let framedLength: number | undefined;

function values(): Params {
  return { ...(catalogue?.defaults ?? {}), ...changes };
}

/** The changes that apply as the label stands: not a fixed length, once it fits its text. */
function liveChanges(): Params {
  if (!catalogue) return changes;
  const all = values();
  return Object.fromEntries(
    Object.entries(changes).filter(([name]) => {
      const spec = catalogue!.schema[name];
      return spec !== undefined && applies(spec, all);
    }),
  );
}

function stateKey(): string {
  return JSON.stringify(sorted(liveChanges()));
}

function sorted(params: Params): Params {
  return Object.fromEntries(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)));
}

const same = (a: Value, b: Value) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b;

// ---------------------------------------------------------------------------
// The URL: #text=M4%20SCREWS&textHeight=8&...
// ---------------------------------------------------------------------------

function readHash(): void {
  const query = location.hash.slice(1).replace(/^\?/, '');
  const read: Params = {};
  for (const [name, raw] of new URLSearchParams(query)) read[name] = raw;
  changes = read;
  if (catalogue) tidyChanges();
}

function writeHash(): void {
  const query = new URLSearchParams(
    Object.entries(sorted(changes)).map(([name, value]) => [name, String(value)]),
  ).toString();
  history.replaceState(null, '', query ? `#${query}` : location.pathname + location.search);
}

/**
 * Drops values the label doesn't take or that equal their defaults, and
 * clamps the rest into range: a link may have been edited by hand.
 */
function tidyChanges(): void {
  if (!catalogue) return;
  const next: Params = {};
  for (const [name, raw] of Object.entries(changes)) {
    const spec = catalogue.schema[name];
    const fallback = catalogue.defaults[name];
    if (!spec || fallback === undefined) continue;
    let value: Value;
    if (spec.kind === 'text') {
      value = String(raw).slice(0, spec.maxLength);
    } else {
      const number = Number(raw);
      if (raw === '' || !Number.isFinite(number)) continue;
      if (spec.kind === 'choice') {
        value = spec.options.some((o) => same(o.value, number)) ? number : fallback;
      } else {
        value = Math.min(spec.max, Math.max(spec.min, number));
        if (spec.kind === 'toggle') value = on(value) ? 1 : 0;
      }
    }
    if (!same(value, fallback)) next[name] = value;
  }
  changes = next;
}

// ---------------------------------------------------------------------------
// The worker
// ---------------------------------------------------------------------------

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

let nextId = 1;
/** The preview build the worker is on, and the newest one waiting behind it. */
let previewInFlight: { id: number; key: string } | undefined;
let previewWanted: { key: string; request: BuildRequest } | undefined;
/** STEP builds waiting on the worker, by request id, with the file name to save as. */
const stepRequests = new Map<number, string>();

worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const message = event.data;
  switch (message.type) {
    case 'catalogue':
      catalogue = message.catalogue;
      tidyChanges();
      renderForm();
      refresh();
      break;
    case 'loading':
      kernel = { state: 'loading', loaded: message.loaded, total: message.total };
      renderKernel();
      break;
    case 'ready':
      kernel = { state: 'ready' };
      renderKernel();
      pump();
      break;
    case 'unavailable':
      kernel = { state: 'unavailable', message: message.message };
      renderKernel();
      refresh();
      break;
    case 'step': {
      const name = stepRequests.get(message.id);
      stepRequests.delete(message.id);
      if (name) save(new Blob([message.file], { type: 'model/step' }), name);
      ui.step.disabled = false;
      break;
    }
    case 'built':
      if (previewInFlight?.id === message.id) {
        const { key } = previewInFlight;
        previewInFlight = undefined;
        if (key === stateKey()) showBuilt(message, key);
      }
      pump();
      break;
    case 'failed':
      if (stepRequests.delete(message.id)) {
        ui.step.disabled = false;
        setStatus('error', message.message);
        break;
      }
      if (previewInFlight?.id === message.id) {
        const { key } = previewInFlight;
        previewInFlight = undefined;
        if (key === stateKey()) showFailure(message.message);
      }
      pump();
      break;
  }
};

worker.onerror = (event) => {
  kernel = { state: 'unavailable', message: event.message || 'the geometry worker failed to start' };
  renderKernel();
  refresh();
};

/** Sends the newest wanted preview build, once the worker is free and the kernel ready. */
function pump(): void {
  if (previewInFlight || !previewWanted || kernel.state !== 'ready') return;
  const { key, request } = previewWanted;
  previewWanted = undefined;
  if (key !== stateKey()) return; // superseded while waiting
  previewInFlight = { id: request.id, key };
  worker.postMessage(request);
  setStatus('busy', 'Building…');
}

function requestPreview(): void {
  const request: BuildRequest = { type: 'stl', id: nextId++, params: liveChanges() };
  previewWanted = { key: stateKey(), request };
  if (kernel.state === 'unavailable') {
    showFailure(`${kernel.message} You can still build the files from source, as the README describes.`);
    return;
  }
  if (kernel.state === 'loading') setStatus('busy', 'Waiting for the geometry kernel to load…');
  pump();
}

// ---------------------------------------------------------------------------
// Showing the label
// ---------------------------------------------------------------------------

const viewer = new Viewer(element('viewer'));
const objectUrls: string[] = [];
let refreshTimer: number | undefined;

/** Shows the label as it now stands, after a short settle for edits in progress. */
function refresh(settle = false): void {
  clearTimeout(refreshTimer);
  if (settle) {
    refreshTimer = window.setTimeout(() => refresh(false), SETTLE_MS);
    return;
  }
  writeHash();
  const key = stateKey();
  if (shown?.key === key) return;
  setDownloads(undefined);
  // Until the worker sends the catalogue, the label's dimensions aren't known.
  if (catalogue) requestPreview();
  else setStatus('busy', 'Starting the generator…');
}

function showBuilt(message: Extract<WorkerMessage, { type: 'built' }>, key: string): void {
  const frame = framedLength === undefined || Math.abs(message.size.length - framedLength) > framedLength * 0.25;
  if (frame) framedLength = message.size.length;
  const measured = viewer.show(message.body, message.text, frame);
  shown = { key, measured };
  ui.readout.textContent = readout(message.size);

  for (const url of objectUrls.splice(0)) URL.revokeObjectURL(url);
  const body = URL.createObjectURL(new Blob([message.body], { type: 'model/stl' }));
  const text = URL.createObjectURL(new Blob([message.text], { type: 'model/stl' }));
  objectUrls.push(body, text);
  setDownloads({ body, text });

  setNotes(message.notes);
  if (message.warning) setStatus('warning', message.warning);
  else setStatus('done', `Built in ${(message.ms / 1000).toFixed(1)} s.`);
}

function readout(size: BuiltSize): string {
  const mm = (v: number) => v.toFixed(1);
  return `${mm(size.length)} × ${mm(size.width)} × ${mm(size.height)} mm · text ${mm(size.capHeight)} mm`;
}

function showFailure(message: string): void {
  shown = undefined;
  viewer.clear();
  ui.readout.textContent = '';
  setDownloads(undefined);
  setNotes([]);
  setStatus('error', message);
}

/** Points the STL links at their files, or disables them. */
function setDownloads(urls: { body: string; text: string } | undefined): void {
  for (const [link, which] of [
    [ui.body, 'body'],
    [ui.text, 'text'],
  ] as const) {
    if (urls) {
      link.href = urls[which];
      link.download = `${fileStem()}-${which === 'body' ? 'label' : 'text'}.stl`;
      link.removeAttribute('aria-disabled');
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
    }
  }
  ui.step.disabled = !urls;
}

/** The label's name, from its text: m4-screws. */
function fileStem(): string {
  const text = String(values().text ?? '');
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `drawer-label-${slug || 'text'}`;
}

ui.step.addEventListener('click', () => {
  const name = `${fileStem()}.step`;
  const request: BuildRequest = {
    type: 'step',
    id: nextId++,
    params: liveChanges(),
    colours: { body: ui.colourBody.value, text: ui.colourText.value },
  };
  stepRequests.set(request.id, name);
  ui.step.disabled = true;
  setStatus('busy', 'Writing the STEP file…');
  worker.postMessage(request);
});

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  setStatus('done', `Saved ${name}.`);
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

function setStatus(kind: 'busy' | 'done' | 'warning' | 'error', text: string): void {
  const sentence = /[.…!?)%]$/.test(text) ? text : `${text}.`;
  ui.status.dataset.kind = kind;
  ui.status.textContent = sentence;
  // Over the preview too, where the eye is, while it's busy or has nothing to show.
  const overlay = kind === 'busy' || kind === 'error';
  ui.overlay.hidden = !overlay;
  ui.overlay.dataset.kind = kind;
  ui.overlay.textContent = overlay ? sentence : '';
}

function setNotes(notes: readonly string[]): void {
  ui.notes.replaceChildren(
    ...notes.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }),
  );
  ui.notes.hidden = notes.length === 0;
}

function renderKernel(): void {
  const mb = (bytes: number) => (bytes / 1e6).toFixed(1);
  ui.kernel.dataset.state = kernel.state;
  switch (kernel.state) {
    case 'loading':
      ui.kernel.textContent =
        kernel.loaded > 0
          ? `Geometry kernel: loading, ${mb(kernel.loaded)} of ${mb(kernel.total)} MB`
          : 'Geometry kernel: starting';
      if (previewWanted) {
        setStatus('busy', `Loading the geometry kernel: ${Math.round((100 * kernel.loaded) / kernel.total)}%`);
      }
      break;
    case 'ready':
      ui.kernel.textContent = 'Geometry kernel: ready';
      break;
    case 'unavailable':
      ui.kernel.textContent = 'Geometry kernel: unavailable in this browser';
      renderForm(); // disabled: nothing can be built
      break;
  }
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

function renderForm(): void {
  ui.reset.disabled = Object.keys(changes).length === 0;
  if (!catalogue) {
    ui.form.replaceChildren(note('Loading the settings…'));
    return;
  }
  const disabled = kernel.state === 'unavailable';

  // A section per group, in the order the schema first names each. Every field
  // is drawn; those that don't apply to the label as it stands are hidden, and
  // shown again as other values change, without redrawing what's in use.
  const groups = new Map<string, [string, ParamSpec][]>();
  for (const entry of Object.entries(catalogue.schema)) {
    const group = entry[1].group ?? 'Dimensions';
    groups.set(group, [...(groups.get(group) ?? []), entry]);
  }
  const defaults = catalogue.defaults;
  ui.form.replaceChildren(
    ...[...groups].map(([legend, entries]) => fieldset(legend, entries, defaults, disabled)),
  );
  showApplicable();
}

/** Hides the fields that don't apply as the label stands, and any section left empty. */
function showApplicable(): void {
  if (!catalogue) return;
  const all = values();
  for (const row of ui.form.querySelectorAll<HTMLElement>('.field[data-param]')) {
    const spec = catalogue.schema[row.dataset.param!];
    row.hidden = spec !== undefined && !applies(spec, all);
  }
  for (const set of ui.form.querySelectorAll<HTMLFieldSetElement>('fieldset')) {
    set.hidden = set.querySelector('.field:not([hidden])') === null;
  }
  // The text box shows the chosen typeface.
  const input = ui.form.querySelector<HTMLInputElement>('#param-text');
  if (input) input.style.fontFamily = `${faceName(Number(all.font ?? 0))}, var(--font)`;
}

function note(text: string): HTMLElement {
  const p = document.createElement('p');
  p.className = 'note';
  p.textContent = text;
  return p;
}

function fieldset(legend: string, entries: [string, ParamSpec][], defaults: Params, disabled: boolean): HTMLElement {
  const set = document.createElement('fieldset');
  set.disabled = disabled;
  const title = document.createElement('legend');
  title.textContent = legend;
  set.append(title, ...entries.map(([name, spec]) => field(name, spec, defaults[name] ?? 0)));
  return set;
}

function field(name: string, spec: ParamSpec, fallback: Value): HTMLElement {
  const row =
    spec.kind === 'text'
      ? textField(name, spec, String(fallback))
      : spec.kind === 'toggle'
        ? toggleField(name, spec, Number(fallback))
        : spec.kind === 'choice'
          ? choiceField(name, spec, Number(fallback))
          : dimensionField(name, spec, Number(fallback));
  row.dataset.param = name;
  return row;
}

/** Sets a value, dropping it once it's back to its default. */
function setValue(name: string, next: Value, fallback: Value): void {
  const updated = { ...changes };
  if (same(next, fallback)) delete updated[name];
  else updated[name] = next;
  changes = updated;
  ui.reset.disabled = Object.keys(changes).length === 0;
  // Other fields may now apply, or stop applying.
  showApplicable();
  refresh(true);
}

/** A line of text. */
function textField(name: string, spec: TextSpec, fallback: string): HTMLElement {
  const id = `param-${name}`;
  const value = String(changes[name] ?? fallback);
  const row = document.createElement('div');
  row.className = 'field field-text';
  row.dataset.changed = String(value !== fallback);
  row.innerHTML = `
    <div class="field-head"><label class="field-name" for="${id}"></label></div>
    <input type="text" id="${id}" class="text-input" autocomplete="off" spellcheck="false">
    <p class="help"></p>`;
  row.querySelector('label')!.textContent = spec.label;
  row.querySelector('.help')!.textContent = spec.help ?? '';
  const input = row.querySelector('input')!;
  input.value = value;
  input.maxLength = spec.maxLength;
  input.placeholder = spec.placeholder ?? '';
  input.addEventListener('input', () => {
    row.dataset.changed = String(input.value !== fallback);
    setValue(name, input.value, fallback);
  });
  return row;
}

/** A row of options, for a choice between forms of a feature. */
function choiceField(name: string, spec: ChoiceSpec, fallback: number): HTMLElement {
  const value = Number(changes[name] ?? fallback);
  const row = document.createElement('div');
  row.className = 'field';
  row.dataset.changed = String(!same(value, fallback));
  row.innerHTML = `
    <div class="field-head"><span class="field-name" id="label-${name}"></span></div>
    <div class="segmented" role="radiogroup" aria-labelledby="label-${name}"></div>
    <p class="help"></p>`;
  row.querySelector('.field-name')!.textContent = spec.label;
  row.querySelector('.help')!.textContent = spec.help ?? '';
  row.querySelector('.segmented')!.append(
    ...spec.options.map((option) => {
      const label = document.createElement('label');
      label.innerHTML = `<input type="radio" name="param-${name}"><span></span>`;
      const input = label.querySelector('input')!;
      input.value = String(option.value);
      input.checked = same(option.value, value);
      const span = label.querySelector('span')!;
      span.textContent = option.label;
      // Each typeface in its own face.
      if (name === 'font') span.style.fontFamily = `${faceName(option.value)}, var(--font)`;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        row.dataset.changed = String(!same(option.value, fallback));
        setValue(name, option.value, fallback);
      });
      return label;
    }),
  );
  return row;
}

/** A switch, for a feature the label can leave off. */
function toggleField(name: string, spec: ToggleSpec, fallback: number): HTMLElement {
  const id = `param-${name}`;
  const value = Number(changes[name] ?? fallback);
  const row = document.createElement('div');
  row.className = 'field';
  row.dataset.changed = String(!same(value, fallback));
  row.innerHTML = `
    <label class="switch" for="${id}">
      <input type="checkbox" role="switch" id="${id}">
      <span class="switch-track" aria-hidden="true"></span>
      <span class="switch-label field-name"></span>
    </label>
    <p class="help"></p>`;
  const input = row.querySelector('input')!;
  input.checked = on(value);
  row.querySelector('.switch-label')!.textContent = spec.label;
  row.querySelector('.help')!.textContent = spec.help ?? '';
  input.addEventListener('change', () => {
    const next = input.checked ? 1 : 0;
    row.dataset.changed = String(!same(next, fallback));
    setValue(name, next, fallback);
  });
  return row;
}

/** A slider and a number box, for a dimension within its range. */
function dimensionField(name: string, spec: DimensionSpec, fallback: number): HTMLElement {
  const id = `param-${name}`;
  const value = Number(changes[name] ?? fallback);
  const row = document.createElement('div');
  row.className = 'field';
  row.dataset.changed = String(!same(value, fallback));
  row.innerHTML = `
    <div class="field-head">
      <label class="field-name" for="${id}"></label>
      <button type="button" class="field-reset" title="Back to the default">default <span></span></button>
    </div>
    <div class="field-inputs">
      <input type="range" aria-hidden="true" tabindex="-1">
      <span class="number"><input type="number" id="${id}" inputmode="decimal"><span class="unit"></span></span>
    </div>
    <p class="help"></p>
    <p class="field-error" hidden></p>`;
  const [range, number] = row.querySelectorAll('input') as unknown as [HTMLInputElement, HTMLInputElement];
  row.querySelector('label')!.textContent = spec.label;
  // A count has no unit, and takes whole numbers only.
  const unit = spec.unit ? ` ${spec.unit}` : '';
  const whole = !spec.unit && spec.step === 1;
  row.querySelector('.unit')!.textContent = spec.unit;
  row.querySelector('.field-reset span')!.textContent = `${format(fallback)}${unit}`;
  const help = row.querySelector<HTMLElement>('.help')!;
  help.textContent = `${spec.help ?? ''} ${format(spec.min)}–${format(spec.max)}${unit}.`.trim();
  const error = row.querySelector<HTMLElement>('.field-error')!;
  for (const input of [range, number]) {
    input.min = String(spec.min);
    input.max = String(spec.max);
    input.step = String(spec.step);
    input.value = String(value);
  }

  const set = (next: number) => {
    row.dataset.changed = String(!same(next, fallback));
    setValue(name, next, fallback);
  };

  range.addEventListener('input', () => {
    number.value = range.value;
    error.hidden = true;
    number.removeAttribute('aria-invalid');
    set(Number(range.value));
  });
  number.addEventListener('input', () => {
    const next = Number(number.value);
    const valid =
      number.value !== '' &&
      Number.isFinite(next) &&
      next >= spec.min &&
      next <= spec.max &&
      (!whole || Number.isInteger(next));
    error.hidden = valid;
    if (valid) number.removeAttribute('aria-invalid');
    else number.setAttribute('aria-invalid', 'true');
    error.textContent = `${whole ? 'A whole number b' : 'B'}etween ${format(spec.min)} and ${format(spec.max)}${unit}.`;
    if (!valid) return;
    range.value = number.value;
    set(next);
  });
  row.querySelector('.field-reset')!.addEventListener('click', () => {
    range.value = number.value = String(fallback);
    error.hidden = true;
    number.removeAttribute('aria-invalid');
    set(fallback);
  });
  return row;
}

const format = (v: number) => String(Math.round(v * 1000) / 1000);

// ---------------------------------------------------------------------------
// Colours: for the preview and the STEP file only, so kept in this browser
// ---------------------------------------------------------------------------

const COLOURS = 'drawerlabels:colours';

function loadColours(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(COLOURS) ?? 'null') as { body?: string; text?: string } | null;
    const hex = /^#[0-9a-f]{6}$/i;
    if (saved?.body && hex.test(saved.body)) ui.colourBody.value = saved.body;
    if (saved?.text && hex.test(saved.text)) ui.colourText.value = saved.text;
  } catch {
    // storage blocked: the defaults stand
  }
  viewer.colours(ui.colourBody.value, ui.colourText.value);
}

for (const input of [ui.colourBody, ui.colourText]) {
  input.addEventListener('input', () => {
    viewer.colours(ui.colourBody.value, ui.colourText.value);
    try {
      localStorage.setItem(COLOURS, JSON.stringify({ body: ui.colourBody.value, text: ui.colourText.value }));
    } catch {
      // not kept: fine
    }
  });
}

// ---------------------------------------------------------------------------
// Buttons, and starting up
// ---------------------------------------------------------------------------

ui.reset.addEventListener('click', () => {
  changes = {};
  renderForm();
  refresh();
});

ui.copy.addEventListener('click', async () => {
  writeHash();
  try {
    await navigator.clipboard.writeText(location.href);
    ui.copy.textContent = 'Link copied';
  } catch {
    ui.copy.textContent = 'Copy the address bar';
  }
  setTimeout(() => (ui.copy.textContent = 'Copy link'), 2000);
});

ui.resetView.addEventListener('click', () => viewer.resetView());

for (const link of [ui.body, ui.text]) {
  link.addEventListener('click', (event) => {
    if (link.getAttribute('aria-disabled') === 'true') event.preventDefault();
  });
}

window.addEventListener('hashchange', () => {
  readHash();
  renderForm();
  refresh();
});

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => viewer.theme());

readHash();
loadColours();
renderForm();
renderKernel();
refresh();
