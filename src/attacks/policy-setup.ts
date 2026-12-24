import type { Policy } from '../model/policy';
import { adminRoles } from '../rules/admin-compromise';
import { conditionalAccess, learn } from '../rules/shared';
import type { NewPolicy } from './new-policies';

/** What only the person setting a policy up can know. */
export interface TenantDetails {
  /** The object ID of their emergency access group. Until it's a real one, copies carry a placeholder. */
  emergencyGroup: string;
  /** Whether Microsoft Entra Connect syncs their on-premises AD. */
  syncsFromAd: boolean;
}

export const unknownTenant: TenantDetails = { emergencyGroup: '', syncsFromAd: false };

/** Not a valid ID, so Microsoft Graph has nothing to match it to if it's left in. */
export const placeholder = 'REPLACE-WITH-YOUR-EMERGENCY-ACCESS-GROUP-ID';

export const setupSources = {
  upload: learn('Conditional Access templates', `${conditionalAccess}/concept-conditional-access-policy-common`),
  graph: learn('Create a policy with Microsoft Graph', 'https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-post-policies?view=graph-rest-1.0'),
};

const syncRole = 'd29b2b05-8046-44ba-8758-1e26182fcf32';

export function isObjectId(text: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text.trim());
}

export function needsEmergencyGroup({ policy }: NewPolicy): boolean {
  return Boolean(policy.conditions.users?.excludeGroups.length);
}

/** Microsoft says to leave the sync account out of these, because it can't meet their controls. */
export function affectsSync({ policy: { conditions, grantControls } }: NewPolicy): boolean {
  return Boolean(conditions.users?.includeUsers.includes('All'))
    && conditions.applications.includeApplications.includes('All')
    && !grantControls?.builtInControls.includes('block');
}

/** The policy as Entra and Microsoft Graph accept it, always in report-only mode. */
export function policyJson(suggestion: NewPolicy, { emergencyGroup, syncsFromAd }: TenantDetails): string {
  const { conditions, grantControls } = suggestion.policy;
  const { users, applications, clientAppTypes, clientApplications, locations, authenticationFlows } = conditions;
  return JSON.stringify({
    displayName: suggestion.name,
    state: 'enabledForReportingButNotEnforced',
    conditions: {
      clientAppTypes,
      signInRiskLevels: [],
      userRiskLevels: [],
      applications: {
        includeApplications: applications.includeApplications,
        excludeApplications: applications.excludeApplications,
        includeUserActions: applications.includeUserActions,
      },
      ...(clientApplications ? {
        clientApplications: {
          includeServicePrincipals: clientApplications.includeServicePrincipals,
          excludeServicePrincipals: clientApplications.excludeServicePrincipals,
        },
      } : users && {
        users: {
          includeUsers: users.includeUsers,
          excludeUsers: users.excludeUsers,
          includeGroups: users.includeGroups,
          excludeGroups: [isObjectId(emergencyGroup) ? emergencyGroup.trim() : placeholder],
          includeRoles: users.includeRoles,
          excludeRoles: syncsFromAd && affectsSync(suggestion) ? [syncRole] : [],
        },
      }),
      ...(locations && { locations }),
      ...(authenticationFlows && { authenticationFlows }),
    },
    grantControls: {
      operator: grantControls!.operator,
      builtInControls: grantControls!.builtInControls,
      ...(grantControls!.authenticationStrength && { authenticationStrength: { id: grantControls!.authenticationStrength.id } }),
    },
  }, null, 2);
}

export interface Setting {
  where: string;
  set: string[];
}

/** Every setting in the order Entra's policy page shows them. Read from the policy itself, so the two can't differ. */
export function listPolicySettings(suggestion: NewPolicy, { syncsFromAd }: TenantDetails = unknownTenant): Setting[] {
  const { conditions, grantControls } = suggestion.policy;
  return [
    { where: 'Name', set: [suggestion.name] },
    { where: 'Users or workload identities', set: whoSettings(conditions, syncsFromAd && affectsSync(suggestion)) },
    {
      where: 'Target resources',
      set: conditions.applications.includeUserActions.length
        ? conditions.applications.includeUserActions.map((action) => `User actions: ${userActions[action] ?? action}`)
        : ['Include: All resources (formerly “All cloud apps”)', 'Exclude: None'],
    },
    { where: 'Conditions', set: conditionSettings(conditions) },
    { where: 'Grant', set: grantSettings(grantControls!) },
    { where: 'Session', set: ['Leave as it is'] },
    { where: 'Enable policy', set: ['Report-only'] },
  ];
}

/** The same settings as plain text, to paste into a ticket or a change request. */
export function settingsText(settings: Setting[]): string {
  return settings.map(({ where, set }) => [where, ...set.map((line) => `  ${line}`)].join('\n')).join('\n');
}

const userActions: Record<string, string> = {
  'urn:user:registersecurityinfo': 'Register security information',
  'urn:user:registerdevice': 'Register or join devices',
};
const clientApps: Record<string, string> = {
  exchangeActiveSync: 'Exchange ActiveSync clients',
  other: 'Other clients',
};
const controls: Record<string, string> = {
  mfa: 'Require multifactor authentication',
  compliantDevice: 'Require device to be marked as compliant',
  domainJoinedDevice: 'Require Microsoft Entra hybrid joined device',
};

function whoSettings({ users, clientApplications }: Policy['conditions'], leaveOutSync: boolean): string[] {
  if (clientApplications) {
    return ['What does this policy apply to: Workload identities', 'Include: All owned service principals', 'Exclude: None'];
  }
  const roles = users!.includeRoles.map((id) => adminRoles[id] ?? id);
  return [
    roles.length ? `Include: Directory roles: ${roles.join(', ')}` : 'Include: All users',
    'Exclude: Users and groups: your emergency access group',
    ...(users!.excludeUsers.includes('GuestsOrExternalUsers') ? ['Exclude: Guest or external users, with every type ticked'] : []),
    ...(leaveOutSync ? ['Exclude: Directory roles: Directory Synchronization Accounts'] : []),
  ];
}

function conditionSettings({ clientAppTypes, authenticationFlows, locations }: Policy['conditions']): string[] {
  const set = [
    ...(clientAppTypes.includes('all') ? [] : [`Client apps: Configure, Yes. Tick only ${clientAppTypes.map((type) => clientApps[type] ?? type).join(' and ')}`]),
    ...(authenticationFlows ? ['Authentication flows: Configure, Yes. Tick only Device code flow'] : []),
    ...(locations ? ['Locations: Configure, Yes', 'Locations, Include: Any location', 'Locations, Exclude: All trusted locations'] : []),
  ];
  return set.length ? [...set, 'Leave the rest as Not configured'] : ['Leave them all as Not configured'];
}

function grantSettings({ builtInControls, authenticationStrength }: NonNullable<Policy['grantControls']>): string[] {
  if (builtInControls.includes('block')) return ['Block access'];
  return [
    'Grant access',
    ...(authenticationStrength ? ['Require authentication strength: Phishing-resistant MFA strength'] : []),
    ...builtInControls.map((control) => controls[control] ?? control),
    ...(builtInControls.length > 1 ? ['For multiple controls: Require one of the selected controls'] : []),
  ];
}
