import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PhysicsWorld } from '../../physics/PhysicsWorld';
import { addTerrain } from '../../physics/TerrainColliders';
import { noiseField } from '../noiseField';
import { SPAWN, TOWER } from './layout';

const EYE_HEIGHT = 105.5;

// A convex lens with a soft transparent edge. Carve the slit out of the
// flames last so it stays readable even from the far end of the arena.
function fireEye(clock: T.IUniform<number>) {
  const lens = new T.PlaneGeometry(3.6, 4, 32, 24);
  const p = lens.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    p.setZ(i, 1 - T.MathUtils.smoothstep(r, 0, 1.28));
  }
  const eye = new T.Mesh(lens, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock, field: { value: noiseField() } },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 point;
      uniform sampler2D field;
      uniform float clock;
      void main() {
        vec2 p = point;
        float x = abs(p.x);
        vec2 drift = vec2(0., -.14 * clock);
        vec2 flow = texture2D(field, p * vec2(.31,.19) + drift).rg - .5;
        vec2 q = p + .42 * flow;
        float billow = texture2D(field, q * .63 + drift).g - .5;
        float strands = texture2D(field, vec2(q.x*.21, q.y*.88) - drift*.6).g - .5;
        float r = length(p * vec2(1.45, 1.));
        float almond = abs(q.y) + pow(abs(q.x), 1.48);
        float rim = 1. - almond + .95 * billow;
        float rays = sin(27.*atan(q.y, q.x) - 8.*r + clock*2. + 6.*billow);
        float heat = .42 + billow * 1.8 + strands * 1.6 + .14*rays;
        heat += .42 * exp(-16.*abs(r-.49)) + .36 * exp(-12.*abs(rim-.12));
        vec3 color = mix(vec3(.36,.002,.001),vec3(1.,.048,.001),smoothstep(.05,.36,heat));
        color = mix(color,vec3(1.,.49,.009),smoothstep(.36,.78,heat));
        color = mix(color,vec3(1.,.96,.56),smoothstep(.78,1.08,heat));
        float slit = x*10.5 + pow(abs(p.y)*1.84, 1.65);
        float edge = clamp(.4*fwidth(slit), .035, .32);
        color = mix(vec3(.006,.001,.003),color,smoothstep(1.-edge,1.+edge,slit));
        float flame = smoothstep(-.21,.08,rim);
        float haze = .63 * (1.-smoothstep(.12,1.78,length(p)));
        gl_FragColor = vec4(mix(vec3(1.,.085,.001),color,flame),max(haze,flame));
        #include <colorspace_fragment>
      }`,
  }));
  eye.name = 'Burning eye';
  eye.scale.set(6.45, 3.9, 1.7);
  eye.position.set(TOWER.x, EYE_HEIGHT, TOWER.z);
  return eye;
}

export function createEyeTower(physics: PhysicsWorld, clock: T.IUniform<number>) {
  const parts: T.BufferGeometry[] = [];
  const basalt = 0x1b192a, iron = 0x393954, edge = 0x655f78;
  function part(shape: T.BufferGeometry, color: number, y: number, radius = 0, yaw = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.translate(0, y, radius).rotateY(yaw);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    const tint = new T.Color(color);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  function drum(low: number, high: number, from: number, to: number, color: number) {
    part(new T.CylinderGeometry(to, from, high - low, 16), color, (low + high) / 2);
  }
  const stone = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.79 });
  // Each tier narrows into the one above. Projecting buttresses and narrow
  // ribs keep the silhouette legible all the way down to the player.
  drum(0, 4, TOWER.r, 10, basalt);
  drum(4, 24, 9.9, 7.7, iron);
  drum(24, 62, 7.7, 6.4, basalt);
  drum(62, 89, 6.4, 5.6, basalt);
  for (const [y, r] of [[4, 10], [24, 8.1], [61, 7], [84, 6.2], [88, 6.6]]) {
    drum(y - 0.9, y, r - 0.7, r + 0.45, iron);
    drum(y, y + 0.38, r + 0.45, r + 0.45, edge);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const major = i % 2 === 0;
    part(new T.BoxGeometry(major ? 1.32 : 0.7, 60, 1.35).rotateX(-0.034), iron, 54, 6.92, a);
    part(new T.BoxGeometry(0.52, 23, 1.8).rotateX(-0.03), edge, 73.5, 6.05, a);
    if (!major) continue;
    part(new T.BoxGeometry(2.7, 23.6, 2.9).rotateX(-0.11), basalt, 12, 9.35, a);
    part(new T.ConeGeometry(1.85, 12, 4), iron, 29, 8.04, a);
    part(new T.ConeGeometry(1.15, 9, 5), iron, 64, 7.7, a);
    part(new T.ConeGeometry(0.8, 8, 5), edge, 87, 6.9, a);
  }
  drum(88, 93, 6.2, 8.1, iron);
  drum(93, 94, 8.1, 7.9, edge);
  drum(94, 95, 7.9, 6.2, basalt);
  // Reinforced crown, with a central thorn and paired outer pinnacles.
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    part(new T.BoxGeometry(0.62, 7.8, 1.35).rotateX(.32), iron, 89.5, 7.25, a);
    part(new T.ConeGeometry(.56, i % 6 === 0 ? 5.6 : 2.1, 5), edge, 94.5, 8.28, a);
  }
  for (const s of [-1, 1]) {
    part(new T.ConeGeometry(1.08, 10, 6), basalt, 94, 8.65, s * Math.PI / 2);
    part(new T.ConeGeometry(1.52, 7, 6), iron, 95, 6.3, s < 0 ? 0 : Math.PI);
  }

  // The two inner faces form one deep U. The outside of each horn turns
  // nearly vertical at its tip. Both horns remain locked to the masonry.
  const stoneCount = parts.reduce((count, g) => count + g.attributes.position.count, 0);
  for (const s of [-1, 1]) {
    const horn = new T.Shape();
    horn.moveTo(0, 95);
    horn.bezierCurveTo(s * 4.6, 95, s * 6.9, 103.5, s * 7.62, 113);
    horn.bezierCurveTo(s * 8.15, 102, s * 9.25, 97, s * 6.3, 93);
    horn.lineTo(0, 91);
    horn.closePath();
    const shape = new T.ExtrudeGeometry(horn, { depth: 3.6, bevelEnabled: false }).translate(0, 0, -1.8);
    const points = shape.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setZ(i, points.getZ(i) * (1 - 0.98 * T.MathUtils.smoothstep(points.getY(i), 95, 113)));
    }
    shape.computeVertexNormals();
    part(shape, iron, 0);
  }

  // Shade the inner curve and the two broad faces on the same geometry
  // as the collider so the lip stays sharp even when viewed from above.
  const firelight = new T.ShaderMaterial({
    uniforms: { field: { value: noiseField() } },
    vertexShader: `
      varying vec3 stone;
      varying float facing;
      void main() {
        stone = position;
        facing = abs(normal.z) > .5 ? 0. : dot(normal, normalize(vec3(0.,105.5,0.) - position));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 stone;
      varying float facing;
      uniform sampler2D field;
      void main() {
        float grain = texture2D(field,(stone.xy + stone.z*.4) * vec2(.19,.047)).g;
        float tip = smoothstep(103.,113.,stone.y);
        float seam = smoothstep(.46,.50,abs(fract(stone.y*.71)-.5));
        float light = smoothstep(-.65,0.,facing) * smoothstep(92.,96.,stone.y);
        vec3 gold = mix(vec3(1.,.23,.025),vec3(1.,.85,.3),1.-smoothstep(2.,7.6,abs(stone.x)));
        gold *= (.42+grain) * (1.-tip*.89) * (1.-seam*tip*.72);
        gl_FragColor = vec4(mix(vec3(.012,.01,.021),gold,light), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = mergeGeometries(parts);
  geometry.addGroup(0, stoneCount, 0);
  geometry.addGroup(stoneCount, geometry.attributes.position.count - stoneCount, 1);
  const shaft = new T.Mesh(geometry, [stone, firelight]);
  shaft.name = 'Eye tower';
  shaft.position.set(TOWER.x, 0, TOWER.z);
  shaft.rotation.y = Math.atan2(SPAWN[0] - TOWER.x, SPAWN[2] - TOWER.z);
  shaft.updateMatrix();
  const surface = new T.BufferGeometry().setAttribute('position', shaft.geometry.attributes.position);
  const base = mergeVertices(surface).applyMatrix4(shaft.matrix);
  addTerrain(physics, base.attributes.position.array as Float32Array, new Uint32Array(base.index!.array));
  physics.refreshQueries();

  const eye = fireEye(clock);
  return {
    shaft, eye,
    look(player: T.Vector3) {
      eye.lookAt(player.x, player.y + 1.5, player.z);
    },
  };
}
