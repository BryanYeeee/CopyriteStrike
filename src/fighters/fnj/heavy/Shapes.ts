// J's RMB: his active shape, aimed by hand (§10). 2 right after a blow sends F after whoever it hit.
import type { Combatant } from '../../../combat/types';
import { yawFromDirection } from '../../../movement/states/common';
import { Vector3 } from 'three';
import type { AbilityContext } from '../../types';
import type { PairId } from '../arsenal/pairs';
import type { BigFrame } from '../combo/bigs/Big';
import { Hammer } from '../combo/bigs/Hammer';
import { Setup } from '../combo/bigs/Setup';
import { pick, SHOULDER_HEIGHT } from '../combo/targeting';
import type { Combo } from '../combo/Combo';
import type { Duo } from '../duo/Duo';
import { BallSpin } from './BallSpin';
import { HandBat } from './HandBat';
import type { HeavyMove } from './HeavyMove';

const _eye = new Vector3();

export class Shapes {
  private readonly ball = new BallSpin();
  private readonly hammer = new Hammer(true);
  private readonly bat = new HandBat();
  private readonly forward = new Vector3(0, 0, -1);
  private frame: BigFrame | null = null;
  /** Whoever the last blow hit. */
  struck: Combatant | null = null;
  /** The last victim of the bat or hammer, the sword F goes after them with, and how long he may. */
  chased: Combatant | null = null;
  private chaser: PairId = 'grass';
  private chaseLeft = 0;

  get busy(): boolean { return this.ball.busy || this.hammer.pending || this.bat.busy; }
  /** 2 waits for the blow, but not for the bat's follow-through. */
  get pending(): boolean { return this.busy && !this.bat.landed; }
  get power(): number { return this.ball.power || this.bat.power; }

  begin(ctx: AbilityContext, duo: Duo, heavy: HeavyMove, pair: PairId): void {
    ctx.gate.begin('heavy', () => this.drop(ctx)); // first: it cancels the combo, and its poses
    this.aim(ctx);
    const f = this.frame ??= { ctx, duo, heavy, setup: new Setup(), forward: this.forward, rate: 1, dt: 0 };
    f.rate = heavy.attackRate;
    if (pair === 'grass') this.ball.begin(f);
    else if (pair === 'demon') this.bat.begin(f);
    else {
      _eye.copy(ctx.self.position).y += SHOULDER_HEIGHT;
      this.hammer.target = pick(ctx, _eye, heavy.flurry.grabRange, heavy.flurry.grabAssist);
      this.hammer.begin(f);
    }
  }

  /** How many swings F answers with, on the tick a blow lands. */
  update(ctx: AbilityContext, heavy: HeavyMove, held: boolean, dt: number): number {
    this.chaseLeft -= dt;
    if (this.chaseLeft <= 0) this.chased = null;
    if (!this.busy) return 0;
    const f = this.frame!;
    f.rate = heavy.attackRate;
    f.dt = dt * f.rate;
    ctx.motor.face(this.aim(ctx));
    const grabbed = this.hammer.target;
    let answers = 0;
    if (this.ball.update(f, held)) {
      this.struck = this.ball.struck;
      answers = 1;
    }
    if (this.hammer.update(f)) {
      this.struck = grabbed;
      this.chase(grabbed, 'demon', heavy);
      if (grabbed) ctx.module<Combo>('fnj.combo')!.hammered(grabbed, heavy.flurry.grabStun);
      answers = f.rate > 1 ? 2 : 1; // hasted, F gets two in
    }
    if (this.bat.update(f, held)) {
      this.struck = this.bat.struck;
      this.chase(this.struck, 'grass', heavy);
    }
    if (!this.busy) ctx.gate.end('heavy');
    return answers;
  }

  private chase(target: Combatant | null, pair: PairId, heavy: HeavyMove): void {
    this.chased = target;
    this.chaser = pair;
    this.chaseLeft = heavy.flurry.chaseTime;
  }

  private aim(ctx: AbilityContext): number {
    this.forward.copy(ctx.intents.cameraForward).setY(0).normalize();
    return yawFromDirection(this.forward.x, this.forward.z);
  }

  /** 2 sends F after someone right now. */
  get chasing(): boolean { return this.chased !== null; }

  /** `pair` has just been drawn: whoever F goes after with it. J's follow-through gives way. */
  follow(ctx: AbilityContext, pair: PairId): Combatant | null {
    const chased = pair === this.chaser ? this.chased : null;
    this.chased = null;
    if (!this.bat.busy) return chased;
    this.bat.stop();
    ctx.gate.end('heavy');
    return chased;
  }

  /** Interrupted. */
  drop(ctx: AbilityContext): void {
    if (!this.busy) return;
    this.halt();
    ctx.gate.end('heavy');
    ctx.events.emit('ability:used', { ability: 'fnj.cancel' });
  }

  halt(): void {
    this.ball.stop();
    this.hammer.stop();
    this.bat.stop();
    this.struck = this.chased = null;
  }
}
