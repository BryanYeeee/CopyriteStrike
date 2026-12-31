// Separate entry point. Inspect geometry without booting a game, physics or a lobby.
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BASILISK_SCALE, basiliskModel } from '../combat/enemies/basilisk/model';
import { giantGnasher } from '../combat/enemies/gnasher/giant/model';
import { Gnasher } from '../combat/enemies/gnasher/Gnasher';
import { GnasherRig } from '../combat/enemies/gnasher/GnasherRig';
import { gnasherParts, type GnasherPart } from '../combat/enemies/gnasher/gnasherMesh';
import { gnasherSection } from '../combat/enemies/gnasher/tuning';
import { TuningStore } from '../config/TuningStore';

function scaleReference() {
  const g = new Gnasher('reference', 0, 0.43, new TuningStore().register(gnasherSection));
  g.begin('hunt');
  const rig = new GnasherRig();
  rig.pose(g, g.position, Math.PI, 0, 0, 0, true);
  const group = new T.Group();
  const parts = gnasherParts();
  const material = new T.MeshStandardMaterial({ vertexColors: true });
  function add(name: GnasherPart, pose: T.Matrix4) {
    const mesh = new T.Mesh(parts[name], material);
    mesh.applyMatrix4(pose);
    mesh.castShadow = true;
    group.add(mesh);
  }
  for (const key of ['pelvis', 'chest', 'head', 'jaw'] as const) add(key, rig[key]);
  for (const pose of rig.tongue) add('tongue', pose);
  rig.limbs.forEach(({ upper, lower, end }, i) => {
    add(i < 2 ? 'thigh' : 'upper', upper);
    add(i < 2 ? 'shin' : 'forearm', lower);
    add(i < 2 ? 'foot' : 'hand', end);
  });
  return group;
}

const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const camera = new T.PerspectiveCamera(26, 1, 0.1, 360);
const controls = new OrbitControls(camera, renderer.domElement);
controls.minDistance = 2;
controls.maxDistance = 265;
controls.maxPolarAngle = Math.PI * 0.535;
controls.autoRotateSpeed = 1.35;
const scene = new T.Scene();
scene.background = new T.Color(0xf2e4cd);
scene.fog = new T.Fog(0xf2e4cd, 45, 99);
const key = new T.DirectionalLight(0xffe5bf, 3.6);
key.position.set(-18, 34, 17);
key.castShadow = true;
Object.assign(key.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, far: 92 });
key.shadow.camera.updateProjectionMatrix();
key.shadow.mapSize.set(2048, 2048);
key.shadow.normalBias = 0.042;
key.shadow.bias = -0.00025;
key.shadow.radius = 3;
const rim = new T.DirectionalLight(0xffcb94, 4.9);
rim.position.set(7, 8, -16);
const fill = new T.DirectionalLight(0xc4dcff, 1.25);
fill.position.set(13, 4, 6);
scene.add(key, rim, fill, new T.HemisphereLight(0xfff9f6, 0xa28f89, 1.35));
const ground = new T.Mesh(new T.PlaneGeometry(340, 340), new T.MeshStandardMaterial({ color: 0xa49686, roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const grid = new T.GridHelper(160, 80, 0x654f45, 0x654f45);
grid.material.transparent = true;
grid.material.opacity = 0.105;
grid.position.y = 0.009;
scene.add(grid);

const models = [giantGnasher('Breaker'), giantGnasher('Harvester'), basiliskModel()];
const reference = scaleReference();
scene.add(...models, reference);
const variants = document.querySelectorAll('nav button');
const rotate = document.querySelector('#rotate')!;
const compare = document.querySelector('#compare')!;
const size = new T.Vector3();
let selected = 0;

function draw() {
  const distance = controls.getDistance();
  const fog = scene.fog as T.Fog;
  fog.near = distance + 16;
  fog.far = distance + 65;
  renderer.render(scene, camera);
}
function view(angle: number, face = false) {
  const body = models[selected].children[0];
  const focus = face
    ? body.getObjectByName('Skull')!.localToWorld(models[selected].userData.size ? new T.Vector3() : new T.Vector3(0, -0.55, 1.25))
    : new T.Vector3(0, size.y * 0.495, 0);
  const halfHeight = face
    ? Math.max(5.25, 4 / camera.aspect)
    : Math.max(size.y * 0.7, ((angle === 0 ? size.x : size.z) * 0.61) / camera.aspect);
  const depth = angle === 0 ? size.z : size.x;
  const distance = halfHeight / Math.tan(T.MathUtils.degToRad(camera.fov / 2)) + (face ? 0 : depth * 0.31);
  const pitch = face ? -0.075 : 0.032;
  controls.target.copy(focus);
  camera.position.set(Math.sin(angle), pitch, Math.cos(angle)).multiplyScalar(distance).add(focus);
  controls.update();
  draw();
}
function show(index: number) {
  selected = index;
  models.forEach((model, i) => {
    model.visible = i === index;
    variants[i].setAttribute('aria-pressed', String(model.visible));
  });
  const model = models[index];
  // The Basilisk is bent on the GPU, so it brings its own size, and is shown smaller than it is.
  const own = model.userData.size as T.Vector3 | undefined, real = own ? 1 / BASILISK_SCALE : 1;
  if (own) size.copy(own);
  else new T.Box3().setFromObject(model, true).getSize(size);
  reference.position.set(-1.55, 0, 4.5);
  document.querySelector('h1')!.textContent = model.name;
  document.querySelector('output')!.textContent = (size.y * real).toFixed(1) + ' m tall  /  ' + (size.x * real).toFixed(1) + ' m wide';
  renderer.shadowMap.needsUpdate = true;
  view(0);
}
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  view(0);
}
variants.forEach((button, i) => button.addEventListener('click', () => show(i)));
document.querySelector('#front')!.addEventListener('click', () => view(0));
document.querySelector('#side')!.addEventListener('click', () => view(Math.PI / 2));
document.querySelector('#head')!.addEventListener('click', () => view(0, true));
rotate.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  rotate.setAttribute('aria-pressed', String(controls.autoRotate));
});
compare.addEventListener('click', () => {
  reference.visible = !reference.visible;
  renderer.shadowMap.needsUpdate = true;
  compare.setAttribute('aria-pressed', String(reference.visible));
  draw();
});
window.addEventListener('resize', resize);
show(0);
resize();
controls.addEventListener('change', draw);
let previous = performance.now();
renderer.setAnimationLoop((now) => {
  if (controls.autoRotate) controls.update(Math.min(0.1, (now - previous) / 1000));
  previous = now;
});
