// The web line. Hold to swing from an anchor, or to web the enemy under the crosshair.
// Fire while swinging to zip along it; fire while holding an enemy to drop kick them.
import { Vector3 } from 'three';
import { angleToPoint, chestOf } from '../../../combat/hitTests';
import type { ButtonState } from '../../../input/actions';
import { Layer } from '../../../physics/collisionGroups';
import { createHit } from '../../../physics/PhysicsWorld';
import type { Anchor } from '../../../world/AnchorRegistry';
import { selectAnchor, type AnchorQuery } from '../../../world/selectAnchor';
import type {
  AbilityContext, AbilityModule, AbilitySlot, AbilityStatus, PresentContext,
} from '../../types';
import { isBusy } from '../busy';
import { EnemyTether } from '../webTether/EnemyTether';
import { KICK_ID, KickState } from '../webTether/KickState';
import { webTetherSection } from '../webTether/tuning';
import { SWING_ID, SwingState, type SwingRequest } from './SwingState';
import { Tether } from './Tether';
import { webSwingSection, webZipSection, type WebSwingTuning, type WebZipTuning } from './tuning';
import { ZIP_ID, ZipState, type ZipRequest } from './ZipState';

/** How often the candidate highlight refreshes while the button is up (ticks). */
const HIGHLIGHT_INTERVAL = 6;
/** A ray that stops this close to the anchor still counts as seeing it (m). */
const LOS_SLACK = 0.5;
/** How far down to look for the floor under a swing (m). */
const FLOOR_REACH = 120;
const DOWN = new Vector3(0, -1, 0);

const _origin = new Vector3();
const _direction = new Vector3();
const _hand = new Vector3();
const _chest = new Vector3();

export class WebSwingAbility implements AbilityModule {
  readonly id = SWING_ID;
  private readonly tether = new Tether();
  private context!: AbilityContext;
  private tuning!: WebSwingTuning;
  private state!: SwingState;
  private zip!: ZipState;
  private zipTuning!: WebZipTuning;
  private enemy!: EnemyTether;
  private unsubscribe: (() => void) | null = null;
  private readonly zipRequest: ZipRequest = { anchor: null };
  private readonly shown: AbilityStatus = { label: 'Web', cooldown: 0, active: false };
  private candidate: Anchor | null = null;
  private ticks = 0;
  private speed = 0;
  private readonly hit = createHit();
  private readonly query = {
    origin: _origin, forward: new Vector3(), velocity: new Vector3(),
 aimOrigin: new Vector3(),
 aimDir: new Vector3(0, 0, -1), runSpeed: 0,
  } satisfies AnchorQuery;
  private readonly request: SwingRequest = { anchor: null, maxLength: Infinity };

  get visual() {
    return this.tether.mesh;
  }

