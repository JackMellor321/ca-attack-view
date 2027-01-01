import { describe, expect, it } from 'vitest';
import { makePolicy } from '../testing/make-policy';
import { recommendedAdminRoles, adminRoles } from '../rules/admin-compromise';
import { ROLE_NAMES } from './entra-names';
import { describeApps, describeDemand, describeWho } from './describe-policy';

describe('describeWho', () => {
  it('names all users', () => {
    expect(describeWho(makePolicy())).toBe('All users');
  });

  it('always shows exclusions', () => {
    const policy = makePolicy({ users: { excludeGroups: ['a', 'b'], excludeUsers: ['c'] } });
    expect(describeWho(policy)).toBe('All users, except 1 user and 2 groups');
  });

  it('counts what it cannot name', () => {
    const policy = makePolicy({ users: { includeUsers: [], includeRoles: ['a'], includeGroups: ['b', 'c'] } });
    expect(describeWho(policy)).toBe('2 groups and 1 role');
  });

  it('names a few built-in roles, and counts a long list', () => {
    const sync = 'd29b2b05-8046-44ba-8758-1e26182fcf32';
    expect(describeWho(makePolicy({ users: { excludeRoles: [sync, 'custom'] } })))
      .toBe('All users, except the Directory Synchronization Accounts role and 1 role');
    expect(describeWho(makePolicy({ users: { includeUsers: [], includeRoles: [sync] } }))).toMatch(/^The .+ role$/);
    expect(describeWho(makePolicy({ users: { includeUsers: [], includeRoles: recommendedAdminRoles } }))).toBe('14 roles');
  });

  it('recognises guests', () => {
    const guests = { guestOrExternalUserTypes: 'b2bCollaborationGuest', externalTenants: null };
    const policy = makePolicy({ users: { includeUsers: [], includeGuestsOrExternalUsers: guests } });
    expect(describeWho(policy)).toBe('Some guest or external users');
  });

  it('does not call a service principal policy a user policy', () => {
    const policy = makePolicy({ users: { includeUsers: ['None'] }, conditions: {
      clientApplications: { includeServicePrincipals: ['ServicePrincipalsInMyTenant'], excludeServicePrincipals: ['x'], servicePrincipalFilter: null },
    } });
    expect(describeWho(policy)).toBe('All your service principals, except 1 service principal');
  });
});

describe('describeApps', () => {
  it('names all apps with exclusions', () => {
    expect(describeApps(makePolicy({ applications: { excludeApplications: ['a'] } }))).toBe('All apps, except 1 app');
  });

  it('names Microsoft app groups', () => {
    const policy = makePolicy({ applications: { includeApplications: ['Office365', 'x'] } });
    expect(describeApps(policy)).toBe('Office 365 and 1 app');
  });

  it('names Microsoft’s own apps', () => {
    const policy = makePolicy({ applications: { excludeApplications: ['d4ebce55-015a-49b5-a083-c84d1797ae8c', 'x'] } });
    expect(describeApps(policy)).toBe('All apps, except Microsoft Intune Enrollment and 1 app');
  });

  it('names user actions', () => {
    const policy = makePolicy({
      applications: { includeApplications: [], includeUserActions: ['urn:user:registersecurityinfo'] },
    });
    expect(describeApps(policy)).toBe('Registering security info');
  });
});

describe('describeDemand', () => {
  it('shows an unknown control as exported, even one named like a built-in property', () => {
    expect(describeDemand(makePolicy({ grant: { builtInControls: ['constructor'] } }))).toBe('Requires constructor');
  });

  it('says when access is blocked', () => {
    expect(describeDemand(makePolicy({ grant: { builtInControls: ['block'] } }))).toBe('Blocks access');
  });

  it('joins alternatives with or', () => {
    const policy = makePolicy({ grant: { builtInControls: ['mfa', 'compliantDevice'] } });
    expect(describeDemand(policy)).toBe('Requires MFA or a compliant device');
  });

  it('joins requirements with and', () => {
    const policy = makePolicy({ grant: { operator: 'AND', builtInControls: ['mfa', 'compliantDevice'] } });
    expect(describeDemand(policy)).toBe('Requires MFA and a compliant device');
  });

  it('says when a policy demands nothing at sign-in', () => {
    expect(describeDemand(makePolicy())).toBe('Session controls only');
  });
});

it('uses the same role names as the admin rule', () => {
  for (const [id, name] of Object.entries(adminRoles)) expect(ROLE_NAMES.get(id)).toBe(name);
});
