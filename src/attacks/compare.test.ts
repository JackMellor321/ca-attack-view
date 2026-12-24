import { describe, expect, it, vi } from 'vitest';
import { parseExport } from '../model/parse-export';
import type { Policy } from '../model/policy';
import { sampleComparison } from '../samples/samples';
import { makePolicy } from '../testing/make-policy';
import { attacks } from './catalogue';
import { comparePolicies, isChanged, looksReversed, looksUnrelated, pairPolicies } from './compare';

const legacyClients = { clientAppTypes: ['exchangeActiveSync', 'other'] as Policy['conditions']['clientAppTypes'] };
const legacy = (options: Parameters<typeof makePolicy>[0] = {}) =>
  makePolicy({ id: 'legacy', displayName: 'Block legacy', grant: { builtInControls: ['block'] }, conditions: legacyClients, ...options });
const block = (id: string, options: Parameters<typeof makePolicy>[0] = {}) => legacy({ id, displayName: id, ...options });

const compareOne = (before: Policy[], after: Policy[], id = 'legacy-authentication') => {
  const comparison = comparePolicies(attacks, before, after);
  return { ...comparison.attacks.find(({ attack }) => attack.id === id)!, pairs: comparison.pairs };
};

describe('matching policies', () => {
  it('follows an ID through a rename', () => {
    const [before, after] = [legacy(), legacy({ displayName: 'New name' })];
    expect(pairPolicies([before], [after])).toEqual([{ before, after }]);
  });

  it('matches a policy that was made again by its name, but not if the name is shared', () => {
    const again = legacy({ id: 'new' });
    expect(pairPolicies([legacy()], [again])).toEqual([{ before: legacy(), after: again }]);
    expect(pairPolicies([legacy()], [again, legacy({ id: 'other' })])).toHaveLength(3);
  });

  it('pairs repeated IDs once each', () => {
    expect(pairPolicies([legacy(), legacy()], [legacy()])).toEqual([
      { before: legacy(), after: legacy() }, { before: legacy(), after: null },
    ]);
  });

  it('ignores the date and the order of a list', () => {
    const groups = (excludeGroups: string[], changedAt: number) => legacy({ users: { excludeGroups }, changedAt });
    expect(isChanged({ before: groups(['a', 'b'], 1), after: groups(['b', 'a'], 2) })).toBe(false);
    expect(isChanged({ before: groups(['a'], 1), after: groups(['b'], 1) })).toBe(true);
  });

  it('spots exports in the wrong order, and exports with nothing in common', () => {
    expect(looksReversed(pairPolicies([legacy({ changedAt: 2 })], [legacy({ changedAt: 1 })]))).toBe(true);
    expect(looksReversed(pairPolicies([legacy({ changedAt: 1 })], [legacy({ changedAt: 2 })]))).toBe(false);
    expect(looksReversed(pairPolicies([legacy()], [legacy({ changedAt: 2 })]))).toBe(false);
    expect(looksUnrelated(pairPolicies([block('a')], [block('b')]))).toBe(true);
    expect(looksUnrelated(pairPolicies([], [block('b')]))).toBe(false);
  });
});

