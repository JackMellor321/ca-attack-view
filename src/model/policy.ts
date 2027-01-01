import type { Groups } from './groups';
import type { NamedLocations } from './named-locations';

/**
 * The parts of a Microsoft Graph conditionalAccessPolicy that the rules read.
 * https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesspolicy?view=graph-rest-1.0
 *
 * These types describe data that has already been checked. They vanish at build
 * time, so they do not protect against a bad upload by themselves.
 */

export type PolicyState = 'enabled' | 'disabled' | 'enabledForReportingButNotEnforced';

/** `all` covers every other value, including both legacy types. */
export type ClientAppType =
  | 'all'
  | 'browser'
  | 'mobileAppsAndDesktopClients'
  | 'exchangeActiveSync'
  | 'easSupported'
  | 'other';

export interface GuestsOrExternalUsers {
  /** Several types arrive as one comma-separated string. */
  guestOrExternalUserTypes: string | null;
  externalTenants: unknown;
}

export interface PolicyUsers {
  /** User IDs, or `All`, `None` or `GuestsOrExternalUsers`. */
  includeUsers: string[];
  excludeUsers: string[];
  /** Group IDs only. The export never lists the members. */
  includeGroups: string[];
  excludeGroups: string[];
  includeRoles: string[];
  excludeRoles: string[];
  includeGuestsOrExternalUsers: GuestsOrExternalUsers | null;
  excludeGuestsOrExternalUsers: GuestsOrExternalUsers | null;
  /** What the group IDs stand for. Only set when someone adds the optional groups file. */
  groups?: Groups;
}

export interface PolicyServicePrincipals {
  /** Service principal IDs, or `ServicePrincipalsInMyTenant`. */
  includeServicePrincipals: string[];
  excludeServicePrincipals: string[];
  servicePrincipalFilter: PolicyFilter | null;
}

export interface PolicyApplications {
  /** App IDs, or `All`, `Office365` or `MicrosoftAdminPortals`. */
  includeApplications: string[];
  excludeApplications: string[];
  includeUserActions: string[];
  includeAuthenticationContextClassReferences: string[];
  applicationFilter: PolicyFilter | null;
}

export interface PolicyFilter {
  mode: 'include' | 'exclude';
  rule: string;
}

export interface PolicyConditions {
  users: PolicyUsers | null;
  applications: PolicyApplications;
  clientAppTypes: ClientAppType[];
  /** Set when the policy targets apps signing in as themselves, not people. */
  clientApplications: PolicyServicePrincipals | null;
  platforms: { includePlatforms: string[]; excludePlatforms: string[] } | null;
  locations: {
    /** Location IDs, or `All` or `AllTrusted`. */
    includeLocations: string[];
    excludeLocations: string[];
    /** What the IDs stand for. Only set when someone adds the optional named locations file. */
    named?: NamedLocations;
  } | null;
  devices: { deviceFilter: PolicyFilter | null } | null;
  signInRiskLevels: string[];
  userRiskLevels: string[];
  servicePrincipalRiskLevels: string[];
  insiderRiskLevels: string | null;
  authenticationFlows: { transferMethods: string | null } | null;
}

export interface AuthenticationStrength {
  id: string;
  displayName: string;
  /** Judge a strength by this list, never by its name. */
  allowedCombinations: string[];
}

export interface GrantControls {
  operator: 'AND' | 'OR';
  /** For example `block`, `mfa`, `compliantDevice`, `domainJoinedDevice`. */
  builtInControls: string[];
  customAuthenticationFactors: string[];
  termsOfUse: string[];
  authenticationStrength: AuthenticationStrength | null;
}

export interface Policy {
  id: string;
  /** Untrusted text from the upload. Never render it as HTML. */
  displayName: string;
  state: PolicyState;
  /** When it was last changed or created, in milliseconds. Null if the export doesn't say. */
  changedAt: number | null;
  conditions: PolicyConditions;
  /** Null when the policy only sets session controls. */
  grantControls: GrantControls | null;
  /** Session controls vary by API version, so rules must check each one exists. */
  sessionControls: Record<string, unknown> | null;
  /**
   * Settings the parser couldn't read for certain, such as `conditions.newThing`
   * or an exclusion list missing from the export. If one could change a result,
   * the rule must return Can't tell.
   */
  uncertainSettings: string[];
}
