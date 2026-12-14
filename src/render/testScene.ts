import * as THREE from 'three';

/** Temporary lit-cube scene. T5 replaces it with the real renderer. */
export function createTestScene(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(2.5, 2, 3.5);
  camera.lookAt(0, 0, 0);

  const sun = new THREE.DirectionalLight(0xffd2a0, 2.5);
  sun.position.set(3, 5, 2);
  scene.add(sun, new THREE.HemisphereLight(0x8fb4ff, 0x40302a, 1));

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xd9574a }),
  );
  cube.rotation.x = 0.4;
  scene.add(cube);

  function resize(): void {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    render(yaw: number): void {
      cube.rotation.y = yaw;
      renderer.render(scene, camera);
    },
  };
}
