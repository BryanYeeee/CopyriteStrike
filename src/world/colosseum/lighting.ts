import { MAX_SPILL } from '../../render/NightLights';
import * as T from 'three';
import { noiseField } from '../noiseField';

export const sun = new T.Vector3(0.522, 0.788, -0.326).normalize();

// Tileable tangent-space XY, perceptual roughness and micro-occlusion packed
// together. Different surface profiles change both grain and slope response.
export function surfaceMap(kind: 'sand' | 'marble' | 'stone' | 'linen' | 'bronze') {
  const size = 512;
  const source = noiseField().image.data as Uint8Array;
  const pixels = new Uint8Array(size * size * 4);
  const [strength, roughness] = {
    sand: [1.14, 0.86],
    marble: [0.39, 0.42],
    stone: [1.24, 0.71],
    linen: [0.72, 0.88],
    bronze: [0.25, 0.28],
  }[kind];
  const height = (x: number, y: number) => {
    const i = 4 * ((x & 511) + size * (y & 511));
    if (kind === 'linen')
      return 0.18 * Math.sin((x * Math.PI) / 2) + 0.17 * Math.cos((y * Math.PI) / 2) + source[i + 1] / 510;
    return (source[i + 1] + source[i + 2] * 0.64 + source[i + 3] * (kind === 'sand' ? 0.21 : 0.074)) / 255;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = 4 * (x + y * size);
      const dx = strength * (height(x - 1, y) - height(x + 1, y));
      const dy = strength * (height(x, y - 1) - height(x, y + 1));
      const inv = 1 / Math.hypot(1, dx, dy);
      pixels[i] = 128 + 127 * dx * inv;
      pixels[i + 1] = 128 + 127 * dy * inv;
      pixels[i + 2] = Math.min(255, 255 * roughness + (128 - source[i + 1]) * 0.43);
      pixels[i + 3] = 182 + source[i + 2] * 0.28;
    }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function lightingUniforms() {
  return {
    sun: { value: sun },
    sunMatrix: { value: new T.Matrix4() },
    sunDepth: { value: null as T.DepthTexture | null },
    shadowReady: { value: false },
    radiance: { value: null as T.Texture | null },
    maxMip: { value: 5 },
    probeReady: { value: false },
  };
}

type Uniforms = ReturnType<typeof lightingUniforms>;

// Only the static set is included. Capture the actual arena and daylight dome
// as a floating-point HDR cube, then filter it for diffuse and GGX specular IBL.
export function prepareLighting(renderer: T.WebGLRenderer, map: T.Scene, u: Uniforms, giant: T.Object3D) {
  const oldTarget = renderer.getRenderTarget();
  const light = new T.OrthographicCamera(-305, 305, 305, -305, 1, 850);
  light.position.copy(sun).multiplyScalar(420);
  light.lookAt(0, 0, 0);
  light.updateMatrixWorld();
  u.sunMatrix.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
  const size = Math.min(4096, renderer.capabilities.maxTextureSize);
  const depth = new T.DepthTexture(size, size);
  depth.compareFunction = T.LessEqualCompare;
  depth.magFilter = depth.minFilter = T.LinearFilter;
  const target = new T.WebGLRenderTarget(size, size, { depthTexture: depth, format: T.RedFormat });
  const shadow = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false });
  const hidden = map.children.filter((o) => o.userData.skipShadow);
  try {
    for (const mesh of hidden) mesh.visible = false;
    map.overrideMaterial = shadow;
    renderer.setRenderTarget(target);
    renderer.render(map, light);
  } finally {
    renderer.setRenderTarget(oldTarget);
    map.overrideMaterial = null;
    for (const mesh of hidden) mesh.visible = true;
    shadow.dispose();
  }
  u.sunDepth.value = depth;
  u.shadowReady.value = true;
  if (!renderer.extensions.has('EXT_color_buffer_float')) return;
  const cube = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType });
  const probe = new T.CubeCamera(0.3, 1500, cube);
  probe.position.set(0, 12, 0);
  // Keep the giant's cast shadow, but let the probe below it see the sky.
  giant.visible = false;
  try {
    probe.update(renderer, map);
  } finally {
    giant.visible = true;
  }
  const filter = new T.PMREMGenerator(renderer);
  const hdr = filter.fromCubemap(cube.texture);
  u.radiance.value = hdr.texture;
  u.maxMip.value = hdr.texture.mipmaps.length - 1;
  u.probeReady.value = true;
  filter.dispose();
  cube.dispose();
}

