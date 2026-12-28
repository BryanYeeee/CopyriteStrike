import type { NightLights } from '../../render/NightLights';
import * as T from 'three';
import { brdf, lightingUniforms, surfaceMap } from './lighting';
import { noiseField } from '../noiseField';
import { ARENA_TARGETS, columns, GATE, OPPONENTS, RX, RZ, TOWER, WIDTH } from './layout';
import { ZONE_ANGLE, ZONE_COUNT } from './zones';

const MAX_PEOPLE = 1 + Object.keys(ARENA_TARGETS).length + OPPONENTS.length;

// Painted occlusion under the plinths complements the baked sun depth map.
function groundMask() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(4, 4);
  ctx.translate(256, 256);
  ctx.fillStyle = 'white';
  ctx.fillRect(-256, -256, 512, 512);
  // Red stores occlusion. Red minus green gives the painted sector lines, with no extra sampler.
  ctx.strokeStyle = '#ff00ff';
  ctx.lineWidth = 0.48;
  ctx.setLineDash([3, 1.5]);
  for (let i = 0; i < ZONE_COUNT; i++) {
    const angle = (i + 0.5) * ZONE_ANGLE;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(RX * Math.sin(angle), RZ * Math.cos(angle));
    ctx.stroke();
  }
  for (const { x, z, r } of [...columns, TOWER]) {
    const ao = ctx.createRadialGradient(x, z, r, x, z, 3.6 * r);
    ao.addColorStop(0, '#000000df');
    ao.addColorStop(0.45, '#00000048');
    ao.addColorStop(1, '#00000000');
    ctx.fillStyle = ao;
    ctx.fillRect(x - r * 4, z - r * 4, r * 8, r * 8);
  }
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  map.anisotropy = 4;
  return map;
}

const vertexShader = `
 varying vec3 p,N,base;
 varying vec2 tex;
 void main(){
   vec4 v=vec4(position,1.);
   vec3 n=normal;
   base=vec3(1.);
   #ifdef USE_COLOR
     base=color;
   #endif
   #ifdef USE_INSTANCING
     mat3 m=mat3(instanceMatrix);
     n=m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
     v=instanceMatrix*v;
     base=instanceColor;
   #endif
   N=normalize(mat3(modelMatrix)*n);
   p=(modelMatrix*v).xyz;
   tex=uv;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`;

