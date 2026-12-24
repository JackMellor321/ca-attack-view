import { describe, expect, it } from 'vitest';
import type { AttackRule } from '../model/result';
import type { GrantControls } from '../model/policy';
import { recommendedAdminRoles } from './admin-compromise';
import { attacks } from '../attacks/catalogue';
import { makePolicy } from '../testing/make-policy';

type Options = NonNullable<Parameters<typeof makePolicy>[0]>;

const group = '11111111-1111-4111-8111-111111111111';
const otherGroup = '22222222-2222-4222-8222-222222222222';
const user = '33333333-3333-4333-8333-333333333333';
const otherUser = '44444444-4444-4444-8444-444444444444';
const app = '55555555-5555-4555-8555-555555555555';

const rule = (id: string): AttackRule => attacks.find((attack) => attack.id === id)!.rule;
const strength = (...allowedCombinations: string[]): Partial<GrantControls> => ({
  authenticationStrength: { id: 's', displayName: 'Phishing-resistant MFA', allowedCombinations },
});
const block: Options = { grant: { builtInControls: ['block'] } };
const mfa: Options = { grant: { builtInControls: ['mfa'] } };
const device: Options = { grant: { builtInControls: ['compliantDevice'] } };
const resistant: Options = { grant: strength('fido2', 'windowsHelloForBusiness', 'x509CertificateMultiFactor') };
const blockDeviceCode: Options = {
  ...block, conditions: { authenticationFlows: { transferMethods: 'deviceCodeFlow' } },
};

const servicePrincipals = (include = ['ServicePrincipalsInMyTenant'], exclude: string[] = []) =>
  ({ includeServicePrincipals: include, excludeServicePrincipals: exclude, servicePrincipalFilter: null });
const registerInfo = { includeApplications: [], includeUserActions: ['urn:user:registersecurityinfo'] };
const registerDevice = { includeApplications: [], includeUserActions: ['urn:user:registerdevice'] };

/** The control Microsoft recommends for each attack that a policy can fully stop. */
const recommended: [string, Options][] = [
  ['password-spray', mfa],
  ['legacy-authentication', { ...block, conditions: { clientAppTypes: ['exchangeActiveSync', 'other'] } }],
  ['adversary-in-the-middle', resistant],
  ['device-code-phishing', blockDeviceCode],
  ['admin-compromise', { ...resistant, users: { includeUsers: [], includeRoles: recommendedAdminRoles } }],
  ['unmanaged-device', device],
  ['guest-access', mfa],
];

