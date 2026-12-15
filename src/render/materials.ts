// Shared materials. Colour comes from vertex or instance colours, so batches share them.
import * as THREE from 'three';

export function createMaterials() {
  const world = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const decal = (layer: number) =>
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -layer,
      polygonOffsetUnits: -layer * 4,
    });
  return {
    world,
    decals: { 1: decal(1), 2: decal(2) },
    lampPost: new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.4 }),
    lampBulb: new THREE.MeshStandardMaterial({ emissiveIntensity: 2 }),
    backdrop: new THREE.MeshLambertMaterial(),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
