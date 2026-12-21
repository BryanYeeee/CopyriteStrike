import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { EAST, WEST, floorHeight } from './grid';
import type { Destination } from './destination';
import { noiseField } from './valleyMaterial';

// Metre-spaced samples. Half floats keep the height error below a few centimetres.
const MAP_END = EAST + 100;
function elevationMap(height: (x: number, z: number) => number) {
  const width = MAP_END - WEST + 1;
  const heights = new Uint16Array(width * 201);
  for (let z = 0; z <= 200; z++) {
    for (let x = WEST; x <= MAP_END; x++) {
      heights[z * width + x - WEST] = T.DataUtils.toHalfFloat(x <= EAST ? floorHeight(x, z) : height(x, z));
    }
  }
  const texture = new T.DataTexture(heights, width, 201, T.RedFormat, T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Integrate mist only along the visible ray. Solid objects, including the fighter,
// stop the ray, so boots fade into the fog while the head stays clear.
export function valleyFog(height = floorHeight, rim?: Destination['cloudRim']) {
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
    elevation: { value: elevationMap(height) },
    field: { value: noiseField() },
    eye: { value: new T.Vector3() },
    inverseProjection: { value: new T.Matrix4() },
    viewToWorld: { value: new T.Matrix4() },
    time: { value: 0 },
    night: { value: true },
    clearing: { value: 0 },
    summit: { value: 0 },
    arena: { value: 0 },
    rimCenter: { value: rim?.center ?? new T.Vector3() },
    rimRadius: { value: rim?.radius ?? 0 },
    pathWidth: { value: rim?.pathHalfWidth ?? 0 },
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
      uniform float time, summit, arena, rimRadius, pathWidth;
      uniform vec3 rimCenter;

      void main() {
        float depth = texture2D(depthMap, st).r;
        vec4 view = inverseProjection * vec4(st*2.-1., depth*2.-1., 1.);
        vec3 ray = mat3(viewToWorld) * (view.xyz / view.w);
        float distanceToSurface = length(ray);
        float mountain = rimRadius > 0. ? summit : 0.;
        float limit = min(distanceToSurface, 74. + 52.*mountain);
        vec3 dir = ray / max(distanceToSurface,.001);
        float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        // Long cloud rays need much less jitter than the thin valley mist.
        jitter = mix(jitter,.5,mountain*.94);
        float opticalDepth = 0.;
        const int steps = 14;
        float stride = limit / float(steps);
        vec2 drift = vec2(.19,-.105)*time;
        for(int i=0; i<steps; i++) {
          float d = (float(i)+jitter)*stride;
          vec3 q = eye+dir*d;
          vec2 site = (q.xz - vec2(${WEST}.0,0.) + .5) / vec2(${MAP_END - WEST + 1}.0,201.);
          float h = q.y-textureLod(elevation,site,0.).r;
          // Keep the valley's short foot mist pass. Only sample the deeper
          // cloud layer at the summit, in the same depth-clipped ray.
          float bank = 0.;
          if(mountain>0. && h<11.+arena*13.) {
            vec2 local = q.xz-rimCenter.xz;
            float outside = length(local)-rimRadius;
            float entrance = smoothstep(-rimRadius+4.,-rimRadius+14.,local.x);
            float sides = smoothstep(pathWidth-2.,pathWidth+5.,abs(local.y));
            // Keep the ascent open, then let the cloud bank close over the
            // downhill view once the player reaches the ring.
            float opening = mix(sides,1.,entrance);
            float rim = smoothstep(-16.,3.,outside)*mix(opening,1.,arena*.82);
            bank = mountain*rim*smoothstep(${EAST - 24}.0,${EAST + 4}.0,q.x);
          }
          if(bank<=0. && (h>2.7 || h<-.35)) continue;
          vec2 flow = q.xz-drift;
          // Large folds outside the ring break up the horizon without a second march.
          if(rimRadius>0.) {
            vec2 span = vec2(max(q.x-${EAST}.0,0.),q.z-rimCenter.z);
            span.y *= smoothstep(0.,38.,span.x);
            flow += vec2(h*.74,-h*.4)*bank - span*.53;
          }
          vec3 n = textureLod(field,flow/68.,0.).rgb;
          vec2 wisp = textureLod(field,(flow+n.rg*1.36+drift*.48+vec2(h*.53,-h*.25))/18.,0.).rg;
          float cloud = smoothstep(.31,.71,n.r*.48+n.g*.19+wisp.r*.33);
          float top = .18+1.34*cloud+.65*(wisp.g-.4);
          float density = (1.-smoothstep(-.15,top+.38,h))*(.055+cloud*.54);
          float ground = density * (1.-smoothstep(9.,72.,d))/(1.+.14*d);
          ground *= smoothstep(-.35,0.,h);
          // Wind rolls the cloud tops through the arches. The dense layer
          // continues below the parapet where the mountain drops away.
          float billow = -.65+8.*cloud+1.8*(wisp.g-.5);
          billow += arena*(5.+7.*cloud);
          float veil = 1.-smoothstep(billow-3.6,billow+3.4,h);
          float clouds = bank*veil*(.038+.084*cloud)*(1.+.8*arena)*smoothstep(1.,8.,d);
          opticalDepth += ground + clouds*(1.-smoothstep(85.,126.,d));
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
      uniform float time, clearing, summit, arena, rimRadius;
      uniform vec3 rimCenter;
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
        vec3 mist = night ? vec3(.084) : vec3(.68,.60,.54);
        float passFog = 0.;
        vec3 passColor = mist;
        if (distanceToSurface > 7.) {
          vec3 dir = ray / distanceToSurface;
          vec3 air = eye + dir * 52.;
          vec2 wind = time * vec2(.42,-.19);
          vec2 uv = vec2(air.x + .65*air.z, air.y - .42*air.z);
          vec3 folds = textureLod(field,(uv+wind)/174.,0.).rgb;
          float wisp = textureLod(field,(uv+folds.rg*6.-wind*.45)/54.,0.).r;
          float cloud = smoothstep(.22,.78,dot(folds,vec3(.5,.25,.08)) + .17*wisp);
          // Wrap the summit clouds around the horizon. Two full repeats of
          // the noise field meet at the angle seam, including the finer wisps.
          if (arena>0.) {
            vec2 sky = vec2(atan(dir.z,dir.x)/3.14159265,dir.y*.46);
            vec3 banks = textureLod(field,sky+wind/174.,0.).rgb;
            float detail = textureLod(field,sky*3.+banks.rg*.16-wind/116.,0.).r;
            float cover = smoothstep(.2,.8,dot(banks,vec3(.52,.21,.06))+.21*detail);
            float blend = arena*(1.-smoothstep(.77,.99,abs(dir.y)));
            cloud = mix(cloud,cover,blend);
            wisp = mix(wisp,detail,blend);
          }
          // Model moonlit crests and shaded pockets even in opaque banks.
          float lighting = .46 + .75*cloud + .44*(wisp-.5);
          mist *= mix(1.,lighting,summit*smoothstep(7.,37.,distanceToSurface));
          float overhead = smoothstep(2.,24.,dir.y*distanceToSurface);
          float farEdge = mix(98.,65.,overhead) - 17.*cloud;
          float haze = smoothstep(7.,farEdge,distanceToSurface);
          // Looking back down the pass still shows the bank after reaching the gate.
          haze *= 1. - clearing * smoothstep(-.35,.45,dir.x) * mix(.89,.62,overhead);
          float summitHaze = .68 * smoothstep(15.,290.,distanceToSurface);
          // Retain mist in the pass when looking downhill from the ridge.
          float towardPass = smoothstep(.56,.95,-dir.x)*(1.-arena);
          haze = mix(haze, summitHaze, summit*(1.-towardPass));
          vec3 airColor = night ? vec3(.032) : vec3(.54,.49,.46);
          airColor *= (.68 + .54*cloud) * (1. + .23*smoothstep(.0,.35,dir.y));
          airColor *= 1. - .72*smoothstep(.3,.92,dir.y);
          color = mix(color,airColor,haze);
          // The valley walls rise much higher than the drifting layer. Fade
          // the distant pass to the same cloud colour on cliffs and sky,
          // irrespective of camera pitch. Nearer ruins keep their own depth.
          if (arena>0. && dir.x<0.) {
            float endX = eye.x + dir.x*min(distanceToSurface,420.);
            float nearX = rimCenter.x-rimRadius-5.+8.*(cloud-.5);
            passFog = arena*(1.-smoothstep(${EAST + 16}.0,nearX,endX));
            passColor = mix(mist,airColor,smoothstep(-.12,.46,dir.y));
          }
        }
        color = mix(color,mist,sum/weight);
        color = mix(color,passColor,passFog);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  return {
    update(time: number, night: boolean, gateDistance: number, x: number) {
      uniforms.time.value = time;
      uniforms.night.value = night;
      // Blend continuously in both directions, from the approach through the climb.
      uniforms.summit.value = T.MathUtils.smoothstep(
        x,
        EAST - 24,
        rim ? rim.center.x - rim.radius : EAST + 42,
      );
      if (rim) {
        const entrance = rim.center.x - rim.radius;
        uniforms.arena.value = T.MathUtils.smoothstep(x, entrance - 36, entrance - 4);
      }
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
