// Param schema helpers (docs/tuning-and-debug.md §1).

export type Applies = 'live' | 'next-action' | 'rebuild' | 'reload';
export type TuningValue = number | boolean | string;

export interface ParamOpts {
  hint?: string;
  applies?: Applies;
}

interface ParamBase {
  label: string;
  hint?: string;
  applies: Applies;
}

export interface NumberParam extends ParamBase {
  kind: 'num' | 'int';
  def: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

export interface BoolParam extends ParamBase {
  kind: 'bool';
  def: boolean;
}

export interface ChoiceParam<T extends string = string> extends ParamBase {
  kind: 'choice';
  def: T;
  options: readonly T[];
}

export type ParamDef = NumberParam | BoolParam | ChoiceParam;
export type ParamMap = Record<string, ParamDef>;

export interface SectionDef<P extends ParamMap = ParamMap> {
  id: string;
  label: string;
  scope: 'fighter' | 'common';
  order: number;
  collapsed: boolean;
  params: P;
}

type ValueOf<D> = D extends BoolParam ? boolean : D extends ChoiceParam<infer T> ? T : number;
export type SectionValues<S> =
  S extends SectionDef<infer P> ? { -readonly [K in keyof P]: ValueOf<P[K]> } : never;

export function num(
  label: string, def: number, min: number, max: number, step: number,
  unit?: string, opts: ParamOpts = {},
): NumberParam {
  const applies = opts.applies ?? 'live';
  return { kind: 'num', label, def, min, max, step, unit, hint: opts.hint, applies };
}

export function int(
  label: string, def: number, min: number, max: number,
  unit?: string, opts: ParamOpts = {},
): NumberParam {
  const applies = opts.applies ?? 'live';
  return { kind: 'int', label, def, min, max, step: 1, unit, hint: opts.hint, applies };
}

export function bool(label: string, def: boolean, opts: ParamOpts = {}): BoolParam {
  return { kind: 'bool', label, def, hint: opts.hint, applies: opts.applies ?? 'live' };
}

export function choice<const T extends string>(
  label: string, def: NoInfer<T>, options: readonly T[], opts: ParamOpts = {},
): ChoiceParam<T> {
  return { kind: 'choice', label, def, options, hint: opts.hint, applies: opts.applies ?? 'live' };
}

export function defineSection<P extends ParamMap>(section: SectionDef<P>): SectionDef<P> {
  return section;
}

/**
 * Validates a raw value against its param: clamps numbers, rounds ints.
 * Returns undefined when the value must be rejected.
 */
export function coerce(param: ParamDef, raw: unknown): TuningValue | undefined {
  switch (param.kind) {
    case 'num':
    case 'int': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
      // 6 decimals hides float noise from sliders and preset multipliers.
      const value = param.kind === 'int' ? Math.round(raw) : Math.round(raw * 1e6) / 1e6;
      return Math.min(param.max, Math.max(param.min, value));
    }
    case 'bool':
      return typeof raw === 'boolean' ? raw : undefined;
    case 'choice':
      return typeof raw === 'string' && param.options.includes(raw) ? raw : undefined;
  }
}
