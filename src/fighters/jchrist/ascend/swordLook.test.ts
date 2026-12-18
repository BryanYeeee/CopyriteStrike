import { describe, expect, it } from 'vitest';
import { SwordOrbs } from '../vfx/SwordOrbs';
import { LightBlade } from './LightBlade';
import { CARRY, CHARGE, GUARD, SwordPose } from './swordSwing';

describe('sword orbs (look)', () => {
  it('shows eight orbs while up, fades out when taken, and pops into a sparkle', () => {
    const orbs = new SwordOrbs();
    expect(orbs.root.visible).toBe(false);
    orbs.set(true);
    for (let i = 0; i < 30; i++) orbs.update(1 / 60, i / 60);
    expect(orbs.root.visible).toBe(true);
    let count = 0;
    orbs.root.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) count++; });
    expect(count).toBe(8 + 1); // the orbs and the hum
    orbs.popNow();
    orbs.update(1 / 60, 1);
    expect(orbs.root.visible).toBe(true);
    for (let i = 0; i < 60; i++) orbs.update(1 / 60, 1 + i / 60);
    expect(orbs.root.visible).toBe(false);
    orbs.dispose();
  });
});

describe('blade charge glow', () => {
  it('burns brighter and wider as the charge fills', () => {
    const blade = new LightBlade();
    blade.update(1, 2, 0, 0);
    const base = (blade.root.children[1] as unknown as { material: { uniforms: { glow: { value: number } } } }).material.uniforms.glow.value;
    blade.update(1, 2, 0, 1);
    const full = (blade.root.children[1] as unknown as { material: { uniforms: { glow: { value: number } } } }).material.uniforms.glow.value;
    expect(full).toBeGreaterThan(base + 0.4);
    blade.dispose();
  });
});

describe('carry and charge poses', () => {
  it('carry leans forward and twists right with the blade down and back; charge arches back with the hands up', () => {
    expect(CARRY.pitch).toBeGreaterThan(0.3);
    expect(CARRY.pitch).toBeCloseTo(Math.PI / 9, 0); // about 20 degrees
    expect(CARRY.twist).toBeLessThan(0);
    expect(CARRY.lift).toBeLessThan(0);
    expect(CHARGE.pitch).toBeLessThan(0);
    expect(CHARGE.y).toBeGreaterThan(CARRY.y);
    const mix = new SwordPose();
    mix.blend(GUARD, CARRY, 1);
    expect(mix.bearing).toBeCloseTo(CARRY.bearing);
  });
});

describe('slam line effect', () => {
  it('shows the crack and bursts while the line runs, and fades out after it ends', async () => {
    const { Vector3, Group } = await import('three');
    const { SlamLineFx } = await import('../vfx/SlamLineFx');
    const fx = new SlamLineFx();
    const scene = new Group();
    const line = { active: true, origin: new Vector3(0, 0, -2.5), head: new Vector3(0, 0, -9), travelled: 6.5, sinceEnd: Infinity };
    fx.update(scene, line, 30);
    expect(fx.root.visible).toBe(true);
    expect(fx.root.parent).toBe(scene);
    expect(fx.root.children.filter((c) => c.visible).length).toBeGreaterThan(3);
    line.active = false;
    line.sinceEnd = 5;
    fx.update(scene, line, 30);
    expect(fx.root.visible).toBe(false);
    fx.dispose();
  });
});
