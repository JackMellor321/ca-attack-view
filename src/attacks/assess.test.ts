import { describe, expect, it } from 'vitest';
import type { AttackResult } from '../model/result';
import { attacks as catalogue, type Attack } from './catalogue';
import { assess, countResults, headline } from './assess';

const result = (over: Partial<AttackResult> = {}): AttackResult =>
  ({
    attackId: 'a', result: 'gets-through', reason: '', policies: [], exclusions: [],
    cannotVerify: [], fix: '', sources: [], lastChecked: '2026-12-23', ...over,
  }) as AttackResult;

const attack = (over: Partial<Attack> = {}): Attack => ({
  id: 'a', name: 'A', how: '', techniques: [], detection: catalogue[0]!.detection, rule: null, ...over,
});

describe('assess', () => {
  it('uses the rule when there is one', () => {
    const [row] = assess([attack({ rule: () => result({ result: 'blocked' }) })], [], { a: result() });
    expect(row).toMatchObject({ status: 'assessed', result: { result: 'blocked' } });
  });

  it('labels an example as an example', () => {
    expect(assess([attack()], [], { a: result() })[0]?.status).toBe('example');
  });

  it('never shows an example result for an uploaded export', () => {
    expect(assess([attack()], [], null)[0]).toMatchObject({ status: 'not-built', result: null });
  });

  it('reports a rule that crashes instead of guessing', () => {
    const rule = () => { throw new Error('bug'); };
    expect(assess([attack({ rule })], [], { a: result() })[0]).toMatchObject({ status: 'failed', result: null });
  });

  it('puts the worst results first and unbuilt attacks last', () => {
    const attacks = ['blocked', 'partial', 'gets-through', 'cant-tell'].map((kind) =>
      attack({ id: kind, rule: () => result({ result: kind } as Partial<AttackResult>) }));
    const order = assess([attack({ id: 'none' }), ...attacks], [], null).map((row) => row.attack.id);
    expect(order).toEqual(['gets-through', 'cant-tell', 'partial', 'blocked', 'none']);
  });
});

describe('headline', () => {
  const rows = (...kinds: string[]) =>
    assess(kinds.map((kind, i) => attack({ id: `${i}`, rule: () => result({ result: kind } as Partial<AttackResult>) })), [], null);

  it.each([
    [['gets-through', 'partial'], '1 of 2 attacks gets through'],
    [['gets-through', 'gets-through'], '2 of 2 attacks get through'],
    [['partial', 'blocked'], 'No attack gets straight through, but 1 is only partly stopped'],
    [['cant-tell', 'blocked'], 'This export can’t settle 1 of 2 attacks'],
    [['blocked', 'blocked'], 'All 2 attacks are blocked'],
  ])('summarises %j', (kinds, expected) => {
    expect(headline(rows(...kinds))).toBe(expected);
  });

  it('does not claim anything when no rule has run', () => {
    expect(headline(assess([attack()], [], null))).toBe('Your policies are loaded');
  });

  it('counts each result', () => {
    expect(countResults(rows('partial', 'partial', 'blocked'))).toEqual({
      'gets-through': 0, partial: 2, 'cant-tell': 0, blocked: 1,
    });
  });
});
