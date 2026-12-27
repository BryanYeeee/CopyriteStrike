import * as THREE from 'three';
import { PALETTE, type LightPalette } from './atmosphere';

const VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uZenith;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uSun;
  uniform bool uNight;
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    vec2 dirH = normalize(dir.xz + vec2(1e-5));
    vec2 sunH = normalize(uSunDir.xz + vec2(1e-5));
    float toSun = pow(dot(dirH, sunH) * 0.5 + 0.5, 3.0);
    vec3 horizon = mix(uCool, uWarm, toSun);
    vec3 color = mix(horizon, uZenith, pow(max(dir.y, 0.0), 0.45));

    float facing = max(dot(dir, uSunDir), 0.0);
    if (uNight) {
      // Direction-space stars stay fixed as the camera moves, without extra geometry.
      vec3 cell = floor(dir * 340.0);
      float star = fract(sin(dot(cell, vec3(31.7, 127.1, 53.3))) * 43758.5453);
      color += vec3(0.42) * smoothstep(0.998, 1.0, star) * smoothstep(0.05, 0.4, dir.y);
      color += uSun * pow(facing, 90.0) * 0.12;
    } else {
      color += uSun * pow(facing, 12.0) * 0.6;
    }
    color += uSun * smoothstep(0.9993, 0.9996, facing) * 3.0;
    // Below the horizon, fade into the haze.
    color = mix(color, horizon, smoothstep(0.0, -0.08, dir.y));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Dither to stop the gradient banding.
    float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor.rgb += (noise - 0.5) / 255.0;
  }
`;

/** Gradient dome with a sun disc. Follows the camera. */
export class Sky {
  private palette?: LightPalette;
  private readonly mesh: THREE.Mesh;
  private readonly uniforms = {
    uNight: { value: false },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uZenith: { value: new THREE.Color(PALETTE.zenith) },
    uWarm: { value: new THREE.Color(PALETTE.horizonWarm) },
    uCool: { value: new THREE.Color(PALETTE.horizonCool) },
    uSun: { value: new THREE.Color(PALETTE.sun) },
  };

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), material);
    this.mesh.userData.skipShadow = true;
    // The opaque world has already written depth. Shade only the visible sky.
    this.mesh.renderOrder = 100;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(sunDir: THREE.Vector3, cameraPosition: THREE.Vector3, night: boolean, palette: LightPalette): void {
    if (this.palette !== palette || this.uniforms.uNight.value !== night) {
      this.palette = palette;
      this.uniforms.uNight.value = night;
      this.uniforms.uZenith.value.setHex(palette.zenith);
      this.uniforms.uWarm.value.setHex(palette.horizonWarm);
      this.uniforms.uCool.value.setHex(palette.horizonCool);
      this.uniforms.uSun.value.setHex(palette.sun);
    }
    this.uniforms.uSunDir.value.copy(sunDir);
    this.mesh.position.copy(cameraPosition);
  }
}
