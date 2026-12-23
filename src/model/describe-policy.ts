import type { Policy, PolicyState } from './policy';

/** Short, plain descriptions for the policy table. Not used by the rules. */

export const stateLabels: Record<PolicyState, string> = {
  enabled: 'On',
  enabledForReportingButNotEnforced: 'Report-only',
  disabled: 'Off',
};

const APP_NAMES = new Map([
  ['All', 'All apps'],
  ['Office365', 'Office 365'],
  ['MicrosoftAdminPortals', 'Microsoft admin portals'],
]);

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
        ...count(users.includeGroups, 'group'),
        ...count(users.includeRoles, 'role'),
        ...(users.includeGuestsOrExternalUsers ? ['Some guest or external users'] : []),
      ];
  const excluded = [
    ...(users.excludeUsers.includes('GuestsOrExternalUsers') ? ['all guest or external users'] : []),
    ...count(users.excludeUsers.filter(isId), 'user'),
    ...count(users.excludeGroups, 'group'),
    ...count(users.excludeRoles, 'role'),
    ...(users.excludeGuestsOrExternalUsers ? ['some guest or external users'] : []),
  ];
  return withExceptions(included.length ? join(included) : 'No users', excluded);
}

export function describeApps(policy: Policy): string {
  const apps = policy.conditions.applications;
  const included = [
    ...nameApps(apps.includeApplications),
    ...apps.includeUserActions.map((action) => ACTION_NAMES.get(action) ?? action),
    ...count(apps.includeAuthenticationContextClassReferences, 'authentication context'),
    ...(apps.applicationFilter?.mode === 'include' ? ['apps matching a filter'] : []),
  ];
  const excluded = [
    ...nameApps(apps.excludeApplications),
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

function nameApps(apps: string[]): string[] {
  const named = apps.flatMap((app) => APP_NAMES.get(app) ?? []);
  return [...named, ...count(apps.filter((app) => app !== 'None' && !APP_NAMES.has(app)), 'app')];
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
