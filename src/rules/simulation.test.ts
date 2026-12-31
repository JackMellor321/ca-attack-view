import { expect, it } from 'vitest';
import type { Policy } from '../model/policy';
import { makePolicy } from '../testing/make-policy';
import { adminCompromise, recommendedAdminRoles } from './admin-compromise';
import { adversaryInTheMiddle } from './adversary-in-the-middle';
import { guestTypes } from './coverage';
import { deviceCodePhishing } from './device-code-phishing';
import { guestAccess } from './guest-access';
import { legacyAuthentication } from './legacy-authentication';
import { ownDevice } from './own-device';
import { ownMfaMethod } from './own-mfa-method';
import { passwordSpray } from './password-spray';
import { phishedDevice } from './phished-device';
import { signInCodeTheft } from './sign-in-code-theft';
import { stolenAppSecret } from './stolen-app-secret';
import { unmanagedDevice } from './unmanaged-device';

/*
 * Checks the rules against a separate, much simpler model: make up policies and people,
 * then try sign-ins one at a time. "Blocked" is wrong if any sign-in succeeds, and
 * "Gets through" is wrong if any sign-in is stopped.
 */

interface Person { id: string; groups: string[]; roles: string[]; guest: string | null }
interface SignIn { person: Person; app: string; client: string; platform: string; location: string; risk: string; deviceCode: boolean; action?: string }

/** A seeded generator, so a failure can be repeated. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const next = random(20261223);
const chance = (probability: number) => next() < probability;
const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
const some = <T>(items: readonly T[], probability: number) => items.filter(() => chance(probability));

const people = ['u1', 'u2'];
const groups = ['g1', 'g2'];
const roles = recommendedAdminRoles.slice(0, 2);
const apps = ['a1', 'a2', 'a3'];
const actions = ['urn:user:registersecurityinfo', 'urn:user:registerdevice'];
const clients = ['browser', 'mobileAppsAndDesktopClients', 'exchangeActiveSync', 'other'] as const;

const platforms = ['android', 'iOS', 'windows', 'macOS', 'linux', 'windowsPhone', 'something new'];
type Platforms = Policy['conditions']['platforms'];

/** Two halves that cover every platform between them, as in one policy per platform and a last one for the rest. */
function splitPlatforms(): [Platforms, Platforms] {
  const named = some(platforms.slice(0, 6), 0.5);
  return [{ includePlatforms: named, excludePlatforms: [] }, { includePlatforms: ['all'], excludePlatforms: named }];
}

function randomPolicy(id: number, useActions = false, onlyOn?: Platforms): Policy {
  const everyone = chance(0.65);
  const guestTarget = (types: string[]) =>
    types.length ? { guestOrExternalUserTypes: types.join(','), externalTenants: { membershipKind: 'all' } } : null;
  return makePolicy({
    id: `${id}`,
    state: chance(0.85) ? 'enabled' : pick(['disabled', 'enabledForReportingButNotEnforced']),
    users: {
      includeUsers: everyone ? ['All'] : some(people, 0.2),
      includeGroups: everyone ? [] : some(groups, 0.3),
      includeRoles: everyone ? [] : chance(0.3) ? recommendedAdminRoles : some(roles, 0.3),
      includeGuestsOrExternalUsers: everyone ? null : guestTarget(chance(0.4) ? guestTypes : some(guestTypes, 0.3)),
      excludeUsers: some(people, 0.12),
      excludeGroups: some(groups, 0.12),
      excludeRoles: some(roles, 0.06),
      excludeGuestsOrExternalUsers: guestTarget(chance(0.8) ? [] : some(guestTypes, 0.4)),
    },
    applications: useActions && chance(0.6) ? { includeApplications: [], includeUserActions: [pick(actions)] } : {
      includeApplications: chance(0.85) ? ['All'] : some(apps, 0.5),
      excludeApplications: some(apps, 0.05),
    },
    conditions: {
      clientAppTypes: chance(0.6) ? ['all'] : some(clients, 0.6),
      platforms: onlyOn ?? (chance(0.9) ? null : pick(splitPlatforms())),
      locations: chance(0.9) ? null : { includeLocations: ['All'], excludeLocations: ['AllTrusted'] },
      signInRiskLevels: chance(0.9) ? [] : ['high'],
      authenticationFlows: chance(0.8) ? null : { transferMethods: pick(['deviceCodeFlow', 'authenticationTransfer', 'deviceCodeFlow,authenticationTransfer']) },
    },
    grant: {
      operator: pick(['AND', 'OR'] as const),
      ...pick([
        { builtInControls: ['block'] },
        { builtInControls: ['mfa'] },
        { builtInControls: ['compliantDevice'] },
        { builtInControls: ['mfa', 'compliantDevice'] },
        { builtInControls: ['mfa'], termsOfUse: ['t'] },
        { authenticationStrength: { id: 's', displayName: 'S', allowedCombinations: pick([['fido2'], ['fido2', 'password,sms']]) } },
      ]),
    },
  });
}

