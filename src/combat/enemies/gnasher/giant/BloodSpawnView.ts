import * as T from 'three';
import { type BloodSpawn, BLOOD_COST, LIFT, GATHER, HATCH, LAND, ORB_HEIGHT } from './BloodSpawn';
import { BreakerView } from './BreakerView';

const m = new T.Matrix4(),
  q = new T.Quaternion(),
  size = new T.Vector3(),
  at = new T.Vector3();
const target = new T.Vector3(),
  up = new T.Vector3(0, 1, 0);
const TRAIL = 8;
const FIRST_ARRIVAL = LIFT + 0.83;

// The outline is shared, but each pool has its own scale and orientation.
function poolGeometry() {
  const g = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 1; i < pos.count; i++) {
    const k = (i - 1) % 24;
    const r = 1 + 0.1 * Math.sin(k * 2.37) + 0.07 * Math.cos(k * 0.8) + (k % 7 === 2 ? 0.29 : 0);
    pos.setXYZ(i, pos.getX(i) * r, 0, pos.getZ(i) * r);
  }
  return g;
}
const clamp = (v: number) => T.MathUtils.clamp(v, 0, 1);

// A single rippling surface for the orb, with a hot rim and moving specular highlights.
function makeOrb() {
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: new T.Color() } },
    vertexShader: `
      uniform float time;
      varying vec3 point;
      void main() {
        float ripple = sin(position.x*6. + time*4.)*sin(position.z*7. - time*2.);
        float r = 1.+0.055*ripple + 0.045*cos(position.y*9.+time*5.);
        vec4 world = modelMatrix * vec4(position*r,1.);
        point = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 point;
      uniform vec3 color;
      void main() {
        vec3 n = normalize(cross(dFdx(point),dFdy(point)));
        vec3 v = normalize(cameraPosition-point);
        vec3 l = normalize(vec3(.52,.8,.4));
        float edge = pow(1.-max(0.,dot(n,v)),2.);
        float gloss = pow(max(0.,dot(n,normalize(v+l))),38.);
        vec3 c = color*(.16+.56*max(0.,dot(n,l))+edge*2.) + vec3(1.,.67,.58)*gloss;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(new T.IcosahedronGeometry(1, 6), material);
}

function batch(geometry: T.BufferGeometry, material: T.Material, count: number): T.InstancedMesh {
  const mesh = new T.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  return mesh;
}

export class BloodSpawnView {
  readonly root = new T.Group();
  private readonly breakers = new BreakerView(this.root);
  private readonly orb = makeOrb();
  private readonly liquid = new T.MeshLambertMaterial({ flatShading: true });
  private readonly drops = batch(new T.IcosahedronGeometry(1, 0), this.liquid, BLOOD_COST * TRAIL);
  private readonly puddle = new T.MeshBasicMaterial({
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private lastPool: T.Vector3 | undefined;
  private pools = batch(poolGeometry(), this.puddle, 512);
  private readonly ring = new T.Mesh(
    new T.RingGeometry(0.93, 1, 60).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }),
  );

  constructor() {
    this.root.add(this.pools, this.drops, this.orb, this.ring);
  }

  update(blood: BloodSpawn, camera: T.Camera, night: boolean, gore: boolean): void {
    const { spots, forming, elapsed: t } = blood;
    this.root.visible = !!(spots.length || blood.breakers.length || blood.corpses.length);
    if (!this.root.visible) return;
    this.breakers.update(blood, camera, night);
    // A wave of simultaneous kills can be larger than one entire pack.
    if (spots.length > this.pools.instanceMatrix.count) {
      const old = this.pools;
      this.root.remove(old);
      old.dispose();
      this.pools = batch(old.geometry, this.puddle, T.MathUtils.ceilPowerOfTwo(spots.length));
      this.root.add(this.pools);
    }
    this.puddle.color.setHex(gore ? 0x8c0824 : 0x285060);
    this.liquid.color.setHex(gore ? 0xc30a23 : 0x73f8df);
    this.orb.visible = this.ring.visible = false;
    // At the field cap the queued pools can sit still for a long time.
    // Reuse their GPU matrices until a drop, reset or new orb changes them.
    if (!forming && this.lastPool === spots[spots.length-1] && this.pools.count === spots.length && !this.drops.visible) return;
    this.lastPool = forming ? undefined : spots[spots.length-1];
    this.pools.count = this.drops.count = 0;
    if (forming) target.copy(forming.position).y = ORB_HEIGHT;
    for (let i = 0; i < spots.length; i++) {
      const source = spots[i];
      const seed = source.x * 1.49 + source.z * 3.35;
      let scale = 1;
      if (forming && i < BLOOD_COST) {
        const wave = ((i * 17) % BLOOD_COST) / (BLOOD_COST - 1);
        const start = LIFT + wave * 0.74;
        const arrival = T.MathUtils.lerp(FIRST_ARRIVAL, GATHER, wave);
        const progress = (t - start) / (arrival - start);
        scale = 1 - clamp(progress * 5);
        if (progress > 0 && progress < 1.19) this.stream(source, seed, progress);
      }
      if (scale > 0) {
        at.set(source.x, 0.023 + (i % BLOOD_COST) * 0.00018, source.z);
        q.setFromAxisAngle(up, seed);
        const r = scale * (1.32 + 0.24 * Math.sin(seed));
        this.pools.setMatrixAt(this.pools.count++, m.compose(at, q, size.set(r, 1, r * 0.76)));
      }
    }
    if (forming && t > FIRST_ARRIVAL) {
      const growth = T.MathUtils.smoothstep(t, FIRST_ARRIVAL, GATHER);
      const burst = clamp((t - HATCH) / 0.45);
      const radius = (0.44 + 4.02 * growth) * (1 + 0.045 * Math.sin(12 * t)) * (1 - burst * burst);
      this.orb.visible = radius > 0;
      this.orb.position.copy(target);
      this.orb.scale.setScalar(radius);
      this.orb.material.uniforms.time.value = t;
      this.orb.material.uniforms.color.value.copy(this.liquid.color);
      if (t > HATCH) this.scatter((t - HATCH) / (LAND - HATCH));
    }
    for (const mesh of [this.pools, this.drops]) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Lift vertically, then curl into the orb. Trailing beads follow the same path. */
  private stream(source: T.Vector3, seed: number, progress: number): void {
    for (let j = 0; j < TRAIL; j++) {
      const u = progress - j * 0.024;
      if (u <= 0 || u >= 1) continue;
      const a = seed + u * 5;
      const arc = Math.sin(u * Math.PI);
      at.lerpVectors(source, target, u * u * (3 - 2 * u));
      at.y += arc * (2.3 + 1.3 * Math.cos(seed));
      at.x += arc * 3 * Math.sin(a);
      at.z += arc * 3 * Math.cos(a);
      const r = (0.38 - 0.04 * j) * (1 + 0.14 * Math.cos(seed));
      this.drops.setMatrixAt(this.drops.count++, m.makeScale(r, r * 1.23, r).setPosition(at));
    }
  }

  private scatter(t: number): void {
    this.ring.visible = true;
    this.ring.position.set(target.x, 0.1, target.z);
    this.ring.scale.setScalar(1 + 17 * t);
    this.ring.material.opacity = (1 - t) * 0.78;
    this.ring.material.color.copy(this.liquid.color);
    for (let i = 0; i < 72; i++) {
      const a = i * 2.4,
        d = 3.6 + (6 + (i % 11)) * t;
      const y = ORB_HEIGHT + Math.cos(i * 23) * 2 + (i % 9) * t - 13 * t * t;
      if (y <= 0) continue;
      const r = (0.13 + (i % 5) * 0.09) * (1 - t);
      m.makeScale(r, r * 1.5, r).setPosition(target.x + Math.sin(a) * d, y, target.z + Math.cos(a) * d);
      this.drops.setMatrixAt(this.drops.count++, m);
    }
  }
}
