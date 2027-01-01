import { describe, expect, it } from 'vitest';
import { knownGroups } from '../testing/make-group';
import { makePolicy } from '../testing/make-policy';
import { recommendedAdminRoles, adminRoles } from '../rules/admin-compromise';
import { ROLE_NAMES } from './entra-names';
import { describeApps, describeDemand, describeEffect, describeWho } from './describe-policy';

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

describe('groups the groups file lists', () => {
  const groups = knownGroups({ a: 12, b: 0, c: null, d: 1 });
  const who = (includeGroups: string[], excludeGroups: string[] = []) =>
    describeWho(makePolicy({ users: { includeUsers: [], includeGroups, excludeGroups, groups } }));
  it.each([
    [who(['a', 'B']), 'The “Name of a” group (12 users) and the “Name of b” group (no users)'],
    [who(['c'], ['d']), 'The “Name of c” group, except the “Name of d” group (1 user)'],
    [who(['a', 'gone']), 'The “Name of a” group (12 users) and 1 group'],
    [who(['a', 'b', 'c', 'd']), '4 groups'],
  ])('%s', (text, expected) => expect(text).toBe(expected));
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

describe('describeEffect', () => {
  const block = (conditions: NonNullable<Parameters<typeof makePolicy>[0]>['conditions']) => describeEffect(makePolicy({ grant: { builtInControls: ['block'] }, conditions }));

  it('adds nothing when a policy applies to every sign-in', () => {
    expect(block({ clientAppTypes: ['all'], platforms: { includePlatforms: ['all'], excludePlatforms: [] }, locations: { includeLocations: ['All'], excludeLocations: [] } })).toBe('Blocks access');
    expect(block({ clientAppTypes: ['browser', 'mobileAppsAndDesktopClients', 'exchangeActiveSync', 'other'] })).toBe('Blocks access');
    expect(block({ authenticationFlows: { transferMethods: 'none' } })).toBe('Blocks access');
  });

  it.each([
    [{ authenticationFlows: { transferMethods: 'deviceCodeFlow' } }, 'Only for device code sign-in'],
    [{ authenticationFlows: { transferMethods: 'deviceCodeFlow,authenticationTransfer' } }, 'Only for device code sign-in and authentication transfer'],
    [{ clientAppTypes: ['exchangeActiveSync', 'other'] }, 'Only for legacy authentication'],
    [{ clientAppTypes: ['browser'] }, 'Only for browsers'],
    [{ platforms: { includePlatforms: ['all'], excludePlatforms: ['windows', 'macOS'] } }, 'Not on Windows and macOS'],
    [{ platforms: { includePlatforms: ['android', 'iOS'], excludePlatforms: [] } }, 'Only on Android and iOS'],
    [{ locations: { includeLocations: ['All'], excludeLocations: ['AllTrusted', 'a'] } }, 'Only for sign-ins from outside trusted locations and 1 named location'],
    [{ locations: { includeLocations: ['a', 'b'], excludeLocations: [] } }, 'Only for sign-ins from 2 named locations'],
    [{ signInRiskLevels: ['medium', 'high'] }, 'Only when sign-in risk is medium or high'],
    [{ userRiskLevels: ['high'] }, 'Only when user risk is high'],
    [{ insiderRiskLevels: 'elevated' }, 'Only when insider risk is elevated'],
    [{ devices: { deviceFilter: { mode: 'exclude', rule: 'x' } } }, 'Not for devices matching a filter'],
  ] as const)('names what narrows it: %j', (conditions, text) => {
    expect(block(structuredClone(conditions) as Parameters<typeof block>[0])).toBe(`Blocks access. ${text}`);
  });
});

it('uses the same role names as the admin rule', () => {
  for (const [id, name] of Object.entries(adminRoles)) expect(ROLE_NAMES.get(id)).toBe(name);
});
