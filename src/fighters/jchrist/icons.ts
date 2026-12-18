// J Christ's ability icons (docs/characters/j-christ.md §12): original stroke art in a 24×24 box.
const path = (d: string): string => `<path d="${d}"/>`;

export const JCHRIST_ICONS = {
  /** A closed book with a small cross. */
  book: path('M6 3h12v15H8a2 2 0 0 0-2 2zM6 20a2 2 0 0 0 2 2h10v-4M12 6.5v6M9.5 9h5'),
  /** A round-bottomed flask with a cork. */
  flask:
    path('M10 2.5h4M10.5 2.5V8M13.5 2.5V8') +
    '<circle cx="12" cy="15" r="6.5"/>' + path('M7.5 14.5q2.2-1.4 4.5 0t4.5 0'),
  /** A wine glass. */
  wine: path('M7 3h10c0 5.5-1.6 9-5 9S7 8.5 7 3zM12 12v8.5M8 21h8M7.5 7.5h9'),
  /** An upward arrow with rays. */
  ascend: path('M12 21V7M6.5 12 12 6.5l5.5 5.5M4 4l2 2M20 4l-2 2M12 1.5v2.5'),
  sword: path('M4 20l4-4M5 12l7 7M8 13l9-10 5-1-1 5-10 9M12 12l7-7'),
  spin: path('M3 11a9 9 0 1 1 3 8M3 6v5h5M8 14l9-6-4 7z'),
  /** Two curved arrows round a drop. */
  swap:
    path('M4.5 11.5a8 8 0 0 1 13-5M17.5 3v3.5H14M19.5 12.5a8 8 0 0 1-13 5M6.5 21v-3.5H10') +
    path('M12 8.5c1.9 2.3 2.8 3.5 2.8 4.7a2.8 2.8 0 0 1-5.6 0c0-1.2.9-2.4 2.8-4.7z'),
  /** An upside-down figure, legs in a V, with motion arcs. */
  breakdance:
    '<circle cx="12" cy="19.5" r="2"/>' + path('M12 17.5V10M12 10 7.5 3.5M12 10l4.5-6.5M12 14l-4 2M12 14l4 2') +
    path('M3 12a9 9 0 0 0 4 7.5M21 12a9 9 0 0 1-4 7.5'),
  /** A cross whose lower beam flares into a board. */
  surf: path('M12 2v14M8 6h8M12 16c-3.5 1-6 2.6-6 5h12c0-2.4-2.5-4-6-5z'),
};
