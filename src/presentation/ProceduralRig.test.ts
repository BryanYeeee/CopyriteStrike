import { SkinnedMesh } from 'three';
import { expect, it } from 'vitest';
import { ProceduralRig } from './ProceduralRig';
import { JOINTS } from './pose';

it('merges sharp and beveled parts into one mesh while keeping their joint bindings', () => {
  const rig = new ProceduralRig([
    { joint: 'hips', color: 0, size: [0.3, 0.2, 0.2], at: [0, 0, 0] },
    { joint: 'thighR', color: 0, size: [0.2, 0.3, 0.2], at: [0, -0.1, 0], bevel: 0.05 },
  ], 0);
  try {
    const meshes: SkinnedMesh[] = [];
    rig.root.traverse(node => {
      if (node instanceof SkinnedMesh) meshes.push(node);
    });
    expect(meshes).toHaveLength(1);
    const geometry = meshes[0].geometry;
    const joints = new Set<number>();
    const skin = geometry.getAttribute('skinIndex');
    for (const vertex of geometry.index!.array) joints.add(skin.getX(vertex));
    expect(joints).toEqual(new Set([JOINTS.indexOf('hips'), JOINTS.indexOf('thighR')]));
  } finally {
    rig.dispose();
  }
});
