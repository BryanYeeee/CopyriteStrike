// An original practice dummy: padded canvas, tape bands, a ringed face. Reads the sim only.
import { nightSource } from '../../render/NightLights';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EventBus } from '../../core/EventBus';
import type { GameEvents } from '../../core/events';
import type { FighterUi } from '../../fighters/types';
import { angleDelta } from '../../core/math';
import { PALETTE } from '../../render/atmosphere';
import { boltMesh, setBolt } from '../../vfx/bolt';
import type { VfxTuning } from '../../vfx/tuning';
import { HEIGHT, type TrainingDummy } from './TrainingDummy';

/** Its HUD card: colours and portrait framing, no decor (docs/gui.md §3). */
export const DUMMY_UI: FighterUi = {
  accent: '#ff8c2a', accent2: '#5a2a12', decor: null,
  portrait: { height: 1.52, distance: 1.7 },
};

/** Height the tumble turns about, and where the chest socket sits (m). */
const PIVOT = 0.95;
const CHEST = 1.15;
const MAX_SQUASH = 0.25;
const SQUASH_RECOVERY = 14;
const UP = new THREE.Vector3(0, 1, 0);
const UPRIGHT = new THREE.Quaternion();
const _color = new THREE.Color();
const _axis = new THREE.Vector3();
const _spin = new THREE.Quaternion();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
/** Two arcs of this many pieces crawl over a stunned body (art, not tuning). */
const ARC_SEGMENTS = 5;
const ARCS = 2;

/** A random spot near the surface of the body, about the pivot. */
function onBody(out: THREE.Vector3): THREE.Vector3 {
  const turn = Math.random() * Math.PI * 2;
  return out.set(Math.cos(turn) * 0.42, Math.random() * 1.5 - 0.7, Math.sin(turn) * 0.42);
}

