import * as T from 'three';
import { noiseField } from './valleyMaterial';

// The radial paving and rough masonry share a noise field with the cliff faces.
export function ruinMaterial(origin: T.Vector3, radius: number) {
  return new T.ShaderMaterial({
    uniforms: {
      field: { value: noiseField() },
      origin: { value: origin },
      night: { value: true },
      feet: { value: new T.Vector3() },
      radius: { value: radius },
    },
    vertexColors: true,
    vertexShader: `
      varying vec3 p,n,albedo;
      void main(){
        vec4 point=vec4(position,1.);
        n=normal;
        albedo=color;
        #ifdef USE_INSTANCING
          point=instanceMatrix*point;
          mat3 m=mat3(instanceMatrix);
          n=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
          albedo*=instanceColor;
        #endif
        p=(modelMatrix*point).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p,n,albedo;
      uniform vec3 origin,feet;
      uniform sampler2D field;
      uniform float radius;
      uniform bool night;
      float line(float d,float width){
        float aa=max(.001,fwidth(d));
        return 1.-smoothstep(width,width+aa,abs(d));
      }
      vec3 roughNormal(vec3 N,float height) {
        vec3 dx=dFdx(p), dy=dFdy(p);
        vec3 u=cross(dy,N), v=cross(N,dx);
        float det=dot(dx,u);
        vec3 slope=dFdx(height)*u+dFdy(height)*v;
        return normalize(max(abs(det),.0000001)*N-sign(det)*slope);
      }
      void main(){
        vec3 q=p-origin;
        vec3 N=normalize(n);
        float r=length(q.xz);
        vec2 uv=abs(N.y)>.6?p.xz:vec2(p.x*.87+p.z,p.y);
        vec3 worn=texture2D(field,uv/14.).rgb;
        vec3 grain=texture2D(field,uv/2.1).rgb;
        vec3 grit=texture2D(field,uv/.64).rgb;
        vec2 warp=(worn.rg-.5)*.26+(grain.rg-.5)*.055;
        vec3 layer=texture2D(field,(uv+warp*2.)*vec2(.062,.12)).rgb;
        float fracture=1.-smoothstep(.002,.03,abs(layer.r-.5));
        vec3 base=albedo;
        float seam=0.;
        #ifndef USE_INSTANCING
        if(N.y>.8 && abs(q.y)<.001) {
          // Split concentric flagstones with alternating joints and mineral inlay.
          vec2 pos=q.xz+warp;
          float radial=length(pos);
          float a=atan(pos.y,pos.x);
          float course=floor(radial/1.6);
          float count=max(6.,(course+1.)*4.);
          float sector=(a/6.2831853+.5)*count+mod(course,2.)*.5;
          vec2 edge=.5-abs(fract(vec2(radial/1.6,sector))-.5);
          float gap=min(edge.x,edge.y);
          float footprint=max(length(dFdx(pos)),length(dFdy(pos)))/1.6;
          seam=(1.-smoothstep(.004,.025+footprint,gap))*.028/(.028+footprint);
          float slab=texture2D(field,(vec2(floor(sector),course)+.5)/512.).a;
          base*=.38+slab*.82;
          float band=max(line(radial-12.8,.22),line(radial-32.,.27));
          float rim=max(line(radial-11.2,.06),line(radial-30.4,.075));
          vec2 ray=vec2(cos(mod(a+.392699,.785398)-.392699),sin(mod(a+.392699,.785398)-.392699))*radial;
          float star=line(abs(ray.y)-.153*(10.9-ray.x),.082)*step(2.4,radial)*step(radial,11.);
          float ink=max(star,max(band,max(rim,line(radial-2.4,.18))));
          base=mix(base,vec3(.34),ink*(.5+.44*grain.r));
        }
        #endif
        float height=.067*worn.g+.016*grain.g+.005*grit.g+.012*layer.g-.01*fracture-.035*seam;
        N=roughNormal(N,height);
        float patina=(.12+worn.g*.78+grain.g*.52+grit.b*.29+layer.r*.22)
          *(1.-seam*.85)*(1.-fracture*.32);
        float moon=max(0.,dot(N,normalize(vec3(-.54,.78,.33))));
        vec3 light=night?vec3(.092+.38*moon):vec3(.78)*(1.+moon);
        // Contact shading at the foot of the broken wall.
        if(r<radius) light*=.43+.57*smoothstep(1.,5.,radius-r);
        vec3 delta=(p-feet)*vec3(1.45,1.,2.);
        float occlusion=1.-.8*exp(-dot(delta,delta));
        gl_FragColor=vec4(base*light*patina*occlusion,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
