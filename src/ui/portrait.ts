// A head-and-shoulders snapshot of a figure, rendered once at startup (docs/gui.md §6).
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const SIZE = 256;
const FOV = 30;
/** Turned a little away from face-on (rad). */
const TURN = 0.4;

export interface PortraitFraming {
  /** Head height above the feet (m). */
  height: number;
  /** How far the camera stands in front (m). */
  distance: number;
}

/**
 * Renders a clone of `subject` (feet at its origin, facing −Z) over a transparent background.
 * Returns a data URL, or null if anything goes wrong.
 */
export function renderPortrait(
  renderer: THREE.WebGLRenderer,
  subject: THREE.Object3D,
  framing: PortraitFraming,
  accent: string,
): string | null {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace; // readback comes out display-ready
  const clearColor = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  const lights = [
    new THREE.HemisphereLight(0x9aa8d0, 0x2a2622, 1.6),
    light(0xfff0dc, 2.4, -0.6, 0.8, -1),
    light(accent, 5, 1, 0.5, 0.7), // the rim
  ];
  let copy: THREE.Object3D | null = null;
  try {
    copy = clone(subject);
    copy.position.set(0, 0, 0);
    copy.rotation.set(0, TURN, 0);
    const scene = new THREE.Scene();
    scene.add(copy, ...lights);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20);
    camera.position.set(0, framing.height, -framing.distance);
    camera.lookAt(0, framing.height, 0);

    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    return toDataUrl(pixels);
  } catch (error) {
    console.warn('Portrait failed', error);
    return null;
  } finally {
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearColor, clearAlpha);
    // The clone shares geometry and materials with the figure: only its bones are its own.
    copy?.traverse((node) => (node as Partial<THREE.SkinnedMesh>).skeleton?.dispose());
    for (const each of lights) each.dispose();
    target.dispose();
  }
}

function light(color: THREE.ColorRepresentation, power: number, x: number, y: number, z: number) {
  const directional = new THREE.DirectionalLight(color, power);
  directional.position.set(x, y, z);
  return directional;
}

/** GL rows run bottom-up and edges are premultiplied; a canvas wants neither. */
function toDataUrl(pixels: Uint8Array): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    const row = (SIZE - 1 - y) * SIZE * 4;
    for (let x = 0; x < SIZE * 4; x += 4) {
      const from = row + x;
      const to = y * SIZE * 4 + x;
      const alpha = pixels[from + 3]!;
      for (let k = 0; k < 3; k++) {
        image.data[to + k] = alpha ? (pixels[from + k]! * 255) / alpha : 0;
      }
      image.data[to + 3] = alpha;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
