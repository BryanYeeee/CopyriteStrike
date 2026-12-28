// Comic-book ink for the Aww Yeah punch: spiky impact stars, speed lines, and the shout itself. Render only.
import { CanvasTexture, Group, MathUtils, Sprite, SpriteMaterial, SRGBColorSpace, type Texture, type Vector3 } from 'three';

const STARS = 4;
const INK = '#1d1420';

function draw(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void): Texture | null {
  if (typeof document === 'undefined') return null; // headless tests
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) return null;
  paint(g);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A jagged star: `points` spikes of uneven length. */
function spikes(g: CanvasRenderingContext2D, points: number, outer: number, inner: number, color: string, line = 0): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const long = i % 2 ? inner : outer * (0.78 + 0.22 * Math.abs(Math.sin(i * 2.7)));
    const angle = i * Math.PI / points;
    g.lineTo(256 + long * Math.cos(angle), 256 + long * Math.sin(angle));
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (!line) return;
  g.lineWidth = line;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.stroke();
}

function sprite(map: Texture | null): Sprite {
  const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false }));
  s.visible = false;
  s.renderOrder = 20;
  s.userData.skipSoulMask = true;
  return s;
}

export class ComicFx {
  readonly root = new Group();
  private readonly star = draw(512, 512, (g) => {
    // Speed lines behind it.
    for (let i = 0; i < 26; i++) {
      g.save();
      g.translate(256, 256);
      g.rotate(i * 2 * Math.PI / 26 + 0.1 * Math.sin(i * 5));
      g.beginPath();
      g.moveTo(170, -4);
      g.lineTo(200 + 54 * Math.abs(Math.sin(i * 3.1)), 0);
      g.lineTo(170, 4);
      g.fillStyle = INK;
      g.fill();
      g.restore();
    }
    spikes(g, 13, 196, 118, '#ff5a1f', 9);
    spikes(g, 13, 150, 88, '#ffd21f', 5);
    spikes(g, 11, 92, 52, '#ffffff');
  });
  private readonly words = draw(1024, 384, (g) => {
    g.font = 'italic 900 190px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.translate(512, 200);
    g.rotate(-0.06);
    for (const [width, color] of [[46, INK], [26, '#ffffff']] as const) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.strokeText('AWW YEAH!', 0, 0, 940);
    }
    const fill = g.createLinearGradient(0, -90, 0, 90);
    fill.addColorStop(0, '#fff04a');
    fill.addColorStop(0.55, '#ffb413');
    fill.addColorStop(1, '#ff5a1f');
    g.fillStyle = fill;
    g.fillText('AWW YEAH!', 0, 0, 940);
  });
  private readonly stars = Array.from({ length: STARS }, () => ({ sprite: sprite(this.star), age: Infinity, life: 1, size: 1 }));
  private readonly shout = sprite(this.words);
  private shouting = Infinity;
  private next = 0;
  private floor = 0;

  constructor() {
    this.root.add(...this.stars.map((s) => s.sprite), this.shout);
  }

  pow(at: Readonly<Vector3>, size: number, life: number): void {
    const s = this.stars[this.next]!;
    this.next = (this.next + 1) % STARS;
    s.sprite.position.copy(at);
    s.sprite.material.rotation = this.next * 1.3;
    s.age = 0;
    s.life = life;
    s.size = size;
  }

  /** Over their heads. */
  yell(x: number, y: number, z: number): void {
    this.shout.position.set(x, y, z);
    this.floor = y;
    this.shouting = 0;
  }

  update(dt: number): void {
    for (const s of this.stars) {
      s.age += dt;
      const t = s.age / s.life;
      s.sprite.visible = t < 1 && !!this.star;
      if (t >= 1) continue;
      // Slams in, holds, and shrinks out: no fading, like ink.
      const grow = t < 0.25 ? MathUtils.lerp(0.35, 1.2, t / 0.25) : t < 0.7 ? MathUtils.lerp(1.2, 1, (t - 0.25) / 0.45) : 1 - (t - 0.7) / 0.3;
      s.sprite.scale.setScalar(Math.max(0.01, s.size * grow));
    }
    this.shouting += dt;
    const t = this.shouting;
    this.shout.visible = t < 0.85 && !!this.words;
    if (!this.shout.visible) return;
    const grow = t < 0.09 ? t / 0.09 * 1.25 : 1 + 0.25 * Math.max(0, 1 - (t - 0.09) / 0.08);
    const size = 3.3 * grow * (1 - MathUtils.smoothstep(t, 0.72, 0.85));
    this.shout.scale.set(Math.max(0.01, size), Math.max(0.01, size * 0.375), 1);
    this.shout.position.y = this.floor + 0.35 * MathUtils.smoothstep(t, 0, 0.4);
    this.shout.material.rotation = t < 0.4 ? 0.06 * Math.sin(t * 60) * (1 - t / 0.4) : 0;
  }

  stop(): void {
    this.shouting = Infinity;
    for (const s of this.stars) s.age = Infinity;
  }

  dispose(): void {
    for (const s of [...this.stars.map((x) => x.sprite), this.shout]) s.material.dispose();
    this.star?.dispose();
    this.words?.dispose();
  }
}
