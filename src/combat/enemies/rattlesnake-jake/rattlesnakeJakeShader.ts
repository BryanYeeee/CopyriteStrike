// How Rattlesnake Jake is drawn: one GPU-bent body in rattlesnake hide, and lighting shared with his head, hat
// and gun.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { BELTS, FOOT, HEAD, LENGTH } from './anatomy';

/** The spine is handed to the GPU as a point every so many metres. */
export const SPACING = 2;
export const SAMPLES = Math.ceil(LENGTH / SPACING) + 2;

/** xyz: the middle of the body; w: its radius. */
export function spineTexture(): DataTexture {
  const texture = new DataTexture(new Float32Array(SAMPLES * 4), SAMPLES, 1, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  return texture;
}

const spineGlsl = `
  uniform sampler2D spine;
  vec4 spineAt(float back) {
    float f = clamp(back / ${SPACING.toFixed(1)}, 0., ${(SAMPLES - 1.001).toFixed(3)});
    int i = int(f);
    return mix(texelFetch(spine, ivec2(i, 0), 0), texelFetch(spine, ivec2(i + 1, 0), 0), fract(f));
  }
  vec3 along(float back) {
    float b = max(back, 3.);
    return normalize(spineAt(b - 3.).xyz - spineAt(b + 3.).xyz);
  }
`;

const varyings = `
  varying vec3 vAt, vN, vTint, vAlong;
  varying vec4 vInfo; // glow, white flash, scales (1 body, .5 head), metal
  varying vec4 vSkin; // body: metres back, angle round it, radius, cut away; head: where on it
`;

/** Positions are in radii across and metres along, `back` metres behind the head. */
export const bodyVertex = `
  ${spineGlsl}
  ${varyings}
  attribute float back;
  attribute vec3 part; // glow, belt + 1 (0: hide), metal
  uniform vec3 belts[${BELTS.length}]; // whole, flash, health
  uniform float end;
  void main() {
    float b = back - position.z;
    vec4 at = spineAt(b);
    vec3 t = along(b);
    vec3 side = normalize(cross(vec3(0., 1., 0.), t));
    vec3 up = cross(t, side);
    vec3 state = part.y > .5 ? belts[int(part.y) - 1] : vec3(1., 0., 1.);
    vec2 across = position.xy * at.w * state.x * (1. + .05 * state.y);
    vec3 p = at.xyz + side * across.x + up * across.y;
    vAt = p;
    vN = side * normal.x + up * normal.y + t * normal.z;
    vAlong = t;
    vTint = color;
    vInfo = vec4(part.x * (.3 + .7 * state.z), state.y, part.y < .5 ? 1. : 0., part.z);
    vSkin = vec4(b, atan(position.x, position.y), at.w, b > end ? 1. : 0.);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`;

/** What doesn't bend. */
export const rigidVertex = `
  ${varyings}
  attribute vec3 part;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.);
    vAt = p.xyz;
    vN = mat3(modelMatrix) * normal;
    vAlong = vec3(0., 0., 1.);
    vTint = color;
    vInfo = vec4(part.x, 0., part.y * .5, part.z);
    vSkin = vec4(position, 0.);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;

export const rattlesnakeJakeFragment = `
  ${varyings}
  uniform float night, clock, hurt, fury, heat, ash, surge, smoulder;
  float rand(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
  vec3 rand3(vec3 p) {
    return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5);
  }
  void main() {
    if (vSkin.w > .5) discard;
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vAt);
    vec3 albedo = vTint * (1. - .85 * vInfo.x);
    float gloss = mix(20., 55., vInfo.w), shine = mix(.22, 1.1, vInfo.w);
    float seamGlow = 0.;
    if (vInfo.z > .75) {
      // Big keeled scales down the back and sides, broad pale plates across the belly.
      float angle = vSkin.y, belly = smoothstep(2.25, 2.5, abs(angle));
      vec2 uv = vec2(angle * 3.5014, vSkin.x / 1.9); // 22 round
      float fine = 1. - smoothstep(.3, 1., max(fwidth(uv.x), fwidth(uv.y)));
      float row = floor(uv.y) - 1.;
      // The scale from the row in front lies over this one's root.
      float x = uv.x + .5 * mod(row, 2.);
      vec2 cell = vec2(fract(x) * 2. - 1., fract(uv.y));
      float rim0 = length(cell), over = step(rim0, 1.);
      float x1 = uv.x + .5 * mod(row + 1., 2.);
      vec2 under = vec2(fract(x1) * 2. - 1., fract(uv.y) - 1.);
      vec2 id = mix(vec2(floor(x1), row + 1.), vec2(floor(x), row), over);
      cell = mix(under, cell, over);
      float edge = length(cell);
      float keel = 1. - smoothstep(.05, .22, abs(cell.x));
      float groove = mix(.8 * (1. - smoothstep(1., 1.4, rim0)), smoothstep(.93, 1., rim0) * .5, over);
      float plate = fract(vSkin.x / 3.4);
      vec3 around = normalize(cross(vAlong, n));
      vec3 bump = around * (cell.x * .4 + sign(cell.x) * keel * .5) - vAlong * (cell.y + .1) * .45;
      n = normalize(n + fine * mix(bump, vAlong * (.5 - plate) * .7, belly));
      // The markings are laid scale by scale: dark diamonds edged in cream, and blotches down his sides.
      vec2 mid = vec2((id.x + .5 - .5 * mod(id.y, 2.)) / 3.5014, (id.y + .5) * 1.9);
      vec2 mark = mix(vec2(angle, vSkin.x), mid, .82 * fine);
      float each = mix(.5, rand(id), fine);
      float along = mark.y / 17.1, tail = smoothstep(${(FOOT - 75).toFixed(1)}, ${(FOOT - 25).toFixed(1)}, vSkin.x);
      float diamond = abs(fract(along) * 2. - 1.) + abs(mark.x) / 1.12 + (each - .5) * .16;
      float spot = abs(fract(along + .5) * 2. - 1.) * 1.5 + abs(abs(mark.x) - 1.62) / .5 + (each - .5) * .3;
      albedo = mix(albedo, vec3(.6, .5, .32), smoothstep(1.22, 1.02, diamond));
      albedo = mix(albedo, vec3(.085, .05, .028), smoothstep(.96, .84, diamond));
      albedo = mix(albedo, vec3(.2, .125, .062), smoothstep(.5, .3, diamond));
      albedo = mix(albedo, vec3(.13, .08, .045), .85 * smoothstep(1., .75, spot));
      // Toward the gun the diamonds run together into dark rings.
      float hoops = smoothstep(.42, .52, abs(fract(vSkin.x / 9.) - .5) * 1.4 + (each - .5) * .12);
      albedo = mix(albedo, mix(vec3(.06, .045, .035), vec3(.6, .53, .42), hoops), tail);
      // Worn pale along the free edge, dark in the joints.
      albedo *= mix(1., (.74 + .5 * each) * (1. + .35 * smoothstep(.6, .92, edge) * over), fine);
      albedo *= mix(1., mix(1., .2, groove), fine * (1. - belly));
      seamGlow = mix(.25, groove, fine) * (1. - belly);
      albedo = mix(albedo, vec3(.68, .58, .4) * (1. - .55 * smoothstep(.82, 1., plate) * fine), belly);
    } else if (vInfo.z > .25) {
      // Pebbled scales over his face: the nearest of a scatter of points.
      vec3 p = vSkin.xyz * 13., base = floor(p - .5), near = vec3(0.);
      float d0 = 9., d1 = 9.;
      for (int i = 0; i < 8; i++) {
        vec3 c = base + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2));
        vec3 o = c + .5 + (rand3(c) - .5) * .7 - p;
        float d = dot(o, o);
        if (d < d0) { d1 = d0; d0 = d; near = c; } else if (d < d1) d1 = d;
      }
      // At the back of his skull they give way to the neck's scales one by one.
      if (near.z / 13. + .35 * rand(near.xy + near.z) < -1.58) discard;
      float fine = 1. - smoothstep(.35, 1.2, length(fwidth(p)));
      float seam = 1. - smoothstep(.02, .2, sqrt(d1) - sqrt(d0));
      n = normalize(n + fine * .38 * (rand3(near) - .5) - fine * seam * .25 * v);
      albedo *= mix(1., (.68 + .62 * rand(near.xy + near.z)) * (1. - .72 * seam), fine);
      // Dark streaks back from the eyes and over the crown.
      float streak = smoothstep(.17, .05, abs(vSkin.y - .43 + .1 * vSkin.z)) * smoothstep(.6, .1, vSkin.z) * step(.4, abs(vSkin.x));
      albedo *= 1. - .6 * max(streak, smoothstep(.5, .7, vSkin.y) * .6);
    }
    albedo *= 1. - .75 * ash;
    vec3 l = vec3(.522, .788, -.326);
    float sun = max(dot(n, l), 0.);
    float spec = pow(max(dot(n, normalize(v + l)), 0.), gloss);
    float rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.);
    vec3 sky = mix(vec3(.3, .23, .2), vec3(.5, .55, .66), n.y * .5 + .5);
    // The sand darkens what lies close to it.
    float low = .5 + .5 * smoothstep(0., 7., vAt.y);
    vec3 tint = albedo * (sky * low + 1.5 * sun) + vec3(1., .93, .85) * (shine * spec * (1. - ash) + .1 * rim);
    tint *= mix(vec3(1.), vec3(.34, .44, .66), night);
    float beat = .85 + .15 * sin(clock * 6.);
    tint += vTint * vInfo.x * beat * (1. + 1.1 * fury) * heat;
    if (vInfo.z > .75) {
      // The surge that remakes him: a bright front running down to the gun, and seams that go on glowing behind it.
      float behind = surge - vSkin.x, front = exp(-abs(behind) / (behind > 0. ? 26. : 5.)) * step(.001, smoulder);
      float pulse = .55 + .45 * sin(vSkin.x * .09 - clock * 7.);
      tint *= 1. - .88 * min(front, 1.);
      tint += vec3(1., .2, .012) * (front * (.55 + 1.9 * seamGlow) * smoulder + step(0., behind) * seamGlow * pulse * .5 * min(smoulder, 1.));
    }
    tint += vec3(1., .1, .03) * hurt * (.25 + 1.4 * rim);
    tint = mix(tint, vec3(2.4), clamp(vInfo.y + .6 * hurt * hurt, 0., 1.));
    gl_FragColor = vec4(tint, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A soft shadow under all of it, thrown the way the sun throws it. */
export const shadowVertex = `
  ${spineGlsl}
  uniform float end;
  varying float vSide, vFade;
  void main() {
    float b = position.z;
    vec4 at = spineAt(b);
    vec3 t = along(max(b, 0.));
    if (b < 0.) at.xyz -= t * b;
    float wide = b < 14. ? mix(${(HEAD * 1.3).toFixed(2)} * sqrt(clamp((b + 26.) / 26., 0., 1.)), at.w, smoothstep(2., 14., b)) : at.w;
    vec2 side = normalize(vec2(t.z, -t.x) + 1e-5);
    float high = max(at.y - at.w, 0.);
    vec3 p = vec3(at.x, .07, at.z) + vec3(-.662, 0., .414) * (high + at.w * .55);
    p.xz += side * position.x * wide * 1.2;
    vSide = position.x;
    vFade = step(b, end) * step(-at.w * .5, at.y) / (1. + high * .035);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`;
export const shadowFragment = `
  uniform float night;
  varying float vSide, vFade;
  void main() {
    gl_FragColor = vec4(.07, .035, .03, vFade * mix(.55, .35, night) * (1. - smoothstep(.55, 1., abs(vSide))));
  }
`;

/** The shield round his head: nearly invisible until something hits it. */
export const auraVertex = `
  varying vec3 vAt, vN, vLocal;
  uniform float burst;
  void main() {
    vLocal = position;
    vec4 p = modelMatrix * vec4(position * (1. + burst * .5), 1.);
    vAt = p.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;
export const auraFragment = `
  varying vec3 vAt, vN, vLocal;
  uniform vec3 struck;
  uniform float since, clock, power, burst;
  float hex(vec2 p) {
    p.x *= 1.1547;
    p.y += mod(floor(p.x), 2.) * .5;
    p = abs(fract(p) - .5);
    return abs(max(p.x * 1.5 + p.y, p.y * 2.) - 1.);
  }
  void main() {
    vec3 v = normalize(cameraPosition - vAt);
    float rim = pow(1. - abs(dot(normalize(vN), v)), 2.4);
    float wall = 1. - smoothstep(.03, .13, hex(vec2(atan(vLocal.x, vLocal.y) * 3.8197, vLocal.z * 5.)));
    float reach = distance(vAt, struck);
    float wave = exp(-pow((reach - since * 48.) / 3.2, 2.)) * exp(-since * 2.4);
    float flare = exp(-reach * .13) * exp(-since * 4.5) + .35 * exp(-since * 5.);
    float idle = (.012 + .5 * rim) * (.55 + .45 * power) * (.85 + .15 * sin(clock * 3. + vLocal.z * 5.));
    float a = idle * (.35 + .65 * wall) + (flare + wave) * (.55 + 1.6 * wall);
    if (burst > 0.) a = (1.2 + 2.5 * wall) * step(burst, fract(sin(dot(floor(vLocal * 6.), vec3(12.9, 78.2, 37.7))) * 4375.5)) * (1. - burst);
    gl_FragColor = vec4(mix(vec3(1., .36, .04), vec3(1., .92, .7), clamp(flare + wave + burst, 0., 1.)) * a, 1.);
  }
`;

/** The burn in his eyes, spilling out past them. A flat disc turned to the camera. */
export const glareVertex = `
  varying vec2 vUv2;
  uniform float size;
  void main() {
    vUv2 = position.xy;
    vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.);
    p.xy += position.xy * size;
    // Toward the camera a little, so his own brow doesn't slice it.
    p.xyz *= 1. - 2.2 / max(length(p.xyz), 4.);
    gl_Position = projectionMatrix * p;
  }
`;
/** A soft round glow, on the same disc. */
export const haloFragment = `
  varying vec2 vUv2;
  uniform vec3 color;
  uniform float strength;
  void main() {
    gl_FragColor = vec4(color, strength * pow(max(0., 1. - length(vUv2)), 1.8));
  }
`;
export const glareFragment = `
  varying vec2 vUv2;
  uniform float strength;
  void main() {
    float r = length(vUv2);
    float streak = exp(-abs(vUv2.y) * 16.) * max(0., 1. - abs(vUv2.x));
    gl_FragColor = vec4(vec3(1., .3, .03) * (pow(max(0., 1. - r), 2.6) * .7 + streak * .5) * strength, 1.);
  }
`;
