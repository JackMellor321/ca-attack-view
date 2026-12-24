import { describe, expect, it } from 'vitest';
import type { Policy } from '../model/policy';
import { parseExport } from '../model/parse-export';
import { samples } from '../samples/samples';
import { makePolicy } from '../testing/make-policy';
import { attacks } from './catalogue';
import { newPolicies, planNewPolicies } from './new-policies';

const mfa = { grant: { builtInControls: ['mfa'] } };
const deviceCode = {
  displayName: 'Device code', grant: { builtInControls: ['block'] }, conditions: { authenticationFlows: { transferMethods: 'deviceCodeFlow' } },
};
const plan = (...policies: Policy[]) => planNewPolicies(attacks, policies);
const names = (...policies: Policy[]) => plan(...policies).add.map(({ suggestion }) => suggestion.name);
const kind = (result: { result: string; partialReason?: string }) => result.partialReason ?? result.result;

describe('new policies', () => {
  it('suggests every one for an empty export, each tied to an attack it improves', () => {
    const { add, turnOn } = plan();
    expect(add.map(({ suggestion }) => suggestion)).toEqual(newPolicies);
    expect(turnOn).toEqual([]);
    for (const { moves } of add) expect(moves.length).toBeGreaterThan(0);
  });

  it('would leave only token replay and app secrets open if all were added', () => {
    const all = newPolicies.map(({ policy }) => policy);
    const left = attacks.filter(({ rule }) => !['blocked', 'exclusions-only'].includes(kind(rule(all)))).map(({ id }) => id);
    expect(left.sort()).toEqual(['stolen-app-secret', 'token-replay']);
  });

  it('suggests nothing for an attack that’s already stopped', () => {
    expect(names()).toContain('Block device code flow');
    expect(names(makePolicy(deviceCode))).not.toContain('Block device code flow');
  });

  it.each(['disabled', 'enabledForReportingButNotEnforced'] as const)('says to turn on a policy that’s %s instead of adding the same one', (state) => {
    const found = plan(makePolicy({ ...deviceCode, state }));
    expect(found.turnOn).toEqual(['Device code']);
    expect(found.add.map(({ suggestion }) => suggestion.name)).not.toContain('Block device code flow');
  });

  it('still suggests a new policy when the one that isn’t on is too narrow', () => {
    const found = plan(makePolicy({ ...deviceCode, state: 'disabled', users: { includeUsers: ['u'] } }));
    expect(found.turnOn).toEqual([]);
    expect(found.add.map(({ suggestion }) => suggestion.name)).toContain('Block device code flow');
  });

  it('never relies on a policy that blocks every sign-in', () => {
    const lockdown = makePolicy({ displayName: 'Lockdown', state: 'disabled', grant: { builtInControls: ['block'] } });
    expect(plan(lockdown).turnOn).toEqual([]);
    expect(names(lockdown)).toEqual(names());
  });

  it('shows what each adds to the ones above it', () => {
    const spray = plan().add.flatMap(({ moves }) => moves.filter(({ attack }) => attack.id === 'password-spray'));
    expect(spray.map(({ from, to }) => [kind(from), kind(to)])).toEqual([['gets-through', 'coverage-gap'], ['coverage-gap', 'exclusions-only']]);
  });

  it('settles an attack the export can’t answer for', () => {
    const pilot = makePolicy({ ...mfa, users: { includeUsers: [], includeGroups: ['g'] } });
    expect(names(pilot)).toContain('Require MFA for all users');
  });
});

describe.each(newPolicies)('$name', ({ policy, licence, before, source, leavesOut }) => {
  it('leaves out emergency access, and never claims more than Partial', () => {
    if (!policy.conditions.clientApplications) {
      expect(leavesOut).toContain('emergency access');
      expect(policy.conditions.users!.excludeGroups).toHaveLength(1);
    }
    for (const { rule } of attacks) expect(rule([policy]).result).not.toBe('blocked');
  });

  it('has a licence, a first step and a Microsoft Learn source', () => {
    expect(licence).toMatch(/^Microsoft Entra/);
    expect(before).not.toBe('');
    expect(source.url).toMatch(/^https:\/\/learn\.microsoft\.com\//);
  });
});

/** Worked out by reading each sample's policies. */
const expected = {
  weak: { turnOn: ['Block old mail apps', 'MFA for everyone - TEST'], count: 6 },
  sme: { turnOn: ['CA004 Block device code flow'], count: 5 },
  strong: { turnOn: [], count: 2 },
};

it.each(samples)('the $id sample gets the expected plan', ({ id, data }) => {
  const outcome = parseExport(JSON.stringify(data));
  if (!outcome.ok) throw new Error(outcome.error);
  const { turnOn, add } = plan(...outcome.policies);
  expect({ turnOn, count: add.length }).toEqual(expected[id]);
});
