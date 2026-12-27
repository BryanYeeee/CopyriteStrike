import * as T from 'three';
import { mulberry32 } from '../levelKit';
import { bay, BAYS } from './layout';

// Shared atlas and independently culled arcs of spectators. Seats have
// individual heights, clothing, silhouettes and shaded treads beneath them.
export function spectators(scene: T.Scene, mat: T.ShaderMaterial) {
  const random = mulberry32(433);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.translate(i * 32 + 16, 0);
    const skin = ['#a76b46', '#e9af75', '#88553c', '#eac197'][i % 4];
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(0, 32, 6.8, 10, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#40281f';
    ctx.beginPath();
    ctx.arc(-1, 28, 7.4, Math.PI, 2 * Math.PI);
    ctx.fill();
    const robe = ['#e7cc95', '#ab4630', '#b99569', '#676871', '#904934', '#5d6262', '#ebdfbf'][i % 7];
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(-14, 92);
    ctx.lineTo(-13, 47);
    ctx.lineTo(-4, 39);
    ctx.lineTo(10, 43);
    ctx.lineTo(14, 92);
    ctx.fill();
    ctx.fillStyle = '#34211d';
    ctx.fillRect(-11, 88, 8, 39);
    ctx.fillRect(4, 88, 8, 39);
    ctx.strokeStyle = skin;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-10, 48);
    ctx.lineTo(-12, i % 5 ? 72 : 6);
    ctx.moveTo(10, 47);
    ctx.lineTo(12, i % 3 ? 71 : 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff0ca8e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-8, 44);
    ctx.lineTo(10, 73);
    ctx.stroke();
    ctx.restore();
  }
  const atlas = new T.CanvasTexture(canvas);
  atlas.colorSpace = T.SRGBColorSpace;
  mat.uniforms.crowdAtlas.value = atlas;
  for (let first = 0; first < BAYS; first += 6) {
    addSeats(scene, mat, random, first);
  }
}

function addSeats(scene: T.Scene, mat: T.ShaderMaterial, random: () => number, first: number) {
  const positions: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (let i = first; i < Math.min(first + 6, BAYS); i++)
    for (let j = 0; j < 24; j++) {
      if (j % 8 === 0 || (bay(i).gate && j < 10)) continue;
      const { x, z, yaw, length } = bay(i, 4 + j * 2.22);
      const y = 16 + j * 1.51;
      for (let k = -length / 2 + 1.4; k < length / 2 - 0.65; k += 1.03) {
        if (random() < 0.067) continue;
        const a = k + random() * 0.18,
          h = 2.25 + random() * 0.66,
          tint = 0.45 + random() * 0.8;
        const start = positions.length / 3;
        const cell = Math.floor(random() * 16);
        for (let n = 0; n < 4; n++) {
          const offset = a + ((n % 2) - 0.5) * 1.02;
          positions.push(x + offset * Math.cos(yaw), y + (n > 1 ? h : 0), z - offset * Math.sin(yaw));
          uv.push((cell + (n % 2) * 0.98 + 0.01) / 16, n > 1 ? 1 : 0);
          const value = tint * (n > 1 ? 1 : 0.31);
          colors.push(value, value * 0.91, value * 0.82);
        }
        indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const crowd = new T.Mesh(geo, mat);
  crowd.userData.skipShadow = true;
  scene.add(crowd);
}
