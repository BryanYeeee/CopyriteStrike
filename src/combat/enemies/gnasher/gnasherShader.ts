// How Gnashers are lit, shared by the near ones and the crowd so the changeover doesn't show.

/** `fx` is what is happening to it: x a white hit flash, y blood up, z burnt out. */
export const gnasherLight = `
  uniform float night;
  varying vec3 tint;
  void light(vec3 p, vec3 n, vec3 albedo, vec3 fx) {
    vec3 v = normalize(cameraPosition - p);
    vec3 l = normalize(vec3(.522,.788,-.326));
    float sun = max(dot(n,l),0.);
    float spec = pow(max(dot(n,normalize(v+l)),0.),34.);
    float rim = pow(clamp(1.-dot(n,v),0.,1.),3.);
    vec3 sky = mix(vec3(.3,.23,.2),vec3(.5,.55,.66),n.y*.5+.5);
    tint = albedo*(sky+1.5*sun)+vec3(1.,.93,.85)*(.4*spec+.13*rim);
    tint *= mix(vec3(1.),vec3(.34,.44,.66),night);
    tint += vec3(1.,.06,.03)*fx.y*(.16+1.1*rim);
    tint = mix(tint,vec3(1.,.12,.08)*(.5+rim),fx.z);
    tint = mix(tint,vec3(2.6),fx.x);
  }
`;

export const gnasherFragment = `
  varying vec3 tint;
  void main() {
    gl_FragColor = vec4(tint,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
