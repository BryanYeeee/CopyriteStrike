// The bottle in his hand or in the air. It holds both models and shows the one for the current
// mode; a Water to Wine toss swaps them at the clap (`setMode(mode, delay)`).
import * as THREE from 'three';
import { Prop } from '../../../presentation/Prop';
import { createHolyBottle, createWineBottle, type BottleModel } from './bottles';

const SPARKLE_TIME = 0.4;
const SWIRL_TIME = 0.3;
const FLASH_TIME = 0.18;

export class FlaskProp {
  readonly prop = new Prop();
  private readonly models: Record<'holy' | 'wine', BottleModel> = {
    holy: createHolyBottle(), wine: createWineBottle(),
  };
  private readonly sparks: THREE.Mesh[] = [];
  private readonly flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false }),
  );
  private sparkleLeft = 0;
  private swirlLeft = 0;
  private flashLeft = 0;
  private current: 'holy' | 'wine' = 'holy';
  private pending: 'holy' | 'wine' | null = null;
  private delay = 0;

  constructor() {
    this.prop.content.add(this.models.holy.group, this.models.wine.group, this.flash);
    for (let i = 0; i < 4; i++) {
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.015, 5, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      spark.visible = false;
      this.sparks.push(spark);
      this.prop.content.add(spark);
    }
    this.flash.visible = false;
    this.apply();
  }

  get mode(): 'holy' | 'wine' {
    return this.current;
  }

  /** A small sparkle round the bottle, as it refills. */
  sparkle(): void {
    this.sparkleLeft = SPARKLE_TIME;
  }

  /** A quick swirl in the liquid. */
  swirl(): void {
    this.swirlLeft = SWIRL_TIME;
  }

  /** The model for `mode`, now or after `delay` seconds (with a short gold flash on the swap). */
  setMode(mode: 'holy' | 'wine', delay = 0): void {
    if (delay > 0) {
      this.pending = mode;
      this.delay = delay;
      return;
    }
    this.pending = null;
    if (mode === this.current) return;
    this.current = mode;
    this.apply();
  }

  update(frameDt: number): void {
    if (this.pending) {
      this.delay -= frameDt;
      if (this.delay <= 0) {
        const mode = this.pending;
        this.pending = null;
        if (mode !== this.current) {
          this.current = mode;
          this.flashLeft = FLASH_TIME;
          this.apply();
        }
      }
    }
    this.animate(frameDt);
  }

  private animate(frameDt: number): void {
    if (this.sparkleLeft > 0) {
      this.sparkleLeft = Math.max(0, this.sparkleLeft - frameDt);
      const t = 1 - this.sparkleLeft / SPARKLE_TIME;
      this.sparks.forEach((spark, i) => {
        spark.visible = this.sparkleLeft > 0;
        const a = i * 1.7 + t * 4;
        spark.position.set(Math.cos(a) * 0.12, -0.05 + t * 0.3 + i * 0.03, Math.sin(a) * 0.12);
        spark.scale.setScalar(1 - t);
      });
    }
    this.swirlLeft = Math.max(0, this.swirlLeft - frameDt);
    const s = this.swirlLeft / SWIRL_TIME;
    this.models[this.current].group.rotation.y = (1 - s) * Math.PI * 4 * (s > 0 ? 1 : 0);
    this.flashLeft = Math.max(0, this.flashLeft - frameDt);
    this.flash.visible = this.flashLeft > 0;
    this.flash.material.opacity = (this.flashLeft / FLASH_TIME) * 0.8;
    this.flash.position.y = this.current === 'wine' ? 0.1 : 0.06;
  }

  private apply(): void {
    this.models.holy.group.visible = this.current === 'holy';
    this.models.wine.group.visible = this.current === 'wine';
  }

  dispose(): void {
    this.prop.dispose();
    this.models.holy.dispose();
    this.models.wine.dispose();
    this.flash.geometry.dispose();
    this.flash.material.dispose();
  }
}
