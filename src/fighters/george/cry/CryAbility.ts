// 1: Cry (docs/characters/george-pig.md §8). A fountain of tears leaves water patches in a
// sunflower spread; running through them speeds him up (the boost lives in `george.patches`).
import * as THREE from 'three';
import type { ButtonState } from '../../../input/actions';
import { SOLIDS } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import { Cooldown } from '../../Cooldown';
import type { AbilityContext, AbilityModule, AbilityStatus, PresentContext } from '../../types';
import { GEORGE_ICONS } from '../icons';
import { GEORGE_BODY_ID, type GeorgeBody } from '../GeorgeBody';
import { GroundPatchesAbility, PATCHES_ID } from '../mud/GroundPatchesAbility';
import { TearDrops } from '../vfx/TearDrops';
import { fountainOffset, fountainTime } from './cryMath';
import type { CryTuning } from './tuning';

export const CRY_ID = 'george.cry';
export const CRY_ACTION = 'cry';
const MAX_PATCHES = 24;
const _hit = createHit();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _offset = { x: 0, z: 0 };
const DOWN = new THREE.Vector3(0, -1, 0);

export class CryAbility implements AbilityModule {
  readonly id = CRY_ID;
  readonly icon = GEORGE_ICONS.tears;
  private tuning!: CryTuning;
  private readonly cooldown = new Cooldown();
  private readonly drops = new TearDrops();
  private casting = false;
  private castTime = 0;
  private spawned = 0;
  /** Fountain and patch size for this cast: bigger as a dinosaur, kept after he shrinks. */
  private size = 1;
  private readonly centre = new THREE.Vector3();
  private readonly shown: AbilityStatus = {
    label: 'Cry', cooldown: 0, active: false, tint: '#3ec6ff',
  };

  get visual(): THREE.Object3D {
    return this.drops.root;
  }

  init(): void {}

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.cooldown.tick(dt);
    // `george.patches` owns the section: it needs the boost numbers too.
    this.tuning ??= ctx.module<GroundPatchesAbility>(PATCHES_ID)!.cry;
    const t = this.tuning;
    if (this.casting) {
      this.castTime += dt;
      this.spawnDue(ctx);
      if (this.castTime >= t.cryCastTime) {
        this.casting = false;
        ctx.gate.end(CRY_ACTION);
      }
    } else if (button.pressed && this.cooldown.ready && ctx.gate.allows(CRY_ACTION)) {
      this.begin(ctx);
    }
    this.shown.cooldown = this.cooldown.share;
    this.shown.active = this.casting;
    this.shown.icon = ctx.module<GeorgeBody>(GEORGE_BODY_ID)?.form === 'dino' ? GEORGE_ICONS.bigTears : undefined;
  }

  present(_ctx: PresentContext, frameDt: number): void {
    this.drops.update(frameDt);
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  reset(): void {
    this.casting = false;
  }

  dispose(): void {
    this.drops.dispose();
  }

  private begin(ctx: AbilityContext): void {
    const t = this.tuning;
    this.casting = true;
    this.castTime = 0;
    this.spawned = 0;
    this.centre.copy(ctx.motor.snapshot.position);
    const form = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    this.size = form?.form === 'dino' ? form.dino.dinoCryScale : 1;
    this.cooldown.start(t.cryCooldown);
    ctx.gate.begin(CRY_ACTION);
    ctx.events.emit('ability:used', { ability: CRY_ID, variant: 'start', duration: t.cryCastTime });
    // The drops are all aimed at the planned patches, timed to land as each one appears.
    const body = ctx.module<GeorgeBody>(GEORGE_BODY_ID);
    const eyes = this.centre.y + (body?.chestHeight() ?? 1) + 0.2;
    const n = Math.min(t.cryPatches, MAX_PATCHES);
    const per = Math.max(1, Math.round(t.cryParticles / n));
    for (let i = 0; i < n; i++) {
      fountainOffset(i, n, t.cryFountainRadius * this.size, _offset);
      _to.set(this.centre.x + _offset.x, this.centre.y, this.centre.z + _offset.z);
      const land = fountainTime(i, n, t.cryCastTime);
      for (let k = 0; k < per; k++) {
        _from.set(this.centre.x, eyes, this.centre.z);
        this.drops.launch(_from, _to, 0.5, Math.max(0, land - 0.5) + k * 0.02);
      }
    }
  }

  /** Patches whose time has come; a raycast down finds each floor, none → skipped. */
  private spawnDue(ctx: AbilityContext): void {
    const t = this.tuning;
    const n = Math.min(t.cryPatches, MAX_PATCHES);
    const patches = ctx.module<GroundPatchesAbility>(PATCHES_ID);
    while (this.spawned < n && this.castTime >= fountainTime(this.spawned, n, t.cryCastTime)) {
      fountainOffset(this.spawned, n, t.cryFountainRadius * this.size, _offset);
      this.spawned++;
      _from.set(this.centre.x + _offset.x, this.centre.y + 2, this.centre.z + _offset.z);
      if (!ctx.physics.raycast(_from, DOWN, 4, SOLIDS, _hit)) continue;
      _normal.copy(_hit.normal);
      _to.copy(_from).addScaledVector(DOWN, _hit.distance);
      patches?.spawnWater(_to, _normal, this.size);
    }
  }
}
