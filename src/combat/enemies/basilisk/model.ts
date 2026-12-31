// The Basilisk, kept as a model: it was the boss before Rattlesnake Jake took its place. Reared up
// out of its coils, a fraction of its real size, for the model viewer. Nothing in the game uses it.
import * as T from 'three';
import { BLADE, HEAD, LENGTH, radiusAt, RINGS } from './anatomy';
import {
  basiliskFragment, bodyVertex, rigidVertex, SAMPLES, shadowFragment, shadowVertex, SPACING, spineTexture,
} from './basiliskShader';
import { bodyGeometry, shadowGeometry } from './bodyMesh';
import { bladeGeometry, headGeometry, HINGE, jawGeometry, tongueGeometry } from './headMesh';

/** Shown at this share of its real size. */
export const BASILISK_SCALE = 0.16;
/** From its head to its tail (m), in a pose about as long as it is. */
const POSE = [
  [0, 72, 58], [0, 77, 34], [2, 72, 8], [4, 56, -12], [4, 38, -28], [-2, 20, -40], [-18, 9, -28], [-26, 7.3, 0], [-20, 7.3, 30],
  [2, 7.3, 46], [30, 7.3, 38], [46, 7.3, 8], [38, 7.3, -34], [8, 7.3, -62], [-30, 7.3, -56], [-54, 7.3, -12], [-56, 6, 26], [-42, 4.5, 58], [-14, 3, 76],
] as const;
const Y = new T.Vector3(0, 1, 0);

export function basiliskModel(): T.Group {
  const scale = BASILISK_SCALE;
  const curve = new T.CatmullRomCurve3(POSE.map((p) => new T.Vector3(...p).multiplyScalar(scale)), false, 'centripetal');
  curve.arcLengthDivisions = 1200;
  const spine = spineTexture(), data = spine.image.data as Float32Array;
  for (let i = 0; i < SAMPLES; i++) {
    const back = Math.min(LENGTH, i * SPACING);
    data.set([...curve.getPointAt(back / LENGTH).toArray(), radiusAt(back) * scale], i * 4);
  }
  spine.needsUpdate = true;
  const uniforms = {
    night: { value: 0 }, clock: { value: 1 }, hurt: { value: 0 }, fury: { value: 0.4 }, power: { value: 1 }, end: { value: LENGTH },
    spine: { value: spine }, rings: { value: RINGS.map(() => new T.Vector3(1, 0, 1)) },
  };
  const skin = (vertexShader: string): T.ShaderMaterial => new T.ShaderMaterial({
    vertexShader, fragmentShader: basiliskFragment, vertexColors: true, side: T.DoubleSide, uniforms,
  });
  const rigid = skin(rigidVertex);
  const place = (object: T.Object3D, u: number, along: T.Vector3, size: number): void => {
    const side = new T.Vector3().crossVectors(Y, along).normalize(), up = new T.Vector3().crossVectors(along, side);
    object.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side, up, along));
    object.position.copy(curve.getPointAt(u));
    object.scale.setScalar(size * scale);
  };

  const head = new T.Group(), jaw = new T.Mesh(jawGeometry(), rigid), tongue = new T.Mesh(tongueGeometry(), rigid);
  head.name = 'Skull';
  jaw.position.set(...HINGE);
  jaw.rotation.x = 0.7;
  tongue.position.set(0, -0.06, 0.3);
  tongue.rotation.x = 0.35;
  head.add(new T.Mesh(headGeometry(), rigid), jaw, tongue);
  place(head, 0, new T.Vector3(0, -0.04, 1).normalize(), HEAD);
  const blade = new T.Mesh(bladeGeometry(), rigid);
  place(blade, 1, curve.getTangentAt(1).setY(0.12).normalize(), BLADE);
  const shadow = new T.Mesh(shadowGeometry(), new T.ShaderMaterial({
    vertexShader: shadowVertex, fragmentShader: shadowFragment, transparent: true, depthWrite: false, uniforms, side: T.DoubleSide,
  }));

  // The viewer looks for the parts one level down.
  const body = new T.Group(), root = new T.Group();
  body.add(new T.Mesh(bodyGeometry(), skin(bodyVertex)), head, blade, shadow);
  body.traverse((o) => { o.frustumCulled = false; });
  root.name = 'Basilisk';
  root.add(body);
  root.userData.size = new T.Vector3(125, 104, 150).multiplyScalar(scale);
  return root;
}
