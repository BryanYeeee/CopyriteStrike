import { showTitle } from './title/start';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './core/Game';
import { SHOW_TITLE_SCREEN } from './core/constants';

const physicsReady = RAPIER.init();

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
if (SHOW_TITLE_SCREEN && new URLSearchParams(location.search).get("debug") !== "1") await showTitle(ui);
await physicsReady;
new Game(canvas, ui).start();
