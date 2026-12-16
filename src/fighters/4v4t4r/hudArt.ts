// The element pictures in her HUD: clouds, water, rocks and flames. hud.css shows the current
// element's, or all four in the Avatar State.
const SHAPES = {
  air: '<path d="M8 30a8 8 0 0 1 1-16 11 11 0 0 1 20-4 9 9 0 0 1 10 15 7 7 0 0 1-6 5z"/>'
    + '<path d="M22 40a5 5 0 0 1 1-10 7 7 0 0 1 13-1 5 5 0 0 1 2 11z"/>',
  water: '<path d="M20 0c6 8 9 12 9 16a9 9 0 0 1-18 0c0-4 3-8 9-16z"/>'
    + '<path d="M0 32q7-9 14 0t14 0 14 0v8q-7 7-14 0t-14 0-14 0z"/>',
  earth: '<path d="M2 38 6 20l12-7 10 11-2 14z"/><path d="m26 38 4-13 11-2 5 15z"/><path d="m22 9 6-9 10 4-2 10-9 2z"/>',
  fire: '<path d="M20 0c2 11 16 16 14 28q-2 12-14 12T6 28c0-7 4-10 7-14 0 5 2 8 4 9-2-9 0-16 3-23z"/>'
    + '<path class="av-core" d="M21 20c1 6 8 8 7 14q-1 6-8 6t-8-6c0-4 3-6 4-8 0 3 1 4 2 5-1-5 1-7 3-11z"/>',
};
type Element = keyof typeof SHAPES;
/** x, y, scale. */
type Place = readonly [number, number, number];

const put = (classes: string, element: Element, [x, y, scale]: Place): string =>
  `<g class="av-art ${classes} av-is-${element}" transform="translate(${x} ${y}) scale(${scale})">${SHAPES[element]}</g>`;

/** `solo` places repeat the one element; `all` places take one of each. */
function art(solo: readonly Place[], all: readonly Place[]): string {
  const elements = Object.keys(SHAPES) as Element[];
  return elements.map((element) => solo.map((place) => put(`av-art-${element}`, element, place)).join('')).join('')
    + elements.map((element, i) => put('av-art-state', element, all[i]!)).join('');
}

// Down the screen edge, past the name plate, keys and tray that fill the corners themselves.
export const CORNER_ART = art(
  [[4, 228, 1.5], [34, 292, 0.8], [2, 334, 1.15], [30, 396, 0.6]],
  [[4, 224, 1.2], [20, 278, 1.2], [4, 332, 1.2], [20, 386, 1.2]],
);
export const PANEL_ART = art([[2, 2, 1]], [[0, 0, 0.55], [27, 0, 0.55], [54, 0, 0.55], [0, 26, 0.55]]);
