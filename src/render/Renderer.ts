import * as THREE from 'three';
import type { GraphicsTuning } from '../config/sections/graphics';

/** WebGLRenderer wrapper that follows the live graphics settings. */
export class Renderer {
  readonly webgl: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.1, 1500);
  /** Set by the performance governor (T16). */
  renderScale = 1;
  private pixelRatio = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly settings: GraphicsTuning,
  ) {
    this.webgl = new THREE.WebGLRenderer({
      canvas,
      antialias: settings.antialias, // applies on reload
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFShadowMap;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  render(scene: THREE.Scene): void {
    this.webgl.toneMappingExposure = this.settings.exposure;
    if (this.targetPixelRatio() !== this.pixelRatio) this.resize();
    this.webgl.render(scene, this.camera);
  }

  private targetPixelRatio(): number {
    return Math.min(window.devicePixelRatio, this.settings.maxPixelRatio) * this.renderScale;
  }

  private resize(): void {
    this.pixelRatio = this.targetPixelRatio();
    this.webgl.setPixelRatio(this.pixelRatio);
    this.webgl.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    this.camera.updateProjectionMatrix();
  }
}
