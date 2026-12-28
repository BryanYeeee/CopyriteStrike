import {
  AdditiveBlending, Color, DataTexture, LinearFilter, Object3D, PointLight,
  Sprite, SpriteMaterial, Vector3, Vector4, type Scene,
} from 'three';
import type { CombatWorld } from '../combat/CombatWorld';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';

// One source represents a whole effect, even for a particle cloud or a long beam.
export const MAX_SPILL = 6;
const ACTOR_LIGHTS = 3;
const sources = new WeakMap<Object3D, ReturnType<typeof makeSource>>();

function makeSource(color: number, power: number, range: number, fade?: { opacity: number }) {
  return { color, power, range, fade, gain: 1, radius: 0, from: new Vector3(), to: null as Vector3 | null };
}

/** Endpoints are local to the visible effect. Detaching it also removes its light. */
export function nightSource(node: Object3D, color: number, power: number, range: number, fade?: { opacity: number }) {
  const source = makeSource(color, power, range, fade);
  sources.set(node, source);
  return source;
}

function haloTexture() {
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
    pixels.fill(255, i * 4, i * 4 + 3);
    pixels[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 3;
  }
  const map = new DataTexture(pixels, 64, 64);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

function slot() {
  return { start: new Vector3(), axis: new Vector3(), nearest: new Vector3(),
    tint: new Color(), range: 0, power: 0, score: 0, radius: 0 };
}

/** Shared budget for the arena shader and Three's standard materials. */
export class NightLights {
  readonly uniforms = {
    spillCount: { value: 0 },
    spillStart: { value: Array.from({ length: MAX_SPILL }, () => new Vector4()) },
    spillAxis: { value: Array.from({ length: MAX_SPILL }, () => new Vector4()) },
    spillColor: { value: Array.from({ length: MAX_SPILL }, () => new Vector4()) },
  };
  private readonly slots = Array.from({ length: MAX_SPILL }, slot);
  private readonly actors: { light: PointLight; halo: Sprite }[] = [];
  private readonly flashes = Array.from({ length: 8 }, () => ({
    at: new Vector3(), time: 0, life: 0, color: 0, power: 0, range: 0,
  }));
  private readonly focus = new Vector3();
  private readonly start = new Vector3();
  private readonly end = new Vector3();
  private readonly delta = new Vector3();
  private readonly near = new Vector3();
  private count = 0;
  private cursor = 0;
  private enabled = false;

  constructor(private readonly scene: Scene, events: EventBus<GameEvents>) {
    const map = haloTexture();
    for (let i = 0; i < ACTOR_LIGHTS; i++) {
      const light = new PointLight(0xffffff, 0, 1, 2);
      const halo = new Sprite(new SpriteMaterial({
        map, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
      }));
      halo.visible = false;
      scene.add(light, halo);
      this.actors.push({ light, halo });
    }
    events.on('combat:explosion', e => {
      if (!e.particlesOnly) this.flash(e, e.lightColor ?? 0xffab60, Math.min(160, e.radius * 13), 16, 0.32);
    });
    events.on('combat:hit', e => {
      if (e.damage > 0 && e.ability !== 'burn' && e.ability !== 'curse') this.flash(e, e.sparkColor ?? 0xffcc86, 5, 4, 0.11);
    });
  }

  private flash(p: { x: number; y: number; z: number }, color: number, power: number, range: number, life: number) {
    if (!this.enabled) return;
    const f = this.flashes[this.cursor++ % this.flashes.length];
    f.at.set(p.x, p.y + 0.35, p.z);
    f.color = color;
    f.power = power;
    f.range = range;
    f.time = f.life = life;
  }

  begin(night: boolean, focus: Vector3, dt: number, combat: CombatWorld) {
    this.enabled = night;
    this.count = 0;
    this.focus.copy(focus).y += 1;
    for (const f of this.flashes) {
      if (!night) f.time = 0;
      if (f.time <= 0) continue;
      this.add(f.at, f.color, f.power * (f.time / f.life) ** 2, f.range);
      f.time -= dt;
    }
    if (!night) return;
    for (const body of combat.all) {
      if (combat.effectsFor(body.id).burn > 0) {
        this.start.copy(body.position).y += body.height * 0.5;
        this.add(this.start, 0xff7626, 14, 7);
      }
    }
  }

  private readonly collect = (node: Object3D) => {
    const s = sources.get(node);
    if (!s || s.gain <= 0) return;
    node.updateWorldMatrix(true, false);
    this.start.copy(s.from).applyMatrix4(node.matrixWorld);
    const end = s.to ? this.end.copy(s.to).applyMatrix4(node.matrixWorld) : undefined;
    this.add(this.start, s.color, s.power * s.gain * (s.fade?.opacity ?? 1), s.range, end, s.radius);
  };

  /** Rank by apparent brightness near the player. Insertion keeps only the strongest sources. */
  add(start: Vector3, color: number, power: number, range: number, end?: Vector3, radius = 0) {
    if (!this.enabled || power < 0.01) return;
    const nearest = this.near.copy(start);
    const axis = this.delta.subVectors(end ?? start, start);
    if (end) {
      const t = (axis.dot(this.focus) - axis.dot(start)) / Math.max(0.0001, axis.lengthSq());
      nearest.addScaledVector(axis, Math.max(0, Math.min(1, t)));
    } else if (radius > 0) {
      nearest.sub(this.focus).setY(0);
      if (nearest.lengthSq() < 0.001) nearest.set(0, 0, 1);
      nearest.setLength(-radius).add(start);
    }
    const score = power / (16 + nearest.distanceToSquared(this.focus));
    let i = this.count;
    while (i && this.slots[i - 1].score < score) i--;
    if (i === MAX_SPILL) return;
    const last = Math.min(this.count, MAX_SPILL - 1);
    const s = this.slots[last];
    for (let j = last; j > i; j--) this.slots[j] = this.slots[j - 1];
    this.slots[i] = s;
    this.count = Math.min(MAX_SPILL, this.count + 1);
    s.start.copy(start);
    s.axis.copy(axis);
    s.nearest.copy(nearest);
    s.tint.setHex(color);
    s.power = power;
    s.range = range;
    s.score = score;
    s.radius = radius;
  }

  finish() {
    if (this.enabled) this.scene.traverseVisible(this.collect);
    const u = this.uniforms;
    u.spillCount.value = this.count;
    for (let i = 0; i < this.count; i++) {
      const { start, axis, tint, power, range, radius } = this.slots[i];
      u.spillStart.value[i].set(start.x, start.y, start.z, 1 / (range * range));
      u.spillAxis.value[i].set(axis.x, axis.y, axis.z, 1 / Math.max(0.0001, axis.lengthSq()));
      u.spillColor.value[i].set(tint.r * power, tint.g * power, tint.b * power, radius);
    }
    // Fixed light count avoids recompiling standard materials when an effect starts or ends.
    for (let i = 0; i < this.actors.length; i++) {
      const { light, halo } = this.actors[i];
      const s = this.slots[i];
      light.intensity = i < this.count ? s.power * 0.26 : 0;
      halo.visible = i < this.count && s.power > 2 && !s.radius && s.axis.lengthSq() < 64;
      if (i >= this.count) continue;
      // Move a short blade's fill away from the grip so it reaches the wielder's face.
      if (s.axis.lengthSq() > 0 && s.axis.lengthSq() < 49) light.position.copy(s.start).addScaledVector(s.axis, 0.4);
      else light.position.copy(s.nearest);
      light.color.copy(s.tint);
      light.distance = s.range;
      if (halo.visible) {
        halo.position.copy(s.start).addScaledVector(s.axis, 0.5);
        halo.material.color.copy(s.tint);
        halo.material.opacity = Math.min(0.27, s.power * 0.012);
        halo.scale.setScalar(Math.min(5, Math.sqrt(s.power) * 0.52));
      }
    }
  }
}
