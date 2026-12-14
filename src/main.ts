import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './core/Game';

await RAPIER.init();

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
new Game(canvas, ui).start();
