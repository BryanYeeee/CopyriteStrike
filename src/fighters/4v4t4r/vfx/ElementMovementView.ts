import {
  BufferGeometry, ConeGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, TorusGeometry,
} from 'three';
import type { MotorSnapshot } from '../../../movement/types';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';
import type { Element } from '../movementProfiles';

export class ElementMovementView {
  readonly root = new Group();
  private readonly board = new Mesh(new IcosahedronGeometry(0.65, 0), new MeshStandardMaterial({
    color: 0x73624b, roughness: 0.95,
  }));
  private readonly water = new Mesh(new RingGeometry(0.17, 0.72, 32), new MeshBasicMaterial({
    color: 0x6acfff, side: DoubleSide, transparent: true, opacity: 0.52, depthWrite: false,
  }));
  private readonly wind = new Mesh(new TorusGeometry(0.55, 0.045, 5, 32), new MeshBasicMaterial({
    color: 0xffdc94, transparent: true, opacity: 0.62, depthWrite: false,
  }));
  private readonly sparkMaterial = new MeshBasicMaterial({ color: 0xff6035, transparent: true, opacity: 0.77 });
  private readonly sparkGeometry = new ConeGeometry(0.12, 0.52, 6);
  private readonly sparks = Array.from({ length: 4 }, () => new Mesh(this.sparkGeometry, this.sparkMaterial));
  private readonly wing = new Mesh(createWing(), new MeshStandardMaterial({
    color: 0xdd9f45, side: DoubleSide, metalness: 0.15, roughness: 0.75,
  }));
  private jumpElement: Element = 'air';
  private jumpTime = 0;
  private waveTime = 0;
  private time = 0;

  constructor() {
    this.water.rotation.x = -Math.PI / 2;
    this.wind.rotation.x = -Math.PI / 2;
    this.wing.position.y = 1.95;
    this.root.add(this.board, this.water, this.wind, this.wing, ...this.sparks);
    for (const mesh of [this.board, this.water, this.wind, ...this.sparks]) mesh.userData.skipSoulMask = true;
  }

  jump(element: Element): void {
    this.jumpElement = element;
    this.jumpTime = 0.45;
  }

  slide(element: Element): void {
    if (element === 'water') this.waveTime = 0.38;
  }

  update(snap: MotorSnapshot, element: Element, dt: number, rig: ProceduralRig): void {
    this.time += dt;
    this.jumpTime = Math.max(0, this.jumpTime - dt);
    this.waveTime = Math.max(0, this.waveTime - dt);
    const moving = snap.pose === 'run' || snap.pose === 'sprint';
    const jump = this.jumpTime > 0;
    this.wing.visible = snap.pose === '4v4t4r.glide';
    this.board.visible = (element === 'earth' && moving) || (jump && this.jumpElement === 'earth');
    this.board.scale.set(0.88, 0.3 * (jump ? this.jumpTime / 0.45 : 1), 1.36);
    this.board.position.y = 0.02;
    this.board.rotation.y = this.time * 0.4;
    this.water.visible = (element === 'water' && (moving || snap.pose === 'slide')) || this.waveTime > 0;
    this.water.scale.set(1 + 0.13 * Math.sin(this.time * 15), 1.4, 1);
    this.water.position.y = 0.025;
    this.wind.visible = jump && this.jumpElement === 'air';
    this.wind.scale.setScalar(1.7 - this.jumpTime * 1.5);
    this.wind.position.y = 0.38 * Math.sin(this.time * 21) + 0.43;
    this.wind.rotation.z = this.time * 6;
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i]!;
      spark.visible = (element === 'fire' && moving) || (jump && this.jumpElement === 'fire');
      if (!spark.visible) continue;
      if (i < 2) {
        rig.socket(i === 0 ? 'handL' : 'handR', spark.position);
        rig.root.worldToLocal(spark.position);
      } else spark.position.set(i === 2 ? -0.15 : 0.15, 0.19, (i === 2 ? 1 : -1) * Math.sin(this.time * 18) * 0.24);
      spark.scale.setScalar(0.72 + 0.23 * Math.sin(this.time * 31 + i));
      spark.rotation.z = Math.sin(this.time * 27 + i) * 0.25;
    }
  }

  dispose(): void {
    this.board.geometry.dispose();
    this.board.material.dispose();
    this.water.geometry.dispose();
    this.water.material.dispose();
    this.wind.geometry.dispose();
    this.wind.material.dispose();
    this.wing.geometry.dispose();
    this.wing.material.dispose();
    this.sparkGeometry.dispose();
    this.sparkMaterial.dispose();
  }
}

function createWing(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    0, 0.45, -0.48, -1.45, 0, 0.42, 0, -0.02, 0.04,
    0, 0.45, -0.48, 0, -0.02, 0.04, 1.45, 0, 0.42,
  ], 3));
  geometry.computeVertexNormals();
  return geometry;
}
