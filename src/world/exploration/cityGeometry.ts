import * as T from 'three';
import type { AnchorRegistry } from '../AnchorRegistry';
import { Layer } from '../../physics/collisionGroups';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { noiseField } from './valleyMaterial';
import { EAST } from './grid';
import { DEPTH, RISE, STREET } from './cityLayout';

// World-space courses line up across adjoining pieces. Luminous insets are
// encoded above 1 in the red channel to keep each district in one draw.
export function masonry() {
  return new T.ShaderMaterial({
    uniforms: { field: { value: noiseField() }, night: { value: true } },
    vertexColors: true,
    vertexShader: `
      varying vec3 p, pigment;
      void main(){
        p=position;
        pigment=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p, pigment;
      uniform sampler2D field;
      uniform bool night;
      void main(){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        bool floorFace = abs(n.y)>.7;
        vec2 uv = floorFace ? p.xz : vec2(abs(n.x)>abs(n.z)?p.z:p.x,p.y);
        vec3 grain=texture2D(field,uv/14.).rgb;
        vec2 brick=uv/(floorFace?vec2(1.5,.94):vec2(1.9,.88));
        brick.x+=.5*mod(floor(brick.y),2.);
        vec2 edge=.5-abs(fract(brick)-.5);
        float mortar=smoothstep(.003,.023+fwidth(brick.x),min(edge.x,edge.y));
        float variation=texture2D(field,(floor(brick)+.5)/512.).a;
        float wear=.69+.19*grain.r+.18*grain.b+.15*variation;
        float stone=smoothstep(.12,.55,pigment.b);
        float diffuse=max(0.,dot(n,normalize(vec3(-.38,.78,.47))));
        vec3 light=night?vec3(.115+.24*diffuse):vec3(.56+.66*diffuse);
        float tier=clamp(floor((p.x-${EAST}.0)/${DEPTH}.0),0.,6.);
        vec2 local=vec2(p.x-${EAST}.0-tier*${DEPTH}.0,p.z-${STREET}.0);
        float base=tier*${RISE}.0;
        float arch=36.*(mod(tier,2.)*2.-1.);
        vec3 lamp=vec3(local.x-2.,abs(local.y-arch)-5.,p.y-base-3.);
        if(tier==0.)lamp.y=abs(local.y)-5.;
        if(p.x<${EAST}.0)lamp=vec3(p.x-498.,abs(local.y)-6.,p.y-5.);
        if(night) light+=vec3(1.,.45,.13)*4./(2.+dot(lamp,lamp));
        float foot=1.-.3*exp(-abs(p.y-base)*1.8)*(1.-abs(n.y));
        vec3 c=pigment*light*mix(1.,wear*(.77+.23*mortar),stone)*foot;
        if(pigment.r>1.) c=vec3(pigment.r-2.,pigment.gb)*(night?3.:.68);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const cube = new T.BoxGeometry().toNonIndexed().attributes.position;
const color = new T.Color();
const paint = new Map<number, number[]>();

/** One static mesh and one cleanup list for each independently loaded district. */
export class District {
  private positions: number[] = [];
  private colors: number[] = [];
  private release: (() => void)[] = [];
  private mesh?: T.Mesh;

  constructor(
    private physics: PhysicsWorld,
    private anchors?: AnchorRegistry,
  ) {}

  anchor(x: number, y: number, z: number) {
    const registry = this.anchors;
    if (!registry) return;
    const point = registry.add(x, y, z);
    this.release.push(() => registry.remove(point));
  }

  solid(x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0) {
    this.release.push(
      this.physics.addRemovableBox(
        new T.Vector3(x, y, z),
        new T.Vector3(w, h, d),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch),
        Layer.WORLD,
      ),
    );
  }

  private vertex(x: number, y: number, z: number, hex: number) {
    let rgb = paint.get(hex);
    if (!rgb) {
      rgb = color.setHex(Math.abs(hex)).toArray();
      if (hex < 0) rgb[0] += 2;
      paint.set(hex, rgb);
    }
    this.positions.push(x, y, z);
    this.colors.push(rgb[0], rgb[1], rgb[2]);
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: number,
    solid = false,
    pitch = 0,
  ) {
    const c = Math.cos(pitch),
      s = Math.sin(pitch);
    for (let i = 0; i < cube.count; i++) {
      const dy = cube.getY(i) * h,
        dz = cube.getZ(i) * d;
      this.vertex(x + cube.getX(i) * w, y + c * dy - s * dz, z + s * dy + c * dz, hex);
    }
    if (solid) this.solid(x, y, z, w, h, d, pitch);
  }

  // Circular towers, sloped roofs, tapered buttresses and horizontal trim.
  round(x: number, base: number, z: number, r: number, h: number, hex: number, top = r, sides = 12) {
    for (let i = 0; i < sides; i++) {
      const a = ((i + 0.5) * Math.PI * 2) / sides,
        b = a + (Math.PI * 2) / sides;
      const ax = Math.cos(a),
        az = Math.sin(a),
        bx = Math.cos(b),
        bz = Math.sin(b);
      const vertex = (dx: number, dz: number, high: boolean) => {
        const size = high ? top : r;
        this.vertex(x + size * dx, base + (high ? h : 0), z + size * dz, hex);
      };
      vertex(ax, az, false);
      vertex(ax, az, true);
      vertex(bx, bz, false);
      if (top > 0) {
        vertex(bx, bz, false);
        vertex(ax, az, true);
        vertex(bx, bz, true);
        vertex(0, 0, true);
        vertex(bx, bz, true);
        vertex(ax, az, true);
      }
      vertex(0, 0, false);
      vertex(ax, az, false);
      vertex(bx, bz, false);
    }
  }

  // Arched passage in the YZ plane with a solid lintel and segmented stone surround.
  arch(x: number, y: number, z: number, r: number, leg: number, depth: number, hex: number) {
    const blocks = 16;
    const step = Math.PI / blocks;
    for (let i = 0; i < blocks; i++) {
      const a = (i + 0.5) * step;
      const center = r + 0.42;
      this.box(
        x,
        y + leg + Math.sin(a) * center,
        z + Math.cos(a) * center,
        depth,
        0.86,
        (r + 0.84) * step,
        hex,
        false,
        Math.PI / 2 - a,
      );
    }
    for (const side of [-1, 1]) {
      this.box(x, y + leg / 2, z + side * (r + 0.42), depth, leg, 0.84, hex, true);
      this.box(x, y + leg - 0.15, z + side * (r + 0.42), depth + 0.38, 0.45, 1.34, hex);
    }
    this.solid(x, y + leg + r + 0.36, z, depth, 0.72, r * 2);
  }

  mount(parent: T.Scene, material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    this.positions = [];
    this.colors = [];
    this.mesh = new T.Mesh(g, material);
    parent.add(this.mesh);
    return this.mesh;
  }

  dispose() {
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    for (const release of this.release.splice(0)) release();
  }
}
