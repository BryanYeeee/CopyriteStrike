// Placeholder: an air ball and three rings of plain blocks. Render only.
import {
  BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';
import type { AvatarRings } from './AvatarRings';
import { ringPoint } from './ringLayout';
import type { AvatarTuning } from './tuning';

const COLORS = [0x8a7a66, 0x3fb4ff, 0xff6a10];
const place = new Vector3();
const scale = new Vector3();
const still = new Quaternion();
const matrix = new Matrix4();
const color = new Color();

export class AvatarView {
  readonly root = new Group();
  private readonly blocks = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), 72);
  private readonly ball = new Mesh(new SphereGeometry(1, 16, 10),
    new MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.16, depthWrite: false }));

  constructor() {
    for (const mesh of [this.blocks, this.ball]) {
      mesh.frustumCulled = false;
      mesh.userData.skipSoulMask = true;
      this.root.add(mesh);
    }
    for (let i = 0; i < 72; i++) this.blocks.setColorAt(i, color.setHex(COLORS[0]!));
    this.root.visible = false;
  }

  update(rings: AvatarRings, t: AvatarTuning, centre: Vector3, yaw: number, time: number): void {
    this.ball.position.copy(centre);
    this.ball.scale.setScalar(t.ballRadius);
    this.blocks.count = 0;
    const full = Math.round(t.segments);
    for (let ring = 0; ring < 3; ring++) {
      for (let i = 0; i < Math.floor(rings.left[ring]!); i++) {
        ringPoint(place, centre, yaw, t.ballRadius, ring, i, full, time);
        this.blocks.setColorAt(this.blocks.count, color.setHex(COLORS[ring]!));
        this.blocks.setMatrixAt(this.blocks.count++, matrix.compose(place, still, scale.setScalar(t.ringBlock)));
      }
    }
    this.blocks.instanceMatrix.needsUpdate = true;
    if (this.blocks.instanceColor) this.blocks.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.blocks, this.ball]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
  }
}