describe('which way a result moved', () => {
  const states = ['enabledForReportingButNotEnforced', 'disabled'] as const;

  it.each(states)('is worse when the policy goes from on to %s', (state) => {
    expect(compareOne([legacy()], [legacy({ state })]))
      .toMatchObject({ direction: 'worse', before: { result: 'blocked' }, after: { result: 'gets-through' }, cause: { pairs: [0] } });
  });

  it.each(states)('is better when the policy goes from %s to on', (state) => {
    expect(compareOne([legacy({ state })], [legacy()])).toMatchObject({ direction: 'better', cause: { pairs: [0] } });
  });

  it('is worse when an exclusion turns Blocked into Partial', () => {
    expect(compareOne([legacy()], [legacy({ users: { excludeGroups: ['g'] } })])).toMatchObject({
      direction: 'worse',
      after: { result: 'partial', partialReason: 'exclusions-only' },
      exclusions: [{ pair: 0, change: 'added', exclusion: { kind: 'group', value: 'g' } }],
    });
  });

  it('never treats a policy that isn’t on as a change to the result', () => {
    expect(compareOne([], [legacy({ state: 'enabledForReportingButNotEnforced' })])).toMatchObject({ direction: 'same', detailChanged: true });
    expect(compareOne([legacy({ state: 'disabled' })], [])).toMatchObject({ direction: 'same' });
  });

  it('is unclear when either side is Can’t tell', () => {
    const group = legacy({ users: { includeUsers: [], includeGroups: ['g'] } });
    expect(compareOne([], [group])).toMatchObject({ direction: 'unclear', after: { result: 'cant-tell' } });
    expect(compareOne([group], [legacy()])).toMatchObject({ direction: 'unclear' });
  });

  it('is the same, with nothing to show, for identical exports', () => {
    const { attacks: rows } = comparePolicies(attacks, [legacy()], [legacy()]);
    expect(rows).toHaveLength(attacks.length);
    for (const row of rows) expect(row).toMatchObject({ direction: 'same', detailChanged: false, cause: null, exclusions: [] });
  });
});

describe('a result that stays the same', () => {
  it('still reports an excluded group being swapped', () => {
    const leaving = (group: string) => [legacy({ users: { excludeGroups: [group] } })];
    const row = compareOne(leaving('a'), leaving('b'));
    expect(row).toMatchObject({ direction: 'same', detailChanged: true, cause: { pairs: [0] } });
    expect(row.exclusions.map(({ change, exclusion }) => [change, exclusion.value])).toEqual([['added', 'b'], ['removed', 'a']]);
  });

  it('ignores exclusions from a policy that has nothing to do with the attack', () => {
    const mfa = (groups: string[]) => makePolicy({
      id: 'mfa', grant: { builtInControls: ['mfa'] }, users: { excludeGroups: groups },
      conditions: { clientAppTypes: ['browser', 'mobileAppsAndDesktopClients'] },
    });
    expect(compareOne([legacy(), mfa([])], [legacy(), mfa(['g'])])).toMatchObject({ detailChanged: false, exclusions: [] });
  });
});

