// George's ability icons (docs/characters/george-pig.md §15): original stroke art in a 24×24 box.
// Pig set and dinosaur set.
const path = (d: string): string => `<path d="${d}"/>`;
const circle = (cx: number, cy: number, r: number): string => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;

/** The dinosaur's outline: a stout body, a head with a jaw, a tail. */
const DINO = path('M3 19l4-3V9l3-3h5l2 2v2l-3 1 1 6h-3l-1-3-3 3zM18 6.5h.01');

export const GEORGE_ICONS = {
  /** A shovel with a blob of mud on its blade. */
  shovel: path('M4.5 20 14 10.5M12 4.5l7.5 7.5-3 3-7.5-7.5z') + path('M3.5 17.5c.5-1.8 2.8-2 3.6-.7s.3 3-1.6 3.2-2.3-1-2-2.5z'),
  /** A snout with sound arcs. */
  snout: '<ellipse cx="9.5" cy="12" rx="5.5" ry="4.5"/>' + circle(8, 12, 0.6) + circle(11, 12, 0.6) +
    path('M17 8.5q3 3.5 0 7M20 6q4.5 6 0 12'),
  /** A teardrop over a fountain's spray. */
  tears: path('M12 3c3 3.8 5 6.3 5 8.8a5 5 0 0 1-10 0C7 9.3 9 6.8 12 3zM8 20q4 2.5 8 0M6.5 17.5q.8 1.2 2 1.8M17.5 17.5q-.8 1.2-2 1.8'),
  /** A belly with a puff and speed lines. */
  dash: circle(13, 11, 6) + path('M2 8.5h4M1 12h4.5M3 15.5h3M13 18.5q1 2.5 3 2.5') + path('M19.5 8a2.2 2.2 0 1 1 1 3.8'),
  /** A chocolate-chip cookie with a bite out of it. */
  cookie: path('M12 3a9 9 0 1 0 9 9 4.5 4.5 0 0 1-4.5-4.500A4.5 4.5 0 0 1 12 3z') +
    circle(8.5, 9, 0.9) + circle(12, 14, 0.9) + circle(7.5, 14.5, 0.8) + circle(15.5, 16, 0.8),
  /** The dinosaur. */
  dino: DINO,
  /** An open jaw with teeth. */
  jaw: path('M3 10 12 5l9 5M3 14l9 5 9-5M5.5 11l2 2 2-2 2 2 2-2 2 2 2-2'),
  /** A jaw with roar arcs. */
  roar: path('M3 9.5 9 6l5 3M3 14.500l6 3.5 5-3') + path('M16 7q4 5 0 10M19.5 4.500q6 7.5 0 15'),
  /** Two big tears. */
  bigTears: path('M8 4c2 3 3.5 5 3.5 6.500a3.5 3.5 0 0 1-7 0C4.5 9 6 7 8 4z') +
    path('M16 10c2.5 3.5 4 5.5 4 7.500a4 4 0 0 1-8 0c0-2 1.5-4 4-7.500z'),
  /** A dinosaur with a jet behind it. */
  dinoJet: path('M9 18l3-2V9l2-2h4l2 2v2l-2 .5.7 4H16l-.7-2.2-2.3 2.200z') + path('M1.5 9h5M1 13h6M3 17h4'),
  /** A big cracked cookie. */
  bigCookie: circle(12, 12, 9.5) + path('M13 3l-2.5 6 3 2-2.5 5 2 5') +
    circle(7, 8, 1) + circle(17, 9, 1) + circle(7.5, 16, 0.9) + circle(17, 16.5, 0.9),
} as const;
