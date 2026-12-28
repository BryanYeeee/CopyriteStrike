import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gnasherFragment, gnasherLight } from '../gnasherShader';
import { type BloodSpawn, HATCH, LAND, ORB_HEIGHT } from './BloodSpawn';
import { type Breaker, BREAKER_LIMIT, CHARGE, WINDUP, SLAM_RADIUS } from './Breaker';
import { giantGnasher } from './model';

/** Bake the jointed preview model into one draw, including a tucked pose for the hatch. */
function breakerGeometry(): T.BufferGeometry {
  const body = giantGnasher('Breaker');
  body.updateMatrixWorld();
  const parts: T.BufferGeometry[] = [];
  const joints: T.Mesh[] = [];
  body.traverse((child) => {
    if (!(child instanceof T.Mesh)) return;
    const geo: T.BufferGeometry = child.geometry.clone().applyMatrix4(child.matrixWorld);
    // The left half is mirrored. Undo its winding reversal when baking the transform.
    const mirrored = child.matrixWorld.determinant() < 0;
    const indices = [];
    for (let i = 0; i < geo.attributes.position.count; i += 3) {
      indices.push(i, i + (mirrored ? 2 : 1), i + (mirrored ? 1 : 2));
    }
    geo.setIndex(indices);
    // Opposite tripods alternate. A separate channel marks the grasping arms.
    const leg = /^(Fore|Middle|Hind) /.exec(child.name);
    const limb = leg ? (mirrored ? -1 : 1) * (leg[1] === 'Middle' ? -1 : 1) : child.name.startsWith('Grasp') ? 2 : 0;
    geo.setAttribute('limb', new T.BufferAttribute(new Float32Array(indices.length).fill(limb), 1));
    parts.push(geo);
    joints.push(child);
  });
  for (const side of ['Left', 'Right']) {
    const flank = body.getObjectByName(side)!;
    for (const leg of ['Fore', 'Middle', 'Hind']) {
      flank.getObjectByName(leg + ' hip')!.rotation.z -= 0.74;
      flank.getObjectByName(leg + ' thigh')!.rotation.z += 0.92;
      flank.getObjectByName(leg + ' shin')!.rotation.z -= 1.12;
    }
    flank.getObjectByName('Grasp shoulder')!.rotation.y -= 0.4;
    flank.getObjectByName('Grasp forearm')!.rotation.x += 0.67;
  }
  body.getObjectByName('Jaw')!.rotation.x += 0.55;
  body.updateMatrixWorld();
  joints.forEach((joint, i) => {
    const tucked = joint.geometry.attributes.position.clone().applyMatrix4(joint.matrixWorld);
    parts[i].setAttribute('tucked', tucked);
  });
  return mergeGeometries(parts)!;
}

const vertexShader = `
  ${gnasherLight}
  attribute vec3 tucked;
  attribute float limb;
  attribute vec4 action; // stride, moving, compression, reach
  void main() {
    float t = instanceColor.x;
    float spread = smoothstep(0.12,0.94,t);
    vec3 p = mix(tucked, position, spread);
    vec3 core = vec3(0.,${ORB_HEIGHT.toFixed(1)},0.);
    p = mix(core, p, smoothstep(0.,0.82,t));
    // Lift clear of the orb before the legs take the weight.
    p.y += 3.8 * sin(t * 3.141593);
    float age = instanceColor.z;
    float settle = min(1.,age*2.8);
    p.y *= 1. - 0.12*sin(settle*3.141593) + 0.012*sin(age*2.3);
    if(abs(limb)==1.) {
      float weight = 1.-smoothstep(1.,7.6,p.y);
      p.z += limb * sin(action.x)*weight*1.6*action.y;
      p.y += max(0.,limb*cos(action.x))*weight*1.45*action.y;
    } else if(limb==2.) {
      float pull = smoothstep(2.,8.,p.z);
      p.x *= 1.-pull*action.w*.73;
      p.y -= pull*action.w*2.;
      p.z += pull*(action.w*1.2 + action.y*sin(action.x)*.65);
    }
    p.y *= 1.-action.z + action.y*sin(action.x*2.)*.022;
    mat4 world = modelMatrix * instanceMatrix;
    vec4 point = world * vec4(p,1.);
    light(point.xyz, normalize(mat3(world)*normal), color, vec3(instanceColor.y,0.,0.));
    tint = mix(vec3(0.62,0.015,0.04),tint,smoothstep(0.2,0.85,t));
    tint += vec3(.94,.035,.006)*(action.z+action.w*.24);
    gl_Position = projectionMatrix * viewMatrix * point;
  }
`;

const matrix = new T.Matrix4(),
  fx = new T.Color();
const starSize = new T.Vector3(0.72, 1, 0.72);
const tilt = new T.Matrix4();
const sphere = new T.Sphere(new T.Vector3(), 16),
  frustum = new T.Frustum();

