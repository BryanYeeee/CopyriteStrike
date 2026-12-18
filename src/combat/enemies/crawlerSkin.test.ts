import { SkinnedMesh } from 'three';
import { expect, it } from 'vitest';
import type { ProceduralRig } from '../../presentation/ProceduralRig';
import { createCrawlerRig } from './crawlerSkin';

it('shares one low-poly surface across crawlers with independent skeletons', () => {
  const a = createCrawlerRig();
  const b = createCrawlerRig();
  function surface(rig: ProceduralRig) {
    const meshes: SkinnedMesh[] = [];
    rig.root.traverse(node => { if (node instanceof SkinnedMesh) meshes.push(node); });
    expect(meshes).toHaveLength(1);
    return meshes[0]!;
  }
  const first = surface(a);
  const second = surface(b);
  expect(first.geometry).toBe(second.geometry);
  expect(first.material).toBe(second.material);
  expect(first.skeleton).not.toBe(second.skeleton);
  expect(first.geometry.index!.count / 3).toBeLessThanOrEqual(700);
  expect(first.geometry.getAttribute('position').count).toBeLessThan(500);
  a.dispose();
  b.dispose();
});