export class DummyPresenter {
  readonly root = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.85, emissive: 0xffffff, emissiveIntensity: 0,
  });
  private readonly mesh: THREE.Mesh;
  private flash = 0;
  private squash = 0;
  private wasGrounded = true;
  private readonly arcs = boltMesh(ARCS * ARC_SEGMENTS, PALETTE.electric);

  constructor(
    private readonly dummy: TrainingDummy,
    private readonly tuning: VfxTuning,
    events: EventBus<GameEvents>,
    tint = 0xffffff,
  ) {
    this.material.color.setHex(tint);
    this.mesh = new THREE.Mesh(buildBody(), this.material);
    this.mesh.castShadow = true;
    this.mesh.position.y = -PIVOT;
    this.pivot.position.y = PIVOT;
    nightSource(this.arcs, 0x55caff, 12, 6).from.y = 0.95;
    this.arcs.visible = false;
    this.pivot.add(this.mesh, this.arcs);
    this.root.add(this.pivot);
    this.root.rotation.y = dummy.facingYaw;
    events.on('combat:hit', ({ target }) => {
      if (target === dummy.id) this.flash = tuning.hitFlashTime;
    });
    events.on('combat:reset', ({ target }) => {
      if (target !== dummy.id) return;
      this.flash = this.squash = 0;
      this.pivot.quaternion.identity();
      this.root.rotation.y = dummy.facingYaw;
    });
  }

  /** `alpha` blends between the last two ticks; `lookAt` is the player's position. */
  update(alpha: number, frameDt: number, lookAt: THREE.Vector3): void {
    const { dummy, root, tuning } = this;
    root.position.lerpVectors(dummy.previous, dummy.position, alpha);

    if (dummy.hitstun > 0) this.tumble(frameDt);
    else {
      this.pivot.quaternion.slerp(UPRIGHT, 1 - Math.exp(-tuning.dummyTurnSharpness * 2 * frameDt));
      const yaw = Math.atan2(root.position.x - lookAt.x, root.position.z - lookAt.z);
      const turn = angleDelta(root.rotation.y, yaw);
      root.rotation.y += turn * (1 - Math.exp(-tuning.dummyTurnSharpness * frameDt));
    }

    if (dummy.grounded && !this.wasGrounded) {
      this.squash = Math.min(MAX_SQUASH, dummy.landedSpeed * tuning.landSquash);
    }
    this.wasGrounded = dummy.grounded;
    this.squash *= Math.exp(-SQUASH_RECOVERY * frameDt);
    const size = dummy.standingHeight / HEIGHT;
    root.scale.set(1 + this.squash / 2, 1 - this.squash, 1 + this.squash / 2).multiplyScalar(size);

    this.flash = Math.max(0, this.flash - frameDt);
    this.glow();
  }

  /** White on a hit; cyan flicker, shivers and crawling arcs while electrocuted. */
  private glow(): void {
    const zapped = this.dummy.effect === 'electric' && this.dummy.hitstun > 0;
    const white = this.flash > 0;
    this.material.emissive.setHex(white || !zapped ? 0xffffff : PALETTE.electric);
    this.material.emissiveIntensity = white ? 1 : zapped ? 0.2 + 0.6 * Math.random() : 0;
    this.arcs.visible = zapped;
    // It shivers while something holds it in the air, too.
    const held = !!this.dummy.reel?.hold;
    const shake = zapped || held ? this.tuning.stunJitter : 0;
    this.mesh.position.set(
      (Math.random() * 2 - 1) * shake, -PIVOT, (Math.random() * 2 - 1) * shake,
    );
    if (!zapped) return;
    for (let i = 0; i < ARCS; i++) {
      setBolt(this.arcs, i * ARC_SEGMENTS, ARC_SEGMENTS, onBody(_from), onBody(_to), 0.15, 0.03);
    }
    this.arcs.instanceMatrix.needsUpdate = true;
  }

  getSocket(_name: 'chest', out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.root.position).addScaledVector(UP, CHEST * this.dummy.standingHeight / HEIGHT);
  }

  /** End over end, about the axis across its flight, faster when flying faster. */
  private tumble(frameDt: number): void {
    const v = this.dummy.velocity;
    if (this.dummy.hitstop > 0) return;
    _axis.set(v.z, 0, -v.x);
    if (_axis.lengthSq() < 1e-6) return;
    _axis.normalize().applyAxisAngle(UP, -this.root.rotation.y);
    _spin.setFromAxisAngle(_axis, v.length() * this.tuning.tumbleRate * frameDt);
    this.pivot.quaternion.premultiply(_spin);
  }
}

/** One merged, vertex-coloured mesh: a single draw call. Faces −Z. */
function buildBody(): THREE.BufferGeometry {
  const { canvas, tape, face } = PALETTE.dummy;
  const parts: THREE.BufferGeometry[] = [];
  const add = (
    geometry: THREE.BufferGeometry, color: number, x: number, y: number, z = 0, roll = 0,
  ) => {
    geometry.rotateZ(roll).translate(x, y, z);
    _color.setHex(color);
    const count = geometry.attributes.position!.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) _color.toArray(colors, i * 3);
    parts.push(geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)));
  };

  add(new THREE.CapsuleGeometry(0.34, 0.4, 4, 16), canvas, 0, 1.0);
  for (const y of [0.85, 1.18]) add(new THREE.CylinderGeometry(0.355, 0.355, 0.09, 16), tape, 0, y);
  add(new THREE.SphereGeometry(0.24, 16, 12), canvas, 0, 1.66);
  add(new THREE.TorusGeometry(0.12, 0.028, 8, 20), face, 0, 1.67, -0.215);
  for (const side of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.1, 0.3, 3, 10), canvas, side * 0.43, 1.05, 0, side * 0.45);
    add(new THREE.CapsuleGeometry(0.12, 0.3, 3, 10), canvas, side * 0.17, 0.27);
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 12), tape, side * 0.17, 0.2);
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