export const brdf = `
 uniform vec3 sun;
 uniform int spillCount;
 uniform vec4 spillStart[${MAX_SPILL}], spillAxis[${MAX_SPILL}], spillColor[${MAX_SPILL}];

 // Closest point on a blade, beam or expanding fire ring. Point sources have a zero axis.
 vec3 localLight(vec3 n,vec3 v,vec3 diffuse,vec3 f0,float roughness){
   vec3 sum=vec3(0.);
   for(int i=0;i<spillCount;i++){
     vec3 d=spillStart[i].xyz-p;
     vec4 axis=spillAxis[i];
     d+=axis.xyz*clamp(-dot(d,axis.xyz)*axis.w,0.,1.);
     float ring=spillColor[i].w;
     if(ring>0.)d.xz-=ring*d.xz*inversesqrt(max(.0001,dot(d.xz,d.xz)));
     float dist2=dot(d,d);
     float fade=max(0.,1.-dist2*spillStart[i].w);
     if(fade<=0.)continue;
     vec3 l=d*inversesqrt(max(.001,dist2));
     float wrap=max(0.,.18+.82*dot(n,l));
     float gloss=pow(max(0.,dot(reflect(-l,n),v)),mix(56.,5.,roughness));
     vec3 response=diffuse*.3183+f0*gloss*(1.-roughness)*1.5;
     sum+=response*spillColor[i].rgb*(wrap*fade*fade/(1.6+dist2));
   }
   return sum;
 }
 uniform mat4 sunMatrix;
 uniform highp sampler2DShadow sunDepth;
 uniform samplerCube radiance;
 uniform sampler2D surface;
 uniform float maxMip;
 uniform bool shadowReady,probeReady;

 float visibility(vec3 n){
    if(!shadowReady)return 1.;
    vec3 clip=(sunMatrix*vec4(p+.13*n,1.)).xyz*.5+.5;
    clip.z-=.00017;
    // A single bilinear depth comparison covers the same subpixel detail at range.
    vec3 offset=cameraPosition-p;
    if(dot(offset,offset)>10000.)return texture(sunDepth,clip);
    vec2 tap=.79/vec2(textureSize(sunDepth,0));
    return .25*(texture(sunDepth,clip+vec3(tap,0.))+texture(sunDepth,clip-vec3(tap,0.))
       +texture(sunDepth,clip+vec3(tap.x,-tap.y,0.))+texture(sunDepth,clip+vec3(-tap.x,tap.y,0.)));
 }

 vec3 shadeSurface(vec3 baseColor, vec3 n, vec2 st, float metal, float ao, float transmission){
   vec4 detail=texture2D(surface,st);
   vec3 v=normalize(cameraPosition-p);
   vec2 slope=detail.rg*2.-1.;
   vec3 dx=dFdx(p),dy=dFdy(p);
   vec2 sx=dFdx(st),sy=dFdy(st);
   vec3 a=cross(dy,n),b=cross(n,dx);
   vec3 t=a*sx.x+b*sy.x,bt=a*sx.y+b*sy.y;
   float inv=inversesqrt(max(1.e-14,max(dot(t,t),dot(bt,bt))));
   float visible=visibility(n);
   n=normalize(n+(t*slope.x+bt*slope.y)*inv);
   vec3 h=normalize(v+sun);
   float nv=max(dot(n,v),.001),nl=max(dot(n,sun),0.);
   float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);
   float r=clamp(detail.b,.16,.98);
   float alpha=r*r, a2=alpha*alpha;
   if(night)baseColor=mix(baseColor,vec3(dot(baseColor,vec3(.3,.6,.1))),.56);
   vec3 f0=mix(vec3(.04),baseColor,metal);
   vec3 fresnel=f0+(1.-f0)*pow(1.-vh,5.);
   // GGX normal distribution and height-correlated Smith masking.
   float d=nh*nh*(a2-1.)+1.;
   float distribution=a2/(3.14159265*d*d);
   float geometry=.5/max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
   vec3 diffuse=baseColor*(1.-metal);
   vec3 light=night?vec3(.235,.431,.85):vec3(5.05,4.38,3.51);
   vec3 direct=(diffuse*(1.-fresnel)/3.14159265+distribution*geometry*fresnel)
      *nl*visible*light;
   vec3 irradiance=mix(vec3(.26,.16,.09),vec3(.46,.49,.54),n.y*.5+.5);
   vec3 specular=irradiance;
   if(probeReady){
      irradiance=textureLod(radiance,n,maxMip).rgb*vec3(.46,.54,.65);
      vec3 ray=normalize(mix(reflect(-v,n),n,alpha*alpha));
      specular=textureLod(radiance,ray,maxMip*r*(2.-r)).rgb;
   }
   // Reuse the captured bounce and reflection detail under dim sky light.
   if(night){
      irradiance=dot(irradiance,vec3(.3,.6,.1))*vec3(.078,.135,.25)+vec3(.006,.011,.022);
      specular=dot(specular,vec3(.3,.6,.1))*vec3(.058,.1,.175);
   }
   // Integrated environment BRDF approximation, with roughness-dependent Fresnel.
   vec4 k=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
   float f=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;
   vec2 ab=vec2(-1.04,1.04)*f+k.zw;
   vec3 indirect=diffuse*irradiance+specular*(f0*ab.x+ab.y);
   vec3 through=night?vec3(.024,.044,.088):vec3(.98,.78,.56);
   vec3 cloth=transmission*baseColor*through*(.44+abs(dot(n,sun)));
   if(night)direct+=localLight(n,v,diffuse,f0,r);
   return (direct+cloth+indirect*ao)*detail.a;
 }
`;
