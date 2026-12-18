import {
  AmbientLight, DirectionalLight, Group, PerspectiveCamera, ShaderMaterial, Vector2,
  WebGLRenderTarget, type Scene, type Vector3, type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Keep the live rig and its hand props sharp over a soft, quarter-resolution arena. */
export class FighterSelectPass {
  readonly subject = new Group();
  private readonly lights = new Group();
  private readonly key = new DirectionalLight(0xffeed9, 2);
  private readonly backgroundCamera = new PerspectiveCamera();
  private readonly arena = new WebGLRenderTarget(1, 1, { samples: 4 });
  private readonly pixel = new Vector2();
  private readonly backdrop = new FullScreenQuad(new ShaderMaterial({
    uniforms: { arena: { value: this.arena.texture }, pixel: { value: this.pixel } },
    depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D arena;
      uniform vec2 pixel;
      varying vec2 vUv;
      void main() {
        vec3 color = vec3(0.);
        for (int y = -1; y <= 1; ++y) {
          for (int x = -1; x <= 1; ++x) {
            float weight = (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.);
            color += weight * texture2D(arena, vUv + vec2(float(x), float(y)) * pixel).rgb;
          }
        }
        gl_FragColor = vec4(color / 16., 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));

  constructor() {
    this.lights.add(new AmbientLight(0xe1e7ff, 2.1), this.key);
    this.lights.visible = false;
    this.subject.add(this.lights);
  }

  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, offset: Vector3): void {
    const width = Math.max(1, Math.round(renderer.domElement.width / 4));
    const height = Math.max(1, Math.round(renderer.domElement.height / 4));
    this.arena.setSize(width, height);
    this.pixel.set(1.4 / width, 1.4 / height);
    this.backgroundCamera.copy(camera);
    this.backgroundCamera.position.add(offset);
    const autoClear = renderer.autoClear;
    try {
      this.subject.visible = false;
      renderer.setRenderTarget(this.arena);
      renderer.render(scene, this.backgroundCamera);
      renderer.setRenderTarget(null);
      this.backdrop.render(renderer);
      renderer.autoClear = false;
      this.subject.visible = this.lights.visible = true;
      this.key.position.set(-0.8, 1, 1).applyQuaternion(camera.quaternion);
      renderer.render(this.subject, camera);
    } finally {
      this.subject.visible = true;
      this.lights.visible = false;
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(null);
    }
  }
}
