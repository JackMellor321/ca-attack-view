import { nameOf } from './entra-names';
import { describeLocations } from './describe-locations';
import { describeSize, findGroup, type Groups } from './groups';
import { isTrustedRange } from './named-locations';
import type { ClientAppType, Policy, PolicyState } from './policy';

/** Short, plain descriptions for the policy table. Not used by the rules. */

export const stateLabels: Record<PolicyState, string> = {
  enabled: 'On',
  enabledForReportingButNotEnforced: 'Report-only',
  disabled: 'Off',
};

const ACTION_NAMES = new Map([
  ['urn:user:registersecurityinfo', 'Registering security info'],
  ['urn:user:registerdevice', 'Registering or joining devices'],
]);

const CONTROL_NAMES = new Map([
  ['mfa', 'MFA'],
  ['compliantDevice', 'a compliant device'],
  ['domainJoinedDevice', 'a hybrid joined device'],
  ['approvedApplication', 'an approved app'],
  ['compliantApplication', 'an app protection policy'],
  ['passwordChange', 'a password change'],
  ['riskRemediation', 'risk remediation'],
]);

export function describeWho(policy: Policy): string {
  const { users, clientApplications } = policy.conditions;
  if (clientApplications !== null) {
    const { includeServicePrincipals: some, excludeServicePrincipals, servicePrincipalFilter } = clientApplications;
    const principals = some.includes('ServicePrincipalsInMyTenant') ? 'All your service principals'
      : some.length ? join(count(some, 'service principal')) : 'No service principals';
    return withExceptions(principals + (servicePrincipalFilter ? ', by filter' : ''), count(excludeServicePrincipals, 'service principal'));
  }
  if (!users) return 'Not shown in the export';

  const included = users.includeUsers.includes('All')
    ? ['All users']
    : [
        ...(users.includeUsers.includes('GuestsOrExternalUsers') ? ['All guest or external users'] : []),
        ...count(users.includeUsers.filter(isId), 'user'),
        ...nameGroups(users.includeGroups, users.groups),
        ...nameSome('role', users.includeRoles),
        ...(users.includeGuestsOrExternalUsers ? ['Some guest or external users'] : []),
      ];
  const excluded = [
    ...(users.excludeUsers.includes('GuestsOrExternalUsers') ? ['all guest or external users'] : []),
    ...count(users.excludeUsers.filter(isId), 'user'),
    ...nameGroups(users.excludeGroups, users.groups),
    ...nameSome('role', users.excludeRoles),
    ...(users.excludeGuestsOrExternalUsers ? ['some guest or external users'] : []),
  ];
  const text = included.length ? join(included) : 'No users';
  return withExceptions(text.charAt(0).toUpperCase() + text.slice(1), excluded);
}

const CLIENT_NAMES: Record<Exclude<ClientAppType, 'all'>, string> = {
  browser: 'browsers',
  mobileAppsAndDesktopClients: 'mobile and desktop apps',
  exchangeActiveSync: 'Exchange ActiveSync',
  easSupported: 'supported Exchange ActiveSync apps',
  other: 'other legacy clients',
};

/** Choosing all of these is the same as having no condition. */
const everyClient: ClientAppType[] = ['browser', 'mobileAppsAndDesktopClients', 'exchangeActiveSync', 'other'];

const PLATFORM_NAMES = new Map([['android', 'Android'], ['windows', 'Windows'], ['linux', 'Linux'], ['windowsPhone', 'Windows Phone']]);

const FLOW_NAMES = new Map([['deviceCodeFlow', 'device code sign-in'], ['authenticationTransfer', 'authentication transfer']]);

/** What a policy does, with every condition that narrows it, so a narrow block never looks like a block on everything. */
export function describeEffect(policy: Policy): string {
  return [describeDemand(policy), ...describeLimits(policy)].join('. ');
}

/** One sentence for each condition that narrows when the policy applies. */
export function describeLimits({ conditions }: Policy): string[] {
  const { devices, platforms } = conditions;
  const risk = (levels: string[], kind: string) =>
    (levels.length && !['none', 'low', 'medium', 'high'].every((level) => levels.includes(level)) ? [`Only when ${kind} risk is ${join(levels, 'or')}`] : []);
  const platformNames = (ids: string[]) => join(ids.map((id) => PLATFORM_NAMES.get(id) ?? id));
  const flows = split(conditions.authenticationFlows?.transferMethods);
  const insider = split(conditions.insiderRiskLevels);
  const everyPlatform = platforms?.includePlatforms.includes('all');
  return [
    ...(flows.length ? [`Only for ${join(flows.map((flow) => FLOW_NAMES.get(flow) ?? flow))}`] : []),
    ...describeClients(conditions.clientAppTypes),
    ...(platforms && !everyPlatform ? [`Only on ${platformNames(platforms.includePlatforms) || 'no platforms'}`] : []),
    ...(platforms?.excludePlatforms.length ? [`Not on ${platformNames(platforms.excludePlatforms)}`] : []),
    ...describeWhere(conditions.locations),
    ...risk(conditions.signInRiskLevels, 'sign-in'),
    ...risk(conditions.userRiskLevels, 'user'),
    ...risk(conditions.servicePrincipalRiskLevels, 'service principal'),
    ...(insider.length ? [`Only when insider risk is ${join(insider, 'or')}`] : []),
    ...(devices?.deviceFilter ? [`${devices.deviceFilter.mode === 'include' ? 'Only' : 'Not'} for devices matching a filter`] : []),
  ];
}

