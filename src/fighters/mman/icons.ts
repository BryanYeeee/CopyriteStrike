// M-Man's ability icons (docs/characters/m-man.md §14): original stroke art in a 24×24 box.
const path = (d: string): string => `<path d="${d}"/>`;
const circle = (cx: number, cy: number, r: number): string => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;

export const MMAN_ICONS = {
  /** A fist, knuckles first. */
  punch: path('M7 9V6.5a1.7 1.7 0 0 1 3.4 0V5.5a1.7 1.7 0 0 1 3.4 0v1a1.7 1.7 0 0 1 3.4 0V13c0 4-2 7-6 7s-6-2-6.5-5L4 11.500a1.7 1.7 0 0 1 3-1zM10.400 6.500V10M13.800 6.500V10'),
  /** A flier's arrow with speed lines. */
  zoom: path('M9 7l11 5-11 5 3-5zM3 8h5M2 12h6M3 16h5'),
  /** An eye firing a beam. */
  laser: path('M2 9q5-5 10 0-5 5-10 0zM11 12l11 7M9 13l9 8') + circle(7, 9, 1.4),
  /** A rock coming down with its tail. */
  meteor: circle(9, 15, 5) + path('M11 9l6-7M14 11l7-6M15 15l5-3') + path('M7.500 14h.01M10.500 17h.01'),
  /** A burst in all directions. */
  skyBreaker: path('M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.500 3.500M15.500 15.500L19 19M19 5l-3.500 3.500M8.500 15.500L5 19') + circle(12, 12, 2),
  /** Two beamed notes. */
  music: path('M9 18V5l11-2v13M9 9l11-2') + circle(6.500, 18, 2.5) + circle(17.500, 16, 2.5),
};
