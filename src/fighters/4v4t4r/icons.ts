const icon = (path: string) => `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;

export const AVATAR_ICONS = {
  air: icon('M2 11h15a3 3 0 1 0-3-3M2 15h10a3 3 0 1 1-3 3M4 7h5'),
  fire: icon('M12 2c3 5 0 6 3 8l2-3c7 8 3 15-5 15S2 14 8 9l1 5c3-2 1-6 3-12z'),
  water: icon('M12 2c3 6 8 10 8 14a8 6 0 1 1-16 0c0-4 5-8 8-14zM8 17c1 2 3 2 5 2'),
  earth: icon('m3 17 3-10 9-3 6 7-2 8-10 2zM6 7l6 5 9-1m-9 1-3 9'),
  lightning: icon('m13 2-9 12h7l-1 8 10-12h-7z'),
  glide: icon('M2 16 12 5l10 11-10-3zm10-3v7'),
  cycle: icon('m12 1 6 6-6 5-6-5zm-11 11 5-5 6 5-6 5zm11 0 6 5-6 6-6-6zm11 0-5 5-6-5 6-5z'),
  tailwind: icon('M4 20q10-2 12-8M8 21q12-3 13-14M3 14q6-1 8-5M12 3a2 2 0 1 0 0 4 2 2 0 1 0 0-4z'),
  tide: icon('M2 16q2.5-4 5 0t5 0 5 0 5 0M5 11c2-6 12-6 14 0'),
  armour: icon('m12 2 8 4v7q-1 6-8 9-7-3-8-9V6zm-4 8h8m-4-4v10'),
  halo: icon('M2 15c0-3 5-6 10-6s10 3 10 6-5 5-10 5-10-2-10-5zm5-6 1-4m3 2 2-5m2 6 2-3'),
  avatar: icon('M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zm0 3 2 3-2 3-2-3zm0 8 2 3-2 3-2-3zM5 12l3-2 3 2-3 2zm8 0 3-2 3 2-3 2z'),
  disabled: icon('M5 5l14 14M19 5 5 19'),
};
