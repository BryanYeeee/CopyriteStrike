import {
  Color, Mesh, MeshBasicMaterial, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  SkinnedMesh, Vector2, WebGLRenderTarget, type Camera, type Object3D, type WebGLRenderer,
} from 'three';

interface ActorMask {
  meshes: { original: Mesh; proxy: Mesh }[];
}

const vertexShader = `
varying vec2 uvMask;
void main() {
  uvMask = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const fragmentShader = `
uniform sampler2D mask;
uniform vec2 pixel;
varying vec2 uvMask;
void main() {
  vec4 center = texture2D(mask, uvMask);
  // A lower alpha in the mask marks an actor to fill.
  if (center.a > 0.9) discard;
  if (center.a > 0.5) { gl_FragColor = vec4(center.rgb, 0.4); return; }
  vec4 edge = vec4(0.0);
  for (int y = -1; y <= 1; ++y) {
    for (int x = -1; x <= 1; ++x) {
      vec4 adjacent = texture2D(mask, uvMask + vec2(float(x), float(y)) * pixel);
      if (adjacent.a > edge.a) edge = adjacent;
    }
  }
  if (edge.a < 0.35) discard;
  gl_FragColor = vec4(edge.rgb, 0.92);
}`;

/** Renders only actors into a mask, then composites a silhouette edge over the arena. */
export class SoulOutlinePass {
  private readonly actors = new Map<Object3D, ActorMask>();
  private readonly outlines = new Scene();
  private readonly overlay = new Scene();
  private readonly screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly ally = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  private readonly enemy = new MeshBasicMaterial({ color: 0xff2525, toneMapped: false });
  private readonly filled = new MeshBasicMaterial({
    color: 0xff2525, opacity: 0.7, transparent: true, blending: NoBlending, toneMapped: false,
  });
  private readonly size = new Vector2();
  private readonly clear = new Color();
  private readonly target = new WebGLRenderTarget(1, 1);
  private readonly plane = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { mask: { value: this.target.texture }, pixel: { value: new Vector2(1, 1) } },
  }));

  constructor() {
    this.plane.frustumCulled = false;
    this.overlay.add(this.plane);
  }

  track(root: Object3D): void {
    if (this.actors.has(root)) return;
    const meshes: ActorMask['meshes'] = [];
    root.traverse((object) => {
      if (!(object instanceof Mesh) || object.userData.skipSoulMask) return;
      const proxy = object instanceof SkinnedMesh ? object.clone(false) : new Mesh(object.geometry);
      proxy.matrixAutoUpdate = false;
      proxy.frustumCulled = false;
      proxy.castShadow = proxy.receiveShadow = false;
      proxy.material = this.enemy;
      this.outlines.add(proxy);
      meshes.push({ original: object, proxy });
    });
    this.actors.set(root, { meshes });
  }

  untrack(root: Object3D): void {
    const actor = this.actors.get(root);
    if (!actor) return;
    for (const { proxy } of actor.meshes) this.outlines.remove(proxy);
    this.actors.delete(root);
  }

  classify(root: Object3D, team: 'ally' | 'enemy' | null, fill = false): void {
    const actor = this.actors.get(root);
    if (!actor) return;
    for (const { original, proxy } of actor.meshes) {
      proxy.visible = team !== null && original.visible;
      if (!proxy.visible) continue;
      proxy.material = team === 'ally' ? this.ally : fill ? this.filled : this.enemy;
      proxy.matrix.copy(original.matrixWorld);
    }
  }

  render(renderer: WebGLRenderer, camera: Camera): void {
    renderer.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) {
      this.target.setSize(this.size.x, this.size.y);
      this.plane.material.uniforms.pixel!.value.set(1.8 / this.size.x, 1.8 / this.size.y);
    }

    const previous = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clear);
    const autoClear = renderer.autoClear;
    const shadows = renderer.shadowMap.enabled;
    try {
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
      renderer.render(this.outlines, camera);
      renderer.setRenderTarget(previous);
      renderer.autoClear = false;
      renderer.render(this.overlay, this.screenCamera);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(this.clear, alpha);
      renderer.autoClear = autoClear;
      renderer.shadowMap.enabled = shadows;
    }
  }

  dispose(): void {
    for (const root of this.actors.keys()) this.untrack(root);
    this.target.dispose();
    this.plane.geometry.dispose();
    this.plane.material.dispose();
    this.ally.dispose();
    this.enemy.dispose();
    this.filled.dispose();
  }
}
