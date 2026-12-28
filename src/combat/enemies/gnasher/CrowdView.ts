// The Gnashers beyond the front rows, all in one draw: the GPU looks each one's pose up in the
// baked frames. Render only.
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, ShaderMaterial, type Color, type Matrix4 } from 'three';
import { crowdMesh } from './crowdMesh';
import { bakePoses } from './crowdPoses';
import { gnasherFragment, gnasherLight } from './gnasherShader';

const vertexShader = `
  uniform highp sampler2D poses;
  attribute float joint;
  attribute float frame;
  ${gnasherLight}
  void main() {
    int x = int(joint + .5) * 3, y = int(frame + .5);
    vec4 a = texelFetch(poses, ivec2(x, y), 0);
    vec4 b = texelFetch(poses, ivec2(x + 1, y), 0);
    vec4 c = texelFetch(poses, ivec2(x + 2, y), 0);
    vec4 q = vec4(position, 1.);
    vec3 n = vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal));
    vec4 p = instanceMatrix * vec4(dot(a, q), dot(b, q), dot(c, q), 1.);
    light(p.xyz, normalize(mat3(instanceMatrix) * n), color, instanceColor);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;

export class CrowdView {
  readonly mesh: InstancedMesh;
  readonly material: ShaderMaterial;
  private readonly frames: InstancedBufferAttribute;

  constructor(most: number) {
    const geometry = crowdMesh();
    this.frames = new InstancedBufferAttribute(new Float32Array(most), 1).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    geometry.setAttribute('frame', this.frames);
    this.material = new ShaderMaterial({
      vertexShader, fragmentShader: gnasherFragment, vertexColors: true,
      uniforms: { night: { value: 0 }, poses: { value: bakePoses().texture } },
    });
    this.mesh = new InstancedMesh(geometry, this.material, most);
  }

  add(root: Matrix4, frame: number, fx: Color): void {
    const { mesh } = this;
    this.frames.array[mesh.count] = frame;
    mesh.setColorAt(mesh.count, fx);
    mesh.setMatrixAt(mesh.count++, root);
  }

  /** Sends the frames; the rest goes with the view's other batches. */
  upload(): void {
    this.frames.clearUpdateRanges();
    this.frames.addUpdateRange(0, this.mesh.count);
    this.frames.needsUpdate = true;
  }
}
