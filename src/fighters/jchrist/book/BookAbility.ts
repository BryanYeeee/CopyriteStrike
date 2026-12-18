// LMB: throw the book; again while it is out, recall it (docs/characters/j-christ.md §6).
import * as THREE from 'three';
import type { ButtonState } from '../../../input/actions';
import type {
  AbilityContext, AbilityModule, AbilityStatus, PresentContext,
} from '../../types';
import { SIM_DT } from '../../../core/constants';
import { aimYaw, handPoint, towardAim } from '../aiming';
import type { PropHost } from '../propHost';
import { JCHRIST_ICONS } from '../icons';
import { TemporaryBox } from '../../../physics/TemporaryBox';
import { Book, BOOK_ABILITY, type BookPhase } from './Book';
import { discRadius } from './disc';
import { bookSection, type BookTuning } from './tuning';
import { WINE_TINT } from '../flask/WaterToWineAbility';

export const BOOK_ID = BOOK_ABILITY;
/** The gate entry that holds from the throw until the catch. */
export const BOOK_OUT = 'bookOut';
/** How long the body stays turned to the throw (s). */
const FACE_TIME = 0.25;
/** Seconds the catch blends into the hand. */
const CATCH_BLEND = 0.12;
const THROW_BLEND = 0.05;

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _origin = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _right = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _flat = new THREE.Quaternion().setFromAxisAngle(X_AXIS, Math.PI / 2); // cover up
const _spin = new THREE.Quaternion();
const _size = new THREE.Vector3();
const _centre = new THREE.Vector3();
/** The platform sits this far under the book, so pages leaving the book's centre start clear of it (m). */
const PLATFORM_GAP = 0.02;
/** Feet this far under its top still count as on it (m). */
const PASS_TOLERANCE = 0.05;
const NO_ROTATION = new THREE.Quaternion();

/** The hovering book's disc, for the flask to test against. */
export interface BookDisc { x: number; y: number; z: number; radius: number; halfThickness: number }

export class BookAbility implements AbilityModule {
  readonly id = BOOK_ID;
  readonly icon = JCHRIST_ICONS.book;
  private tuning!: BookTuning;
  private book!: Book;
  private platform!: TemporaryBox;
  /** Side of the platform now in the world (m); 0 when there is none. */
  private placedSide = 0;
  /** Whether bodies stand on it now: it is only solid to someone whose feet are above it. */
  private platformSolid = true;
  private facing = 0;
  /** How long LMB has been down since the throw, and whether that made it a hold. */
  private downTime = 0;
  private holdMode = false;
  private snapProps = false;
  private shownPhase: BookPhase = 'held';
  private readonly shown: AbilityStatus = { label: 'Book', cooldown: 0, active: false };

  /** In his hand. Breakdance reads this. */
  get held(): boolean {
    return this.book.phase === 'held';
  }

  /** Out of his hand (flying, hovering or coming home). Breakdance fires pages from it. */
  get away(): boolean {
    return this.book.phase !== 'held';
  }

  /** For tests and debug drawing. */
  get entity(): Book {
    return this.book;
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(bookSection, { owner: ctx.def.id });
    this.book = new Book(this.tuning, ctx.physics, ctx.combat);
    this.platform = new TemporaryBox(ctx.physics);
  }

  /** Fills `out` with the disc and returns true while the book hovers. */
  hoverDisc(out: BookDisc): boolean {
    const b = this.book;
    if (b.phase !== 'hover') return false;
    out.x = b.position.x; out.y = b.position.y; out.z = b.position.z;
    out.radius = discRadius(b.scale, this.tuning.bookLength);
    out.halfThickness = this.tuning.bookRadius * b.scale;
    return true;
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.facing = Math.max(0, this.facing - dt);
    // The windmill keeps it out; holding LMB past the hold time does too.
    const dancing = ctx.gate.isRunning('breakdance');
    if (button.pressed) {
      // Recall works anywhere: it isn't a gate action. Not while the windmill needs it.
      if (this.book.phase === 'held') {
        if (ctx.gate.allows('book')) this.throw(ctx);
      } else if (!dancing && this.book.phase !== 'back') {
        this.holdMode = false;
        this.book.keep = false;
        this.book.recall();
      }
    }
    if (this.book.phase === 'held') this.holdMode = false;
    else if (button.held && !this.holdMode && this.downTime >= 0) {
      this.downTime += dt;
      if (this.downTime >= this.tuning.bookHoldTime) this.holdMode = true;
    }
    if (!button.held) this.downTime = 0; // released: a new press is a new throw or recall
    this.book.keep = dancing || this.holdMode;
    if (this.holdMode && !button.held && !dancing) this.holdMode = false;
    if (this.book.phase !== 'held') {
      const { position } = ctx.motor.snapshot;
      _chest.copy(position).y += ctx.def.body.tetherOrigin;
      if (this.book.tick(dt, _chest, ctx.self.id)) {
        ctx.gate.end(BOOK_OUT);
        ctx.events.emit('ability:used', { ability: BOOK_ID, variant: 'catch', hand: 'L' });
      }
    }
    this.updatePlatform(ctx);
    this.passFromBelow(ctx);
    if (this.facing > 0) ctx.motor.face(aimYaw(ctx));
    this.refreshStatus();
  }

