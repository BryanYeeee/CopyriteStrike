// How a damage percent reads: its colour and its digits. Pure.

/** White, yellow, orange, red, dark red (art, not tuning). */
const STOPS: [number, [number, number, number]][] = [
  [0, [255, 255, 255]],
  [50, [255, 228, 64]],
  [100, [255, 146, 28]],
  [150, [240, 48, 40]],
  [200, [168, 12, 32]],
];

export function percentColor(percent: number): string {
  let i = 1;
  while (i < STOPS.length - 1 && percent > STOPS[i]![0]) i++;
  const [from, a] = STOPS[i - 1]!;
  const [to, b] = STOPS[i]!;
  const t = Math.min(1, Math.max(0, (percent - from) / (to - from)));
  const channel = (k: number) => Math.round(a[k]! + (b[k]! - a[k]!) * t);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

/** The big integer and the small ".x%" after it. */
export function percentDigits(percent: number): [string, string] {
  const tenths = Math.round(percent * 10);
  return [String(Math.floor(tenths / 10)), `.${tenths % 10}%`];
}
