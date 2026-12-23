import { describe, expect, it } from 'vitest';
import { makePolicy } from '../testing/make-policy';
import { assess } from './assess';
import { attacks } from './catalogue';
import { changedResults, listChanges, withTrial } from './trial';

const block = { grant: { builtInControls: ['block'] } };
const policies = [
  makePolicy({ ...block, displayName: 'Same name', state: 'enabledForReportingButNotEnforced' }),
  makePolicy({ ...block, displayName: 'Same name', state: 'disabled' }),
];

describe('a trial', () => {
  it('changes only the chosen policy, even when two share a name and ID', () => {
    const tried = withTrial(policies, { 1: 'enabled' });
    expect(tried.map(({ state }) => state)).toEqual(['enabledForReportingButNotEnforced', 'enabled']);
    expect(policies[1]!.state).toBe('disabled');
  });

  it('lists each change with the real state, and drops one that was put back', () => {
    expect(listChanges(policies, { 0: 'enabledForReportingButNotEnforced', 1: 'enabled' }))
      .toEqual([{ index: 1, name: 'Same name', from: 'disabled', to: 'enabled' }]);
  });

  it('finds every result that changed, and what it was', () => {
    const before = assess(attacks, policies);
    const after = assess(attacks, withTrial(policies, { 0: 'enabled' }));
    const changed = changedResults(before, after);
    expect(changed.get('password-spray')).toMatchObject({ result: 'gets-through' });
    expect(changed.has('stolen-app-secret')).toBe(false);
    expect(changedResults(before, before).size).toBe(0);
  });

  it('counts a different kind of Partial as a change', () => {
    const mfa = { grant: { builtInControls: ['mfa'] }, displayName: 'MFA' };
    const pair = [
      makePolicy({ ...mfa, users: { excludeGroups: ['g'] }, conditions: { clientAppTypes: ['browser', 'mobileAppsAndDesktopClients'] } }),
      makePolicy({ ...block, state: 'disabled', conditions: { clientAppTypes: ['exchangeActiveSync', 'other'] } }),
    ];
    const changed = changedResults(assess(attacks, pair), assess(attacks, withTrial(pair, { 1: 'enabled' })));
    expect(changed.get('password-spray')).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });
});
