import { describe, expect, it } from 'vitest';
import { resolveHint } from './controlHint';

const silent = { hint: () => null };
const sinking = { hint: () => 'Sink' };

describe('control hint', () => {
  it('takes the first module with something to say', () => {
    expect(resolveHint('slide', [{}, silent, sinking], { slide: 'Drop' })).toBe('Sink');
  });

  it('falls back to the movement state', () => {
    expect(resolveHint('slide', [silent], { slide: 'Drop' })).toBe('Drop');
  });

  it('falls back to the usual job', () => {
    expect(resolveHint('slide', [silent], { sprintDodge: 'Roll' })).toBe('Slide');
    expect(resolveHint('sprintDodge', [])).toBe('Sprint / Roll');
  });
});
