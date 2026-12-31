import { touchDevice } from '../input/TouchControls';
import { DEFAULT_BINDINGS, keyLabel, type Bindings } from '../input/bindings';
import './start.css';

export function showTitle(parent: HTMLElement): Promise<void> {
  const screen = document.createElement('main');
  screen.className = 'title-screen';
  screen.innerHTML = `
    <img src="/emblem.png" alt="" draggable="false">
    <h1>Copyrite <span>Strike</span></h1>
    <nav aria-label="Main menu">
      <button>Start Game</button>
      <button>Controls</button>
      <button>Fullscreen</button>
    </nav>
    <dialog aria-label="Controls">
      <h2>Controls</h2>
      <dl></dl>
      <form method="dialog"><button>Back</button></form>
    </dialog>
    <footer>© Copyrite Strike</footer>`;
  parent.append(screen);
  const dialog = screen.querySelector('dialog')!;
  const list = screen.querySelector('dl')!;
  const rows: [string, ...Array<keyof Bindings>][] = [
    ['Move', 'move.forward', 'move.left', 'move.back', 'move.right'],
    ['Jump', 'jump'], ['Dodge / hold to sprint', 'sprintDodge'], ['Slide', 'slide'],
    ['Primary', 'ability.primary'], ['Secondary', 'ability.secondary'],
    ['Tertiary', 'ability.tertiary'], ['Fighter wheel', 'ui.characterWheel.toggle'],
    ['Reset dummy', 'training.resetDummy'], ['Toggle solo enemies', 'training.toggleEnemies'],
    ['Spawn small / medium / big enemy',
      'training.spawnSmall', 'training.spawnMedium', 'training.spawnLarge'],
    ['Spawn a Gnasher pack', 'training.spawnPack'],
    ['Summon Rattlesnake Jake', 'training.spawnJake'],
    ['Toggle night mode', 'graphics.night'],
  ];
  const controlsList = touchDevice() ? [
    ['Move', 'Joystick'], ['Aim', 'Drag the arena'], ['Primary', 'LMB'],
    ['Secondary', 'RMB'], ['Slide', 'Crouch'], ['Abilities', '1–4'],
    ['Pause', 'Menu'],
  ] : rows.map(([label, ...actions]) => [
    label, [...new Set(actions.flatMap(action => DEFAULT_BINDINGS[action].map(keyLabel)))].join('  '),
  ]);
  if (!touchDevice()) controlsList.push(['Pause', 'Esc']);
  for (const [label, binding] of controlsList) {
    const term = document.createElement('dt');
    const keys = document.createElement('dd');
    term.textContent = label;
    keys.textContent = binding;
    list.append(term, keys);
  }
  const buttons = Array.from(screen.querySelectorAll<HTMLButtonElement>('nav button'));
  const [start, controls, fullscreen] = buttons;
  controls.onclick = () => dialog.showModal();
  fullscreen.hidden = !document.fullscreenEnabled;
  const updateFullscreen = () => {
    fullscreen.textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Fullscreen';
  };
  updateFullscreen();
  document.addEventListener('fullscreenchange', updateFullscreen);
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      fullscreen.textContent = 'Fullscreen unavailable';
    }
  };
  const choices = buttons.filter(button => !button.hidden);
  choices.forEach((button, index) => {
    button.onpointerenter = () => button.focus();
    button.onkeydown = event => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      choices[(index + step + choices.length) % choices.length].focus();
    };
  });
  start.focus();
  return new Promise(resolve => {
    start.onclick = () => {
      document.removeEventListener('fullscreenchange', updateFullscreen);
      screen.remove();
      resolve();
    };
  });
}