  /**
   * A flat square inscribed in the hovering disc, just under the book, that anyone can stand on. It is put down once the
   * book has settled at its size and nobody is in the way, and re-placed when the size changes.
   */
  private updatePlatform(ctx: AbilityContext): void {
    const b = this.book;
    if (b.phase !== 'hover') {
      this.removePlatform();
      return;
    }
    if (Math.abs(b.scale - b.maxScale) > 0.02 * b.maxScale) return;
    const t = this.tuning;
    const side = t.bookPlatformShare * 2 * discRadius(b.scale, t.bookLength);
    if (Math.abs(side - this.placedSide) < 0.05) return;
    _size.set(side, t.bookPlatformThickness, side);
    // Just under the book: he stands at its level, and its pages leave from above the slab.
    _centre.copy(b.position);
    _centre.y -= t.bookPlatformThickness / 2 + PLATFORM_GAP;
    // Resizing under someone who is standing on it is fine; a first placement waits for room.
    if (this.placedSide > 0) this.platform.spawn(_centre, _size, NO_ROTATION);
    else {
      // His own capsule moves without the query pipeline hearing of it: refresh before asking.
      ctx.physics.refreshQueries();
      if (!this.platform.place(_centre, _size, NO_ROTATION)) return;
    }
    this.placedSide = side;
    this.platformSolid = true; // a new collider starts solid; `passFromBelow` rules on it
  }

  /** One way: he rises through it from below and lands on top, so it can never trap him as it grows. */
  private passFromBelow(ctx: AbilityContext): void {
    if (this.placedSide === 0) return;
    const top = this.book.position.y - PLATFORM_GAP;
    const solid = ctx.motor.snapshot.position.y >= top - PASS_TOLERANCE;
    if (solid === this.platformSolid) return;
    this.platformSolid = solid;
    if (solid) this.platform.solid();
    else this.platform.ghost();
  }

  private removePlatform(): void {
    if (this.placedSide === 0) return;
    this.platform.remove();
    this.placedSide = 0;
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.book.phase === 'held' ? null : 'BOOK OUT';
  }

  reset(): void {
    this.book.reset();
    this.removePlatform();
    this.facing = 0;
    this.downTime = 0;
    this.holdMode = false;
    this.snapProps = true; // the prop jumps back into his hand with no animation
    this.refreshStatus();
  }

  /** Drives the prop from sim state, interpolated; the presenter only draws. */
  present({ presenter, alpha }: PresentContext): void {
    const props = (presenter as Partial<PropHost>).props;
    if (!props) return;
    const phase = this.book.phase;
    if (this.snapProps) {
      props.reset();
      props.book.content.scale.set(1, 1, 1);
      this.shownPhase = phase;
      this.snapProps = false;
    }
    if (phase !== this.shownPhase) {
      if (phase === 'held') {
        props.holdBook(CATCH_BLEND);
        props.book.content.scale.set(1, 1, 1);
      }
      else if (this.shownPhase === 'held') props.book.free(THROW_BLEND);
      this.shownPhase = phase;
    }
    if (phase === 'held') return;
    _pos.lerpVectors(this.book.previous, this.book.position, alpha);
    // Flat, cover up, spinning about the vertical.
    const angle = this.book.spinAngle - (1 - alpha) * this.book.spinRate * SIM_DT;
    _spin.setFromAxisAngle(Y_AXIS, angle);
    _quat.copy(_spin).multiply(_flat);
    props.book.place(_pos, _quat, this.book.scale);
    // Long, not wide: the long axis stretches by `bookLength`.
    props.book.content.scale.set(1, this.tuning.bookLength, 1);
  }

  dispose(): void {
    this.removePlatform();
  }

  private throw(ctx: AbilityContext): void {
    const { position, facingYaw } = ctx.motor.snapshot;
    handPoint(position, facingYaw, ctx.def.body.standingHeight, 'L', _origin);
    towardAim(ctx, _origin, _dir);
    // His right, level with the ground: the loop starts out that way.
    const yaw = _dir.x * _dir.x + _dir.z * _dir.z > 1e-6 ? aimYaw(ctx) : facingYaw;
    _right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.book.throw(_origin, _dir, _right);
    ctx.gate.begin(BOOK_OUT);
    this.downTime = 0;
    this.holdMode = false;
    this.facing = FACE_TIME;
    ctx.events.emit('ability:used', { ability: BOOK_ID, variant: 'throw', hand: 'L' });
  }

  private refreshStatus(): void {
    const phase = this.book.phase;
    const out = phase === 'out' || phase === 'hover';
    // While it stays out the label counts its blessings; wine's spin boost tints the tile burgundy.
    const blessed = phase === 'hover' && this.book.blessing > 0 ? `Hover ×${this.book.blessing}` : null;
    this.shown.label = blessed ?? (out ? 'Recall' : phase === 'back' ? 'Returning' : 'Book');
    this.shown.tint = out && this.book.wineBoost > 0 ? WINE_TINT : undefined;
    this.shown.active = phase === 'out' || phase === 'hover';
  }
}
