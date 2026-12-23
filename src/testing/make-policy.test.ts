import { describe, expect, it } from 'vitest';
import { makePolicy } from './make-policy';

describe('makePolicy', () => {
  it('starts as an enabled policy for all users, apps and client types that demands nothing', () => {
    const policy = makePolicy();
    expect(policy.state).toBe('enabled');
    expect(policy.conditions.users?.includeUsers).toEqual(['All']);
    expect(policy.conditions.applications.includeApplications).toEqual(['All']);
    expect(policy.conditions.clientAppTypes).toEqual(['all']);
    expect(policy.grantControls).toBeNull();
  });

  it('changes only the settings it is given', () => {
    const policy = makePolicy({ users: { excludeGroups: ['group-1'] } });
    expect(policy.conditions.users?.excludeGroups).toEqual(['group-1']);
    expect(policy.conditions.users?.includeUsers).toEqual(['All']);
  });

  it('fills in the rest of the grant controls', () => {
    const policy = makePolicy({ grant: { builtInControls: ['block'] } });
    expect(policy.grantControls).toEqual({
      operator: 'OR',
      builtInControls: ['block'],
      customAuthenticationFactors: [],
      termsOfUse: [],
      authenticationStrength: null,
    });
  });

  it('gives each policy its own lists', () => {
    makePolicy().conditions.users?.includeUsers.push('changed');
    expect(makePolicy().conditions.users?.includeUsers).toEqual(['All']);
  });
});
