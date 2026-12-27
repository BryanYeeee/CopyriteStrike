import { GRIP_X, STAFF_YAW } from './staff';

export const guardVertexShader = `
  attribute float joint;
  attribute float sizeFactor;
  attribute vec4 pose;
  attribute vec4 motion;
  attribute vec4 staff;
  uniform float night;
  varying vec3 tint;
  mat2 spin(float angle) {
    float s = sin(angle), c = cos(angle);
    return mat2(c,s,-s,c);
  }
  void main() {
    vec3 p = position, n = normal;
    float gait = motion.x, air = motion.y, drop = staff.w;
    float shift = .035*abs(gait) - drop;
    float lean = .29 * drop;
    vec3 grip = vec3(${GRIP_X}, staff.x + .035*abs(gait), staff.y);
    if (joint == 8.) {
      mat2 swing = spin(staff.z), aim = spin(-(${STAFF_YAW}));
      p.yz = swing*p.yz;
      n.yz = swing*n.yz;
      p.xz = aim*p.xz;
      n.xz = aim*n.xz;
      p += grip;
    } else if (joint == 0. || joint == 9.) {
      p.y += shift;
      p.z += lean;
      if (joint == 9.) {
        float hem = 1.56-position.y;
        p.z -= hem*(.045 + .095*abs(gait) + .17*air);
        p.x += hem*(.05*gait + .09);
        p.y += .18*hem*position.x;
      }
    } else if (abs(joint) <= 2.) {
      float stepPhase = sign(joint)*gait;
      float knee = .22*abs(gait)+.7*max(-stepPhase,0.)+air*(.96+.54*sign(joint))+3.05*sqrt(drop);
      if (abs(joint) == 2.) {
        mat2 k = spin(knee);
        p.yz = k*(p.yz-vec2(.57,0.))+vec2(.57,0.);
        n.yz = k*n.yz;
      }
      mat2 hip = spin(-.56*stepPhase-.5*knee-air*(.25+.35*sign(joint)));
      p.yz = hip*(p.yz-vec2(1.,0.))+vec2(1.+shift,0.);
      n.yz = hip*n.yz;
    } else {
      bool armed = joint >= 5.;
      bool forearm = joint == 4. || joint == 6.;
      vec3 shoulder = vec3(armed ? .238 : -.238,1.49+shift,lean);
      vec3 elbow, hand;
      if (armed) {
        // Two-bone arm keeps the hand on the staff through the whole downswing.
        vec3 d = grip-shoulder;
        vec3 back = normalize(cross(vec3(1.,0.,0.), d));
        elbow = shoulder + d*.48 + back*sqrt(max(0.,.104-dot(d,d)*.25));
        hand = grip;
      } else {
        float arm = .52*gait-.18-.57*air+drop;
        elbow = shoulder + vec3(-.047,-.31*cos(arm),-.31*sin(arm));
        hand = elbow + vec3(-.012,-.34*cos(arm-.38),-.34*sin(arm-.38));
      }
      vec3 a = forearm ? elbow : shoulder, b = forearm ? hand : elbow;
      vec3 up = normalize(a-b), right = normalize(cross(up,vec3(0.,0.,1.)));
      mat3 frame = mat3(right,up,cross(right,up));
      p.y *= length(b-a)/(forearm ? .34 : .31);
      p = a + frame*p;
      n = frame*n;
    }
    mat2 yaw = spin(3.14159265-pose.w);
    p.xz = yaw*p.xz;
    n.xz = yaw*n.xz;
    n = normalize(n);
    vec3 world = p*sizeFactor + pose.xyz;
    vec3 light = normalize(vec3(-.47,.78,.415));
    float sun = max(0.,dot(n,light));
    vec3 v = normalize(cameraPosition-world);
    float edge = pow(1.-max(0.,dot(n,v)),3.);
    float spec = pow(max(0.,dot(n,normalize(v+light))),26.);
    tint = color*(vec3(.36,.39,.44) + 1.1*sun) + .13*edge + .28*spec;
    tint *= mix(vec3(1.,.96,.9),vec3(.32,.42,.62),night);
    if (color.r > 1.) tint = color;
    tint += vec3(1.,.22,.01)*max(motion.w,motion.z*(joint == 8. ? 1.7 : .27));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
  }
`;