  init(ctx: AbilityContext): void {
    this.context = ctx;
    this.tuning = ctx.tuning.register(webSwingSection, { owner: ctx.def.id });
    this.state = new SwingState(this.tuning, ctx.def.body.tetherOrigin);
    ctx.motor.registerState(this.state);
    const zipTuning = ctx.tuning.register(webZipSection, { owner: ctx.def.id });
    this.zipTuning = zipTuning;
    this.zip = new ZipState(zipTuning, ctx.def.body.tetherOrigin, () => {
      this.state.needsRepress = true;
    });
    ctx.motor.registerState(this.zip);
    const tetherTuning = ctx.tuning.register(webTetherSection, { owner: ctx.def.id });
    this.enemy = new EnemyTether(tetherTuning, () => {
      this.state.needsRepress = true;
    });
    ctx.motor.registerState(new KickState(tetherTuning, this.enemy, ctx.combat, {
      id: ctx.self.id, chestHeight: ctx.def.body.tetherOrigin, radius: ctx.def.body.radius,
    }));
    this.unsubscribe = ctx.events.on('combat:reset', ({ target }) => {
      if (this.enemy.target?.id === target) this.enemy.release();
    });
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    this.state.held = this.zip.held = button.held;
    this.speed = ctx.motor.snapshot.velocity.length();
    const { stateId } = ctx.motor.snapshot;
    this.enemy.pull(ctx);
    this.shown.active =
      stateId === SWING_ID || stateId === ZIP_ID || stateId === KICK_ID || !!this.enemy.target;
    if (this.enemy.target) {
      this.candidate = null;
      this.holdEnemy(ctx, button, stateId);
      return;
    }
    if (stateId === SWING_ID) {
      this.candidate = null;
      this.tryZip(ctx, button);
      return;
    }
    if (!button.held) this.state.needsRepress = false;
    if (isBusy(stateId)) {
      if (button.pressed) this.state.needsRepress = true; // ignored, not queued
      this.candidate = null;
      return;
    }
    // Enemies win over anchors, but only on the tick of the press.
    if (button.pressed && this.enemy.tryAttach(ctx)) {
      this.candidate = null;
      this.shown.active = true;
      return;
    }
    if (button.held) {
      this.candidate = this.select(ctx);
      if (this.candidate && !this.state.needsRepress) {
        this.request.anchor = this.candidate;
        this.request.maxLength = this.clearingLength(ctx, this.candidate);
        ctx.motor.requestState(SWING_ID, this.request);
      }
    } else if (ctx.debug.on('anchors')) {
      if (this.ticks++ % HIGHLIGHT_INTERVAL === 0) this.candidate = this.select(ctx);
    } else this.candidate = null;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  /** What the fire button does while the line is out, instead of shooting. */
  slotLabel(slot: AbilitySlot): string | null {
    if (slot !== 'primary') return null;
    if (this.enemy.target) return 'Kick';
    if (this.context.motor.snapshot.stateId !== SWING_ID) return null;
    return this.zips(this.context) ? 'Zip' : null;
  }

  statusTag(): string | null {
    return this.enemy.target ? 'TETHERED' : null;
  }

  /** Release yanks them in; a primary press is ours, and drop kicks them. */
  private holdEnemy(ctx: AbilityContext, button: Readonly<ButtonState>, stateId: string): void {
    if (stateId === KICK_ID) {
      this.enemy.hold(ctx);
    } else if (!button.held) {
      this.enemy.yank(ctx);
    } else {
      this.enemy.hold(ctx);
      if (!ctx.buttons.get('primary').pressed) return;
      ctx.buttons.claim('primary');
      if (!isBusy(stateId)) ctx.motor.requestState(KICK_ID);
    }
  }

  /** While swinging, a primary press is ours: it zips to the anchor. */
  private tryZip(ctx: AbilityContext, button: Readonly<ButtonState>): void {
    if (!ctx.buttons.get('primary').pressed || !button.held) return;
    if (!this.zips(ctx)) return;
    ctx.buttons.claim('primary');
    this.zipRequest.anchor = this.state.anchor;
    ctx.motor.requestState(ZIP_ID, this.zipRequest);
  }

  /** Hanging from the drone, the press is a shot unless you are looking at it. */
  private zips(ctx: AbilityContext): boolean {
    const anchor = this.state.anchor;
    if (!anchor) return false;
    const cone = (this.zipTuning.zipDroneAngle * Math.PI) / 180;
    return !anchor.priority || angleToPoint(ctx.aim.origin, ctx.aim.dir, anchor.position) <= cone;
  }

  present({ snapshot, presenter }: PresentContext): void {
    const { debug } = this.context;
    if (debug.on('anchors')) this.drawAnchors(snapshot.position, snapshot.attachPoint);
    const enemy = this.enemy.target;
    const end = enemy ? chestOf(enemy, _chest) : null;
    presenter.reachFor?.(end);
    const { reeled } = this.enemy;
    const lineEnd = end ?? snapshot.attachPoint ?? (reeled ? chestOf(reeled, _chest) : null);
    if (lineEnd && debug.showTether) {
      this.tether.show(presenter.getSocket('handR', _hand), lineEnd);
    } else this.tether.hide();
  }

  hudLine(): string {
    const { anchor, length, targetLength } = this.state;
    if (this.enemy.target) return `tether ${this.enemy.target.id}`;
    if (this.shown.active && !anchor) return `zip · |v| ${this.speed.toFixed(1)}`;
    if (!anchor) return `swing – · candidate ${this.candidate?.id ?? '–'}`;
    return (
      `swing ${anchor.id} · rope ${length.toFixed(1)}/${targetLength.toFixed(1)} m` +
      ` · |v| ${this.speed.toFixed(1)}`
    );
  }

  dispose(): void {
    this.unsubscribe?.();
    this.tether.dispose();
  }

  private select(ctx: AbilityContext): Anchor | null {
    const { snapshot } = ctx.motor;
    _origin.copy(snapshot.position).y += ctx.def.body.tetherOrigin;
    const { query } = this;
    query.forward.copy(ctx.intents.cameraForward);
    query.velocity.copy(snapshot.velocity);
    query.runSpeed = ctx.movement.ground.runSpeed;
    query.aimOrigin.copy(ctx.aim.origin);
    query.aimDir.copy(ctx.aim.dir);
    return selectAnchor(ctx.anchors.all, query, this.tuning, this.isVisible);
  }

  private clearingLength(ctx: AbilityContext, anchor: Anchor): number {
    const { position } = ctx.motor.snapshot;
    const originHeight = ctx.def.body.tetherOrigin;
    _origin.copy(position).y += originHeight;
    if (!ctx.physics.raycast(_origin, DOWN, FLOOR_REACH, Layer.WORLD, this.hit)) return Infinity;
    const floor = _origin.y - this.hit.distance;
    return anchor.position.y - floor - originHeight - this.tuning.groundClearance;
  }

  private readonly isVisible = (anchor: Anchor, distance: number): boolean => {
    if (!this.tuning.requireLineOfSight) return true;
    _direction.copy(anchor.position).sub(_origin).divideScalar(distance);
    const blocked = this.context.physics.raycast(
      _origin, _direction, distance, Layer.WORLD, this.hit,
    );
    return !blocked || this.hit.distance >= distance - LOS_SLACK;
  };

  /** White in reach, teal for the current choice, magenta when attached. */
  private drawAnchors(position: Vector3, attached: Vector3 | null): void {
    const { debug, anchors, def } = this.context;
    const { anchorMinDistance: min, anchorMaxDistance: max } = this.tuning;
    _origin.copy(position).y += def.body.tetherOrigin;
    for (const anchor of anchors.all) {
      const distance = _origin.distanceTo(anchor.position);
      if (distance >= min && distance <= max) debug.cross(anchor.position, 0.7, 0xffffff);
    }
    if (attached) debug.cross(attached, 1.2, 0xff33ff);
    else if (this.candidate) debug.cross(this.candidate.position, 1.2, 0x2bf0d0);
  }
}
