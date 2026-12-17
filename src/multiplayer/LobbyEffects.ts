import { Vector3 } from 'three';
import type { Projectile, Projectiles } from '../combat/Projectiles';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { EFFECT_EVENTS, PRESENTER_EVENTS, rememberLook, type LobbyEffect } from './effectProtocol';
import { MAX_EFFECTS } from './protocol';
import type { RemoteFighters } from './RemoteFighters';

export class LobbyEffects {
  private pending: LobbyEffect[] = [];
  private look: LobbyEffect[] = [];
  private readonly shots = new Map<string, Map<number, { shot: Projectile; serial: number }>>();
  private readonly position = new Vector3();
  private readonly velocity = new Vector3();
  private accepting = false;

  constructor(
    events: EventBus<GameEvents>,
    private readonly worldEffects: EventBus<GameEvents>,
    projectiles: Projectiles,
    private readonly remoteShots: Projectiles,
    private readonly remotes: RemoteFighters,
  ) {
    for (const type of EFFECT_EVENTS) {
      events.on(type, (payload) => this.queue({ type, payload } as LobbyEffect));
    }
    projectiles.onSpawn = ({ kind, serial, position, velocity, power }) => {
      if (!this.accepting) return;
      const { id, radius, look, tint, strand, blink, gravity, lifetime, splat } = kind;
      const straightTime = Math.min(kind.straightTime, lifetime);
      this.queue({
        type: 'shot', serial, kind: { id, radius, look, tint, strand, blink, gravity, straightTime, lifetime, splat },
        position: position.toArray(), velocity: velocity.toArray(), power,
      });
    };
    projectiles.onEnd = ({ serial, age }) => {
      this.queue({ type: 'shotEnd', serial, age });
    };
  }

  setConnected(connected: boolean): void {
    this.accepting = connected;
    if (connected) {
      this.pending.push(...this.look);
      return;
    }
    this.pending.length = 0;
    for (const id of this.shots.keys()) this.remove(id);
  }

  fighterChanged(): void {
    this.look = [];
    this.pending = this.pending.filter((effect) => !PRESENTER_EVENTS.some((type) => type === effect.type));
  }

  drain(): LobbyEffect[] | undefined {
    return this.pending.length ? this.pending.splice(0, MAX_EFFECTS) : undefined;
  }

  receive(id: string, effects: LobbyEffect[]): void {
    for (const effect of effects) {
      switch (effect.type) {
        case 'combat:hit':
        case 'combat:impact':
        case 'combat:explosion':
          this.worldEffects.emit(effect.type, effect.payload);
          break;
        case 'shot':
          this.spawn(id, effect);
          break;
        case 'shotEnd': {
          const shots = this.shots.get(id);
          const tracked = shots?.get(effect.serial);
          if (tracked && tracked.shot.serial === tracked.serial) {
            const shot = tracked.shot;
            const end = Math.max(effect.age, 0.06);
            shot.kind = { ...shot.kind, lifetime: Math.min(shot.kind.lifetime, end) };
            if (shot.age >= end) this.remoteShots.end(shot);
          }
          shots?.delete(effect.serial);
          break;
        }
        default:
          this.remotes.effect(id, effect);
      }
    }
  }

  remove(id: string): void {
    this.remoteShots.clearOwner(id);
    this.shots.delete(id);
  }

  private queue(effect: LobbyEffect): void {
    this.look = rememberLook(this.look, effect);
    if (this.accepting && this.pending.length < MAX_EFFECTS * 2) this.pending.push(effect);
  }

  private spawn(id: string, effect: Extract<LobbyEffect, { type: 'shot' }>): void {
    const shot = this.remoteShots.spawn(
      { ...effect.kind, id: `remote:${effect.kind.id}`, hit: null }, this.position.fromArray(effect.position),
      this.velocity.fromArray(effect.velocity), id, effect.power, true,
    );
    if (effect.kind.look === 'hidden') this.remotes.projectile(id, effect.kind.id, shot);
    let shots = this.shots.get(id);
    if (!shots) this.shots.set(id, shots = new Map());
    for (const [serial, tracked] of shots) {
      if (!tracked.shot.alive || tracked.shot.serial !== tracked.serial) shots.delete(serial);
    }
    shots.set(effect.serial, { shot, serial: shot.serial });
  }
}
