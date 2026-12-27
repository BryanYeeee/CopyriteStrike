// Blue J's wing and grin, added to his own rig (§14). Render only.
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry } from 'three';

export function wing(side: number): ShapeGeometry {
  const shape = new Shape();
  // Leading edge out to the claw, then three scallops back to the body.
  shape.moveTo(0, 0.25);
  shape.quadraticCurveTo(0.7, 0.95, 1.35, 0.75);
  shape.quadraticCurveTo(2, 0.55, 2.35, -0.25);
  shape.quadraticCurveTo(1.85, -0.1, 1.6, -0.75);
  shape.quadraticCurveTo(1.25, -0.3, 0.9, -0.85);
  shape.quadraticCurveTo(0.6, -0.35, 0, -0.45);
  const geometry = new ShapeGeometry(shape, 6);
  // Flat over his back: +Y of the drawing is ahead.
  geometry.rotateX(-Math.PI / 2).scale(side, 1, 1);
  return geometry;
}

/** A grin from ear to ear. */
export function grin(): Group {
  const group = new Group();
  const dark = new Mesh(new BoxGeometry(0.56, 0.17, 0.06), new MeshStandardMaterial({ color: 0x03112d, roughness: 0.5 }));
  const white = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.15 });
  const tooth = new BoxGeometry(0.07, 0.055, 0.03);
  group.add(dark);
  for (const row of [1, -1]) {
    for (let i = 0; i < 7; i++) {
      const mesh = new Mesh(tooth, white);
      mesh.position.set((i - 3) * 0.076, row * 0.044, -0.03);
      group.add(mesh);
    }
  }
  return group;
}
