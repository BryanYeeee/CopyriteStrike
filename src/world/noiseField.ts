import * as T from 'three';

// Seamless value noise at several frequencies. The same field drives erosion and mist.
let field: T.DataTexture | undefined;
export function noiseField() {
  if (field) return field;
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  let seed = 4829;
  const samples = Float32Array.from(
    { length: size * size },
    () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
  );
  const smooth = (x: number) => x * x * (3 - 2 * x);
  function noise(x: number, y: number, n: number) {
    x *= n / size;
    y *= n / size;
    const a = Math.floor(x),
      b = Math.floor(y);
    const c = (a + 1) % n,
      d = (b + 1) % n;
    const u = smooth(x - a),
      v = smooth(y - b);
    return (
      (samples[b * size + a] * (1 - u) + samples[b * size + c] * u) * (1 - v) +
      (samples[d * size + a] * (1 - u) + samples[d * size + c] * u) * v
    );
  }
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size);
    const a = noise(x, y, 8),
      b = noise(x, y, 16),
      c = noise(x, y, 32),
      d = noise(x, y, 64);
    const e = noise(x, y, 128),
      f = noise(x, y, 256);
    data[i * 4] = 255 * (a * 0.49 + b * 0.26 + c * 0.14 + d * 0.07 + e * 0.04);
    data[i * 4 + 1] = 255 * (b * 0.35 + c * 0.26 + d * 0.17 + e * 0.12 + f * 0.07 + samples[i] * 0.03);
    data[i * 4 + 2] = 255 * (d * 0.36 + e * 0.27 + f * 0.21 + samples[i] * 0.16);
    data[i * 4 + 3] = 255 * samples[i];
  }
  field = new T.DataTexture(data, size, size);
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.magFilter = T.LinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  return field;
}
