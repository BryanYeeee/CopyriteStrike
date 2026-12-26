// The two bottles (docs/characters/j-christ.md §5.1): a gold holy-water ampulla with a raised
// cross, and a Bordeaux wine bottle. Models only; both are about the same hold point: the neck
// sits 0.12 m up from the origin, where his fist closes on it.
import { nightSource } from '../../../render/NightLights';
import * as THREE from 'three';

const profile = (points: [number, number][]): THREE.Vector2[] => points.map(([r, y]) => new THREE.Vector2(r, y));
const GOLD = 0xf2c14e;

export interface BottleModel {
  readonly group: THREE.Group;
  /** The liquid's material, so the prop can tint and glow it. */
  readonly liquid: THREE.MeshStandardMaterial;
  dispose(): void;
}

function track(owner: { dispose(): void }[], ...items: { dispose(): void }[]): void {
  owner.push(...items);
}

/** A teardrop body about 0.16 m tall, a short neck and a round stopper, a cross on both faces. */
export function createHolyBottle(): BottleModel {
  const owned: { dispose(): void }[] = [];
  const gold = new THREE.MeshStandardMaterial({
    color: GOLD, metalness: 0.85, roughness: 0.25, emissive: GOLD, emissiveIntensity: 0.12,
  });
  const cross = new THREE.MeshStandardMaterial({
    color: 0xffe08a, metalness: 0.9, roughness: 0.2, emissive: 0xffd36a, emissiveIntensity: 0.35,
  });
  const liquid = new THREE.MeshStandardMaterial({
    color: 0x5fd7ff, emissive: 0x5fd7ff, emissiveIntensity: 0.9, roughness: 0.3,
  });
  const body = new THREE.LatheGeometry(profile([
    [0.001, 0], [0.04, 0.012], [0.06, 0.045], [0.055, 0.075], [0.03, 0.1], [0.016, 0.115], [0.014, 0.14],
  ]), 16);
  const stopper = new THREE.SphereGeometry(0.024, 10, 8);
  const band = new THREE.CylinderGeometry(0.0155, 0.0155, 0.014, 12);
  const bar = new THREE.BoxGeometry(0.012, 0.062, 0.007);
  const arm = new THREE.BoxGeometry(0.04, 0.012, 0.007);
  track(owned, gold, cross, liquid, body, stopper, band, bar, arm);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(body, gold));
  const cap = new THREE.Mesh(stopper, gold);
  cap.position.y = 0.158;
  const glow = new THREE.Mesh(band, liquid);
  nightSource(glow, 0x56d6ff, 0.7, 2.4);
  glow.position.y = 0.125; // the glowing band at the neck
  group.add(cap, glow);
  for (const face of [-1, 1]) {
    const upright = new THREE.Mesh(bar, cross);
    upright.position.set(0, 0.053, face * 0.058);
    const across = new THREE.Mesh(arm, cross);
    across.position.set(0, 0.066, face * 0.058);
    group.add(upright, across);
  }
  group.traverse((o) => { o.castShadow = true; });
  return { group, liquid, dispose: () => owned.forEach((o) => o.dispose()) };
}

/** A Bordeaux bottle about 0.3 m tall: straight body, round shoulders, long neck, foil capsule, a label. */
export function createWineBottle(): BottleModel {
  const owned: { dispose(): void }[] = [];
  const glass = new THREE.MeshStandardMaterial({
    color: 0x1d3b24, roughness: 0.12, transparent: true, opacity: 0.82,
  });
  const liquid = new THREE.MeshStandardMaterial({ color: 0x7d1128, emissive: 0x7d1128, emissiveIntensity: 0.35, roughness: 0.3 });
  const foil = new THREE.MeshStandardMaterial({ color: 0x6a0f22, roughness: 0.4, metalness: 0.4 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xf1e6c8, roughness: 0.85 });
  const edge = new THREE.MeshStandardMaterial({ color: GOLD, emissive: GOLD, emissiveIntensity: 0.3, roughness: 0.4 });
  const body = new THREE.LatheGeometry(profile([
    [0.001, 0], [0.036, 0.004], [0.038, 0.02], [0.038, 0.13], [0.034, 0.17], [0.022, 0.195], [0.0145, 0.215],
    [0.0135, 0.27], [0.016, 0.275], [0.0165, 0.29],
  ]), 16);
  const wineLine = new THREE.CylinderGeometry(0.033, 0.033, 0.13, 14);
  const capsule = new THREE.CylinderGeometry(0.0172, 0.0172, 0.05, 12);
  const label = new THREE.BoxGeometry(0.05, 0.075, 0.004);
  const frameTop = new THREE.BoxGeometry(0.054, 0.004, 0.005);
  const frameSide = new THREE.BoxGeometry(0.004, 0.075, 0.005);
  track(owned, glass, liquid, foil, paper, edge, body, wineLine, capsule, label, frameTop, frameSide);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(body, glass));
  const wine = new THREE.Mesh(wineLine, liquid);
  wine.position.y = 0.075;
  const top = new THREE.Mesh(capsule, foil);
  top.position.y = 0.268;
  group.add(wine, top);
  // The label faces -z, toward whoever he throws at.
  const front = new THREE.Mesh(label, paper);
  front.position.set(0, 0.085, -0.0385);
  group.add(front);
  for (const dy of [-1, 1]) {
    const bar = new THREE.Mesh(frameTop, edge);
    bar.position.set(0, 0.085 + dy * 0.0395, -0.039);
    group.add(bar);
  }
  for (const dx of [-1, 1]) {
    const bar = new THREE.Mesh(frameSide, edge);
    bar.position.set(dx * 0.027, 0.085, -0.039);
    group.add(bar);
  }
  group.position.y = -0.1; // the neck lands at the hold point
  group.traverse((o) => { o.castShadow = true; });
  return { group, liquid, dispose: () => owned.forEach((o) => o.dispose()) };
}
