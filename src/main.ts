import RAPIER from '@dimforge/rapier3d-compat';

const physicsReady = RAPIER.init();
const game = import('./core/Game');
const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const params = new URLSearchParams(location.search);
const approach = params.get('world') === 'approach'
  ? (await import('./world/exploration/approach')).createApproach
  : undefined;
if (!approach && params.get('debug') !== '1') await (await import('./title/start')).showTitle(ui);
const [{ Game }] = await Promise.all([game, physicsReady]);
new Game(canvas, ui, approach).start();
