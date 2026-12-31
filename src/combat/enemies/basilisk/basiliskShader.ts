// How a Basilisk is drawn: one GPU-bent body, and lighting shared with its head and blade.
import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { HEAD, LENGTH, RINGS } from './anatomy';

/** The spine is handed to the GPU as a point every so many metres. */
export const SPACING = 2;
export const SAMPLES = Math.ceil(LENGTH / SPACING) + 2;

/** xyz: the middle of the body; w: its radius. */
export function spineTexture(): DataTexture {
  const texture = new DataTexture(new Float32Array(SAMPLES * 4), SAMPLES, 1, RGBAFormat, FloatType);
  texture.minFilter = texture.magFilter = NearestFilter;
  return texture;
}

export const spineGlsl = `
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

/** \`info\`: x glow, y white flash, z how scaly, w metal. */
const varyings = `
  varying vec3 vAt, vN, vTint;
  varying vec4 vInfo;
  varying vec4 vSkin; // metres back, angle round it, radius, cut away
  varying vec3 vAlong;
`;

/** Positions are in radii across and metres along, \`back\` metres behind the head. */
export const bodyVertex = `
  ${spineGlsl}
  ${varyings}
  attribute float back;
  attribute vec3 part; // glow, armour ring + 1 (0: skin), metal
  uniform vec3 rings[${RINGS.length}]; // whole, flash, health
  uniform float end;
  void main() {
    float b = back - position.z;
    vec4 at = spineAt(b);
    vec3 t = along(b);
    vec3 side = normalize(cross(vec3(0., 1., 0.), t));
    vec3 up = cross(t, side);
    vec3 state = part.y > .5 ? rings[int(part.y) - 1] : vec3(1., 0., 1.);
    vec2 across = position.xy * at.w * state.x * (1. + .05 * state.y);
    vec3 p = at.xyz + side * across.x + up * across.y;
    vAt = p;
    vN = side * normal.x + up * normal.y + t * normal.z;
    vAlong = t;
    vTint = color;
    vInfo = vec4(part.x * (.35 + .65 * state.z), state.y, part.y < .5 && part.z < .5 ? 1. : 0., part.z);
    vSkin = vec4(b, atan(position.x, position.y), at.w, b > end ? 1. : 0.);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`;

/** The head and the blade, which don't bend. */
export const rigidVertex = `
  ${varyings}
  attribute vec3 part;
  void main() {
    vec4 p = modelMatrix * vec4(position, 1.);
    vAt = p.xyz;
    vN = mat3(modelMatrix) * normal;
    vAlong = vec3(0., 0., 1.);
    vTint = color;
    vInfo = vec4(part.x, 0., 0., part.z);
    vSkin = vec4(0., 0., 1., 0.);
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`;

export const basiliskFragment = `
  ${varyings}
  uniform float night, clock, hurt, fury, power;
  void main() {
    if (vSkin.w > .5) discard;
    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vAt);
    vec3 albedo = vTint * (1. - .85 * vInfo.x);
    float vein = 0., gloss = mix(26., 60., vInfo.w), shine = mix(.35, 1.1, vInfo.w);
    if (vInfo.z > .5) {
      // Overlapping scales down the back and sides, broad plates across the belly.
      float angle = vSkin.y, belly = smoothstep(2.05, 2.3, abs(angle));
      vec2 uv = vec2(angle * 3.8197, vSkin.x / 1.7);
      float fine = 1. - smoothstep(.25, .9, max(fwidth(uv.x), fwidth(uv.y)));
      float row = floor(uv.y) - 1.;
      // The scale from the row in front lies over this one's root.
      float x = uv.x + .5 * mod(row, 2.);
      vec2 cell = vec2(fract(x) * 2. - 1., fract(uv.y));
      float rim0 = length(cell), over = step(rim0, 1.);
      float x1 = uv.x + .5 * mod(row + 1., 2.);
      vec2 under = vec2(fract(x1) * 2. - 1., fract(uv.y) - 1.);
      vec2 id = mix(vec2(floor(x1), row + 1.), vec2(floor(x), row), over);
      cell = mix(under, cell, over);
      float groove = mix(.75 * (1. - smoothstep(1., 1.35, rim0)), smoothstep(.8, 1., rim0) * .55, over);
      float plate = fract(vSkin.x / 3.1);
      vec3 around = normalize(cross(vAlong, n));
      vec3 bump = around * cell.x * .42 - vAlong * (cell.y + .1) * .42;
      n = normalize(n + fine * mix(bump, vAlong * (.5 - plate) * .7, belly));
      float each = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
      albedo *= mix(1., mix(.72 + .6 * each, .3, groove), fine * (1. - belly));
      albedo = mix(albedo, vec3(.42, .36, .25) * (1. - .6 * smoothstep(.8, 1., plate) * fine), belly);
      // Darker saddles across the back.
      float saddle = smoothstep(.1, .5, sin(vSkin.x * .31) - .55 * abs(angle) + .25);
      albedo = mix(albedo, vec3(.012, .016, .018), saddle * .8 * (1. - belly));
      // What the rings feed the head runs up its sides.
      float line = 1. - smoothstep(.02, .05, abs(abs(angle) - 1.36 - .05 * sin(vSkin.x * .9)));
      vein = line * power * (.35 + 1.5 * pow(.5 + .5 * sin(vSkin.x * .09 + clock * 5.), 6.));
    }
    vec3 l = vec3(.522, .788, -.326);
    float sun = max(dot(n, l), 0.);
    float spec = pow(max(dot(n, normalize(v + l)), 0.), gloss);
    float rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.);
    vec3 sky = mix(vec3(.3, .23, .2), vec3(.5, .55, .66), n.y * .5 + .5);
    // The sand darkens what lies close to it.
    float low = .5 + .5 * smoothstep(0., 7., vAt.y);
    vec3 tint = albedo * (sky * low + 1.5 * sun) + vec3(1., .93, .85) * (shine * spec + .13 * rim);
    tint *= mix(vec3(1.), vec3(.34, .44, .66), night);
    float beat = .8 + .2 * sin(clock * 6. - vSkin.x * .2);
    tint += vTint * vInfo.x * beat * (.95 + .8 * fury);
    tint += vec3(.04, 1., .25) * vein * .75;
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
    float wide = b < 14. ? mix(${HEAD.toFixed(2)} * sqrt(clamp((b + 26.) / 26., 0., 1.)), at.w, smoothstep(2., 14., b)) : at.w;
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

/** The shield round its head: nearly invisible until something hits it. */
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
    float rim = pow(1. - abs(dot(normalize(vN), v)), 2.2);
    float wall = 1. - smoothstep(.03, .13, hex(vec2(atan(vLocal.x, vLocal.y) * 3.8197, vLocal.z * 5.)));
    float reach = distance(vAt, struck);
    float wave = exp(-pow((reach - since * 48.) / 3.2, 2.)) * exp(-since * 2.4);
    float flare = exp(-reach * .13) * exp(-since * 4.5) + .35 * exp(-since * 5.);
    float idle = (.02 + .55 * rim) * (.6 + .4 * power) * (.85 + .15 * sin(clock * 3. + vLocal.z * 5.));
    float a = idle * (.35 + .65 * wall) + (flare + wave) * (.55 + 1.6 * wall);
    if (burst > 0.) a = (1.2 + 2.5 * wall) * step(burst, fract(sin(dot(floor(vLocal * 6.), vec3(12.9, 78.2, 37.7))) * 4375.5)) * (1. - burst);
    gl_FragColor = vec4(mix(vec3(.04, .85, .3), vec3(.85, 1., .8), clamp(flare + wave + burst, 0., 1.)) * a, 1.);
  }
`;
