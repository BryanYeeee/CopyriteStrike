// Horizontal speed (white) and vertical velocity (cyan) over the telemetry window, at 30 Hz.
import { SAMPLE_COUNT, type Telemetry } from './Telemetry';

/** Canvas pixels: the debug panel's inner width. */
const WIDTH = 400;
const HEIGHT = 70;
const INTERVAL = 1 / 30;
/** Vertical range (m/s): a little below zero for falling. */
const MIN = -20;
const MAX = 35;
const BANDS: Record<string, string> = {
  ground: 'rgba(255,255,255,0.05)',
  air: 'rgba(85,204,255,0.16)',
  slide: 'rgba(255,170,51,0.22)',
  roll: 'rgba(255,85,204,0.22)',
};
const OTHER_BAND = 'rgba(43,240,208,0.22)';

export interface GraphSettings {
  readonly showHud: boolean;
  readonly showSpeedGraph: boolean;
}

export class SpeedGraph {
  private readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D;
  private elapsed = 0;

  constructor(
    parent: HTMLElement,
    private readonly settings: GraphSettings,
    private readonly telemetry: Telemetry,
    /** Live guide lines. */
    private readonly speeds: { readonly runSpeed: number; readonly sprintSpeed: number },
  ) {
    this.canvas.className = 'speed-graph';
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.canvas.hidden = true;
    parent.append(this.canvas);
    this.context = this.canvas.getContext('2d')!;
  }

  update(frameDt: number): void {
    const show = this.settings.showHud && this.settings.showSpeedGraph;
    if (this.canvas.hidden === show) this.canvas.hidden = !show;
    if (!show) return;
    this.elapsed += frameDt;
    if (this.elapsed < INTERVAL - 1e-6) return;
    this.elapsed = 0;
    this.draw();
  }

  private draw(): void {
    const { context: c, telemetry: t } = this;
    c.clearRect(0, 0, WIDTH, HEIGHT);
    const step = WIDTH / SAMPLE_COUNT;
    const start = WIDTH - t.count * step; // newest sample sits at the right edge

    for (let n = 0; n < t.count; n++) {
      c.fillStyle = BANDS[t.stateIds[t.state[t.indexOf(n)]!]!] ?? OTHER_BAND;
      c.fillRect(start + n * step, 0, step + 0.5, HEIGHT);
    }
    c.fillStyle = 'rgba(255,255,255,0.25)';
    for (const value of [0, this.speeds.runSpeed, this.speeds.sprintSpeed]) {
      c.fillRect(0, y(value), WIDTH, 1);
    }
    this.plot(t.vy, '#2bf0d0', start, step);
    this.plot(t.speedH, '#ffffff', start, step);
  }

  private plot(values: Float32Array, color: string, start: number, step: number): void {
    const { context: c, telemetry: t } = this;
    c.strokeStyle = color;
    c.beginPath();
    for (let n = 0; n < t.count; n++) {
      const value = values[t.indexOf(n)]!;
      if (n === 0) c.moveTo(start, y(value));
      else c.lineTo(start + n * step, y(value));
    }
    c.stroke();
  }
}

function y(value: number): number {
  const clamped = Math.min(MAX, Math.max(MIN, value));
  return HEIGHT - ((clamped - MIN) / (MAX - MIN)) * HEIGHT;
}
