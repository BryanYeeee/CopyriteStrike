// LMB: throw the book; again while it is out, recall it (docs/j-christ-kit.md §6).
import * as THREE from 'three';
import type { ButtonState } from '../../../input/actions';
import type {
  AbilityContext, AbilityModule, AbilityStatus, PresentContext,
} from '../../types';
import { aimYaw, handPoint, towardAim } from '../aiming';
import type { PropHost } from '../propHost';
import { Book, BOOK_ABILITY, type BookPhase } from './Book';
import { bookSection, type BookTuning } from './tuning';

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
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _flat = new THREE.Quaternion().setFromAxisAngle(X_AXIS, Math.PI / 2); // cover up
const _spin = new THREE.Quaternion();

export class BookAbility implements AbilityModule {
  readonly id = BOOK_ID;
  private tuning!: BookTuning;
  private book!: Book;
  private facing = 0;
  private snapProps = false;
  private shownPhase: BookPhase = 'held';
  private readonly shown: AbilityStatus = { label: 'Book', cooldown: 0, active: false };

  /** In his hand. Breakdance reads this. */
  get held(): boolean {
    return this.book.phase === 'held';
  }

  /** For tests and debug drawing. */
  get entity(): Book {
    return this.book;
  }

  init(ctx: AbilityContext): void {
    this.tuning = ctx.tuning.register(bookSection, { owner: ctx.def.id });
    this.book = new Book(this.tuning, ctx.physics, ctx.combat);
  }

  fixedUpdate(ctx: AbilityContext, button: Readonly<ButtonState>, dt: number): void {
    this.facing = Math.max(0, this.facing - dt);
    if (button.pressed) {
      // Recall works anywhere: it isn't a gate action.
      if (this.book.phase === 'out') this.book.recall();
      else if (this.book.phase === 'held' && ctx.gate.allows('book')) this.throw(ctx);
    }
    if (this.book.phase !== 'held') {
      const { position } = ctx.motor.snapshot;
      _chest.copy(position).y += ctx.def.body.tetherOrigin;
      if (this.book.tick(dt, _chest, ctx.def.id)) {
        ctx.gate.end(BOOK_OUT);
        ctx.events.emit('ability:used', { ability: BOOK_ID, variant: 'catch', hand: 'L' });
      }
    }
    if (this.facing > 0) ctx.motor.face(aimYaw(ctx));
    this.refreshStatus();
  }

  status(): Readonly<AbilityStatus> {
    return this.shown;
  }

  statusTag(): string | null {
    return this.book.phase === 'held' ? null : 'BOOK OUT';
  }

  reset(): void {
    this.book.reset();
    this.facing = 0;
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
      this.shownPhase = phase;
      this.snapProps = false;
    }
    if (phase !== this.shownPhase) {
      if (phase === 'held') props.holdBook(CATCH_BLEND);
      else if (this.shownPhase === 'held') props.book.free(THROW_BLEND);
      this.shownPhase = phase;
    }
    if (phase === 'held') return;
    _pos.lerpVectors(this.book.previous, this.book.position, alpha);
    // Flat, cover up, spinning about the vertical.
    _spin.setFromAxisAngle(Y_AXIS, this.book.flightTime * this.tuning.bookSpin * Math.PI * 2);
    _quat.copy(_spin).multiply(_flat);
    props.book.place(_pos, _quat, this.book.scale);
  }

  dispose(): void {}

  private throw(ctx: AbilityContext): void {
    const { position, facingYaw } = ctx.motor.snapshot;
    handPoint(position, facingYaw, ctx.def.body.standingHeight, 'L', _origin);
    this.book.throw(_origin, towardAim(ctx, _origin, _dir));
    ctx.gate.begin(BOOK_OUT);
    this.facing = FACE_TIME;
    ctx.events.emit('ability:used', { ability: BOOK_ID, variant: 'throw', hand: 'L' });
  }

  private refreshStatus(): void {
    const phase = this.book.phase;
    this.shown.label = phase === 'out' ? 'Recall' : phase === 'back' ? 'Returning' : 'Book';
    this.shown.active = phase === 'out';
  }
}
