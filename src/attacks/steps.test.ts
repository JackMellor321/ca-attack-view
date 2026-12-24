import { describe, expect, it } from 'vitest';
import { attacks } from './catalogue';

describe.each(attacks)('steps for $id', ({ steps, shortName }) => {
  it('are few and short enough to draw', () => {
    expect(steps.before.length).toBeGreaterThanOrEqual(2);
    expect(steps.before.length).toBeLessThanOrEqual(4);
    for (const { who, what } of [...steps.before, steps.after]) {
      expect(who.length).toBeLessThanOrEqual(24);
      expect(what.length).toBeLessThanOrEqual(60);
    }
    expect(shortName.length).toBeLessThanOrEqual(17);
  });

  it('show the attacker’s part', () => {
    expect(steps.before.some(({ hostile }) => hostile)).toBe(true);
  });
});
