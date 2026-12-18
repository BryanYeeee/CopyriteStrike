import { showTitle } from './title/start';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './core/Game';

const physicsReady = RAPIER.init();

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
if (new URLSearchParams(location.search).get("debug") !== "1") await showTitle(ui);
await physicsReady;
new Game(canvas, ui).start();
