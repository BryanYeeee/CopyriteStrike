// Placeholder figure until T14: faces the right way, leans, flips, drops low and tumbles.
import * as THREE from 'three';
import { damp } from '../../core/math';
import type { MotorSnapshot } from '../../movement/types';
import { PALETTE } from '../../render/atmosphere';
import type { CharacterPresenter, PresenterContext } from '../types';

/** Height of the flip and tumble pivot (m). */
const PIVOT = 0.9;
const POSE_SHARPNESS = 18;
const SQUASH_RECOVERY = 25;

export class SpidassPresenter implements CharacterPresenter {
  readonly root = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly handL = new THREE.Object3D();
  private readonly handR = new THREE.Object3D();
  private readonly chest = new THREE.Object3D();
  private heightScale = 1;
  private lean = 0;
  private armPitch = 0;
  private legPitch = 0;
  private squash = 0;
  private stride = 0;
  private flipTime = Infinity;
  private flipSign = -1;
  private readonly unsubscribe: (() => void)[];

  constructor(private readonly ctx: PresenterContext) {
    this.build();
    this.unsubscribe = [
      ctx.events.on('movement:airJumped', ({ flip }) => {
        this.flipTime = 0;
        this.flipSign = flip === 'front' ? -1 : 1; // −x tips the head forward
      }),
      ctx.events.on('movement:landed', ({ impactSpeed }) => {
        this.squash = Math.min(0.15, impactSpeed * 0.006);
        this.flipTime = Infinity;
      }),
    ];
  }

  update(snap: MotorSnapshot, frameDt: number): void {
    const { air, slide } = this.ctx.tuning;
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    this.root.position.copy(snap.position);
    this.root.rotation.y = snap.facingYaw;

    let lean = 0;
    let arms = 0;
    let legs = 0;
    this.stride += speed * frameDt * 2.2;
    const swing = Math.sin(this.stride) * Math.min(1, speed / 8);
    switch (snap.pose) {
      case 'run': legs = swing * 0.8; arms = -swing * 0.8; lean = -0.12; break;
      case 'sprint': legs = swing; arms = -1.2; lean = -0.6; break;
      case 'crouch': legs = swing * 0.3; lean = -0.25; break;
      case 'jump': legs = 0.6; arms = 2.2; break;
      case 'fall': legs = 0.2; arms = 1.4; break;
      case 'slide': legs = 1.2; arms = -0.6; lean = 0.6; break;
      case 'swing': legs = -0.4; arms = 2.9; lean = 0.2; break;
    }

    const rate = POSE_SHARPNESS;
    this.lean = damp(this.lean, lean, rate, frameDt);
    this.armPitch = damp(this.armPitch, arms, rate, frameDt);
    this.legPitch = damp(this.legPitch, legs, rate, frameDt);
    const running = snap.pose === 'run' || snap.pose === 'crouch';
    this.armL.rotation.x = running ? -this.armPitch : this.armPitch;
    this.armR.rotation.x = this.armPitch;
    this.legL.rotation.x = this.legPitch;
    this.legR.rotation.x = snap.pose === 'run' || snap.pose === 'sprint' ? -this.legPitch : this.legPitch * 0.5;

    let spin = 0;
    if (snap.pose === 'roll') spin = -Math.PI * 2 * snap.stateProgress;
    else if (this.flipTime < air.flipDuration) {
      this.flipTime += frameDt;
      spin = this.flipSign * Math.PI * 2 * Math.min(1, this.flipTime / air.flipDuration);
    }
    this.pivot.rotation.x = spin + this.lean;

    const low = snap.profile === 'low';
    const target = low ? this.ctx.def.body.lowHeight / this.ctx.def.body.standingHeight : 1;
    const blend = slide.slideTransitionTime;
    this.heightScale = blend > 0 ? damp(this.heightScale, target, 4 / blend, frameDt) : target;
    this.squash = damp(this.squash, 0, SQUASH_RECOVERY, frameDt);
    this.root.scale.y = this.heightScale * (1 - this.squash);
  }

  getSocket(name: 'handL' | 'handR' | 'chest', out: THREE.Vector3): THREE.Vector3 {
    const socket = name === 'handL' ? this.handL : name === 'handR' ? this.handR : this.chest;
    this.root.updateWorldMatrix(true, true);
    return socket.getWorldPosition(out);
  }

  dispose(): void {
    for (const off of this.unsubscribe) off();
    this.root.removeFromParent();
  }

  private build(): void {
    const mat = (color: number, glow = 0) =>
      new THREE.MeshStandardMaterial({
        color, roughness: 0.6, emissive: color, emissiveIntensity: glow,
      });
    const suit = mat(PALETTE.suit);
    const accent = mat(PALETTE.accent, 0.8);
    const scarf = mat(PALETTE.scarf, 0.15);
    const metal = mat(PALETTE.gunmetal);

    /** Adds a box; `y` is measured from the feet. */
    const box = (
      parent: THREE.Object3D, material: THREE.Material,
      w: number, h: number, d: number, x: number, y: number, z = 0,
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Everything hangs off the pivot, so flips and tumbles turn about the middle.
    this.pivot.position.y = PIVOT;
    const body = new THREE.Group();
    body.position.y = -PIVOT;
    this.pivot.add(body);
    this.root.add(this.pivot);

    box(body, suit, 0.44, 0.58, 0.26, 0, 1.19); // torso
    box(body, accent, 0.05, 0.56, 0.02, 0, 1.19, 0.14); // spine line
    box(body, suit, 0.3, 0.3, 0.32, 0, 1.65); // hooded head
    box(body, accent, 0.28, 0.07, 0.03, 0, 1.66, -0.17); // visor, on the −z face
    box(body, scarf, 0.34, 0.1, 0.34, 0, 1.47);
    box(body, scarf, 0.16, 0.07, 0.6, 0.1, 1.45, 0.4).rotation.x = 0.35; // tail
    box(body, accent, 0.16, 0.07, 0.12, 0.1, 1.33, 0.72);

    const limbs = [
      [this.armL, -0.31, this.handL], [this.armR, 0.31, this.handR],
    ] as const;
    for (const [arm, x, hand] of limbs) {
      arm.position.set(x, 1.42, 0);
      box(arm, suit, 0.11, 0.36, 0.11, 0, -0.18);
      box(arm, metal, 0.15, 0.32, 0.15, 0, -0.5); // line launcher
      box(arm, accent, 0.05, 0.08, 0.02, 0, -0.62, -0.085);
      hand.position.set(0, -0.7, 0);
      arm.add(hand);
      body.add(arm);
    }
    for (const [leg, x] of [[this.legL, -0.13], [this.legR, 0.13]] as const) {
      leg.position.set(x, 0.9, 0);
      box(leg, suit, 0.17, 0.9, 0.18, 0, -0.45);
      box(leg, accent, 0.03, 0.8, 0.02, x > 0 ? 0.08 : -0.08, -0.45, -0.09);
      body.add(leg);
    }
    this.chest.position.set(0, 1.3, 0);
    body.add(this.chest);
  }
}
