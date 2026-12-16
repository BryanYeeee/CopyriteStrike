const icon = (path: string) => `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;

export const AVATAR_ICONS = {
  air: icon('M2 11h15a3 3 0 1 0-3-3M2 15h10a3 3 0 1 1-3 3M4 7h5'),
  fire: icon('M12 2c3 5 0 6 3 8l2-3c7 8 3 15-5 15S2 14 8 9l1 5c3-2 1-6 3-12z'),
  water: icon('M12 2c3 6 8 10 8 14a8 6 0 1 1-16 0c0-4 5-8 8-14zM8 17c1 2 3 2 5 2'),
  earth: icon('m3 17 3-10 9-3 6 7-2 8-10 2zM6 7l6 5 9-1m-9 1-3 9'),
  lightning: icon('m13 2-9 12h7l-1 8 10-12h-7z'),
  metal: icon('m12 2 8 5v10l-8 5-8-5V7zM4 7l8 5 8-5m-8 5v10'),
  blood: icon('M12 2c1 4 6 7 6 12a6 6 0 1 1-12 0c0-5 5-8 6-12zm-2 14h4m-2-2v4'),
  glide: icon('M2 16 12 5l10 11-10-3zm10-3v7'),
  soul: icon('M2 12q10-14 20 0Q12 26 2 12zm10-4a4 4 0 1 0 0 8 4 4 0 1 0 0-8z'),
  gang: icon('M12 4v16M4 12h16m-8-8 2 2-2 2-2-2zm0 12 2 2-2 2-2-2zM4 12l2-2 2 2-2 2zm12 0 2-2 2 2-2 2z'),
  cycle: icon('m12 1 6 6-6 5-6-5zm-11 11 5-5 6 5-6 5zm11 0 6 5-6 6-6-6zm11 0-5 5-6-5 6-5z'),
  dodge: icon('m10 6-6 6 6 6m-6-6h16m-4-6 6 6-6 6'),
  heal: icon('M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'),
  ring: icon('M2 15c0-3 5-6 10-6s10 3 10 6-5 5-10 5-10-2-10-5zm5-6 1-4m3 2 2-5m2 6 2-3'),
  wall: icon('M2 5h20v14H2zm0 7h20M8 5v7m8 0v7'),
  disabled: icon('M5 5l14 14M19 5 5 19'),
};
