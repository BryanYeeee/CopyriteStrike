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
  /** Only visible in his right hand while starting Dino Mode. */
  readonly toy = new Prop();
  private readonly blob = mesh(new THREE.SphereGeometry(0.08, 8, 6), 0x5a3a20, [0, -0.47, -0.04]);

  constructor(source: SocketSource) {
    // A yellow handle with a red blade at its end.
    this.shovel.content.add(
      // Handle, a D-grip at the top, a flat blade in the handle's plane with a rolled rim.
      mesh(new THREE.BoxGeometry(0.035, 0.55, 0.035), 0xffd23f, [0, -0.1, 0]),
      mesh(new THREE.BoxGeometry(0.14, 0.035, 0.035), 0xffd23f, [0, 0.19, 0]),
      mesh(new THREE.BoxGeometry(0.17, 0.2, 0.025), 0xe03a3a, [0, -0.47, 0]),
      mesh(new THREE.BoxGeometry(0.17, 0.03, 0.05), 0xb82828, [0, -0.375, 0]),
      mesh(new THREE.BoxGeometry(0.05, 0.08, 0.05), 0xb82828, [0, -0.35, 0]),
    );
    this.shovel.content.add(this.blob);
    this.blob.visible = false;
    // A blue pail with a mud surface.
    this.bucket.content.add(
      mesh(new THREE.BoxGeometry(0.25, 0.14, 0.25), 0x3f8efc, [0, -0.07, 0]),
      mesh(new THREE.BoxGeometry(0.21, 0.06, 0.21), 0x2770b1, [0, -0.17, 0]),
      mesh(new THREE.BoxGeometry(0.2, 0.01, 0.2), 0x5a3a20, [0, 0, 0]),
      mesh(new THREE.BoxGeometry(0.24, 0.025, 0.025), 0xffd23f, [0, 0.1, 0]),
      mesh(new THREE.BoxGeometry(0.025, 0.1, 0.025), 0xffd23f, [-0.1075, 0.05, 0]),
      mesh(new THREE.BoxGeometry(0.025, 0.1, 0.025), 0xffd23f, [0.1075, 0.05, 0]),
    );
    // A little green dinosaur with orange plates.
    this.toy.content.add(
      mesh(new THREE.BoxGeometry(0.1, 0.1, 0.18), 0x4cc46a, [0, 0, 0]),
      mesh(new THREE.BoxGeometry(0.07, 0.07, 0.08), 0x4cc46a, [0, 0.07, -0.1]),
      mesh(new THREE.BoxGeometry(0.05, 0.05, 0.14), 0x4cc46a, [0, -0.01, 0.14]),
      mesh(new THREE.BoxGeometry(0.03, 0.05, 0.12), 0xff6a3d, [0, 0.07, 0.02]),
    );
    this.toy.held(source, 'handR', { offset: [0, -0.08, -0.04] });
    this.toy.hide();
    this.shovel.held(source, 'handR', { scale: 0.72, rotation: [-0.9, 0, 0] });
    this.bucket.held(source, 'handL', { offset: [0, -0.078, 0], scale: 0.8 });
  }

  /** The mud on the blade: from the scoop to the throw. */
  get hasBlob(): boolean {
    return this.blob.visible;
  }

  setBlob(on: boolean): void {
    this.blob.visible = on;
  }

  /** The shovel and bucket scale out as he grows, and come back when he shrinks. */
  setCarried(on: boolean): void {
    for (const prop of [this.shovel, this.bucket]) {
      if (on) prop.show(0.2);
      else prop.hide(0.15);
    }
  }

  update(frameDt: number, scene: THREE.Object3D | null): void {
    for (const prop of [this.shovel, this.bucket, this.toy]) {
      if (scene && prop.root.parent !== scene) scene.add(prop.root);
      prop.update(frameDt);
    }
  }

  dispose(): void {
    for (const prop of [this.shovel, this.bucket, this.toy]) {
      prop.content.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      prop.dispose();
    }
  }
}
