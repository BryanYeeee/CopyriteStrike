import { Group, MeshStandardMaterial, type Object3D } from 'three';
import { skull, trunk, headPivot, type Variant } from './anatomy';
import { foot, hand, segment } from './limbs';
import type { Point, Sculpt } from './Sculpt';

/** Static rest pose, +Z forward, ground at y=0. Left and right share geometry
 * and have independent joint transforms. */
export function giantGnasher(kind: Variant, gripping = false): Group {
  const heavy = kind === 'Breaker';
  const height = heavy ? 9.7 : 13.8;
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.77 });
  const root = new Group();
  root.name = kind;
  const body = trunk(heavy).mesh('Thorax', [0, 0, 0], material);
  body.position.y = height;
  root.add(body);
  const { head, jaw, licker } = skull(heavy);
  const skullMesh = head.mesh('Skull', [0, 0, 0], material);
  skullMesh.position.set(...headPivot);
  skullMesh.rotation.x = 0.19;
  body.add(skullMesh);
  const lower = jaw.mesh('Jaw', [0, 0, 0], material);
  const tongue = licker.mesh('Tongue', [0, -1.02, 1.25], material);
  tongue.position.set(0, -1.02, 1.25);
  lower.add(tongue);
  skullMesh.add(lower);

  // Model each chain in body coordinates, then nest around its joint pivots.
  const flank = new Group();
  function attach(parent: Object3D, part: Sculpt, name: string, origin: Point, pivot: Point, local = false) {
    const mesh = part.mesh(name, local ? [0, 0, 0] : pivot, material);
    mesh.position.set(pivot[0] - origin[0], pivot[1] - origin[1], pivot[2] - origin[2]);
    parent.add(mesh);
    return mesh;
  }
  function leg(name: string, hip: Point, elbow: Point, knee: Point, x: number, z: number, angle: number) {
    const r = heavy ? 1.11 : 0.77;
    const ankle: Point = [x, 0.72 - height, z];
    const coxa = attach(flank, segment(hip, elbow, r, false, heavy), name + ' hip', [0, 0, 0], hip);
    const thigh = attach(coxa, segment(elbow, knee, r * 0.78, false, heavy), name + ' thigh', hip, elbow);
    const shin = attach(thigh, segment(knee, ankle, r * 0.66, true, heavy), name + ' shin', elbow, knee);
    const paw = attach(shin, foot(), name + ' foot', knee, ankle, true);
    paw.rotation.y = angle;
  }
  leg('Fore', [2.6, -0.64, 1.58], [6.92, 0.1, 3.71], [10.39, -height * 0.48, 6.76], 8.82, 7.15, 0.22);
  leg('Middle', [3.1, -0.3, -0.54], [9.56, 0.88, -0.9], [13.21, -height * 0.36, 0.37], 13.68, -1.2, 1.18);
  leg('Hind', [2.4, -0.74, -3.38], [6.58, -0.48, -6.39], [9.88, -height * 0.46, -9.51], 7.35, -10.08, 2.61);
  function arm(name: string, socket: Point, elbow: Point, wrist: Point, scale: number) {
    const upper = attach(flank, segment(socket, elbow, scale, false, heavy), name + ' shoulder', [0, 0, 0], socket);
    const lower = attach(upper, segment(elbow, wrist, scale * 0.79, true, heavy), name + ' forearm', socket, elbow);
    const claw = attach(lower, hand(heavy, gripping), name + ' claw', elbow, wrist, true);
    claw.scale.setScalar(scale);
    claw.rotation.z = name === 'Reach' ? -0.24 : 0.27;
    claw.rotation.y = name === 'Reach' ? 0.28 : 0.69;
  }
  arm(
    'Grasp',
    [2.54, -0.06, 2.29],
    [5.89, -1.58, 5.65],
    [4.62, (heavy ? 6.61 : 7.48) - height, 9.71],
    heavy ? 1.34 : 1,
  );
  if (!heavy) arm('Reach', [2.73, 1.61, -1.74], [9.05, 4.81, -3.04], [15.96, 1.63, -2.04], 0.71);
  const other = flank.clone();
  flank.name = 'Right';
  other.name = 'Left';
  other.scale.x = -1;
  // Pose the two hands at different heights.
  flank.getObjectByName('Grasp forearm')!.rotation.x = heavy ? -0.13 : -0.36;
  flank.getObjectByName('Grasp claw')!.rotation.z = heavy ? 0.37 : 0.59;
  if (!heavy) {
    other.getObjectByName('Reach forearm')!.rotation.z = -0.15;
    flank.getObjectByName('Reach forearm')!.rotation.z = 0.17;
  }
  body.add(flank, other);
  if (heavy) root.scale.setScalar(0.82);
  return root;
}