const fragmentShader = `
 varying vec3 p,N,base;
 varying vec2 tex;
 uniform sampler2D field,mask;
 uniform bool night,zoneLines;
 uniform vec4 people[${MAX_PEOPLE}];
 uniform int peopleCount;
 uniform float clock, giantShade;
 const vec2 axes=vec2(${RX.toFixed(3)},${RZ.toFixed(3)});
 const float gate=${GATE.toFixed(3)};
 uniform sampler2D crowdAtlas;
 ${brdf}
 float hash(vec2 p){
    vec3 r=fract(p.xyx*.1031);
    r+=dot(r,r.yzx+33.33);
    return fract((r.x+r.y)*r.z);
 }
 void main(){
   vec3 n=normalize(N);
   float distanceToEye=length(cameraPosition-p);
   float radial=length(p.xz/axes);
   float tunnel=(1.-smoothstep(23.,30.,p.y))*smoothstep(gate-4.,gate+9.,abs(p.z))*(1.-smoothstep(${WIDTH}.0,${WIDTH + 5}.0,abs(p.x)));
   vec3 color;
   #ifdef SAND
     vec2 q=p.xz;
     vec3 wind=texture2D(field,q/95.).rgb;
     vec3 coarse=texture2D(field,q/12.).rgb;
     vec3 grain=texture2D(field,q/1.8).rgb;
     float speck=grain.b*.44+grain.g*.38+coarse.b*.31;
     float ripple=sin(8.*q.x+q.y+8.*coarse.g+25.*wind.g)*(1.-smoothstep(10.,54.,distanceToEye));
     vec3 sand=mix(vec3(.43,.21,.085),vec3(.86,.61,.34),
       smoothstep(.15,.84,.45*wind.r+.4*coarse.r+.16*grain.g));
     float d=length(q+.18*(coarse.rg-.5));
     float ring=min(abs(d-26.),abs(d-28.));
     float paint=1.-smoothstep(.11,.24+fwidth(d),ring);
     sand=mix(sand,vec3(.94,.76,.5),paint*coarse.r);
     float grit=.18+.53*coarse.g+.34*wind.g+.46*speck+.07*ripple;
     vec2 ground=texture2D(mask,q/512.+.5).rg;
     float shade=ground.r;
     if(zoneLines)sand=mix(sand,vec3(.32,.066,.028),.88*(ground.r-ground.g));
     float edge=smoothstep(.96,1.01,radial);
     // Dark dressed stone in the vaults wears into the arena sand at the lip.
     float floorMix=smoothstep(gate-1.,gate+3.,abs(q.y)+wind.g*1.7+grain.g);
     vec2 tile=q/vec2(2.65,1.6);
     tile.x+=.5*mod(floor(tile.y),2.);
     vec2 gap=abs(fract(tile)-.5);
     float joint=smoothstep(.465,.5,max(gap.x,gap.y));
     vec3 paving=vec3(.35,.255,.18)*(.62+.38*hash(floor(tile)))*grit*(1.-joint*.7);
     vec3 albedo=mix(sand*grit,paving,floorMix);
     color=shadeSurface(albedo,n,q/6.,0.,shade*(1.-edge*.46)*(1.-tunnel*.71),0.);
     if(night)color+=tunnel*albedo*vec3(.12,.086,.061);
     color*=1.-.65*tunnel*smoothstep(9.,13.,abs(p.x));
     // The airborne giant arrives after the static shadow bake.
     color*=1.-giantShade*(1.-smoothstep(15.,48.,length(q+vec2(11.,-7.))))*.55;
     float lightVisibility=1.-tunnel;
     for(int i=0;i<peopleCount;i++){
       vec3 delta=p-people[i].xyz;
       float scale=people[i].w;
       // Both exponential lobes are negligible outside the projected footprint.
       if(dot(delta.xz,delta.xz)>25.*scale*scale)continue;
       vec2 shadow=(delta.xz+vec2(.46,-.3)*scale)/scale;
       float contact=exp(-dot(shadow,shadow)*1.7);
       vec2 projected=delta.xz/scale+vec2(.66,-.41)*clamp(-delta.y/scale,0.,3.);
       vec2 axis=vec2(-.85,.53);
       vec2 foot=projected-axis*clamp(dot(projected,axis),0.,1.48);
       contact=max(contact,lightVisibility*exp(-dot(foot,foot)*7.));
       color*=1.-.8*contact*exp(-abs(delta.y)*.28);
     }
   #elif defined(CANVAS)
     vec3 cloth=texture2D(field,tex*vec2(.28,2.)).rgb;
     float fold=.82+.15*cos(tex.x*31.4159+2.*tex.y)+.24*cloth.g;
     float seam=smoothstep(.43,.498,abs(tex.x-.5));
     float hem=step(.947,tex.y)+step(tex.y,.036);
     vec3 dyed=base*fold*(1.-.54*seam)*(1.-.44*hem);
     color=shadeSurface(dyed,gl_FrontFacing?n:-n,tex*vec2(2.,9.),0.,.9,1.);
   #elif defined(CROWD)
     vec4 fan=texture2D(crowdAtlas,tex);
     if(fan.a<.34)discard;
     // Spectators are small, flat atlas cards. Keep the baked sun occlusion
     // without evaluating the stone normal map and reflection model per fan.
     vec3 tint=fan.rgb*base;
     if(night)tint=mix(tint,vec3(dot(tint,vec3(.3,.6,.1))),.56);
     float lit=max(dot(n,sun),0.)*visibility(n);
     vec3 ambient=night?vec3(.023,.034,.061):vec3(.22,.20,.17);
     color=tint*(ambient+lit*(night?vec3(.065,.12,.24):vec3(1.38,1.19,.96)));
   #else
     vec2 st=abs(n.y)>.65?p.xz:vec2(abs(n.x)>.707?p.z:p.x,p.y);
     vec3 patina=texture2D(field,st/29.).rgb;
     vec3 grit=texture2D(field,st/3.1).rgb;
     float wear=.47+.54*patina.r+.27*patina.g+.28*grit.g;
     float shade=1.-.45*(1.-smoothstep(.0,.065,abs(radial-1.)))*(1.-smoothstep(11.,16.,p.y));
     float vault=tunnel*(1.-smoothstep(22.,27.,p.y));
     float foot=mix(.49,1.,smoothstep(0.,3.,p.y));
     vec3 material=base;
     #ifdef MASONRY
       vec2 cell=(st+.054*grit.rg+patina.rg*.11)/vec2(2.35,1.07);
       cell.x+=.5*mod(floor(cell.y),2.);
       vec2 border=abs(fract(cell)-.5);
       float cut=max(border.x,border.y);
       float mortar=smoothstep(.465,.5,cut)*(1.-smoothstep(35.,95.,distanceToEye));
       wear*=.79+.36*hash(floor(cell));
       wear*=1.-.59*mortar;
     #endif
     #ifdef BRONZE
       float metal=.92;
     #else
       float metal=0.;
     #endif
     color=shadeSurface(material*wear*foot,n,st/7.,metal,shade*(1.-.84*vault),0.);
     vec3 bounce=night?vec3(.084,.058,.036)*wear:vec3(.044,.022,.008);
     color+=vault*bounce*material*(1.+n.z*sign(p.z));
     #ifdef MASONRY
       // Warm spill inside the two recessed galleries, behind the arch faces.
       if(night && p.y>54. && p.y<91.){
         float recess=smoothstep(.985,1.01,length(p.xz/(axes+61.)));
         float height=mod(p.y-54.,21.);
         float glow=exp(-.032*(height-3.)*(height-3.));
         color+=vec3(.27,.081,.016)*recess*glow*wear*patina.g;
       }
     #endif
   #endif
   vec3 view=normalize(p-cameraPosition);
   float glare=pow(max(0.,dot(view,sun)),6.);
   float haze=1.-exp(-distanceToEye*(.00078+.00055*glare));
   vec3 air=(night?vec3(.014,.031,.068):vec3(.48,.335,.225))*(1.+glare);
   color=mix(color,air,haze*(1.-.84*tunnel));
   // Dust suspended in the lit part of the bowl catches grazing light.
   vec3 mid=mix(cameraPosition,p,.55);
   vec2 drift=vec2(clock*.065,clock*.018);
   float dust=texture2D(field,mid.xz/85.+drift*.1).g;
   float beam=1.-smoothstep(.83,1.1,length((mid.xz+vec2(.663,-.414)*(120.-mid.y))/(axes*.67)));
   vec3 scatter=night?vec3(.006,.012,.025):vec3(.144,.099,.056);
   color+=scatter*beam*dust*(1.-exp(-distanceToEye*.008))*(1.+2.*glare);
   gl_FragColor=vec4(color,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`;

export function materials(lights: NightLights) {
  const uniforms = {
    ...lightingUniforms(),
    ...lights.uniforms,
    crowdAtlas: { value: null as T.Texture | null },
    field: { value: noiseField() },
    mask: { value: groundMask() },
    night: { value: false },
    zoneLines: { value: false },
    people: { value: Array.from({ length: MAX_PEOPLE }, () => new T.Vector4()) },
    peopleCount: { value: 0 },
    clock: { value: 0 },
    giantShade: { value: 0 },
  };
  const make = (kind: Parameters<typeof surfaceMap>[0], defines: Record<string, number> = {}) =>
    new T.ShaderMaterial({
      uniforms: { ...uniforms, surface: { value: surfaceMap(kind) } },
      defines,
      vertexShader,
      fragmentShader,
      side: defines.CANVAS ? T.DoubleSide : T.FrontSide,
      vertexColors: !!defines.CROWD,
    });
  return {
    uniforms,
    stone: make('stone', { MASONRY: 1 }),
    trim: make('marble'),
    bronze: make('bronze', { BRONZE: 1 }),
    sand: make('sand', { SAND: 1 }),
    cloth: make('linen', { CANVAS: 1 }),
    crowd: make('linen', { CROWD: 1 }),
  };
}
