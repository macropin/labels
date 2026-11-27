// The 3D preview: draws the STL files the user is about to download, the
// label and its text, in their two colours. Renders on demand, not in a loop.
//
// The files lie as they print. A drawer label prints text face down, so the
// preview turns it the right way up, as it sits on a drawer, so the text
// shows; a keyring prints front up, as it is shown.

import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  EdgesGeometry,
  GridHelper,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

/** What the preview reports about the label it shows. */
export interface Measured {
  /** Bounding box, X × Y × Z in mm. */
  size: [number, number, number];
  /** In mm³, from the triangles: the label's own body, and all its text. */
  volume: { body: number; text: number };
}

/** How to show a label. */
export interface ShowOptions {
  /** Move the camera to fit it: on first showing, or when its size changes a lot, not for every edit. */
  frame: boolean;
  /** Turn the files over, from as printed to as used. */
  turnOver: boolean;
  /** Where the camera looks from, Z up. */
  view: readonly [number, number, number];
}

/** One body's file, and which filament it prints in. */
export interface BodyFile {
  file: ArrayBuffer;
  filament: 'body' | 'text';
}

/** Edges sharper than this get drawn as lines. */
const EDGE_ANGLE = 28;

const material = () =>
  new MeshStandardMaterial({
    roughness: 0.55,
    metalness: 0,
    flatShading: true,
    // Pushes the faces back a touch so the edge lines draw over them cleanly.
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

export class Viewer {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(30, 1, 0.5, 20000);
  readonly #controls: OrbitControls;
  readonly #bodyMaterial = material();
  readonly #textMaterial = material();
  readonly #edgeMaterial = new LineBasicMaterial({ transparent: true, opacity: 0.35 });
  /** Turned over, for a label that prints upside down: from as printed to as fitted. */
  readonly #label = new Group();
  /** Looking down on a drawer label from in front of the drawer and off its right end, so the U shows. */
  #view = new Vector3(0.95, -1.05, 0.95).normalize();
  #grid: GridHelper | undefined;
  #gridColours: [string, string] = ['#555', '#333'];
  #pending = false;

  constructor(readonly container: HTMLElement) {
    this.#renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.append(this.#renderer.domElement);

    this.#camera.up.set(0, 0, 1);
    const key = new DirectionalLight(0xffffff, 2.0);
    key.position.set(0.4, 0.6, 1);
    this.#camera.add(key);
    this.#scene.add(
      this.#camera,
      this.#label,
      new HemisphereLight(0xffffff, 0x3a3a44, 1.3),
      new AmbientLight(0xffffff, 0.3),
    );

    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.addEventListener('change', () => this.render());

    new ResizeObserver(() => this.#resize()).observe(container);
    this.theme();
  }

  /** Picks up the page's colours, after a light/dark switch. */
  theme(): void {
    const css = getComputedStyle(this.container);
    const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    this.#edgeMaterial.color = new Color(read('--part-edge', '#222'));
    this.#gridColours = [read('--grid-major', '#555'), read('--grid-minor', '#333')];
    if (this.#label.children.length) this.#placeGrid(this.#box());
    this.render();
  }

  /** The two filaments' colours. */
  colours(body: string, text: string): void {
    this.#bodyMaterial.color = new Color(body);
    this.#textMaterial.color = new Color(text);
    this.render();
  }

  /** Shows the label from its STL files, and returns its size and volume. */
  show(bodies: readonly BodyFile[], options: ShowOptions): Measured {
    const loader = new STLLoader();
    const volume = { body: 0, text: 0 };

    this.clear();
    this.#label.rotation.x = options.turnOver ? Math.PI : 0;
    this.#view = new Vector3(...options.view).normalize();
    for (const { file, filament } of bodies) {
      const geometry = loader.parse(file);
      volume[filament] += volumeOf(geometry);
      if (filament === 'body') {
        this.#label.add(
          new Mesh(geometry, this.#bodyMaterial),
          new LineSegments(new EdgesGeometry(geometry, EDGE_ANGLE), this.#edgeMaterial),
        );
      } else {
        this.#label.add(new Mesh(geometry, this.#textMaterial));
      }
    }
    const box = this.#box();
    this.#placeGrid(box);
    if (options.frame) this.#frame(box);
    this.render();

    const size = box.getSize(new Vector3());
    return { size: [size.x, size.y, size.z], volume };
  }

  clear(): void {
    for (const object of [...this.#label.children]) {
      this.#label.remove(object);
      if (object instanceof Mesh || object instanceof LineSegments) object.geometry.dispose();
    }
    this.render();
  }

  /** Back to the starting view of the label shown. */
  resetView(): void {
    if (this.#label.children.length) this.#frame(this.#box());
    this.render();
  }

  render(): void {
    if (this.#pending) return;
    this.#pending = true;
    requestAnimationFrame(() => {
      this.#pending = false;
      this.#renderer.render(this.#scene, this.#camera);
    });
  }

  #box(): Box3 {
    this.#label.updateMatrixWorld(true);
    return new Box3().setFromObject(this.#label);
  }

  #frame(box: Box3): void {
    const sphere = box.getBoundingSphere(new Sphere());
    const fov = (this.#camera.fov * Math.PI) / 180;
    // Fit the sphere in the narrower of the two view angles.
    const fit = Math.min(fov, 2 * Math.atan(Math.tan(fov / 2) * this.#camera.aspect));
    const distance = (sphere.radius / Math.sin(fit / 2)) * 1.08;
    this.#controls.target.copy(sphere.center);
    this.#camera.position.copy(sphere.center).addScaledVector(this.#view, distance);
    this.#camera.near = distance / 100;
    this.#camera.far = distance * 100;
    this.#camera.updateProjectionMatrix();
    this.#controls.update();
  }

  /** A 10 mm grid under the label, a little bigger than its footprint. */
  #placeGrid(box: Box3): void {
    if (this.#grid) {
      this.#scene.remove(this.#grid);
      this.#grid.dispose();
    }
    const centre = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const span = Math.max(40, Math.ceil((Math.max(size.x, size.y) * 1.4) / 20) * 20);
    const [major, minor] = this.#gridColours;
    const grid = new GridHelper(span, span / 5, major, minor);
    grid.rotation.x = Math.PI / 2; // into the XY plane
    grid.position.set(Math.round(centre.x / 10) * 10, Math.round(centre.y / 10) * 10, box.min.z);
    this.#scene.add(grid);
    this.#grid = grid;
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (width === 0 || height === 0) return;
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.render();
  }
}

/** Volume enclosed by the triangles: the sum of signed tetrahedra to the origin. */
function volumeOf(geometry: BufferGeometry): number {
  const position = geometry.getAttribute('position');
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  let sum = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    sum += a.dot(b.cross(c));
  }
  return Math.abs(sum) / 6;
}
