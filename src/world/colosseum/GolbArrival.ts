import * as T from 'three';
import { mulberry32 } from '../levelKit';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { createGiant } from './giant';

const DURATION = 7;
const PORTAL_Y = 119;
const smooth = T.MathUtils.smoothstep;

// One-pixel transitions between flat colours, like the giant's cel material.
const bands = `
  float band(float edge, float x) {
    float w = max(.001, .5 * fwidth(x));
    return smoothstep(edge-w, edge+w, x);
  }
`;

// A solid centre masks the part of the giant still above the opening.
// Broken slashes of hot colour spiral along the inked edge.
function aperture(time: T.IUniform<number>) {
  const material = new T.ShaderMaterial({
    uniforms: { time },
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 p;
      void main() {
        p=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 p;
      ${bands}
      void main() {
        float r=length(p);
        float a=atan(p.y,p.x)+time*1.6;
        float wave=sin(a*3.+r*.22)+.5*sin(a*7.-time*3.);
        float d=r-34.+wave;
        vec3 c=mix(vec3(.008,.002,.008), vec3(.054,.002,.012), band(-9.,d+wave*2.));
        c=mix(c,vec3(.31,.004,.018),band(-5.,d));
        c=mix(c,vec3(.95,.009,.012),band(-2.6,d));
        c=mix(c,vec3(1.,.26,.046),band(-.4,d)*band(-1.1,-d));
        c=mix(c,vec3(.065,.002,.01),band(3.8,d+wave));
        float slash=sin(4.*a+r*.58)+.25*sin(7.*a);
        c=mix(c,vec3(.92,.022,.017),band(.85,slash)*band(-10.,d)*band(3.,-d));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  return new T.Mesh(new T.CircleGeometry(109, 96).rotateX(Math.PI / 2), material);
}

// Each bank uses the same bevelled primitives as the giant, in two instanced
// passes for the cel paint and the expanded back faces of the ink outline.
function cloudBanks() {
  const random = mulberry32(178);
  const shape = new RoundedBoxGeometry(2, 2, 2, 2, 0.97);
  const ink = new T.MeshBasicMaterial({ color: 0x170615, side: T.BackSide, toneMapped: false, fog: false });
  const material = new T.ShaderMaterial({
    vertexShader: `
      varying vec3 n, p;
      void main() {
        p=(instanceMatrix*vec4(position,1.)).xyz;
        mat3 m=mat3(instanceMatrix);
        n=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 n, p;
      ${bands}
      void main(){
        float light=dot(normalize(n),normalize(vec3(-p.x,4.,-p.z)));
        float inner=1.-smoothstep(43.,108.,length(p.xz));
        vec3 c=mix(vec3(.018,.004,.017),vec3(.061,.006,.019),band(-.28,light));
        c=mix(c,vec3(.11,.006,.017)+vec3(.18,.004,.002)*inner,band(.32,light));
        c=mix(c,vec3(.16,.009,.015)+vec3(.74,.02,.005)*inner,band(.78,light));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const transform = new T.Object3D();
  const offset = new T.Vector3();
  return Array.from({ length: 5 }, (_, i) => {
    const lobes = 22 + i * 5;
    const count = lobes * 2;
    const bank = new T.InstancedMesh(shape, material, count);
    const outline = new T.InstancedMesh(shape, ink, count);
    bank.add(outline);
    function puff(index: number) {
      transform.updateMatrix();
      bank.setMatrixAt(index, transform.matrix);
      transform.scale.addScalar(0.36);
      transform.updateMatrix();
      outline.setMatrixAt(index, transform.matrix);
      transform.scale.addScalar(-0.36);
    }
    for (let j = 0; j < lobes; j++) {
      const angle = ((j + random() * 0.46) * 2 * Math.PI) / lobes;
      const r = 49 + i * 16 + random() * 5;
      transform.position.set(Math.sin(angle) * r, -2 - i * 1.7 + random() * 5, Math.cos(angle) * r);
      transform.rotation.set(0.22 * random(), angle + 0.35, 0.28 * random() - 0.14, 'YXZ');
      transform.scale.set(12 + random() * 8 + i * 1.4, 5 + random() * 5 + i * 0.5, 9 + random() * 4);
      puff(j);
      // A smaller curl tucked under the leading edge of each cloud.
      offset.set(transform.scale.x * 0.52, -transform.scale.y * 0.59, -2.5 + random() * 5);
      transform.position.add(offset.applyQuaternion(transform.quaternion));
      transform.scale.multiplyScalar(0.49 + random() * 0.25);
      puff(j + lobes);
    }
    return bank;
  });
}

/** The encounter owns one reveal. The normal player camera never changes pose. */
export class GolbArrival {
  readonly camera = new T.PerspectiveCamera(56, 1, 0.1, 1500);
  readonly storm = new T.Group();
  private readonly time = { value: 0 };
  private readonly banks = cloudBanks();

  constructor(
    private readonly giant: ReturnType<typeof createGiant>,
    private readonly shade: T.IUniform<number>,
  ) {
    this.storm.add(aperture(this.time), ...this.banks);
    this.storm.position.y = PORTAL_Y;
    this.storm.visible = false;
  }

  get playing(): boolean {
    return this.time.value > 0 && this.time.value < DURATION;
  }

  /** Standing in the middle of the arena. */
  get landed(): boolean {
    return this.time.value >= DURATION;
  }

  reset(): void {
    this.time.value = this.shade.value = 0;
    this.storm.visible = false;
    this.giant.body.visible = this.giant.fragments.visible = false;
    this.giant.solid(false);
  }

  tick(dt: number, kills: number): void {
    if (kills < 3 || this.time.value >= DURATION) return;
    const t = (this.time.value = Math.min(DURATION, this.time.value + dt));
    const open = smooth(t, 0, 1.45) * (1 - smooth(t, 5.75, 6.95));
    this.storm.visible = open > 0;
    this.storm.scale.setScalar(open);
    this.banks.forEach((bank, i) => (bank.rotation.y = t * (0.85 - 0.135 * i) + i * 1.9));
    const descent = smooth(t, 1.5, 5.16);
    const { body, fragments } = this.giant;
    body.visible = fragments.visible = descent > 0;
    body.position.y = PORTAL_Y * (1 - descent) - 2.5 * Math.sin(Math.PI * smooth(t, 5.05, 5.82));
    fragments.position.y = body.position.y;
    fragments.rotation.y = (1 - descent) * 2.3;
    this.shade.value = descent;
    if (t === DURATION) this.giant.solid(true);
  }

  frame(aspect: number): void {
    const t = this.time.value;
    const pull = smooth(t, 1, 5.7);
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = Math.max(56, 2 * T.MathUtils.radToDeg(Math.atan(0.38 / aspect)));
    cam.updateProjectionMatrix();
    cam.position.set(-16 + 15 * smooth(t, 0, DURATION), 16 + 8 * pull, 73 + 56 * pull);
    cam.lookAt(0, 112 - 54 * pull, 0);
  }
}