/** Two policies for different platforms. They often ask for the same thing, or they'd rarely cover everyone between them. */
function randomHalves(useActions: boolean): Policy[] {
  const [first, second] = splitPlatforms();
  const one = randomPolicy(10, useActions, first);
  const two = randomPolicy(11, useActions, second);
  return [one, chance(0.3) ? two : { ...one, id: '11', conditions: { ...one.conditions, platforms: second } }];
}

function randomPerson(id: string): Person {
  return {
    id,
    groups: some(groups, 0.4),
    roles: some(roles, 0.3),
    guest: chance(0.5) ? pick(guestTypes) : null,
  };
}

function applies({ state, conditions }: Policy, signIn: SignIn): boolean {
  const { person } = signIn;
  const users = conditions.users!;
  const isGuest = (target: { guestOrExternalUserTypes: string | null } | null) =>
    person.guest !== null && (target?.guestOrExternalUserTypes ?? '').split(',').includes(person.guest);
  const names = (list: string[], own: string[]) => own.some((id) => list.includes(id));

  const included = users.includeUsers.includes('All') || names(users.includeUsers, [person.id])
    || names(users.includeGroups, person.groups) || names(users.includeRoles, person.roles) || isGuest(users.includeGuestsOrExternalUsers);
  const excluded = names(users.excludeUsers, [person.id]) || names(users.excludeGroups, person.groups)
    || names(users.excludeRoles, person.roles) || isGuest(users.excludeGuestsOrExternalUsers);
  const { includeApplications, excludeApplications } = conditions.applications;
  const flows = conditions.authenticationFlows?.transferMethods;
  // Policies for all apps reach the page for adding a method, but not adding a device.
  const reached = signIn.action
    ? conditions.applications.includeUserActions.includes(signIn.action)
      || (signIn.action === actions[0] && includeApplications.includes('All'))
    : includeApplications.includes('All') || includeApplications.includes(signIn.app);

  return state === 'enabled' && included && !excluded
    && reached && !excludeApplications.includes(signIn.app)
    && (conditions.clientAppTypes.includes('all') || (conditions.clientAppTypes as string[]).includes(signIn.client))
    && (!conditions.platforms || ['all', signIn.platform].some((id) => conditions.platforms!.includePlatforms.includes(id)))
    && !conditions.platforms?.excludePlatforms.includes(signIn.platform)
    && !(conditions.locations?.excludeLocations.length && signIn.location === 'trusted')
    && (conditions.signInRiskLevels.length === 0 || conditions.signInRiskLevels.includes(signIn.risk))
    && (!flows || (signIn.deviceCode && flows.split(',').includes('deviceCodeFlow')));
}

/** `can` lists what the attacker is able to provide. */
function lets(policy: Policy, can: string[]): boolean {
  const grant = policy.grantControls!;
  const met = [
    ...grant.builtInControls.map((control) => can.includes(control)),
    ...grant.termsOfUse.map(() => true),
    ...(grant.authenticationStrength ? [grant.authenticationStrength.allowedCombinations.some((method) => can.includes(method))] : []),
  ];
  return grant.operator === 'AND' ? met.every(Boolean) : met.some(Boolean);
}

/** Someone with no MFA method gets to set one up when an app asks, so MFA on apps doesn't stop them. */
function abilities(policy: Policy, can: string[], action?: string): string[] {
  const guardsAction = action !== undefined && policy.conditions.applications.includeUserActions.includes(action);
  return action && !guardsAction ? ['mfa', 'fido2', 'password,sms'] : can;
}

const modern = clients.slice(0, 2);
const legacy = clients.slice(2);
const anyone = () => true;
const cases = [
  { name: 'password spray', rule: passwordSpray, can: [], main: modern, side: legacy, victim: anyone },
  { name: 'legacy authentication', rule: legacyAuthentication, can: [], main: legacy, side: [], victim: anyone },
  { name: 'phishing proxy', rule: adversaryInTheMiddle, can: ['mfa', 'password,sms'], main: modern, side: [], victim: anyone },
  { name: 'device code', rule: deviceCodePhishing, can: ['mfa', 'password,sms', 'fido2', 'compliantDevice'], main: modern, side: [], victim: anyone },
  { name: 'sign-in code theft', rule: signInCodeTheft, can: ['mfa', 'password,sms', 'fido2', 'compliantDevice'], main: modern, side: [], victim: anyone },
  { name: 'admin', rule: adminCompromise, can: ['mfa', 'password,sms'], main: modern, side: [], victim: ({ roles }: Person) => roles.length > 0 },
  { name: 'unmanaged device', rule: unmanagedDevice, can: ['mfa', 'password,sms', 'fido2'], main: modern, side: [], victim: anyone },
  { name: 'guest', rule: guestAccess, can: [], main: modern, side: [], victim: ({ guest }: Person) => guest !== null },
  { name: 'own MFA method', rule: ownMfaMethod, can: [], main: modern, side: [], victim: anyone, action: actions[0] },
  { name: 'own device', rule: ownDevice, can: [], main: modern.slice(1), side: [], victim: anyone, action: actions[1] },
  { name: 'phished device', rule: phishedDevice, can: ['mfa', 'password,sms'], main: modern.slice(1), side: [], victim: anyone, action: actions[1] },
];

