export const legionVertexShader = `
  attribute float joint;
  attribute float sizeFactor;
  attribute vec4 pose;
  attribute vec4 motion;
  uniform float night;
  varying vec3 tint;
  mat2 spin(float angle) {
    float s = sin(angle), c = cos(angle);
    return mat2(c,s,-s,c);
  }
  void bend(inout vec3 p, inout vec3 n, float angle, float y) {
    mat2 r = spin(angle);
    p.yz = r*(p.yz-vec2(y,0.))+vec2(y,0.);
    n.yz = r*n.yz;
  }
  void main() {
    vec3 p = position, n = normal;
    float j = abs(joint), side = sign(joint);
    float gait = motion.x, air = motion.y;
    // The windup ends at impact. The positive part of motion.z counts down through recovery.
    float wind = max(0.,-motion.z);
    float hit = smoothstep(.56,1.,wind)+smoothstep(0.,1.,motion.z);
    float raise = smoothstep(0.,.62,wind)*(1.-hit);
    float lean = .065+.5*hit-.18*raise+.09*air;
    if (j == 1. || j == 2.) {
      float stepPhase = side*gait;
      float knee = .22*abs(gait)+.64*max(-stepPhase,0.)+air*(.94+.43*side)+.88*hit;
      if (j == 2.) {
        if (p.y < .16) bend(p,n,-.44*hit,.115);
        bend(p,n,knee,.403);
      }
      bend(p,n,-.49*stepPhase-.5*knee-air*(.26+.38*side),.775);
    } else {
      if (j == 6.) {
        float hem = 1.306-p.y;
        p.z -= hem*(.08*abs(gait)+.27*air+.49*hit);
        p.x += .08*gait*hem;
        // Anchor the cape at the shoulders without swinging its hem through the legs.
        bend(p,n,-lean,1.306);
      } else if (j != 0.) {
        bool weapon = j == 5., flame = j == 7.;
        if (weapon) side = -1.;
        bool strike = side < 0.;
        float arm = .35*gait*side*(1.-hit)-.19*air;
        float elbow = -.36;
        if (strike) {
          arm -= 1.65*raise+.48*hit;
          elbow -= .52*raise;
          #ifdef CLAWS
            arm -= .13*hit;
          #endif
        } else {
          arm += .41*hit;
          #ifdef AXE
            elbow -= 1.13;
          #endif
        }
        if (weapon || flame) {
          // Follow the same two pivots as the fist, with an independent wrist rotation.
          float pitch = -.71-2.85*raise-.24*hit;
          float flare = -.23*(1.-hit);
          #ifdef AXE
            pitch = .28-1.23*raise+1.91*hit;
            flare = .38*(1.-hit);
          #endif
          if (flame) { pitch = 0.; flare = 0.; }
          mat2 tilt = spin(flare);
          p.xy = tilt*p.xy;
          n.xy = tilt*n.xy;
          bend(p,n,pitch-arm-elbow-lean,0.);
          p += vec3(.443*side,.643,0.);
        }
        if (j >= 4.) bend(p,n,elbow,.943);
        bend(p,n,arm,1.215);
        p.x += side*.034;
        if (strike) {
          #ifdef CLAWS
            mat2 crossBody = spin(.76*hit);
          #else
            mat2 crossBody = spin(.48*hit);
          #endif
          p.xz = crossBody*(p.xz-vec2(-.477,0.))+vec2(-.477,0.);
          n.xz = crossBody*n.xz;
        }
      }
      bend(p,n,lean,.775);
    }
    p.y += .027*abs(gait)-.072*hit;
    p.z += .37*hit;
    mat2 yaw = spin(3.14159265-pose.w);
    p.xz = yaw*p.xz;
    n.xz = yaw*n.xz;
    n = normalize(n);
    vec3 world = p*sizeFactor+pose.xyz;
    vec3 light = normalize(vec3(-.47,.78,.415));
    vec3 v = normalize(cameraPosition-world);
    float rim = pow(1.-clamp(dot(n,v),0.,1.),3.);
    float spec = pow(max(0.,dot(n,normalize(v+light))),32.);
    float sun = max(0.,dot(n,light));
    tint = color*(vec3(.46,.51,.63)+1.35*sun) + vec3(.19,.24,.32)*rim + .46*spec;
    tint *= mix(vec3(1.,.96,.9),vec3(.38,.5,.73),night);
    if (max(color.r,color.b)>1.) tint = color;
    tint += vec3(1.,.085,.005)*max(motion.w,wind*(j>=4. ? 1.2 : .29));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
  }
`;
