import { ROAD_HALF_WIDTH } from './grid';
import * as T from 'three';

// Seamless value noise at several frequencies. The same field drives erosion and mist.
let field: T.DataTexture | undefined;
export function noiseField() {
  if (field) return field;
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  let seed = 4829;
  const samples = Float32Array.from(
    { length: size * size },
    () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
  );
  const smooth = (x: number) => x * x * (3 - 2 * x);
  function noise(x: number, y: number, n: number) {
    x *= n / size;
    y *= n / size;
    const a = Math.floor(x),
      b = Math.floor(y);
    const c = (a + 1) % n,
      d = (b + 1) % n;
    const u = smooth(x - a),
      v = smooth(y - b);
    return (
      (samples[b * size + a] * (1 - u) + samples[b * size + c] * u) * (1 - v) +
      (samples[d * size + a] * (1 - u) + samples[d * size + c] * u) * v
    );
  }
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size);
    const a = noise(x, y, 8),
      b = noise(x, y, 16),
      c = noise(x, y, 32),
      d = noise(x, y, 64);
    const e = noise(x, y, 128),
      f = noise(x, y, 256);
    data[i * 4] = 255 * (a * 0.49 + b * 0.26 + c * 0.14 + d * 0.07 + e * 0.04);
    data[i * 4 + 1] = 255 * (b * 0.35 + c * 0.26 + d * 0.17 + e * 0.12 + f * 0.07 + samples[i] * 0.03);
    data[i * 4 + 2] = 255 * (d * 0.36 + e * 0.27 + f * 0.21 + samples[i] * 0.16);
    data[i * 4 + 3] = 255 * samples[i];
  }
  field = new T.DataTexture(data, size, size);
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.magFilter = T.LinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  return field;
}

export function valleyMaterial(cliff: boolean) {
  return new T.ShaderMaterial({
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      field: { value: noiseField() },
      night: { value: true },
      feet: { value: new T.Vector3() },
    },
    fog: true,
    defines: cliff ? { CLIFF: 1 } : {},
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 p, n;
      varying vec2 coord;
      void main() {
        p = position;
        n = normal;
        coord = uv;
        vec4 mvPosition = modelViewMatrix*vec4(position,1.);
        gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 p, n;
      varying vec2 coord;
      uniform sampler2D field;
      uniform bool night;
      uniform vec3 feet;

      vec3 relief(vec3 normal, float h) {
        vec3 dx = dFdx(p), dy = dFdy(p);
        vec3 u = cross(dy,normal), v = cross(normal,dx);
        float det = dot(dx,u);
        vec3 gradient = dFdx(h)*u + dFdy(h)*v;
        return normalize(max(abs(det),.0000001)*normal - sign(det)*gradient);
      }

      void main() {
        vec3 N = normalize(n);
        vec3 V = normalize(cameraPosition-p);
        vec3 L = normalize(vec3(.5,.84,-.32));
        vec3 color;
        float dist = distance(p,cameraPosition);
        #ifdef CLIFF
          // Sheared strata, vertical fracture sets, finer grain and dark wet seams.
          vec2 uv = coord * vec2(1.,.84);
          vec3 warp = texture2D(field, uv/118.).rgb - .5;
          vec3 grain = texture2D(field, uv/3.2).rgb;
          uv += warp.rg * 2.2 + warp.gb * .22 + (grain.rg-.5)*.17;
          uv.y += uv.x*.16;
          vec3 face = texture2D(field,uv/57.).rgb;
          vec3 strata = texture2D(field,uv*vec2(.018,.064)).rgb;
          vec3 crack = texture2D(field,uv*vec2(.047,.008)).rgb;
          vec3 grit = texture2D(field,uv/5.).rgb;
          float fault = abs(crack.r-.47);
          float split = smoothstep(.0,.064,fault);
          float seam = smoothstep(.0,.053,abs(strata.r-.54));
          float height = face.g*.39 + face.b*.08 + strata.g*.14 + crack.g*.17
            + split*.043 + seam*.028 + grit.g*.024 + grit.b*.008 + grain.b*.015;
          N = relief(N,height);
          float ao = (.48+.52*split)*(.64+.36*seam)*(.52+face.r);
          float light = max(0.,dot(N,L));
          float rim = pow(max(0.,1.-abs(dot(N,V))),4.);
          float tone = (.34 + face.g*.66 + strata.r*.4 + grit.b*.22)*ao;
          vec3 rock = mix(vec3(.073,.08,.095),vec3(.32,.29,.255),smoothstep(.24,.72,face.r+warp.g*.55));
          color = rock*tone*(.19 + .87*light + .19*rim + .2*max(N.y,0.));
          color *= .52 + .48*smoothstep(5.,140.,p.y);
        #else
          vec3 soil = texture2D(field,p.xz/22.).rgb;
          vec3 grit = texture2D(field,p.xz/2.8).rgb;
          vec3 dust = texture2D(field,p.xz/.64).rgb;
          float lateral = abs(coord.y + .9*(soil.r-.5) + .3*(grit.g-.5));
          float road = 1.-smoothstep(${ROAD_HALF_WIDTH}-.56,${ROAD_HALF_WIDTH}+.56,lateral + 1.1*(soil.g-.5));
          float ruts = exp(-pow(abs(lateral-.72)*3.,2.));
          float h = soil.g*.047 + soil.b*.018 + grit.g*.013 + grit.b*.006 + dust.g*.003 - .018*ruts;
          N = relief(N,h);
          float diffuse = max(0.,dot(N,L));
          float wet = smoothstep(.4,.63,soil.r+grit.r*.11);
          float spec = pow(max(dot(N,normalize(L+V)),0.),26.) * wet;
          vec3 earth = mix(vec3(.081,.074,.071),vec3(.25,.204,.15),road);
          float tone = .22 + .48*soil.g + .32*grit.g + .39*dust.g + .23*grit.b - .15*ruts;
          color = earth*tone*(.25+.75*diffuse) + spec*.23;
          color *= 1.-.55*smoothstep(2.,5.2,lateral);
          vec3 delta = (p-feet)*vec3(1.55,1.1,2.2);
          color *= 1.-.78*exp(-dot(delta,delta));
        #endif
        if (night) {
          // Keep a little of the natural earth and rock color in moonlight.
          float luma = dot(color,vec3(.2126,.7152,.0722));
          color = mix(vec3(luma),color,.38)*.245;
        } else {
          color *= vec3(1.9,1.55,1.3);
        }
        vec3 haze = night ? vec3(.036) : vec3(.55,.36,.27);
        color = mix(color,haze,1.-exp(-dist*.00225));
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
