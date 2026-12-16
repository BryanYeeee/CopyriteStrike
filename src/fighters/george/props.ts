// George's props (docs/characters/george-pig.md §14): the shovel in his right hand, the bucket
// in his left, and the blob of mud on the blade between scoop and throw. Models only; where
// they are is presentation/Prop.ts's business. Placeholder shapes.
import * as THREE from 'three';
import { Prop, type SocketSource } from '../../presentation/Prop';

const mesh = (geometry: THREE.BufferGeometry, color: number, at: [number, number, number]) => {
  const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  m.position.set(...at);
  m.castShadow = true;
  return m;
};

export class GeorgeProps {
  readonly shovel = new Prop();
  readonly bucket = new Prop();
  private readonly blob = mesh(new THREE.SphereGeometry(0.07, 8, 6), 0x5a3a20, [0, -0.36, -0.1]);

  constructor(source: SocketSource) {
    // A yellow handle with a red blade at its end.
    this.shovel.content.add(
      mesh(new THREE.BoxGeometry(0.035, 0.5, 0.035), 0xffd23f, [0, -0.05, 0]),
      mesh(new THREE.BoxGeometry(0.15, 0.03, 0.2), 0xe03a3a, [0, -0.32, -0.08]),
    );
    this.shovel.content.add(this.blob);
    this.blob.visible = false;
    // A blue pail with a mud surface.
    this.bucket.content.add(
      mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 10, 1, true), 0x3f8efc, [0, -0.1, 0]),
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.01, 10), 0x5a3a20, [0, -0.04, 0]),
      mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), 0x3f8efc, [0, 0, 0]),
    );
    this.shovel.held(source, 'handR', { offset: [0, -0.1, -0.02], rotation: [-0.9, 0, 0] });
    this.bucket.held(source, 'handL', { offset: [0, -0.12, 0] });
  }

  /** The mud on the blade: from the scoop to the throw. */
  get hasBlob(): boolean {
    return this.blob.visible;
  }

  setBlob(on: boolean): void {
    this.blob.visible = on;
  }

  update(frameDt: number, scene: THREE.Object3D | null): void {
    for (const prop of [this.shovel, this.bucket]) {
      if (scene && prop.root.parent !== scene) scene.add(prop.root);
      prop.update(frameDt);
    }
  }

  dispose(): void {
    for (const prop of [this.shovel, this.bucket]) {
      prop.content.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      prop.dispose();
    }
  }
}
