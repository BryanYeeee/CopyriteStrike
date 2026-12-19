import { bodyParts, MODEL_HEIGHT, ProceduralRig, type RigPart } from '../../presentation/ProceduralRig';

const ivory = 0xf4ead3;
const silk = 0xfffcf1;
const shade = 0xd6c8aa;
const mantle = 0xe5d8bc;
const taupe = 0x998363;
const bronze = 0x684529;
const gold = 0xd19a35;
const leather = 0x382324;
const skin = 0xc98b60;
const hair = 0x211b20;
const pearl = 0xfff9df;

function box(
  joint: RigPart['joint'], color: number, size: RigPart['size'], at: RigPart['at'], tilt = 0,
): RigPart {
  return { joint, color, size, at, rotate: [0, 0, tilt], glow: color === pearl };
}

function head(): RigPart[] {
  const parts = [
    // A square chin and a small smirk on the roster's plain head.
    box('head', skin, [0.238, 0.099, 0.228], [0, 0.026, -0.024]),
    box('head', 0xd69566, [0.033, 0.041, 0.028], [0, 0.093, -0.127]),
    box('head', 0x68382a, [0.076, 0.012, 0.01], [0, 0.045, -0.14], -0.09),
    // A swept quiff over short, grey temples.
    box('head', hair, [0.26, 0.058, 0.269], [0, 0.232, 0.005]),
    box('head', hair, [0.263, 0.19, 0.068], [0, 0.145, 0.109]),
    box('head', hair, [0.208, 0.102, 0.215], [-0.006, 0.255, -0.052], 0.22),
    box('head', 0x382931, [0.144, 0.072, 0.177], [0.024, 0.293, -0.071], 0.32),
    box('head', hair, [0.061, 0.092, 0.184], [0.074, 0.295, -0.075], 0.48),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      box('head', hair, [0.026, 0.111, 0.177], [s * 0.119, 0.174, 0.015]),
      box('head', 0x76666a, [0.014, 0.048, 0.123], [s * 0.129, 0.15, 0.002]),
      box('head', hair, [0.082, 0.02, 0.013], [s * 0.055, 0.161, -0.128], s * 0.12),
      box('head', hair, [0.046, 0.018, 0.012], [s * 0.054, 0.13, -0.127]),
    );
  }
  return parts;
}

// Pitch the entire chest together so the piping and letter sit flush on the pecs.
function chest(): RigPart[] {
  const pitch = 0.19;
  const cos = Math.cos(pitch);
  const sin = Math.sin(pitch);
  const parts: RigPart[] = [];
  const panel = (
    color: number, size: RigPart['size'], x: number, y: number, z: number, bevel = 0, tilt = 0,
  ) => {
    parts.push({
      joint: 'chest', color, size, bevel, glow: color === pearl, rotate: [pitch, 0, tilt],
      at: [x, 0.14 + y * cos - z * sin, -0.22 + y * sin + z * cos],
    });
  };
  panel(taupe, [0.135, 0.265, 0.165], 0, 0.012, -0.02, 0.024);
  for (const s of [-1, 1]) {
    // Broad paired volumes with the same flat bevels as Spidass's hips.
    panel(ivory, [0.312, 0.308, 0.36], s * 0.15, 0.003, 0.06, 0.094, s * 0.085);
    panel(taupe, [0.202, 0.316, 0.25], s * 0.098, -0.012, -0.003, 0.046, -s * 0.055);
    panel(bronze, [0.054, 0.054, 0.055], s * 0.218, 0.092, -0.1, 0, Math.PI / 4);
    panel(gold, [0.04, 0.04, 0.014], s * 0.218, 0.092, -0.13, 0, Math.PI / 4);
    panel(gold, [0.012, 0.202, 0.014], s * 0.164, -0.012, -0.12, 0, -s * 0.055);
    for (const [color, width, z] of [[bronze, 0.075, -0.121], [gold, 0.064, -0.126], [pearl, 0.048, -0.131]]) {
      panel(color, [width, 0.167 + width, 0.024], s * 0.114, -0.016, z, 0, -s * 0.055);
      panel(color, [width, 0.125 + width, 0.024], s * 0.044, 0.012, z - 0.002, 0, -s * Math.PI / 4);
    }
  }
  return parts;
}

