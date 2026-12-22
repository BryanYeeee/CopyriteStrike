import RAPIER from '@dimforge/rapier3d-compat';
import { SHOW_TITLE_SCREEN } from './core/constants';

const physicsReady = RAPIER.init();
const game = import('./core/Game');
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const params = new URLSearchParams(location.search);
// Existing approach bookmarks now launch the Colosseum. The valley is legacy.
const world = params.get('world');
if (SHOW_TITLE_SCREEN && !world && params.get('debug') !== '1') await (await import('./title/start')).showTitle(ui);
const [{ Game }] = await Promise.all([game, physicsReady]);
new Game(canvas, ui, world === 'training').start();
