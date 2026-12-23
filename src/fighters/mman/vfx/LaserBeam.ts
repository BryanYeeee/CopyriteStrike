// The beam (docs/characters/m-man.md §9.1): one thin red-white line from each eye, merging within
// a metre into one, with a glow where it lands. Ends where the sim last said. Render only.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';
import type { ProceduralRig } from '../../../presentation/ProceduralRig';

/** How long a reported end stays good (s): a little over the sim's reporting interval. */
const KEEP = 0.12;
const MERGE = 1;
const FORWARD = new THREE.Vector3(0, 0, 1);
const _head = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _meet = new THREE.Vector3();
const _way = new THREE.Vector3();
const _side = new THREE.Vector3();
const _target = new THREE.Vector3();

export class LaserBeam {
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly ball = new THREE.SphereGeometry(1, 10, 8);
  private readonly red = new THREE.MeshBasicMaterial({
    color: 0xff2a1f, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  private readonly white = new THREE.MeshBasicMaterial({ color: 0xfff0ea });
  private readonly group = new THREE.Group();
  /** Left eye, right eye and the merged beam, each a red sheath round a white core. */
  private readonly lines = [0, 1, 2].map((i) => {
    const line = new THREE.Group();
    const sheath = new THREE.Mesh(this.box, this.red);
    const core = new THREE.Mesh(this.box, this.white);
    const width = i === 2 ? 0.1 : 0.05;
    sheath.scale.set(width, width, 1);
    core.scale.set(width * 0.4, width * 0.4, 1);
    line.add(sheath, core);
    this.group.add(line);
    return line;
  });
  private readonly glow = new THREE.Mesh(this.ball, this.red);
  private readonly sparks = Array.from({ length: 7 }, () => new THREE.Mesh(this.box, this.red));
  private readonly end = new THREE.Vector3();
  private left = 0;
  private time = 0;

  constructor() {
    const beam = nightSource(this.lines[2], 0xff2516, 18, 6);
    beam.from.z = -0.5;
    beam.to = new THREE.Vector3(0, 0, 0.5);
    nightSource(this.lines[0], 0xff2719, 9, 5);
    nightSource(this.glow, 0xff4631, 52, 10);
    this.group.add(this.glow, ...this.sparks);
    this.group.traverse((o) => { o.frustumCulled = false; });
  }

  /** The beam now ends at this world point. */
  report(x: number, y: number, z: number): void {
    this.end.set(x, y, z);
    this.left = KEEP;
  }

  off(): void { this.left = 0; }

  update(rig: ProceduralRig, dt: number): void {
    this.left -= dt;
    this.time += dt;
    const root = rig.root;
    if (this.left <= 0) {
      this.group.removeFromParent();
      return;
    }
    if (this.group.parent !== root) root.add(this.group);
    root.updateWorldMatrix(true, false);
    rig.jointPosition('head', _head);
    _way.copy(this.end).sub(_head);
    const length = _way.length();
    _way.divideScalar(length || 1);
    _side.set(-_way.z, 0, _way.x).normalize();
    _meet.copy(_head).addScaledVector(_way, Math.min(MERGE, length)).y += 0.1;
    // Drawn in the figure's space, like the rest of his effects.
    const toLocal = (v: THREE.Vector3) => root.worldToLocal(v);
    const target = toLocal(_target.copy(this.end));
    const meet = toLocal(_meet);
    for (let i = 0; i < 2; i++) {
      _eye.copy(_head).addScaledVector(_side, i === 0 ? -0.08 : 0.08).addScaledVector(_way, 0.22).y += 0.1;
      this.stretch(this.lines[i]!, toLocal(_eye), meet);
    }
    this.stretch(this.lines[2]!, meet, target);
    this.glow.position.copy(target);
    this.glow.scale.setScalar((0.22 + 0.07 * Math.sin(this.time * 47)) / (root.scale.x || 1));
    this.scatter(target, root.scale.x || 1);
  }

  /** Short flicks of fire flying off the burn. */
  private scatter(at: THREE.Vector3, scale: number): void {
    this.sparks.forEach((spark, i) => {
      const phase = (this.time * 5 + i * 0.37) % 1;
      const angle = i * 2.4 + Math.floor(this.time * 5 + i * 0.37) * 1.9;
      _way.set(Math.cos(angle), Math.sin(angle * 1.7) * 0.6 + 0.5, Math.sin(angle)).normalize();
      spark.position.copy(at).addScaledVector(_way, (0.15 + phase * 0.7) / scale);
      spark.quaternion.setFromUnitVectors(FORWARD, _way);
      spark.scale.set(0.03, 0.03, Math.max(1e-3, 0.3 * (1 - phase))).divideScalar(scale);
    });
  }

  dispose(): void {
    this.group.removeFromParent();
    this.box.dispose();
    this.ball.dispose();
    this.red.dispose();
    this.white.dispose();
  }

  private stretch(line: THREE.Group, from: THREE.Vector3, to: THREE.Vector3): void {
    _way.copy(to).sub(from);
    const length = _way.length();
    line.position.copy(from).addScaledVector(_way, 0.5);
    if (length > 1e-4) line.quaternion.setFromUnitVectors(FORWARD, _way.divideScalar(length));
    line.scale.set(1, 1, Math.max(1e-3, length));
  }
}
