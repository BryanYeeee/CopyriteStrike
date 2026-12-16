// Holding Shift while moving turns the walk into the bunny-hop run (docs/characters/george-pig.md
// §4.2). A passive: it asks for the state, and tells it which lead-thrown puddles are worth
// hopping into (§6). As a dinosaur the hop is a stomping one, and each landing slams.
import * as THREE from 'three';
import type { ButtonState } from '../../../input/actions';
import type { MotorContext } from '../../../movement/types';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { AbilityContext, AbilityModule } from '../../types';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { GroundPatchesAbility, MUD_PUDDLE, PATCHES_ID } from '../mud/GroundPatchesAbility';
import { mudHopSection, type MudHopTuning } from '../mud/tuning';
import { HOP_ABILITY, HOP_STATE, HopState, type HopTarget } from './HopState';
import { hopSection } from './tuning';

/** `Patch.tag` of a puddle thrown ahead of a hop. */
export const HOP_TARGET_TAG = 1;
const DEG = Math.PI / 180;
const _from = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hit = createHit();

export class BunnyHopAbility implements AbilityModule {
  readonly id = HOP_ABILITY;
  state!: HopState;
  private ctx!: AbilityContext;
  private mud!: MudHopTuning;
  private readonly found: HopTarget = { x: 0, y: 0, z: 0, id: 0 };

  init(ctx: AbilityContext): void {
    this.ctx = ctx;
    const owner = ctx.def.id;
    const tuning = ctx.tuning.register(hopSection, { owner });
    this.mud = ctx.tuning.register(mudHopSection, { owner });
    this.state = new HopState(tuning, this.mud, (motor, heading) => this.pick(motor, heading));
    ctx.motor.registerState(this.state);
  }

  fixedUpdate(ctx: AbilityContext, _button: Readonly<ButtonState>, _dt: number): void {
    const snap = ctx.motor.snapshot;
    if (ctx.debug.on('velocity')) this.draw(ctx);
    // `sprintConfirmed` is Shift held past the tap threshold, so a dodge tap never starts a hop.
    if (snap.stateId !== 'ground' || !snap.grounded || !snap.sprintConfirmed) return;
    if (ctx.intents.wishMag <= 0) return;
    if (!ctx.module<GeorgeBody>(GEORGE_BODY_ID)) return;
    ctx.motor.requestState(HOP_STATE);
  }

  statusTag(): string | null {
    return this.state.hasTarget ? 'MUD-HOP' : null;
  }

  dispose(): void {}

  /** Whether `p` is a puddle this hop may aim at, and how far off `heading` it lies (rad). */
  private candidate(
    motor: MotorContext, p: { position: THREE.Vector3; age: number }, heading: THREE.Vector3,
  ): number {
    const m = this.mud;
    const dx = p.position.x - motor.position.x;
    const dz = p.position.z - motor.position.z;
    const d = Math.hypot(dx, dz);
    if (d > m.mudHopMaxDistance || d < 0.5 || p.age > m.mudHopRecent) return -1;
    const angle = Math.acos(Math.min(1, (dx * heading.x + dz * heading.z) / d));
    if (angle > m.mudHopAngle * DEG) return -1;
    // A clear line from 0.4 m above his feet to 0.4 m above the puddle.
    _from.set(motor.position.x, motor.position.y + 0.4, motor.position.z);
    _dir.set(dx, p.position.y - motor.position.y, dz);
    const length = _dir.length();
    _dir.divideScalar(length);
    if (this.ctx.physics.raycast(_from, _dir, length, SOLIDS, _hit) && _hit.distance < length - 0.05) {
      return -1;
    }
    return angle;
  }

  /** The smallest angle off the heading, then the nearest. Only his own recent lead puddles. */
  private pick(motor: MotorContext, heading: THREE.Vector3): HopTarget | null {
    const patches = this.ctx.module<GroundPatchesAbility>(PATCHES_ID)?.patches;
    if (!patches) return null;
    let best = Infinity;
    let bestDistance = Infinity;
    let any = false;
    for (const p of patches.all) {
      if (!p.alive || p.spent || !p.floor || p.tag !== HOP_TARGET_TAG) continue;
      if (p.kind.id !== MUD_PUDDLE || p.ownerId !== this.ctx.def.id) continue;
      const angle = this.candidate(motor, p, heading);
      if (angle < 0) continue;
      const distance = Math.hypot(p.position.x - motor.position.x, p.position.z - motor.position.z);
      if (angle < best - 1e-3 || (angle < best + 1e-3 && distance < bestDistance)) {
        best = angle;
        bestDistance = distance;
        this.found.x = p.position.x;
        this.found.y = p.position.y;
        this.found.z = p.position.z;
        this.found.id = p.serial;
        any = true;
      }
    }
    return any ? this.found : null;
  }

  /** F3: the held target, the predicted landing and the candidates. */
  private draw(ctx: AbilityContext): void {
    const patches = ctx.module<GroundPatchesAbility>(PATCHES_ID)?.patches;
    if (patches) {
      for (const p of patches.all) {
        if (p.alive && !p.spent && p.tag === HOP_TARGET_TAG) ctx.debug.cross(p.position, 0.3, 0xffcc44);
      }
    }
    const s = this.state;
    if (ctx.motor.snapshot.stateId !== HOP_STATE) return;
    if (s.hasTarget) ctx.debug.cross(_from.set(s.target.x, s.target.y + 0.05, s.target.z), 0.8, 0x44ff88);
    const { position, velocity } = ctx.motor.snapshot;
    const t = s.nominalRemaining / s.rateScale;
    _from.set(position.x + velocity.x * t, position.y + 0.05, position.z + velocity.z * t);
    ctx.debug.cross(_from, 0.5, 0x44aaff);
  }
}
