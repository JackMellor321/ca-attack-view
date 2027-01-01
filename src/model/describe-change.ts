import { describeApps, describeDemand, describeEffect, describeWho, stateLabels } from './describe-policy';
import { nameOf } from './entra-names';
import { stable } from './stable';
import type { GuestsOrExternalUsers, Policy, PolicyFilter } from './policy';

/** What's different about one policy, in plain words. Not used by the rules. */
export interface SettingChange {
  label: string;
  text: string;
}

export function describeChange(before: Policy, after: Policy): SettingChange[] {
  const changes = [
    ...(before.id === after.id ? [] : [{ label: 'Policy', text: 'deleted and created again with the same name' }]),
    ...value('Name', before.displayName, after.displayName),
    ...value('State', stateLabels[before.state], stateLabels[after.state]),
    ...lists.flatMap(([label, read]) => list(label, read(before), read(after))),
    ...value('What it does', describeDemand(before), describeDemand(after)),
    ...list('Allowed methods', methods(before), methods(after)),
    ...list('Terms of use', before.grantControls?.termsOfUse, after.grantControls?.termsOfUse),
    ...session(before, after),
    ...list('Settings this check can’t read', before.uncertainSettings, after.uncertainSettings),
  ];
  return changes.length ? changes : [{ label: 'Other', text: 'a setting not listed here is different' }];
}

/** One line on a policy that's in only one export. */
export function describeWhole(policy: Policy): string {
  return `${stateLabels[policy.state]}. ${describeWho(policy)}. ${describeApps(policy)}. ${describeEffect(policy)}.`;
}

const special = new Map([
  ['All', 'All'], ['None', 'None'], ['GuestsOrExternalUsers', 'All guest or external users'],
  ['Office365', 'Office 365'], ['MicrosoftAdminPortals', 'Microsoft admin portals'],
  ['ServicePrincipalsInMyTenant', 'All your service principals'],
]);

const lists: [label: string, read: (policy: Policy) => string[] | undefined][] = [
  ['Applies to users', ({ conditions }) => conditions.users?.includeUsers],
  ['Applies to groups', ({ conditions }) => conditions.users?.includeGroups],
  ['Applies to roles', ({ conditions }) => conditions.users?.includeRoles],
  ['Applies to guests', ({ conditions }) => guests(conditions.users?.includeGuestsOrExternalUsers)],
  ['Leaves out users', ({ conditions }) => conditions.users?.excludeUsers],
  ['Leaves out groups', ({ conditions }) => conditions.users?.excludeGroups],
  ['Leaves out roles', ({ conditions }) => conditions.users?.excludeRoles],
  ['Leaves out guests', ({ conditions }) => guests(conditions.users?.excludeGuestsOrExternalUsers)],
  ['Applies to service principals', ({ conditions }) => conditions.clientApplications?.includeServicePrincipals],
  ['Leaves out service principals', ({ conditions }) => conditions.clientApplications?.excludeServicePrincipals],
  ['Service principal filter', ({ conditions }) => filter(conditions.clientApplications?.servicePrincipalFilter)],
  ['Applies to apps', ({ conditions }) => conditions.applications.includeApplications],
  ['Leaves out apps', ({ conditions }) => conditions.applications.excludeApplications],
  ['App filter', ({ conditions }) => filter(conditions.applications.applicationFilter)],
  ['User actions', ({ conditions }) => conditions.applications.includeUserActions],
  ['Authentication contexts', ({ conditions }) => conditions.applications.includeAuthenticationContextClassReferences],
  ['Client apps', ({ conditions }) => conditions.clientAppTypes],
  ['Platforms', ({ conditions }) => conditions.platforms?.includePlatforms],
  ['Leaves out platforms', ({ conditions }) => conditions.platforms?.excludePlatforms],
  ['Locations', ({ conditions }) => conditions.locations?.includeLocations],
  ['Leaves out locations', ({ conditions }) => conditions.locations?.excludeLocations],
  ['Device filter', ({ conditions }) => filter(conditions.devices?.deviceFilter)],
  ['Sign-in risk', ({ conditions }) => conditions.signInRiskLevels],
  ['User risk', ({ conditions }) => conditions.userRiskLevels],
  ['Service principal risk', ({ conditions }) => conditions.servicePrincipalRiskLevels],
  ['Insider risk', ({ conditions }) => split(conditions.insiderRiskLevels)],
  ['Authentication flows', ({ conditions }) => split(conditions.authenticationFlows?.transferMethods)],
];

function value(label: string, before: string, after: string): SettingChange[] {
  return before === after ? [] : [{ label, text: `${before}, now ${after}` }];
}

function list(label: string, before: string[] = [], after: string[] = []): SettingChange[] {
  const name = (item: string) => {
    const known = nameOf('role', item) ?? nameOf('application', item);
    return special.get(item) ?? (known ? `${known} (${item})` : item);
  };
  const added = after.filter((item) => !before.includes(item)).map(name);
  const removed = before.filter((item) => !after.includes(item)).map(name);
  const parts = [
    ...(added.length ? [`added ${added.join(', ')}`] : []),
    ...(removed.length ? [`removed ${removed.join(', ')}`] : []),
  ];
  return parts.length ? [{ label, text: parts.join('; ') }] : [];
}

function methods({ grantControls }: Policy): string[] | undefined {
  return grantControls?.authenticationStrength?.allowedCombinations;
}

/** These vary too much to describe, so it only names the ones that differ. */
function session(before: Policy, after: Policy): SettingChange[] {
  const [from, to] = [before.sessionControls ?? {}, after.sessionControls ?? {}];
  const names = [...new Set([...Object.keys(from), ...Object.keys(to)])]
    .filter((key) => stable(from[key] ?? null) !== stable(to[key] ?? null));
  return names.length ? [{ label: 'Session controls', text: `${names.join(', ')} changed` }] : [];
}

function guests(setting: GuestsOrExternalUsers | null | undefined): string[] {
  if (!setting) return [];
  const { externalTenants: tenants } = setting;
  const members = typeof tenants === 'object' && tenants !== null && 'members' in tenants && Array.isArray(tenants.members)
    ? tenants.members.map((id) => `partner tenant ${String(id)}`) : [];
  const kind = typeof tenants === 'object' && tenants !== null && 'membershipKind' in tenants && tenants.membershipKind === 'all'
    ? ['every partner tenant'] : [];
  return [...split(setting.guestOrExternalUserTypes), ...kind, ...members];
}

function filter(setting: PolicyFilter | null | undefined): string[] {
  return setting ? [`${setting.mode}: ${setting.rule}`] : [];
}

function split(text: string | null | undefined): string[] {
  return text?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
}