it.each(cases)('$name: no sign-in contradicts Blocked or Gets through', ({ rule, can, main, side, victim, name, action }) => {
  const seen = { blocked: 0, 'gets-through': 0, partial: 0, 'cant-tell': 0 };
  let addedUp = 0;
  for (let round = 0; round < 1500; round += 1) {
    const policies = Array.from({ length: 1 + Math.floor(next() * 4) }, (_, i) => randomPolicy(i, action !== undefined));
    if (chance(0.5)) policies.push(...randomHalves(action !== undefined));
    const { result } = rule(policies);
    seen[result] += 1;
    if (result === 'blocked' && rule(policies.filter(({ conditions }) => !conditions.platforms)).result !== 'blocked') addedUp += 1;
    if (result !== 'blocked' && result !== 'gets-through') continue;

    for (let attempt = 0; attempt < 60; attempt += 1) {
      const person = randomPerson(pick([...people, 'u3']));
      if (!victim(person)) continue;
      // A guest with an admin role is rare, and one being stopped doesn't change the answer for the rest.
      if (result === 'gets-through' && person.guest !== null && person.roles.length > 0) continue;
      const signIn: SignIn = {
        person, app: pick(apps), client: pick(result === 'blocked' ? [...main, ...side] : main),
        // Blocking only unheard-of platforms doesn't count as stopping anything.
        platform: pick(result === 'blocked' ? platforms : platforms.slice(0, 5)), location: pick(['trusted', 'elsewhere']), risk: pick(['none', 'high']),
        deviceCode: name === 'device code',
        action,
      };
      const stopped = policies.some((policy) => applies(policy, signIn) && !lets(policy, abilities(policy, can, action)));
      expect(stopped, JSON.stringify({ result, signIn, policies })).toBe(result === 'blocked');
    }
  }
  // Without plenty of both, the check above would prove nothing.
  expect(seen.blocked).toBeGreaterThan(20);
  expect(seen['gets-through']).toBeGreaterThan(20);
  // These rounds are Blocked only because policies for different platforms were added up.
  expect(addedUp).toBeGreaterThan(2);
});

it('stolen app secret: no sign-in contradicts Blocked or Gets through', () => {
  const principals = ['s1', 's2', 's3'];
  const seen = { blocked: 0, 'gets-through': 0, partial: 0, 'cant-tell': 0 };
  for (let round = 0; round < 1500; round += 1) {
    const policies = Array.from({ length: 1 + Math.floor(next() * 4) }, (_, i) => (chance(0.4) ? randomPolicy(i) : makePolicy({
      id: `${i}`,
      state: chance(0.85) ? 'enabled' : pick(['disabled', 'enabledForReportingButNotEnforced']),
      users: { includeUsers: ['None'] },
      applications: { includeApplications: chance(0.85) ? ['All'] : some(apps, 0.5), excludeApplications: some(apps, 0.1) },
      conditions: {
        clientApplications: {
          includeServicePrincipals: chance(0.7) ? ['ServicePrincipalsInMyTenant'] : some(principals, 0.4),
          excludeServicePrincipals: some(principals, 0.12),
          servicePrincipalFilter: null,
        },
        locations: chance(0.7) ? null : { includeLocations: ['All'], excludeLocations: ['AllTrusted'] },
        servicePrincipalRiskLevels: chance(0.85) ? [] : ['high'],
      },
      grant: { builtInControls: ['block'] },
    })));
    const { result } = stolenAppSecret(policies);
    seen[result] += 1;
    if (result !== 'blocked' && result !== 'gets-through') continue;

    for (let attempt = 0; attempt < 40; attempt += 1) {
      const [principal, resource, trusted, risk] = [pick(principals), pick(apps), chance(0.5), pick(['none', 'high'])];
      const stopped = policies.some(({ state, conditions: { clientApplications: who, applications, ...when } }) =>
        state === 'enabled' && who !== null
        && ['ServicePrincipalsInMyTenant', principal].some((id) => who.includeServicePrincipals.includes(id))
        && !who.excludeServicePrincipals.includes(principal)
        && ['All', resource].some((id) => applications.includeApplications.includes(id))
        && !applications.excludeApplications.includes(resource)
        && !(when.locations && trusted)
        && (when.servicePrincipalRiskLevels.length === 0 || when.servicePrincipalRiskLevels.includes(risk)));
      expect(stopped, JSON.stringify({ result, principal, resource, trusted, risk, policies })).toBe(result === 'blocked');
    }
  }
  expect(seen.blocked).toBeGreaterThan(20);
  expect(seen['gets-through']).toBeGreaterThan(20);
});
