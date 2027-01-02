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
  id: 'a', name: 'A', shortName: 'A', how: '', impact: '', techniques: [], steps: catalogue[0]!.steps, detection: catalogue[0]!.detection, policyCheck: catalogue[0]!.policyCheck, rule: () => result(), ...over,
});

describe('assess', () => {
  it('uses the rule', () => {
    const [row] = assess([attack({ rule: () => result({ result: 'blocked' }) })], []);
    expect(row).toMatchObject({ status: 'assessed', result: { result: 'blocked' } });
  });

  it('reports a rule that crashes instead of guessing', () => {
    const rule = () => { throw new Error('bug'); };
    expect(assess([attack({ rule })], [])[0]).toMatchObject({ status: 'failed', result: null });
  });

  it('puts the worst results first and failures last', () => {
    const attacks = ['blocked', 'partial', 'gets-through', 'cant-tell'].map((kind) =>
      attack({ id: kind, rule: () => result({ result: kind } as Partial<AttackResult>) }));
    const order = assess([attack({ id: 'none', rule: () => { throw new Error('bug'); } }), ...attacks], []).map((row) => row.attack.id);
    expect(order).toEqual(['gets-through', 'cant-tell', 'partial', 'blocked', 'none']);
  });
});

describe('headline', () => {
  const rows = (...kinds: string[]) =>
    assess(kinds.map((kind, i) => attack({ id: `${i}`, rule: () => result({ result: kind } as Partial<AttackResult>) })), []);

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
    expect(headline(assess([attack({ rule: () => { throw new Error('bug'); } })], []))).toBe('Your policies are loaded');
  });

  it('counts each result', () => {
    expect(countResults(rows('partial', 'partial', 'blocked'))).toEqual({
      'gets-through': 0, partial: 2, 'cant-tell': 0, blocked: 1,
    });
  });
});
