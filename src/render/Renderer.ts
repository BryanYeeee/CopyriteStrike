import * as THREE from 'three';
import { FighterSelectPass } from './FighterSelectPass';
import type { GraphicsTuning } from '../config/sections/graphics';

/** WebGLRenderer wrapper that follows the live graphics settings. */
export class Renderer {
  readonly select = new FighterSelectPass();
  readonly webgl: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.1, 1500);
  /** The arena can reduce the 3D drawing buffer while the HUD stays at native resolution. */
  renderScale = 1;
  private pixelRatio = 0;
  private selectionReady = false;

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
    this.webgl.shadowMap.enabled = false;
    // Resize on the next draw so leaving fullscreen doesn't clear the paused frame.
    window.addEventListener('resize', () => { this.pixelRatio = 0; });
    this.resize();
  }

  render(
    scene: THREE.Scene,
    backdropOffset: THREE.Vector3 | null = null,
    pass?: (webgl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void,
  ): void {
    this.webgl.toneMappingExposure = this.settings.exposure;
    if (this.targetPixelRatio() !== this.pixelRatio) this.resize();
    // Rehearse the screen → blurred arena → lit fighter transition before
    // presenting the startup frame. The lighting bake alone leaves Three on
    // the cubemap shader variants, so Tab would still compile arena shaders.
    if (!this.selectionReady) {
      this.webgl.render(scene, this.camera);
      this.selectionReady = true;
      if (!backdropOffset) this.select.render(this.webgl, scene, this.camera, new THREE.Vector3());
    }
    if (backdropOffset) this.select.render(this.webgl, scene, this.camera, backdropOffset);
    else if (pass) pass(this.webgl, scene, this.camera);
    else this.webgl.render(scene, this.camera);
  }

  private targetPixelRatio(): number {
    return Math.min(window.devicePixelRatio, this.settings.maxPixelRatio) * this.renderScale;
  }

  private resize(): void {
    this.pixelRatio = this.targetPixelRatio();
    this.webgl.setDrawingBufferSize(window.innerWidth, window.innerHeight, this.pixelRatio);
    this.camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    this.camera.updateProjectionMatrix();
  }
}
