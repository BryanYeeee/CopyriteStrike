import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { addTerrain } from '../../physics/TerrainColliders';
import { mulberry32 } from '../levelKit';
import type { Vec3 } from '../levelTypes';

// The seated figure faces the entry gate (+Z). Leave the sand and the lower
// swing routes clear underneath it, including the 12 m lighting probe.
const LIFT = 17;
const red = 0xd52012, scarlet = 0xf23318, deep = 0x92100c, ink = 0x310c18;
const ivory = 0xffebbb, claw = 0xffb768;

function celMaterial(night: T.IUniform<boolean>) {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: { night },
    vertexShader: `
      varying vec3 tint, worldNormal;
      void main() {
        tint = color;
        worldNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 tint, worldNormal;
      uniform bool night;
      void main() {
        // Keep the face lit from the gate. Only soften the edges by a pixel.
        float light = dot(normalize(worldNormal), normalize(vec3(.62, .74, .46)));
        float edge = max(fwidth(light) * .5, .001);
        float mid = smoothstep(.02 - edge, .02 + edge, light);
        float bright = smoothstep(.72 - edge, .72 + edge, light);
        vec3 band = mix(vec3(.24, .13, .21), vec3(.83), mid);
        band = mix(band, vec3(1.22, 1.5, 1.55), bright);
        if (night) band *= vec3(.42, .46, .72);
        gl_FragColor = vec4(tint * band, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

// Weld the duplicated face vertices before expanding the back faces so the
// ink stays continuous across the sharp corners of the pyramid and teeth.
function weld(mesh: T.Mesh) {
  const surface = new T.BufferGeometry().setAttribute('position', mesh.geometry.attributes.position);
  return mergeVertices(surface);
}

function outline(mesh: T.Mesh, hull: T.BufferGeometry, width: number) {
  const points = hull.attributes.position;
  hull.computeVertexNormals();
  const normal = hull.attributes.normal;
  const v = new T.Vector3();
  for (let i = 0; i < points.count; i++) {
    v.fromBufferAttribute(normal, i).multiplyScalar(width);
    points.setXYZ(i, points.getX(i) + v.x, points.getY(i) + v.y, points.getZ(i) + v.z);
  }
  mesh.add(new T.Mesh(hull, new T.MeshBasicMaterial({
    side: T.BackSide, color: 0x1c0711, toneMapped: false, fog: false,
  })));
}

export function createGiant(physics: PhysicsWorld, night: T.IUniform<boolean>) {
  const random = mulberry32(407);
  const parts: T.BufferGeometry[] = [];

  function part(shape: T.BufferGeometry, color: number, [x, y, z]: Vec3, [rx, ry, rz]: Vec3 = [0, 0, 0]) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y + LIFT, z);
    const tint = new T.Color(color);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  function block(color: number, at: Vec3, [w, h, d]: Vec3, bevel: number, rotation?: Vec3) {
    part(new RoundedBoxGeometry(w, h, d, 1, bevel), color, at, rotation);
  }
  function oval(color: number, at: Vec3, x: number, y: number, z: number) {
    part(new T.SphereGeometry(1, 20, 12).scale(x, y, z), color, at);
  }
  function batch(name: string, material: T.Material) {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    mesh.name = name;
    parts.length = 0;
    return mesh;
  }

  // Broad folded legs, a tapering torso and arms resting across the knees.
  block(deep, [0, 14, -6], [46, 28, 34], 11);
  block(red, [0, 31, -3], [42, 38, 34], 12);
  for (const s of [-1, 1]) {
    block(red, [s * 19, 11, 0], [23, 22, 43], 10, [0, s * 0.17, 0]);
    block(red, [s * 14, 8.5, 16], [35, 17, 20], 8, [0, -s * 0.16, 0]);
    block(scarlet, [s * 10, 36, 7], [22, 19, 18], 8, [0, 0, s * 0.15]);
    block(red, [s * 23, 33, 1], [19, 23, 22], 9, [0, 0, s * 0.31]);
    block(red, [s * 25, 24, 7], [16, 18, 20], 7, [-0.38, 0, -s * 0.23]);
    block(scarlet, [s * 17, 21, 16], [27, 12, 13], 5, [0, s * 0.58, s * 0.31]);
    block(red, [s * 6, 16, 23], [13, 9, 10], 4, [0, s * 0.38, s * 0.32]);
    for (let i = 0; i < 4; i++) {
      const x = s * (1.65 + 2.78 * i), y = 14.5 - Math.abs(i - 1.5) * 0.85;
      block(red, [x, y, 26], [2.85, 7.2, 4.2], 1.3, [-0.48, 0, s * 0.26]);
      part(new T.ConeGeometry(1.18, 3.45, 7), claw, [x + s * 0.85, y - 3.6, 28.1], [2.68, 0, s * 0.25]);
    }
  }

  // Square tower, pyramid crown and layered cheek fins.
  block(red, [0, 57, 1], [36, 38, 36], 1.2);
  part(new T.ConeGeometry(18 * Math.SQRT2, 20, 4).rotateY(Math.PI / 4), scarlet, [0, 86, 1]);
  for (let i = 0; i < 5; i++) {
    const y = 42 + 3.7 * i;
    for (const s of [-1, 1]) {
      part(new T.ConeGeometry(3.9, 9, 5).scale(1, 1, 4.35), i % 2 ? red : deep,
        [s * 19.5, y, 2], [0, 0, -s * 1.06]);
    }
    part(new T.ConeGeometry(3.9, 8, 5).scale(4.35, 1, 1), deep, [0, y, -17.6], [1.06, Math.PI, 0]);
  }

  // Recessed mouth, two curved rows of teeth and a split purple tongue.
  oval(ink, [0, 50, 19], 12.1, 6.5, 1.45);
  oval(0xe33760, [0, 51.15, 19.5], 11.55, 5.04, 1.22);
  oval(0x20091c, [0, 49.2, 20], 11.47, 4.97, 1.12);
  for (const row of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      const t = i / 5;
      const y = 49.45 + row * (3.12 - 1.92 * t * t);
      block(ivory, [i * 2.04, y, 21.02 - t * t], [1.92, 2.4 + random() * 0.84, 2.14],
        0.62, [0, t * 0.33, -row * t * 0.48 + random() * 0.15]);
    }
  }
  const tongue = new T.Shape();
  tongue.moveTo(-3.8, 0);
  tongue.lineTo(-3.25, -10);
  tongue.lineTo(0, -6.6);
  tongue.lineTo(3.25, -10);
  tongue.lineTo(3.8, 0);
  part(new T.ExtrudeGeometry(tongue, { depth: 1, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 1 }),
    0x8114bd, [0, 50, 22], [-0.19, 0, 0]);

  const eyes = [[10.5, 69.3, 4.4], [6.9, 60.7, 3.95]];
  for (const [x, y, r] of eyes) {
    for (const s of [-1, 1]) oval(ink, [s * x, y, 19], r + 0.5, r + 0.5, 1.55);
  }
  const paint = celMaterial(night);
  const body = batch('Colosseum giant', paint);
  // Preserve the unexpanded hull for the collider that goes live after the descent.
  const hull = weld(body);
  const points = new Float32Array(hull.attributes.position.array);
  const indices = new Uint32Array(hull.index!.array);
  let remove: (() => void) | undefined;
  function solid(enabled: boolean) {
    if (enabled === !!remove) return;
    if (enabled) remove = addTerrain(physics, points, indices);
    else {
      remove?.();
      remove = undefined;
    }
    physics.refreshQueries();
  }
  outline(body, hull, 0.38);

  for (const [x, y, r] of eyes) {
    for (const s of [-1, 1]) {
      oval(0xffbd38, [s * x, y, 19.5], r, r, 2);
      oval(0xfff29d, [s * x, y - 0.35, 20.7], r * 0.68, r * 0.68, 1.02);
      oval(0x00d790, [s * x, y - 0.55, 21.52], r * 0.45, r * 0.45, 0.62);
      oval(0xffffff, [s * x + 1.68, y + 1.78, 21.35], 0.74, 0.74, 0.48);
    }
  }
  body.add(batch('Four eyes', new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })));

  // Leave an opening in the drifting fragments in front of the four eyes.
  for (let i = 0; i < 32; i++) {
    const angle = 0.84 + (2 * Math.PI - 1.68) * i / 31, radius = 34 + 9 * random();
    const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
    const y = 40 + random() * 59, tilt = random() * Math.PI;
    const length = 1.4 + 3.8 * random();
    block(0x93b322, [x, y, z], [1.75, length, 1.72], 0.37, [0, 0, tilt]);
    if (length > 3) {
      block(0xb5cc39, [x - length * 0.5 * Math.sin(tilt), y + length * 0.5 * Math.cos(tilt), z],
        [3.25, 1.64, 1.74], 0.35, [0, 0, tilt]);
    }
  }
  const fragments = batch('Drifting fragments', paint);
  outline(fragments, weld(fragments), 0.23);
  body.visible = fragments.visible = false;
  return { body, fragments, solid };
}
