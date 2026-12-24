import { describe, expect, it } from 'vitest';
import { assess } from '../attacks/assess';
import { attacks } from '../attacks/catalogue';
import { suggestChange, type Suggestion } from '../attacks/next-change';
import { makePolicy } from '../testing/make-policy';
import { describeExclusions, describeSuggestion, groupPolicies, listExclusions, listSources, namePolicies } from './report-content';

const mfa = { builtInControls: ['mfa'] };
const policies = [
  makePolicy({ id: '1', displayName: 'A', grant: mfa, users: { excludeUsers: ['u1'], excludeGroups: ['g1'] } }),
  makePolicy({ id: '2', displayName: 'B', grant: mfa, state: 'disabled', users: { excludeGroups: ['g1', 'g2'] } }),
  makePolicy({ id: '3', displayName: 'Unrelated', users: { excludeUsers: ['u2'] } }),
];
const rows = assess(attacks, policies);
const spray = rows.find(({ attack }) => attack.id === 'password-spray')!.result!;

describe('the printed report', () => {
  it('lists each exclusion once, even from a policy no attack involves', () => {
    expect(listExclusions(policies)).toEqual([
      { ref: 'E1', kind: 'user', value: 'u1', policies: ['A'] },
      { ref: 'E2', kind: 'group', value: 'g1', policies: ['A', 'B'] },
      { ref: 'E3', kind: 'group', value: 'g2', policies: ['B'] },
      { ref: 'E4', kind: 'user', value: 'u2', policies: ['Unrelated'] },
    ]);
  });

  it('points from an attack to its exclusions', () => {
    expect(describeExclusions(spray, listExclusions(policies))).toBe('1 user and 2 groups (E1, E2 and E3)');
    expect(describeExclusions({ ...spray, exclusions: [] }, [])).toBe('None in the policies involved');
  });

  it('keeps every policy when it groups them by effect', () => {
    expect(groupPolicies(spray)).toEqual([
      { effect: 'requires-control', names: ['A'] },
      { effect: 'disabled', names: ['B'] },
    ]);
  });

  it('names a few policies, and uses references for a long list', () => {
    const [a, b, c] = ['A', 'B', 'C'].map((letter) => letter.repeat(70)) as [string, string, string];
    const many = [a, b, c, c].map((displayName) => makePolicy({ displayName }));
    expect(namePolicies([a, b], many)).toBe(`${a}, ${b}`);
    expect(namePolicies([a, b, c], many)).toBe(`P1, P2, ${c}`);
  });

  it('lists each source once', () => {
    const urls = listSources(rows).map(({ url }) => url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain('https://attack.mitre.org/techniques/T1110/003/');
  });
});

describe('the suggestion in words', () => {
  const describeFor = (...given: ReturnType<typeof makePolicy>[]) => describeSuggestion(suggestChange(attacks, given)!, given);
  const deviceCode = { grant: { builtInControls: ['block'] }, conditions: { authenticationFlows: { transferMethods: 'deviceCodeFlow' } } };
  const off = { state: 'disabled' as const };

  it('counts what it would stop and compares it with the other policies', () => {
    const all = makePolicy({ ...off, displayName: 'MFA', grant: mfa });
    expect(describeFor(all)).toBe('If it were on, “MFA” would stop 3 more attacks, and help in part with 1. It’s the only policy that isn’t on.');
    expect(describeFor(all, makePolicy({ ...off, ...deviceCode }))).toContain('The other policy that isn’t on would do less.');
    expect(describeFor(all, all)).toContain('“MFA” would do as much.');
  });

  it('says when it would only help in part', () => {
    expect(describeFor(makePolicy({ ...off, displayName: 'Mail', grant: mfa, applications: { includeApplications: ['Office365'] } })))
      .toContain('but only in part');
  });

  it('points to the new policies only when there are some', () => {
    const none: Suggestion = { kind: 'none', mayHelp: [], tooBroad: [] };
    expect(describeSuggestion(none, [], true)).toContain('New policies to consider');
    expect(describeSuggestion(none, [])).not.toContain('New policies to consider');
  });

  it('explains why there’s nothing to turn on', () => {
    expect(describeFor(makePolicy({ grant: mfa }))).toContain('already on');
    expect(describeFor(makePolicy({ ...off, displayName: 'Lockdown', grant: { builtInControls: ['block'] } })))
      .toContain('“Lockdown” would block nearly every sign-in');
  });
});