function describeClients(types: ClientAppType[]): string[] {
  const named = Object.keys(CLIENT_NAMES) as (keyof typeof CLIENT_NAMES)[];
  const chosen = named.filter((type) => types.includes(type));
  if (types.includes('all') || !chosen.length || everyClient.every((type) => types.includes(type))) return [];
  const isLegacy = chosen.length === 2 && chosen.includes('exchangeActiveSync') && chosen.includes('other');
  return [`Only for ${isLegacy ? 'legacy authentication' : join(chosen.map((type) => CLIENT_NAMES[type]))}`];
}

/** Names the places if the optional named locations file is there, and otherwise only counts them. */
function describeWhere(locations: Policy['conditions']['locations']): string[] {
  if (!locations || (locations.includeLocations.includes('All') && !locations.excludeLocations.length)) return [];
  if (locations.named) return [`Only for ${describeLocations(locations, locations.named)}`];
  const places = (ids: string[]) => join([
    ...(ids.some(isTrustedRange) ? ['trusted locations'] : []),
    ...count(ids.filter((id) => id !== 'All' && !isTrustedRange(id)), 'named location'),
  ]);
  const { includeLocations, excludeLocations } = locations;
  if (includeLocations.includes('All')) return [`Only for sign-ins from outside ${places(excludeLocations)}`];
  return [`Only for sign-ins from ${places(includeLocations) || 'nowhere'}${excludeLocations.length ? `, except from ${places(excludeLocations)}` : ''}`];
}

/** Several values arrive as one comma-separated string. */
function split(text: string | null | undefined): string[] {
  return (text ?? '').split(',').map((item) => item.trim()).filter((item) => item !== '' && item !== 'none');
}

export function describeApps(policy: Policy): string {
  const apps = policy.conditions.applications;
  const included = [
    ...nameSome('application', apps.includeApplications),
    ...apps.includeUserActions.map((action) => ACTION_NAMES.get(action) ?? action),
    ...count(apps.includeAuthenticationContextClassReferences, 'authentication context'),
    ...(apps.applicationFilter?.mode === 'include' ? ['apps matching a filter'] : []),
  ];
  const excluded = [
    ...nameSome('application', apps.excludeApplications),
    ...(apps.applicationFilter?.mode === 'exclude' ? ['apps matching a filter'] : []),
  ];
  return withExceptions(included.length ? join(included) : 'No apps', excluded);
}

export function describeDemand(policy: Policy): string {
  const grant = policy.grantControls;
  if (!grant) return 'Session controls only';
  if (grant.builtInControls.includes('block')) return 'Blocks access';

  const demands = [
    ...grant.builtInControls.map((control) => CONTROL_NAMES.get(control) ?? control),
    ...(grant.authenticationStrength ? [grant.authenticationStrength.displayName] : []),
    ...(grant.termsOfUse.length ? ['terms of use'] : []),
    ...(grant.customAuthenticationFactors.length ? ['a custom control'] : []),
  ];
  if (demands.length === 0) return 'Session controls only';
  return `Requires ${join(demands, grant.operator === 'AND' ? 'and' : 'or')}`;
}

/** A longer list would swamp the table, so it's only counted. */
const MOST_NAMES = 3;

function nameSome(kind: 'role' | 'application', all: string[]): string[] {
  const ids = all.filter((id) => id !== 'None');
  const noun = kind === 'role' ? 'role' : 'app';
  const named = ids.flatMap((id) => nameOf(kind, id) ?? []);
  if (named.length > MOST_NAMES) return count(ids, noun);
  return [...named.map((name) => (kind === 'role' ? `the ${name} role` : name)), ...count(ids.filter((id) => !nameOf(kind, id)), noun)];
}

/** Names groups only if the optional groups file is there. */
function nameGroups(ids: string[], groups: Groups | undefined): string[] {
  const known = ids.flatMap((id) => findGroup(groups, id) ?? []);
  if (known.length > MOST_NAMES) return count(ids, 'group');
  return [
    ...known.map(({ name, users }) => `the “${name}” group${users === null ? '' : ` (${describeSize(users)})`}`),
    ...count(ids.filter((id) => !findGroup(groups, id)), 'group'),
  ];
}

function isId(user: string): boolean {
  return !['All', 'None', 'GuestsOrExternalUsers'].includes(user);
}

function count(items: string[], noun: string): string[] {
  if (items.length === 0) return [];
  return [`${items.length} ${noun}${items.length === 1 ? '' : 's'}`];
}

function withExceptions(included: string, excluded: string[]): string {
  return excluded.length ? `${included}, except ${join(excluded)}` : included;
}

function join(parts: string[], word = 'and'): string {
  if (parts.length < 2) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} ${word} ${parts.at(-1)}`;
}
