import type {
  GrantControls,
  Policy,
  PolicyApplications,
  PolicyConditions,
  PolicyUsers,
} from '../model/policy';

interface PolicyOptions {
  id?: string;
  displayName?: string;
  state?: Policy['state'];
  changedAt?: number;
  users?: Partial<PolicyUsers>;
  applications?: Partial<PolicyApplications>;
  /** Any other condition, such as `clientAppTypes` or `locations`. */
  conditions?: Partial<Omit<PolicyConditions, 'users' | 'applications'>>;
  grant?: Partial<GrantControls>;
  sessionControls?: Policy['sessionControls'];
  uncertainSettings?: string[];
}

/**
 * Builds a policy for tests. By default it is enabled for all users, apps and
 * client types and demands nothing, so each test states only what matters to it.
 */
export function makePolicy(options: PolicyOptions = {}): Policy {
  return {
    id: options.id ?? 'policy-1',
    displayName: options.displayName ?? 'Test policy',
    state: options.state ?? 'enabled',
    changedAt: options.changedAt ?? null,
    conditions: {
      clientAppTypes: ['all'],
      clientApplications: null,
      platforms: null,
      locations: null,
      devices: null,
      signInRiskLevels: [],
      userRiskLevels: [],
      servicePrincipalRiskLevels: [],
      insiderRiskLevels: null,
      authenticationFlows: null,
      ...options.conditions,
      users: {
        includeUsers: ['All'],
        excludeUsers: [],
        includeGroups: [],
        excludeGroups: [],
        includeRoles: [],
        excludeRoles: [],
        includeGuestsOrExternalUsers: null,
        excludeGuestsOrExternalUsers: null,
        ...options.users,
      },
      applications: {
        includeApplications: ['All'],
        excludeApplications: [],
        includeUserActions: [],
        includeAuthenticationContextClassReferences: [],
        applicationFilter: null,
        ...options.applications,
      },
    },
    grantControls: options.grant
      ? {
          operator: 'OR',
          builtInControls: [],
          customAuthenticationFactors: [],
          termsOfUse: [],
          authenticationStrength: null,
          ...options.grant,
        }
      : null,
    sessionControls: options.sessionControls ?? null,
    uncertainSettings: options.uncertainSettings ?? [],
  };
}
