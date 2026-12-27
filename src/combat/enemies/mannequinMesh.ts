import { Float32BufferAttribute, InstancedBufferGeometry } from 'three';

/** Elliptical cross sections from the Metal prototype. Joint sign selects the side.
 * 1 = thigh, 2 = shin, 3 = upper arm, 4 = forearm. Models face local +Z. */
export function mannequinMesh(lod: number): InstancedBufferGeometry {
  const pos: number[] = [], normals: number[] = [], rig: number[] = [], indices: number[] = [];
  function vertex(x: number, y: number, z: number, joint: number, nx: number, ny: number, nz: number, mat: number) {
    pos.push(x, y, z);
    normals.push(nx, ny, nz);
    rig.push(joint, mat);
  }
  function shell(sides: number, x: number, joint: number, mat: number, rows: number[][]) {
    for (let r = 0; r < rows.length; r++) {
      const [y, width, depth, z] = rows[r];
      const before = rows[Math.max(0, r - 1)], after = rows[Math.min(rows.length - 1, r + 1)];
      const base = pos.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = 2 * Math.PI * i / sides, u = Math.cos(a), w = Math.sin(a);
        const ny = (u * u * (after[1] - before[1]) + w * w * (after[2] - before[2])
          + w * (after[3] - before[3])) / Math.max(.001, before[0] - after[0]);
        vertex(x + u * width, y, z + w * depth, joint, u, ny, w, mat);
        if (!r) continue;
        const j = (i + 1) % sides;
        indices.push(base - sides + i, base - sides + j, base + i, base - sides + j, base + j, base + i);
      }
    }
  }
  const hi = lod === 0;
  if (lod < 2) {
    const s = hi ? 12 : 6, m = hi ? 9 : 5;
    shell(s, 0, 0, 1, [[1.865, .0001, .0001, 0], [1.85, .07, .083, 0], [1.806, .094, .109, .002], [1.71, .09, .104, .01], [1.635, .063, .076, .029], [1.618, .02, .03, .035]]);
    shell(m, 0, 0, 0, [[1.69, .065, .067, 0], [1.51, .083, .079, 0]]);
    shell(s, 0, 0, 1, [[1.596, .067, .078, 0], [1.543, .215, .128, 0], [1.45, .225, .151, .009], [1.347, .203, .134, .002], [1.245, .167, .112, -.008]]);
    shell(m, 0, 0, 0, [[1.305, .136, .091, 0], [1.081, .139, .099, 0], [.934, .181, .119, 0]]);
    shell(s, 0, 0, .86, [[1.26, .159, .109, 0], [1.179, .153, .109, 0], [1.096, .161, .119, 0]]);
    shell(s, 0, 0, 1, [[1.07, .169, .121, 0], [1.014, .188, .133, 0], [.89, .088, .093, 0], [.87, .024, .051, 0]]);
    for (const a of [-1, 1]) {
      let x = a * .126;
      shell(m, x, a, 1, [[1.018, .035, .058, 0], [.962, .091, .106, 0], [.83, .107, .129, .01], [.705, .09, .103, .006], [.574, .061, .068, .002], [.54, .047, .056, 0]]);
      shell(m, x, a, 0, [[.595, .049, .055, 0], [.47, .056, .06, 0]]);
      shell(m, x, 2*a, 1, [[.507, .058, .066, .009], [.427, .079, .089, -.009], [.32, .068, .078, -.012], [.149, .042, .044, 0]]);
      shell(m, x, 2*a, 0, [[.18, .037, .041, 0], [.081, .048, .053, 0]]);
      shell(m, x, 2*a, .92, [[.134, .042, .045, 0], [.084, .06, .082, .024], [.053, .063, .132, .061], [.012, .062, .133, .062], [.008, .001, .001, .062]]);
      x = .282 * a;
      shell(m, x, 3*a, 1, [[1.551, .0001, .0001, 0], [1.531, .074, .077, 0], [1.454, .096, .097, 0], [1.38, .077, .076, 0], [1.272, .073, .081, -.014], [1.172, .049, .052, -.026]]);
      shell(m, x, 3*a, 0, [[1.213, .045, .05, -.023], [1.095, .048, .049, -.025]]);
      shell(m, x, 4*a, 1, [[1.124, .054, .061, -.02], [1.047, .068, .071, -.018], [.946, .047, .057, -.016], [.86, .032, .037, -.014]]);
      shell(m, x, 4*a, 0, [[.904, .031, .032, -.014], [.827, .034, .037, -.014]]);
      shell(m, x, 4*a, .96, [[.846, .033, .038, -.014], [.794, .042, .056, -.01], [.743, .034, .05, .002], [.716, .009, .033, .013]]);
      if (hi) {
        for (let f = 0; f < 4; f++) {
          const z = -.025 + f * .023;
          shell(5, x, 4*a, .92, [[.769, .014, .013, z], [.714, .012, .011, z+.015], [.697, .004, .005, z+.031]]);
        }
        shell(6, x-.035*a, 4*a, 1, [[.814, .017, .014, .014], [.78, .022, .023, .048], [.756, .009, .01, .055]]);
        shell(8, .223*a, 3*a, 0, [[1.528, .029, .051, 0], [1.442, .032, .072, 0], [1.371, .025, .042, 0]]);
      }
    }
  } else if (lod === 2) {
    shell(5, 0, 0, 1, [[1.845, .001, .001, 0], [1.74, .108, .114, 0], [1.61, .068, .078, 0]]);
    shell(5, 0, 0, 1, [[1.615, .001, .002, 0], [1.477, .268, .146, 0], [1.13, .149, .117, 0], [.91, .185, .115, 0]]);
    for (const a of [-1, 1]) {
      shell(4, .117*a, a, 1, [[1, .103, .11, 0], [.536, .065, .065, 0]]);
      shell(4, .117*a, 2*a, .85, [[.53, .068, .083, 0], [.08, .045, .06, 0], [.011, .072, .114, .06]]);
      shell(4, .287*a, a*3, 1, [[1.51, .088, .089, 0], [1.14, .052, .056, 0]]);
      shell(4, .287*a, a*4, .91, [[1.12, .062, .065, 0], [.737, .036, .044, 0]]);
    }
  } else if (lod === 3) {
    // Closed silhouettes at long range, animated as separate limbs.
    function wedge(x: number, y: number, low: number, w: number, end: number, joint: number) {
      const k = pos.length / 3;
      vertex(x-w, y, 0, joint, -.8, .6, 0, 1);
      vertex(x+w, y, 0, joint, .8, .6, 0, 1);
      vertex(x, y-.04, w, joint, 0, .4, 1, 1);
      vertex(x, y-.04, -w, joint, 0, .4, -1, 1);
      vertex(x-end, low, 0, joint, -.8, 0, .4, .8);
      vertex(x+end, low, 0, joint, .8, 0, -.4, .8);
      for (const q of [0, 2, 1, 0, 1, 3, 0, 4, 2, 2, 4, 5, 2, 5, 1, 0, 3, 4, 3, 5, 4, 3, 1, 5]) indices.push(k + q);
    }
    wedge(0, 1.84, 1.53, .111, .063, 0);
    wedge(0, 1.565, .91, .271, .162, 0);
    for (const a of [-1, 1]) {
      wedge(.105*a, .99, .011, .105, .05, a);
      wedge(.285*a, 1.48, .76, .085, .043, 3*a);
    }
  } else {
    // At extreme range combine the arms with the torso, keeping 3D legs and head.
    function hull(x: number, top: number, y: number, bottom: number, rx: number, rz: number, joint: number) {
      const k = pos.length / 3;
      vertex(x, top, 0, joint, 0, 1, 0, 1);
      vertex(x+rx, y, -rz*.55, joint, 1, .38, -.6, 1);
      vertex(x-rx, y, -rz*.55, joint, -1, .38, -.6, 1);
      vertex(x, y, rz, joint, 0, .38, 1, 1);
      vertex(x, bottom, 0, joint, 0, -1, 0, .84);
      for (const q of [0, 1, 2, 0, 2, 3, 0, 3, 1, 4, 2, 1, 4, 3, 2, 4, 1, 3]) indices.push(k + q);
    }
    hull(0, 1.865, 1.755, 1.50, .144, .162, 0);
    hull(0, 1.64, 1.43, .645, .36, .24, 0);
    for (const a of [-1, 1]) hull(.12*a, 1.25, .885, .008, .139, .16, a);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  g.setAttribute('rig', new Float32BufferAttribute(rig, 2));
  g.setIndex(indices);
  return g;
}
