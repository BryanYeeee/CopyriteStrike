// Passive: pushing into a tall wall, airborne or at a sprint, sticks to it.
import { MathUtils } from 'three';
import type { AbilityContext, AbilityModule } from '../../types';
import { ZIP_ID } from '../webSwing/ZipState';
import { wallCrawlSection, type WallCrawlTuning } from './tuning';
import { WALL_ID, WallCrawlState, type WallRequest } from './WallCrawlState';

export class WallCrawlAbility implements AbilityModule {
  readonly id = WALL_ID;
  private tuning!: WallCrawlTuning;
  private context!: AbilityContext;
  /** Horizontal speed on the previous tick: what it was before the wall stopped it. */
  private lastSpeed = 0;
  private readonly request: WallRequest = {};
  private sinceZip = Infinity;
  private unsubscribe: (() => void) | null = null;

  init(ctx: AbilityContext): void {
    this.context = ctx;
    this.tuning = ctx.tuning.register(wallCrawlSection, { owner: ctx.def.id });
    ctx.motor.registerState(new WallCrawlState(this.tuning, ctx.physics, ctx.def.body));
    this.unsubscribe = ctx.events.on('ability:used', ({ ability, variant }) => {
      if (ability === ZIP_ID && variant === 'arrive') this.sinceZip = 0;
    });
  }

  fixedUpdate(ctx: AbilityContext, _button: unknown, dt: number): void {
    this.sinceZip += dt;
    const snap = ctx.motor.snapshot;
    const speed = Math.hypot(snap.velocity.x, snap.velocity.z);
    const runSpeed = Math.max(this.lastSpeed, speed);
    this.lastSpeed = speed;

    const { wishDir, wishMag, sprintHeld } = ctx.intents;
    const able = snap.stateId === 'air' || (snap.stateId === 'ground' && sprintHeld);
    if (!able || !snap.wallTouching || wishMag === 0) return;
    const into = -wishDir.dot(snap.wallNormal);
    if (into < Math.cos(MathUtils.degToRad(this.tuning.wallEnterAngle))) return;
    this.request.runSpeed = runSpeed;
    this.request.sinceZip = this.sinceZip;
    ctx.motor.requestState(WALL_ID, this.request); // the state checks height and cooldown
  }

  statusTag(): string | null {
    return this.context.motor.snapshot.stateId === WALL_ID ? 'ON WALL' : null;
  }

  dispose(): void {
    this.unsubscribe?.();
  }
}