describe('the cause', () => {
  const exchange = { conditions: { clientAppTypes: ['exchangeActiveSync'] as Policy['conditions']['clientAppTypes'] } };
  const other = { conditions: { clientAppTypes: ['other'] as Policy['conditions']['clientAppTypes'] } };

  it('names only the change that matters', () => {
    const row = compareOne([block('unrelated', { state: 'disabled', users: { includeUsers: ['None'] } })],
      [block('unrelated', { users: { includeUsers: ['None'] } }), legacy()]);
    expect(row.cause).toEqual({ kind: 'together', pairs: [1] });
  });

  it('names every change that would have been enough by itself', () => {
    expect(compareOne([], [block('a'), block('b')]).cause).toEqual({ kind: 'each', pairs: [0, 1] });
  });

  it('names changes that were needed together', () => {
    expect(compareOne([], [block('a', exchange), block('b', other)]).cause).toEqual({ kind: 'together', pairs: [0, 1] });
  });

  it('names both when a policy and its stand-in were both removed', () => {
    expect(compareOne([block('a'), block('b')], []).cause).toEqual({ kind: 'together', pairs: [0, 1] });
  });

  it('always gives the newer result when only the named changes are applied', () => {
    let seed = 7;
    const pick = <T>(items: readonly T[]): T => {
      seed = (seed * 48271) % 2147483647;
      return items[seed % items.length]!;
    };
    const random = (id: string) => makePolicy({
      id, displayName: id,
      state: pick(['enabled', 'enabled', 'disabled', 'enabledForReportingButNotEnforced']),
      users: pick([{}, { excludeGroups: ['g'] }, { includeUsers: [], includeGroups: ['g'] }, { includeUsers: [], includeRoles: ['r'] }]),
      applications: pick([{}, { includeApplications: ['Office365'] }, { excludeApplications: ['app'] }]),
      conditions: pick([{}, legacyClients, exchange.conditions, other.conditions, { clientAppTypes: ['browser', 'mobileAppsAndDesktopClients'] }]),
      grant: { builtInControls: [pick(['block', 'mfa', 'compliantDevice'])] },
    });
    const kind = (attackId: string, policies: Policy[]) => {
      const result = attacks.find(({ id }) => id === attackId)!.rule(policies);
      return result.result === 'partial' ? result.partialReason : result.result;
    };
    let moved = 0;
    for (let round = 0; round < 60; round += 1) {
      const tenant = () => ['a', 'b', 'c', 'd', 'e'].flatMap((id) => (pick([true, true, false]) ? [random(id)] : []));
      const [before, after] = [tenant(), tenant()];
      const { pairs, attacks: rows } = comparePolicies(attacks, before, after);
      for (const { attack, direction, cause } of rows) {
        if (direction === 'same') continue;
        moved += 1;
        expect(cause?.pairs.length).toBeGreaterThan(0);
        const sets = cause!.kind === 'each' ? cause!.pairs.map((pair) => [pair]) : [cause!.pairs];
        for (const set of sets) {
          const mixed = pairs.flatMap((pair, index) => (set.includes(index) ? pair.after : pair.before) ?? []);
          expect(kind(attack.id, mixed)).toBe(kind(attack.id, after));
        }
      }
    }
    expect(moved).toBeGreaterThan(50);
  });
});

it('leaves out an attack whose rule crashed, and says so', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const broken = { ...attacks[0]!, rule: () => { throw new Error('broken'); } };
  expect(comparePolicies([broken, attacks[1]!], [], [])).toMatchObject({ failed: [{ id: broken.id }], attacks: [{ attack: { id: attacks[1]!.id } }] });
});

it('compares two large exports without freezing the page', () => {
  const many = (state: Policy['state']) => Array.from({ length: 120 }, (_, index) => makePolicy({
    id: `p${index}`, displayName: `p${index}`, state, grant: { builtInControls: ['mfa'] },
    users: { includeUsers: [], includeGroups: [`g${index}`], excludeGroups: ['x'] },
  }));
  const start = performance.now();
  comparePolicies(attacks, many('disabled'), many('enabled'));
  comparePolicies(attacks, many('enabled'), many('disabled'));
  expect(performance.now() - start).toBeLessThan(10_000);
}, 30_000);

/** Worked out by reading the two samples, not by running the comparison. */
it('gets the results worked out by hand for the sample comparison', () => {
  const read = (data: unknown) => {
    const outcome = parseExport(JSON.stringify(data));
    if (!outcome.ok) throw new Error(outcome.error);
    expect(outcome.warnings).toEqual([]);
    return outcome.policies;
  };
  const { attacks: rows, pairs } = comparePolicies(attacks, read(sampleComparison.older.data), read(sampleComparison.newer.data));
  expect(looksReversed(pairs)).toBe(false);
  const moved = rows.filter(({ direction }) => direction !== 'same').map(({ attack, direction, cause }) =>
    [attack.id, direction, cause!.pairs.map((index) => (pairs[index]!.after ?? pairs[index]!.before)!.displayName.slice(0, 5))]);
  expect(moved).toEqual(expect.arrayContaining([
    // CA003 no longer blocks legacy sign-ins, which are also a way to use a guessed password.
    ['legacy-authentication', 'worse', ['CA003']],
    ['password-spray', 'worse', ['CA003']],
    ['device-code-phishing', 'better', ['CA004']],
    ['own-mfa-method', 'better', ['CA007']],
  ]));
  expect(moved).toHaveLength(4);
});
