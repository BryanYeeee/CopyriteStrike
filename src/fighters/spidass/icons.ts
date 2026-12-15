// Spidass's ability icons (docs/gui.md §14): original stroke art in a 24×24 box.
const path = (d: string): string => `<path d="${d}"/>`;

export const SPIDASS_ICONS = {
  /** A forked lightning bolt. */
  electricWeb: path('M13 2 6 12h6l-3 10M12 12l5 2.5-2 2.5 4 4.5'),
  /** A ring with outward chevrons. */
  concussive:
    '<circle cx="12" cy="12" r="4.5"/>' +
    path('M9 5l3-3 3 3M19 9l3 3-3 3M15 19l-3 3-3-3M5 15l-3-3 3-3'),
  /** A round bot with short legs. */
  spiderDrone:
    '<circle cx="12" cy="10" r="5.5"/><circle cx="12" cy="10" r="1.5"/>' +
    path('M7.5 13 3 15v4M9.5 15 8 21M14.5 15l1.5 6M16.5 13l4.5 2v4'),
  /** A round bomb with a strand fuse. */
  webBomb:
    '<circle cx="10.5" cy="14.5" r="7.5"/>' +
    path('M14 8l2.5-2.5 2 1L21 3M6 11.5l9 7M15 11l-8 8'),
};