export class BreakerView {
  private readonly material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: gnasherFragment,
    vertexColors: true,
    uniforms: { night: { value: 0 } },
  });
  private readonly bodies = new T.InstancedMesh(breakerGeometry(), this.material, BREAKER_LIMIT);
  private readonly shadows = new T.InstancedMesh(
    new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;
        void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec2 p;
        void main(){gl_FragColor=vec4(.03,.008,.02,.48*(1.-smoothstep(.12,1.,length(p))));}`,
    }),
    BREAKER_LIMIT,
  );

  private readonly action = new T.InstancedBufferAttribute(new Float32Array(4 * BREAKER_LIMIT), 4);
  private readonly stars = new T.InstancedMesh(
    new T.CircleGeometry(1, 8),
    new T.MeshBasicMaterial({ color: 0xffdc38, side: T.DoubleSide, toneMapped: false }),
    BREAKER_LIMIT * 3,
  );
  private readonly warnings = Array.from({ length: BREAKER_LIMIT }, () => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.94, 1, 72).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xff3119, transparent: true, depthWrite: false }),
    );
    const pulse = new T.Mesh(
      new T.CircleGeometry(1, 72).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xff3418, transparent: true, depthWrite: false }),
    );
    ring.add(pulse);
    return { ring, pulse };
  });

  constructor(root: T.Group) {
    const points = this.stars.geometry.attributes.position;
    for (let i = 2; i < points.count; i += 2) points.setXYZ(i, points.getX(i) * 0.32, points.getY(i) * 0.32, 0);
    this.bodies.geometry.setAttribute('action', this.action);
    for (const { ring } of this.warnings) root.add(ring);
    for (const mesh of [this.bodies, this.shadows, this.stars]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      root.add(mesh);
    }
  }

  update(blood: BloodSpawn, camera: T.Camera, night: boolean): void {
    this.material.uniforms.night.value = Number(night);
    this.bodies.count = this.shadows.count = this.stars.count = 0;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let i = 0; i < BREAKER_LIMIT; i++) {
      const b = blood.breakers[i],
        { ring, pulse } = this.warnings[i];
      ring.visible = false;
      if (!b || b.defeated) continue;
      this.add(b, 1);
      if (b.phase === 'stun' && b.remaining > 0) {
        for (let j = 0; j < 3; j++) {
          const a = b.time * 5 + (j * 2 * Math.PI) / 3;
          matrix.makeRotationFromQuaternion(camera.quaternion).multiply(tilt.makeRotationZ(a));
          matrix
            .scale(starSize)
            .setPosition(
              b.position.x + 3 * Math.cos(a),
              b.position.y + 9.6 + 0.4 * Math.sin(2 * a),
              b.position.z + 3 * Math.sin(a),
            );
          this.stars.setMatrixAt(this.stars.count++, matrix);
        }
      }
      if (b.phase !== 'charge' && b.phase !== 'leap' && b.phase !== 'impact') continue;
      const impact = b.phase === 'impact';
      const progress = b.phase === 'charge' ? Math.min(1, b.time / CHARGE) : 1;
      const fade = impact ? Math.max(0, 1 - b.time / 0.55) : 1;
      ring.visible = fade > 0;
      ring.position.copy(b.target).y = 0.055;
      ring.scale.setScalar(SLAM_RADIUS * (impact ? 1 + b.time * 1.4 : 1));
      ring.material.opacity = fade;
      ring.material.color.setHex(impact ? 0xffce73 : 0xf3210f);
      pulse.scale.setScalar(progress);
      pulse.material.opacity = fade * (impact ? 0.6 : 0.24 + 0.12 * Math.sin(19 * b.time));
    }
    this.stars.visible = this.stars.count > 0;
    if (this.stars.visible) this.stars.instanceMatrix.needsUpdate = true;
    for (const corpse of blood.corpses) this.add(corpse, 1);
    if (blood.forming && blood.elapsed > HATCH) this.add(blood.forming, (blood.elapsed - HATCH) / (LAND - HATCH));
    this.bodies.visible = this.shadows.visible = this.bodies.count > 0;
    if (this.bodies.visible) {
      this.bodies.instanceMatrix.needsUpdate = this.shadows.instanceMatrix.needsUpdate = true;
      this.bodies.instanceColor!.needsUpdate = this.action.needsUpdate = true;
    }
  }

  private add(b: Breaker, t: number): void {
    sphere.center.copy(b.position).y += 7;
    if (!frustum.intersectsSphere(sphere)) return;
    const compress =
      b.phase === 'charge'
        ? 0.34 * Math.min(1, b.time / CHARGE)
        : b.phase === 'impact'
          ? 0.38 * Math.max(0, 1 - b.time / 0.52)
          : b.phase === 'leap'
            ? 0.13
            : 0;
    this.action.setXYZW(
      this.bodies.count,
      b.stride,
      b.phase === 'hunt' && b.velocity.lengthSq() > 0 ? 1 : 0,
      b.flying ? (b.phase === 'dead' ? 0.52 : 0.28 + 0.035 * Math.sin(b.time * 8)) : compress,
      b.phase === 'reach' ? Math.min(1, b.time / WINDUP) : 0,
    );
    matrix.makeRotationY(b.facingYaw + Math.PI);
    if (b.flying) matrix.premultiply(tilt.makeRotationAxis(b.tiltAxis, b.recoil));
    matrix.setPosition(b.position);
    this.bodies.setColorAt(this.bodies.count, fx.setRGB(t, b.flash * 10, b.age));
    this.bodies.setMatrixAt(this.bodies.count++, matrix);
    matrix.makeScale(9 * t, 1, 9 * t).setPosition(b.position.x, 0.035, b.position.z);
    this.shadows.setMatrixAt(this.shadows.count++, matrix);
  }
}
