import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { EAST, WEST, floorHeight } from './grid';
import { noiseField } from './valleyMaterial';

// Metre-spaced samples. Half floats keep the height error below a few centimetres.
function elevationMap() {
  const width = EAST - WEST + 1;
  const heights = new Uint16Array(width * 201);
  for (let z = 0; z <= 200; z++) {
    for (let x = WEST; x <= EAST; x++) {
      heights[z * width + x - WEST] = T.DataUtils.toHalfFloat(floorHeight(x, z));
    }
  }
  const texture = new T.DataTexture(heights, width, 201, T.RedFormat, T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Integrate mist only along the visible ray. Solid objects, including the fighter,
// stop the ray, so boots fade into the fog while the head stays clear.
export function valleyFog() {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1),
    samples: 0,
  });
  // Half resolution on each axis. Store view depth alongside optical depth so the
  // full-resolution composite can reject samples across a silhouette.
  const mist = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    format: T.RGFormat,
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const uniforms = {
    mistMap: { value: mist.texture },
    frame: { value: target.texture },
    depthMap: { value: target.depthTexture },
    elevation: { value: elevationMap() },
    field: { value: noiseField() },
    eye: { value: new T.Vector3() },
    inverseProjection: { value: new T.Matrix4() },
    viewToWorld: { value: new T.Matrix4() },
    time: { value: 0 },
    night: { value: true },
    clearing: { value: 0 },
  };
  const vertexShader = `
      varying vec2 st;
      void main(){
        st = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }`;
  const integrate = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader,
      fragmentShader: `
      varying vec2 st;
      uniform sampler2D depthMap, elevation, field;
      uniform vec3 eye;
      uniform mat4 inverseProjection, viewToWorld;
      uniform float time;

      void main() {
        float depth = texture2D(depthMap, st).r;
        vec4 view = inverseProjection * vec4(st*2.-1., depth*2.-1., 1.);
        vec3 ray = mat3(viewToWorld) * (view.xyz / view.w);
        float distanceToSurface = length(ray);
        float limit = min(distanceToSurface, 74.);
        vec3 dir = ray / max(distanceToSurface,.001);
        float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float opticalDepth = 0.;
        const int steps = 14;
        float stride = limit / float(steps);
        vec2 drift = vec2(.19,-.105)*time;
        for(int i=0; i<steps; i++) {
          float d = (float(i)+jitter)*stride;
          vec3 q = eye+dir*d;
          vec2 site = (q.xz - vec2(${WEST}.0,0.) + .5) / vec2(${EAST - WEST + 1}.0,201.);
          float h = q.y-textureLod(elevation,site,0.).r;
          if(h>2.7 || h<-.35) continue;
          vec2 flow = q.xz-drift;
          vec3 n = textureLod(field,flow/68.,0.).rgb;
          vec2 wisp = textureLod(field,(flow+n.rg*1.36+drift*.48+vec2(h*.53,-h*.25))/18.,0.).rg;
          float cloud = smoothstep(.31,.71,n.r*.48+n.g*.19+wisp.r*.33);
          float top = .18+1.34*cloud+.65*(wisp.g-.4);
          float density = (1.-smoothstep(-.15,top+.38,h))*(.055+cloud*.54);
          opticalDepth += density * (1.-smoothstep(9.,72.,d))/(1.+.14*d);
        }
        gl_FragColor = vec4(1.-exp(-opticalDepth*stride), -view.z/view.w, 0.,1.);
      }`,
    }),
  );
  const composite = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader,
      fragmentShader: `
      varying vec2 st;
      uniform sampler2D frame, depthMap, mistMap, field;
      uniform mat4 inverseProjection, viewToWorld;
      uniform vec3 eye;
      uniform float time, clearing;
      uniform bool night;
      void main() {
        vec3 color = texture2D(frame,st).rgb;
        float depth = texture2D(depthMap,st).r;
        vec4 view = inverseProjection*vec4(st*2.-1.,depth*2.-1.,1.);
        float z = -view.z/view.w;
        vec2 size = vec2(textureSize(mistMap,0));
        vec2 center = st*size-.5;
        vec2 f = fract(center);
        float sum = 0., weight = .0001;
        for(int i=0;i<4;i++){
          vec2 offset = vec2(i%2,i/2);
          vec2 sampleUV = (floor(center)+offset+.5)/size;
          vec2 data = texture2D(mistMap,sampleUV).rg;
          vec2 xy = 1.-abs(f-offset);
          float delta = (z-data.y) / (.03*z+.02);
          float w = xy.x*xy.y/(1.+delta*delta);
          sum += data.x*w;
          weight += w;
        }
        // A drifting bank above the lane. Project noise onto a common layer so
        // the pattern stays continuous across distant cliffs, towers and sky.
        vec3 ray = mat3(viewToWorld) * (view.xyz / view.w);
        float distanceToSurface = length(ray);
        if (distanceToSurface > 7.) {
          vec3 dir = ray / distanceToSurface;
          vec3 air = eye + dir * 52.;
          vec2 wind = time * vec2(.42,-.19);
          vec2 uv = vec2(air.x + .65*air.z, air.y - .42*air.z);
          vec3 folds = textureLod(field,(uv+wind)/174.,0.).rgb;
          float wisp = textureLod(field,(uv+folds.rg*6.-wind*.45)/54.,0.).r;
          float cloud = smoothstep(.22,.78,dot(folds,vec3(.5,.25,.08)) + .17*wisp);
          float overhead = smoothstep(2.,24.,dir.y*distanceToSurface);
          float farEdge = mix(98.,65.,overhead) - 17.*cloud;
          float haze = smoothstep(7.,farEdge,distanceToSurface);
          // Looking back down the pass still shows the bank after reaching the gate.
          haze *= 1. - clearing * smoothstep(-.35,.45,dir.x) * mix(.89,.62,overhead);
          vec3 airColor = night ? vec3(.032) : vec3(.54,.49,.46);
          airColor *= (.68 + .54*cloud) * (1. + .23*smoothstep(.0,.35,dir.y));
          airColor *= 1. - .72*smoothstep(.3,.92,dir.y);
          color = mix(color,airColor,haze);
        }
        vec3 mist = night ? vec3(.084) : vec3(.68,.60,.54);
        color = mix(color,mist,sum/weight);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  return {
    update(time: number, night: boolean, gateDistance: number) {
      uniforms.time.value = time;
      uniforms.night.value = night;
      uniforms.clearing.value = 1 - T.MathUtils.smoothstep(gateDistance, 40, 110);
    },
    render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
      target.setSize(renderer.domElement.width, renderer.domElement.height);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);
      uniforms.viewToWorld.value.copy(camera.matrixWorld);
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
      mist.setSize(Math.ceil(target.width / 2), Math.ceil(target.height / 2));
      renderer.setRenderTarget(mist);
      integrate.render(renderer);
      renderer.setRenderTarget(null);
      composite.render(renderer);
    },
  };
}
