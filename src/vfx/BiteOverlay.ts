// The red edge of being swarmed and the arcs toward whoever bit, drawn over the scene by the GPU:
// as page elements they cost a browser more than the whole crowd (docs/gnashers.md §5). Render only.
import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import type { EventBus } from '../core/EventBus';
import type { GameEvents } from '../core/events';
import { damp } from '../core/math';

const ARCS = 6;
const ARC_TIME = 0.48;
/** Reddening for each body on the player, and the most. */
const PER_BODY = 0.15, REDDEST = 0.85;

export interface BiteOptions {
  events: EventBus<GameEvents>;
  localId: string;
  /** Radians clockwise from straight ahead on screen to a combatant; null if it is gone. */
  bearingOf(id: string): number | null;
  /** Bodies hanging on the player. */
  pile(): number;
}

export class BiteOverlay {
  readonly mesh: Mesh;
  private readonly red = { value: 0 };
  private readonly screen = { value: new Vector2(1, 1) };
  /** Each arc's bearing (rad) and strength. */
  private readonly arcs = { value: Array.from({ length: ARCS }, () => new Vector2()) };
  private next = 0;
  private biter: string | null = null;

  constructor(private readonly options: BiteOptions) {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: { red: this.red, screen: this.screen, arcs: this.arcs },
      vertexShader: `
        varying vec2 at;
        void main() {
          at = position.xy;
          gl_Position = vec4(position.xy, 0., 1.);
        }
      `,
      fragmentShader: `
        uniform float red;
        uniform vec2 screen;
        uniform vec2 arcs[${ARCS}];
        varying vec2 at;
        void main() {
          // Clear in the middle, deepening toward the corners.
          float d = length(at) * .7071;
          float edge = mix(.55 * smoothstep(.48, .82, d), .9, smoothstep(.82, 1., d));
          vec4 color = vec4(mix(vec3(.59, 0., .08), vec3(.27, 0., .04), smoothstep(.82, 1., d)), edge * red);
          vec2 p = at * screen * .5;
          float r = length(p), angle = atan(p.x, p.y);
          float ring = smoothstep(118., 121., r) * (1. - smoothstep(128., 131., r));
          float glow = .35 * exp(-abs(r - 125.) * .16);
          float arc = 0.;
          for (int i = 0; i < ${ARCS}; i++) {
            float off = abs(mod(angle - arcs[i].x + 9.42477796, 6.28318531) - 3.14159265);
            arc = max(arc, arcs[i].y * (1. - smoothstep(.42, .52, off)));
          }
          arc *= max(ring, glow);
          gl_FragColor = vec4(mix(color.rgb, vec3(1., .125, .22), arc), max(color.a, arc));
        }
      `,
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
    options.events.on('combat:hit', ({ source, target, damage }) => {
      if (target === options.localId && damage > 0) this.biter = source;
    });
  }

  update(frameDt: number): void {
    this.red.value = damp(this.red.value, Math.min(REDDEST, this.options.pile() * PER_BODY), 14, frameDt);
    let shown = this.red.value > 0.01;
    for (const arc of this.arcs.value) {
      arc.y = Math.max(0, arc.y - frameDt / ARC_TIME);
      shown ||= arc.y > 0;
    }
    if (this.biter !== null) {
      const bearing = this.options.bearingOf(this.biter);
      if (bearing !== null) {
        this.arcs.value[this.next].set(bearing, 1);
        this.next = (this.next + 1) % ARCS;
        shown = true;
      }
      this.biter = null;
    }
    this.mesh.visible = shown;
    if (shown) this.screen.value.set(window.innerWidth, window.innerHeight);
  }
}