describe.each(recommended)('%s', (id, options) => {
  const assess = rule(id);
  const policy = (over: Options = {}) =>
    makePolicy({ displayName: 'P', ...options, ...over, users: { ...options.users, ...over.users } });

  it('is Blocked by the recommended policy', () => {
    expect(assess([policy()])).toMatchObject({ attackId: id, result: 'blocked' });
  });

  it('Gets through with no policies, and mentions security defaults', () => {
    const result = assess([]);
    expect(result).toMatchObject({ result: 'gets-through', policies: [], exclusions: [] });
    expect(result.cannotVerify.join(' ')).toContain('ecurity defaults');
  });

  it('Gets through when the policy is report-only', () => {
    expect(assess([policy({ state: 'enabledForReportingButNotEnforced' })])).toMatchObject({
      result: 'gets-through', policies: [{ name: 'P', effect: 'report-only' }],
    });
  });

  it('Gets through when the policy is disabled', () => {
    expect(assess([policy({ state: 'disabled' })])).toMatchObject({
      result: 'gets-through', policies: [{ name: 'P', effect: 'disabled' }],
    });
  });

  it('is Partial when a group is excluded, and shows it', () => {
    expect(assess([policy({ users: { excludeGroups: [group] } })])).toMatchObject({
      result: 'partial',
      partialReason: 'exclusions-only',
      exclusions: [{ policyName: 'P', kind: 'group', value: group }],
    });
  });

  it('is Partial when an app is excluded, and shows it', () => {
    expect(assess([policy({ applications: { excludeApplications: [app] } })])).toMatchObject({
      result: 'partial',
      partialReason: 'exclusions-only',
      exclusions: [{ policyName: 'P', kind: 'application', value: app }],
    });
  });

  it('is Partial when the policy covers only some apps', () => {
    expect(assess([policy({ applications: { includeApplications: ['Office365'] } })])).toMatchObject({
      result: 'partial', partialReason: 'coverage-gap',
    });
  });

  it('is Partial when trusted locations are left out', () => {
    const locations = { includeLocations: ['All'], excludeLocations: ['AllTrusted'] };
    expect(assess([policy({ conditions: { ...options.conditions, locations } })])).toMatchObject({
      result: 'partial', partialReason: 'coverage-gap',
    });
  });

  it("is Can't tell when the policy applies only at high risk", () => {
    expect(assess([policy({ conditions: { ...options.conditions, signInRiskLevels: ['high'] } })]).result).toBe('cant-tell');
  });

  it('is Blocked when every risk level is selected', () => {
    const signInRiskLevels = ['none', 'low', 'medium', 'high'];
    expect(assess([policy({ conditions: { ...options.conditions, signInRiskLevels } })]).result).toBe('blocked');
  });

  it("is Can't tell when a device filter decides who is covered", () => {
    const devices = { deviceFilter: { mode: 'exclude' as const, rule: 'device.isCompliant -eq True' } };
    expect(assess([policy({ conditions: { ...options.conditions, devices } })]).result).toBe('cant-tell');
  });

  it("is Can't tell when a setting couldn't be read", () => {
    expect(assess([policy({ uncertainSettings: ['conditions.moonPhase'] })]).result).toBe('cant-tell');
  });

  it('stays Blocked when a second policy has a setting that couldn’t be read', () => {
    expect(assess([policy(), policy({ id: '2', uncertainSettings: ['conditions.moonPhase'] })]).result).toBe('blocked');
  });

  it('ignores policies for service principals', () => {
    const conditions = { ...options.conditions, clientApplications: servicePrincipals() };
    expect(assess([policy({ conditions })]).result).toBe('gets-through');
  });

  it('is Blocked by a policy that blocks everything', () => {
    expect(assess([makePolicy(block)]).result).toBe('blocked');
  });

  it('gives a reason, a fix, Learn sources and a check date', () => {
    const states = ['enabled', 'disabled', 'enabledForReportingButNotEnforced'] as const;
    for (const state of states) {
      const result = assess([policy({ state })]);
      expect(result.reason).toMatch(/\.$/);
      expect(result.fix).toMatch(/\.$/);
      expect(result.sources.length).toBeGreaterThan(0);
      for (const { url } of result.sources) expect(url).toMatch(/^https:\/\/learn\.microsoft\.com\//);
      expect(result.lastChecked).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  });
});

describe('combining policies', () => {
  const spray = rule('password-spray');

  it('two policies that exclude different users leave nobody out', () => {
    const results = spray([
      makePolicy({ ...mfa, id: '1', users: { excludeUsers: [user] } }),
      makePolicy({ ...mfa, id: '2', users: { excludeUsers: [otherUser] } }),
    ]);
    expect(results.result).toBe('blocked');
  });

  it('two policies that exclude different groups may both miss the same person', () => {
    expect(spray([
      makePolicy({ ...mfa, id: '1', users: { excludeGroups: [group] } }),
      makePolicy({ ...mfa, id: '2', users: { excludeGroups: [otherGroup] } }),
    ])).toMatchObject({ result: 'partial', partialReason: 'exclusions-only' });
  });

  it('a second policy aimed at the excluded group closes the gap', () => {
    expect(spray([
      makePolicy({ ...mfa, id: '1', users: { excludeGroups: [group] } }),
      makePolicy({ ...mfa, id: '2', users: { includeUsers: [], includeGroups: [group] } }),
    ]).result).toBe('blocked');
  });

  it('a second policy aimed at the excluded app closes the gap', () => {
    expect(spray([
      makePolicy({ ...mfa, id: '1', applications: { excludeApplications: [app] } }),
      makePolicy({ ...mfa, id: '2', applications: { includeApplications: [app] } }),
    ]).result).toBe('blocked');
  });

  it('says exactly who is still left out, ignoring exclusions another policy covers', () => {
    const externalTenants = { membershipKind: 'all' };
    const result = spray([
      makePolicy({
        ...mfa, id: '1', users: {
          excludeGroups: [group],
          excludeGuestsOrExternalUsers: { guestOrExternalUserTypes: 'b2bCollaborationGuest,serviceProvider', externalTenants },
        },
      }),
      makePolicy({
        ...mfa, id: '2', users: {
          includeUsers: [], includeGuestsOrExternalUsers: { guestOrExternalUserTypes: 'b2bCollaborationGuest', externalTenants },
        },
      }),
    ]);
    expect(result).toMatchObject({ result: 'partial', partialReason: 'exclusions-only' });
    expect(result.reason).toContain('except for 1 excluded group and service provider users.');
  });

  it('a block with no exclusions is enough evidence by itself', () => {
    const result = spray([
      makePolicy({ ...block, displayName: 'Block' }),
      makePolicy({ ...mfa, id: '2', users: { excludeGroups: [group] } }),
    ]);
    expect(result).toMatchObject({ result: 'blocked', policies: [{ name: 'Block', effect: 'blocks' }], exclusions: [] });
  });

  it('a report-only policy never closes a gap', () => {
    expect(spray([
      makePolicy({ ...mfa, id: '1', users: { excludeGroups: [group] } }),
      makePolicy({ ...mfa, id: '2', state: 'enabledForReportingButNotEnforced' }),
    ]).result).toBe('partial');
  });
});

describe('password spray', () => {
  const spray = rule('password-spray');

  it('is Partial when MFA leaves legacy sign-ins out', () => {
    expect(spray([makePolicy({ ...mfa, conditions: { clientAppTypes: ['browser', 'mobileAppsAndDesktopClients'] } })]))
      .toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });

  it('Gets through when only legacy sign-ins are blocked', () => {
    expect(spray([makePolicy({ ...block, conditions: { clientAppTypes: ['exchangeActiveSync', 'other'] } })]).result)
      .toBe('gets-through');
  });

  it('is not stopped by terms of use offered as an alternative to MFA', () => {
    expect(spray([makePolicy({ grant: { builtInControls: ['mfa'], termsOfUse: ['t'] } })]).result).toBe('gets-through');
  });

  it('is stopped when MFA and terms of use are both needed', () => {
    expect(spray([makePolicy({ grant: { operator: 'AND', builtInControls: ['mfa'], termsOfUse: ['t'] } })]).result).toBe('blocked');
  });

  it('is not stopped by a custom strength that accepts a password alone', () => {
    expect(spray([makePolicy({ grant: strength('fido2', 'password') })]).result).toBe('gets-through');
  });

  it("is Can't tell with a third-party control", () => {
    expect(spray([makePolicy({ grant: { customAuthenticationFactors: ['Duo'] } })]).result).toBe('cant-tell');
  });
});

describe('adversary-in-the-middle phishing', () => {
  const aitm = rule('adversary-in-the-middle');

  it('gets past ordinary MFA, and names the policy that falls short', () => {
    expect(aitm([makePolicy({ ...mfa, displayName: 'MFA' })])).toMatchObject({
      result: 'gets-through', policies: [{ name: 'MFA', effect: 'not-enough' }],
    });
  });

  it('is judged by the methods a strength allows, not its name', () => {
    expect(aitm([makePolicy({ grant: strength('fido2', 'password,microsoftAuthenticatorPush') })]).result).toBe('gets-through');
  });

  it("is Can't tell when the export leaves out a strength's methods", () => {
    expect(aitm([makePolicy({ grant: strength() })]).result).toBe('cant-tell');
  });

  it('is Blocked by a compliant device, but not by “MFA or compliant device”', () => {
    expect(aitm([makePolicy(device)]).result).toBe('blocked');
    expect(aitm([makePolicy({ grant: { builtInControls: ['mfa', 'compliantDevice'] } })]).result).toBe('gets-through');
    expect(aitm([makePolicy({ grant: { operator: 'AND', builtInControls: ['mfa', 'compliantDevice'] } })]).result).toBe('blocked');
  });
});

describe('device code phishing', () => {
  const deviceCode = rule('device-code-phishing');

  it('gets past MFA, even phishing-resistant MFA', () => {
    expect(deviceCode([makePolicy(mfa), makePolicy({ ...resistant, id: '2' })]).result).toBe('gets-through');
  });

  it('gets past a policy that blocks only authentication transfer', () => {
    const conditions = { authenticationFlows: { transferMethods: 'authenticationTransfer' } };
    expect(deviceCode([makePolicy({ ...block, conditions })]).result).toBe('gets-through');
  });

  it('is Blocked when both flows are blocked together', () => {
    const conditions = { authenticationFlows: { transferMethods: 'deviceCodeFlow,authenticationTransfer' } };
    expect(deviceCode([makePolicy({ ...block, conditions })]).result).toBe('blocked');
  });

  it("is Can't tell when only a managed device is required", () => {
    expect(deviceCode([makePolicy(device)]).result).toBe('cant-tell');
  });
});

describe('admin account compromise', () => {
  const admin = rule('admin-compromise');

  it('is Partial with ordinary MFA for every admin', () => {
    expect(admin([makePolicy(mfa)])).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });

  it('is Partial when some recommended roles are missing, and counts them', () => {
    const result = admin([makePolicy({ ...resistant, users: { includeUsers: [], includeRoles: recommendedAdminRoles.slice(0, 10) } })]);
    expect(result).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
    expect(result.reason).toContain('10 of the 14');
  });

  it("is Can't tell when the policy names a group of admins", () => {
    expect(admin([makePolicy({ ...resistant, users: { includeUsers: [], includeGroups: [group] } })]).result).toBe('cant-tell');
  });

  it('checks the 14 roles Microsoft recommends', () => {
    expect(new Set(recommendedAdminRoles).size).toBe(14);
  });
});

describe('unmanaged device access', () => {
  const unmanaged = rule('unmanaged-device');

  it('gets past MFA', () => {
    expect(unmanaged([makePolicy(mfa)]).result).toBe('gets-through');
  });

  it("is Can't tell when the apps set their own limits", () => {
    const result = unmanaged([makePolicy({ sessionControls: { applicationEnforcedRestrictions: { isEnabled: true } } })]);
    expect(result.result).toBe('cant-tell');
    expect(result.cannotVerify.join(' ')).toContain('SharePoint');
  });

  it('ignores app-enforced restrictions that are switched off', () => {
    expect(unmanaged([makePolicy({ sessionControls: { applicationEnforcedRestrictions: { isEnabled: false } } })]).result).toBe('gets-through');
  });
});

describe('guest access', () => {
  const guest = rule('guest-access');
  const types = ['internalGuest', 'b2bCollaborationGuest', 'b2bCollaborationMember', 'b2bDirectConnectUser', 'otherExternalUser', 'serviceProvider'];
  const everyTenant = { membershipKind: 'all' };
  const guests = (guestTypes: string[], externalTenants: unknown = everyTenant): Options => ({
    ...mfa,
    users: { includeUsers: [], includeGuestsOrExternalUsers: { guestOrExternalUserTypes: guestTypes.join(','), externalTenants } },
  });

  it('is Blocked when all six types need MFA', () => {
    expect(guest([makePolicy(guests(types))]).result).toBe('blocked');
  });

  it('is Partial when a type is missing, and names it', () => {
    const result = guest([makePolicy(guests(types.slice(0, 5)))]);
    expect(result).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
    expect(result.reason).toContain('service provider');
  });

  it('is Partial when a type is covered only at high risk', () => {
    expect(guest([
      makePolicy(guests(types.slice(0, 5))),
      makePolicy({ ...block, id: '2', conditions: { signInRiskLevels: ['high'] } }),
    ])).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });

  it('is Partial when only some partner tenants are named', () => {
    expect(guest([makePolicy(guests(types, { membershipKind: 'enumerated', members: ['t'] }))])).toMatchObject({
      result: 'partial', partialReason: 'coverage-gap',
    });
  });

  it('Gets through when guests are excluded from MFA for all users', () => {
    const result = guest([makePolicy({ ...mfa, users: { excludeUsers: ['GuestsOrExternalUsers'] } })]);
    expect(result.result).toBe('gets-through');
    expect(result.exclusions).toHaveLength(1);
  });
});

describe('stolen token replay', () => {
  const replay = rule('token-replay');
  const protection = (over: Options = {}) =>
    makePolicy({ displayName: 'P', sessionControls: { secureSignInSession: { isEnabled: true } }, ...over });

  it("is Can't tell when no policy shows token protection", () => {
    expect(replay([makePolicy(mfa)]).result).toBe('cant-tell');
    expect(replay([]).result).toBe('cant-tell');
  });

  it('is only ever Partial with token protection, because it covers so few apps', () => {
    expect(replay([protection()])).toMatchObject({
      result: 'partial', partialReason: 'coverage-gap', policies: [{ name: 'P', effect: 'requires-control' }],
    });
  });

  it.each([['disabled', 'disabled'], ['enabledForReportingButNotEnforced', 'report-only']] as const)(
    'gives no credit for a policy that is %s, but names it', (state, effect) => {
      expect(replay([protection({ state })])).toMatchObject({ result: 'gets-through', policies: [{ name: 'P', effect }] });
    },
  );

  it('shows exclusions', () => {
    expect(replay([protection({ users: { excludeGroups: [group] } })])).toMatchObject({
      result: 'partial', exclusions: [{ policyName: 'P', kind: 'group', value: group }],
    });
  });

  it('is Partial when sign-ins are blocked outside chosen locations', () => {
    const conditions = { locations: { includeLocations: ['All'], excludeLocations: ['AllTrusted'] } };
    expect(replay([makePolicy({ ...block, conditions })])).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });
});

describe.each([
  ['own-mfa-method', registerInfo, registerDevice],
  ['own-device', registerDevice, registerInfo],
])('%s', (id, action, otherAction) => {
  const assess = rule(id);
  const policy = (over: Options = {}) => makePolicy({ displayName: 'P', ...mfa, applications: action, ...over });

  it('is Blocked when the action needs MFA for everyone', () => {
    expect(assess([policy()])).toMatchObject({ attackId: id, result: 'blocked', policies: [{ name: 'P', effect: 'requires-control' }] });
  });

  it('gets past MFA for all apps, and names the policy that falls short', () => {
    expect(assess([makePolicy({ ...mfa, displayName: 'MFA' })])).toMatchObject({
      result: 'gets-through', policies: [{ name: 'MFA', effect: 'not-enough' }],
    });
    expect(assess([makePolicy(resistant)]).result).toBe('gets-through');
  });

  it('gets past a policy for the other action, or for certain apps', () => {
    expect(assess([policy({ applications: otherAction })])).toMatchObject({ result: 'gets-through', policies: [] });
    expect(assess([makePolicy({ ...block, applications: { includeApplications: ['Office365'] } })]).result).toBe('gets-through');
  });

  it('Gets through with no policies, and mentions security defaults', () => {
    const result = assess([]);
    expect(result.result).toBe('gets-through');
    expect(result.cannotVerify.join(' ')).toContain('ecurity defaults');
  });

  it.each([['disabled', 'disabled'], ['enabledForReportingButNotEnforced', 'report-only']] as const)(
    'gives no credit for a policy that is %s, but names it', (state, effect) => {
      expect(assess([policy({ state })])).toMatchObject({ result: 'gets-through', policies: [{ name: 'P', effect }] });
    },
  );

  it('is Partial when a group is excluded, and shows it', () => {
    expect(assess([policy({ users: { excludeGroups: [group] } })])).toMatchObject({
      result: 'partial', partialReason: 'exclusions-only', exclusions: [{ policyName: 'P', kind: 'group', value: group }],
    });
  });

  it('is Partial when trusted locations are left out', () => {
    const conditions = { locations: { includeLocations: ['All'], excludeLocations: ['AllTrusted'] } };
    expect(assess([policy({ conditions })])).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });

  it("is Can't tell when a setting couldn't be read, or it applies only at high risk", () => {
    expect(assess([policy({ uncertainSettings: ['conditions.moonPhase'] })]).result).toBe('cant-tell');
    expect(assess([policy({ conditions: { userRiskLevels: ['high'] } })]).result).toBe('cant-tell');
  });
});

describe('controls on all apps', () => {
  it('stop someone adding an MFA method if they need a managed device or are blocked', () => {
    expect(rule('own-mfa-method')([makePolicy(device)]).result).toBe('blocked');
    expect(rule('own-mfa-method')([makePolicy(block)]).result).toBe('blocked');
    expect(rule('own-mfa-method')([makePolicy({ grant: { builtInControls: ['mfa', 'compliantDevice'] } })]).result).toBe('gets-through');
  });

  it("don't stop someone adding a device, and a block leaves it unclear", () => {
    expect(rule('own-device')([makePolicy(device)]).result).toBe('gets-through');
    expect(rule('own-device')([makePolicy(block)]).result).toBe('cant-tell');
  });
});

describe('stolen app secret', () => {
  const stolen = rule('stolen-app-secret');
  const policy = (over: Options = {}) =>
    makePolicy({ displayName: 'P', ...block, users: { includeUsers: ['None'] }, ...over, conditions: { clientApplications: servicePrincipals(), ...over.conditions } });

  it('gets past everything aimed at people, even a full block', () => {
    expect(stolen([makePolicy(block), makePolicy({ ...mfa, id: '2' })])).toMatchObject({ result: 'gets-through', policies: [] });
  });

  it('Gets through with no policies, without suggesting security defaults would help', () => {
    const result = stolen([]);
    expect(result.result).toBe('gets-through');
    expect(result.cannotVerify.join(' ')).not.toContain('ecurity defaults');
  });

  it('is Blocked only when every service principal is blocked everywhere', () => {
    expect(stolen([policy()])).toMatchObject({ result: 'blocked', policies: [{ name: 'P', effect: 'blocks' }] });
  });

  it('is Partial with the block Microsoft describes, outside known locations', () => {
    const locations = { includeLocations: ['All'], excludeLocations: ['AllTrusted'] };
    expect(stolen([policy({ conditions: { locations } })])).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
  });

  it('is Partial when only some service principals are named', () => {
    const result = stolen([policy({ conditions: { clientApplications: servicePrincipals([app]) } })]);
    expect(result).toMatchObject({ result: 'partial', partialReason: 'coverage-gap' });
    expect(result.reason).toContain('certain service principals');
  });

  it('is Partial when a service principal is excluded, and shows it', () => {
    const excluded = policy({ conditions: { clientApplications: servicePrincipals(undefined, [app]) } });
    const result = stolen([excluded]);
    expect(result).toMatchObject({
      result: 'partial', partialReason: 'exclusions-only', exclusions: [{ policyName: 'P', kind: 'service-principal', value: app }],
    });
    expect(result.reason).toContain('except for 1 excluded service principal.');
    const second = policy({ id: '2', conditions: { clientApplications: servicePrincipals([app]) } });
    expect(stolen([excluded, second]).result).toBe('blocked');
  });

  it.each([['disabled', 'disabled'], ['enabledForReportingButNotEnforced', 'report-only']] as const)(
    'gives no credit for a policy that is %s, but names it', (state, effect) => {
      expect(stolen([policy({ state })])).toMatchObject({ result: 'gets-through', policies: [{ name: 'P', effect }] });
    },
  );

  it("is Can't tell when it depends on risk or a filter", () => {
    expect(stolen([policy({ conditions: { servicePrincipalRiskLevels: ['high'] } })]).result).toBe('cant-tell');
    const filtered = { ...servicePrincipals(), servicePrincipalFilter: { mode: 'include' as const, rule: 'x' } };
    expect(stolen([policy({ conditions: { clientApplications: filtered } })]).result).toBe('cant-tell');
  });
});

describe('policies that aren’t on', () => {
  const spray = rule('password-spray');
  const off = (over: Options = {}) => makePolicy({ ...mfa, displayName: 'P', state: 'disabled', ...over });
  const reportOnly = { state: 'enabledForReportingButNotEnforced' } as const;

  it('says so when one would stop the attack', () => {
    expect(spray([off()]).reason).toBe('The policy that would stop this is turned off.');
    expect(spray([off(reportOnly)]).reason).toBe('The policy that would stop this is in report-only mode.');
    expect(spray([off(), off({ id: '2' })]).reason).toBe('The policies that would stop this aren’t turned on.');
  });

  it('mentions exclusions that would remain', () => {
    expect(spray([off({ users: { excludeUsers: [user] } })]).reason)
      .toBe('The policy that would stop this, apart from its exclusions, is turned off.');
  });

  it('doesn’t overstate one that covers only certain users or apps', () => {
    const oneUser = off({ users: { includeUsers: [user] } });
    const oneApp = off({ id: '2', ...reportOnly, applications: { includeApplications: [app] } });
    expect(spray([oneUser]).reason).toBe('The only policy that would help is turned off, and it would help only in part.');
    expect(spray([oneUser, oneApp]).reason).toBe('2 policies would help in part, but they aren’t turned on.');
  });

  it('says it might help when the export can’t show who it covers', () => {
    expect(spray([off({ users: { includeUsers: [], includeGroups: [group] } })]).reason)
      .toBe('The only policy that might help is turned off.');
  });

  it('suggests turning on only a policy that covers everyone the attack can target', () => {
    const oneUser = off({ displayName: 'Pilot', ...reportOnly, users: { includeUsers: [user] } });
    expect(spray([oneUser]).fix).toBe('The aim is MFA for all users and all apps.');
    expect(spray([oneUser, off({ displayName: 'Everyone' })]).fix).toContain('Try “Everyone” in report-only mode');
  });
});
