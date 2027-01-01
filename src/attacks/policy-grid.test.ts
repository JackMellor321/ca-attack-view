import { describe, expect, it, vi } from 'vitest';
import type { Policy } from '../model/policy';
import { parseExport } from '../model/parse-export';
import { samples } from '../samples/samples';
import { makePolicy } from '../testing/make-policy';
import { assess, resultKinds } from './assess';
import { attacks, type Attack } from './catalogue';
import { buildGrid, sortByWork } from './policy-grid';

const gridOf = (policies: Policy[], list = attacks) => buildGrid(assess(list, policies), policies);

function marksOf(policy: Policy): Record<string, string> {
  const { attacks, rows } = gridOf([policy]);
  return Object.fromEntries(attacks.map(({ attack }, index) => [attack.id, rows[0]!.marks[index]!]));
}

const blockLegacy = { conditions: { clientAppTypes: ['exchangeActiveSync' as const, 'other' as const] }, grant: { builtInControls: ['block'] } };
const mfa = { grant: { builtInControls: ['mfa'] } };

describe('a policy’s marks', () => {
  it('say what it stops by itself', () => {
    expect(marksOf(makePolicy(blockLegacy))).toMatchObject({ 'legacy-authentication': 'stops', 'device-code-phishing': 'none', 'guest-access': 'none' });
  });

  it('count closing a lesser way in as helping in part', () => {
    expect(marksOf(makePolicy(blockLegacy))['password-spray']).toBe('in-part');
  });

  it('never call a policy with an exclusion a full stop', () => {
    expect(marksOf(makePolicy({ ...mfa, users: { excludeGroups: ['g'] } }))['password-spray']).toBe('stops-except');
  });

  it('leave out ordinary MFA for attacks that get around it', () => {
    expect(marksOf(makePolicy(mfa))).toMatchObject({ 'password-spray': 'stops', 'adversary-in-the-middle': 'none', 'admin-compromise': 'in-part' });
  });

  it('say when the export can’t show whether it helps', () => {
    expect(marksOf(makePolicy({ ...mfa, users: { includeUsers: [], includeGroups: ['g'] } }))['password-spray']).toBe('unclear');
  });

  it('never say a block by location helps when only its ID is known', () => {
    const block = { ...blockLegacy, conditions: { locations: { includeLocations: ['All'], excludeLocations: ['somewhere'] } } };
    const marks = Object.values(marksOf(makePolicy(block)));
    expect(new Set(marks)).toEqual(new Set(['unclear', 'none']));
    expect(marksOf(makePolicy(block))['token-replay']).toBe('unclear');
  });

  it('don’t blame a policy for what no export can show about stolen tokens', () => {
    expect(marksOf(makePolicy(mfa))['token-replay']).toBe('none');
    expect(marksOf(makePolicy({ sessionControls: { secureSignInSession: { isEnabled: true } } }))['token-replay']).toBe('in-part');
  });

  it.each(['disabled', 'enabledForReportingButNotEnforced'] as const)('show what a %s policy would do, but not in the real result', (state) => {
    const policy = makePolicy({ ...mfa, state });
    const grid = gridOf([policy]);
    const spray = grid.attacks.findIndex(({ attack }) => attack.id === 'password-spray');
    expect(grid.rows[0]).toMatchObject({ policy: { state } });
    expect(grid.rows[0]!.marks[spray]).toBe('stops');
    expect(grid.attacks[spray]!.result.result).toBe('gets-through');
  });
});

describe('a rule that fails', () => {
  const broken = (rule: Attack['rule']): Attack => ({ ...attacks[0]!, id: 'broken', rule });

  it('leaves its attack out when there’s no result', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(gridOf([makePolicy()], [broken(() => { throw new Error(); }), attacks[1]!]).attacks).toHaveLength(1);
  });
  it('gives no answer for the policy it fails on', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const rule: Attack['rule'] = (policies) => {
      if (policies.length === 1) throw new Error();
      return attacks[0]!.rule(policies);
    };
    expect(gridOf([makePolicy(), makePolicy()], [broken(rule)]).rows.map(({ marks }) => marks)).toEqual([['unclear'], ['unclear']]);
  });
});

describe('sorting policies by work', () => {
  it('finds the busiest and the idle, and ignores any that aren’t on', () => {
    const [everyone, idle, off] = [
      makePolicy({ ...mfa, displayName: 'MFA' }), makePolicy({ displayName: 'Nothing' }), makePolicy({ displayName: 'Off', state: 'disabled' }),
    ];
    const work = sortByWork(gridOf([everyone!, idle!, off!]));
    expect(work.busiest.map(({ displayName }) => displayName)).toEqual(['MFA']);
    expect(work.idle.map(({ displayName }) => displayName)).toEqual(['Nothing']);
  });
});

describe.each(samples)('the $id sample', (sample) => {
  const outcome = parseExport(JSON.stringify(sample.data));
  if (!outcome.ok) throw new Error(outcome.error);
  const { attacks: columns, rows } = gridOf(outcome.policies);
  const on = rows.filter(({ policy }) => policy.state === 'enabled');

  it('never marks a policy that’s on as doing more than the real result', () => {
    const most = { stops: 'blocked', 'stops-except': 'partial', 'in-part': 'gets-through', unclear: 'gets-through', none: 'gets-through' } as const;
    columns.forEach(({ result }, index) => {
      for (const { marks } of on) expect(resultKinds.indexOf(result.result)).toBeGreaterThanOrEqual(resultKinds.indexOf(most[marks[index]!]));
    });
  });

  it('has a policy doing something for every attack that’s stopped, even in part', () => {
    columns.forEach(({ result }, index) => {
      if (result.result === 'blocked' || result.result === 'partial') expect(on.some(({ marks }) => marks[index] !== 'none')).toBe(true);
    });
  });
});
