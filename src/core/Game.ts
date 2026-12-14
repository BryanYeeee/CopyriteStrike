import { registerCommonSections } from '../config/sections';
import { browserStorage } from '../config/storage';
import { TuningStore } from '../config/TuningStore';
import { Hud } from '../debug/Hud';
import { InputReadout } from '../debug/InputReadout';
import { TuningPanel } from '../debug/panel/TuningPanel';
import { InputManager } from '../input/InputManager';
import { PlayOverlay } from '../input/PlayOverlay';
import { createTestScene } from '../render/testScene';
import { EventBus } from './EventBus';
import type { GameEvents } from './events';
import { GameLoop } from './GameLoop';
import { lerp } from './math';

/** Composition root: the only module that knows about everything. */
export class Game {
  private readonly loop: GameLoop;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    const url = new URLSearchParams(window.location.search);
    const debugUrl = url.get('debug') === '1';
    const fighter = url.get('fighter') ?? 'spidass'; // validated by the registry from T7

    const events = new EventBus<GameEvents>();
    const storage = browserStorage();
    const store = new TuningStore({ storage, events });
    const tuning = registerCommonSections(store, { debugUrl });
    if (debugUrl) store.reset('debug', 'showHud'); // ?debug=1 wins over a stored "hidden"
    window.addEventListener('pagehide', () => store.flush());

    const scene = createTestScene(canvas);
    const input = new InputManager(canvas, tuning.input, events);
    const overlay = new PlayOverlay(ui, input, storage);
    const readout = new InputReadout();
    const hud = new Hud(ui, tuning.debug, () => readout.text());

    // Temporary test sim: a spinning cube, to prove the fixed step and interpolation.
    let yaw = 0;
    let previousYaw = 0;

    const loop = new GameLoop(tuning.debug, {
      beginFrame: () => input.beginFrame(),
      fixedUpdate: (dt) => {
        const frame = input.sampleTick(0, 0); // camera angles arrive with T7
        readout.sample(frame, tuning.input.tapThreshold);
        previousYaw = yaw;
        yaw += ((tuning.debug.testSpin * Math.PI) / 180) * dt;
      },
      render: (alpha, frameDt) => {
        hud.update(frameDt, loop.stats);
        scene.render(lerp(previousYaw, yaw, alpha));
      },
    });
    this.loop = loop;

    const panel = new TuningPanel(ui, store, {
      fighter,
      storage,
      forceOpen: debugUrl,
      actions: {
        debug: [
          { label: () => (loop.paused ? 'Resume' : 'Pause'), run: () => loop.togglePause() },
          { label: () => 'Step 1 tick', run: () => loop.stepOnce() },
          { label: () => 'Respawn (F4)', run: () => events.emit('debug:respawn') },
        ],
      },
      onVisibilityChange: (visible) => {
        if (visible) input.releaseLock();
        overlay.setPanelOpen(visible);
      },
    });

    events.on('debug:togglePanel', () => panel.toggle());
    events.on('debug:toggleHud', () => store.set('debug', 'showHud', !tuning.debug.showHud));
    events.on('debug:toggleDraw', () => store.set('debug', 'drawEnabled', !tuning.debug.drawEnabled));
  }

  start(): void {
    this.loop.start();
  }
}