function costume(): RigPart[] {
  const parts = [
    box('neck', taupe, [0.2, 0.098, 0.205], [0, 0.016, 0]),
    box('neck', gold, [0.206, 0.015, 0.211], [0, 0.05, 0]),
    box('hips', taupe, [0.363, 0.17, 0.239], [0, -0.007, 0]),
    box('hips', leather, [0.389, 0.072, 0.267], [0, 0.063, 0]),
    box('hips', gold, [0.098, 0.082, 0.023], [0, 0.063, -0.14]),
    box('hips', bronze, [0.067, 0.053, 0.017], [0, 0.063, -0.154]),
    box('spine', shade, [0.336, 0.235, 0.227], [0, 0.101, 0]),
    box('spine', taupe, [0.206, 0.217, 0.035], [0, 0.107, -0.122]),
    box('chest', ivory, [0.472, 0.29, 0.271], [0, 0.138, 0]),
    ...chest(),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      box('spine', ivory, [0.086, 0.254, 0.232], [s * 0.15, 0.138, 0], -s * 0.28),
      box('chest', shade, [0.072, 0.084, 0.311], [s * 0.216, 0.246, -0.003], -s * 0.29),
      box('hips', shade, [0.022, 0.022, 0.012], [s * 0.119, 0.063, -0.135]),
    );
    for (const y of [0.052, 0.109, 0.166]) {
      parts.push(box('spine', gold, [0.018, 0.018, 0.014], [s * 0.066, y, -0.142]));
    }
  }
  return parts;
}

/** The same three mantle joints as the other fighters, with a wider cut and gold hem. */
function cape(): RigPart[] {
  const parts: RigPart[] = [];
  for (const [joint, width] of [['scarf1', 0.49], ['scarf2', 0.594], ['scarf3', 0.698]] as const) {
    parts.push(box(joint, mantle, [width, 0.39, 0.04], [0, -0.174, 0]));
    for (const s of [-1, 1]) {
      const edge = width / 2;
      parts.push(
        box(joint, shade, [0.094, 0.395, 0.054], [s * edge, -0.174, 0], s * 0.144),
        box(joint, ivory, [0.05, 0.398, 0.06], [s * (edge + 0.04), -0.174, 0], s * 0.144),
        box(joint, gold, [0.014, 0.398, 0.064], [s * (edge + 0.025), -0.174, 0], s * 0.144),
        box(joint, shade, [0.034, 0.39, 0.018], [s * edge * 0.53, -0.174, 0.019], s * 0.076),
      );
    }
  }
  parts.push(box('scarf3', gold, [0.865, 0.023, 0.067], [0, -0.344, 0]));
  return parts;
}

export function createMManRig(height: number): ProceduralRig {
  const parts = bodyParts(ivory);
  for (const part of parts) {
    if (part.joint === 'head' || part.joint === 'neck') part.color = skin;
    if (part.joint.startsWith('hand') || part.joint.startsWith('foot')) part.color = silk;
  }
  parts.push(...head(), ...costume(), ...cape());
  for (const [side, s] of [['L', -1], ['R', 1]] as const) {
    const arm = `upperArm${side}` as const;
    const glove = `foreArm${side}` as const;
    const boot = `shin${side}` as const;
    parts.push(
      box(arm, ivory, [0.155, 0.246, 0.168], [0, -0.165, 0]),
      box(arm, silk, [0.2, 0.154, 0.22], [s * 0.021, -0.019, 0], -s * 0.23),
      box(glove, silk, [0.125, 0.235, 0.137], [0, -0.147, 0]),
      box(glove, shade, [0.15, 0.085, 0.163], [0, -0.052, 0]),
      box(glove, gold, [0.153, 0.017, 0.168], [0, -0.084, 0]),
      box(`hand${side}`, silk, [0.102, 0.105, 0.114], [0, -0.032, 0]),
      box(`thigh${side}`, ivory, [0.175, 0.328, 0.192], [0, -0.153, 0]),
      box(boot, silk, [0.135, 0.293, 0.149], [0, -0.271, 0]),
      box(boot, shade, [0.159, 0.078, 0.17], [0, -0.123, 0]),
      box(boot, gold, [0.163, 0.017, 0.174], [0, -0.108, 0]),
      box(`foot${side}`, taupe, [0.126, 0.024, 0.265], [0, -0.042, -0.06]),
    );
    for (let i = 0; i < 4; i++) {
      const length = 0.116 - 0.012 * i;
      parts.push(
        box(glove, silk, [length, 0.017, 0.02], [s * (0.06 + length / 2), -0.058 - i * 0.044, 0.02], -s * 0.24),
        box(boot, ivory, [0.018, 0.11, 0.018], [(i - 1.5) * 0.036, -0.198, -0.085], (i - 1.5) * 0.065),
      );
    }
  }
  const rig = new ProceduralRig(parts, 0xffd877, {
    head: ['neck', 0, 0.091, 0],
    scarf1: ['chest', 0, 0.265, 0.164],
    scarf2: ['scarf1', 0, -0.36, 0],
    scarf3: ['scarf2', 0, -0.36, 0],
  });
  rig.root.scale.setScalar(height / MODEL_HEIGHT);
  return rig;
}
