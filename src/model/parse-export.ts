import type {
  AuthenticationStrength,
  ClientAppType,
  GrantControls,
  GuestsOrExternalUsers,
  Policy,
  PolicyApplications,
  PolicyConditions,
  PolicyFilter,
  PolicyServicePrincipals,
  PolicyState,
  PolicyUsers,
} from './policy';

export type ParseOutcome =
  | { ok: true; policies: Policy[]; warnings: string[] }
  | { ok: false; error: string };

type Json = Record<string, unknown>;

const STATES: readonly string[] = ['enabled', 'disabled', 'enabledForReportingButNotEnforced'];
const CLIENT_APP_TYPES: readonly string[] = [
  'all', 'browser', 'mobileAppsAndDesktopClients', 'exchangeActiveSync', 'easSupported', 'other',
];
const BUILT_IN_CONTROLS: readonly string[] = [
  'block', 'mfa', 'compliantDevice', 'domainJoinedDevice', 'approvedApplication',
  'compliantApplication', 'passwordChange', 'riskRemediation',
];

/** Entra allows 240 policies in a tenant. Checking thousands would freeze the page. */
const MAX_POLICIES = 500;

const POWERSHELL_HELP = 'The PowerShell steps under “How to get your export” on the start page save it in the right form.';
/** What PowerShell writes in place of a setting that’s nested too deeply. */
const CUT_SHORT = /^(System\.(Collections|Object|Management)\b|Microsoft\.Graph\.PowerShell\.|@\{)/;

/** Stops the whole import. Its message is shown to the person as it stands. */
class ExportError extends Error {}

/** Turns untrusted text into checked policies, or explains why it can't. */
export function parseExport(text: string): ParseOutcome {
  try {
    const { entries, warnings } = readList(text);
    if (entries.length > MAX_POLICIES) {
      throw new ExportError(`This has ${entries.length} policies. Entra allows 240 in a tenant, so this isn’t a single tenant’s export.`);
    }
    const policies = entries.map(readPolicy);
    return { ok: true, policies, warnings: [...warnings, ...policies.flatMap(policyWarnings)] };
  } catch (error) {
    if (error instanceof ExportError) return { ok: false, error: error.message };
    throw error;
  }
}

function readList(text: string): { entries: unknown[]; warnings: string[] } {
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) throw new ExportError('The export is empty. Choose a file or paste the JSON from Graph.');

  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new ExportError('This isn’t valid JSON. Check that the whole export was copied, including the last bracket.');
  }

  if (Array.isArray(data)) return { entries: data, warnings: [] };
  if (isObject(data) && 'error' in data) {
    throw new ExportError('This is an error from Microsoft Graph, not an export. Check your permissions and run the request again.');
  }
  if (isObject(data) && ('conditions' in data || 'Conditions' in data)) {
    throw new ExportError('This is one policy on its own. Policies work together, so the results need every policy in the tenant. Use the full response from GET /identity/conditionalAccess/policies.');
  }
  if (!isObject(data) || !Array.isArray(data.value)) {
    throw new ExportError('This JSON doesn’t contain a list of policies. Use the full response from GET /identity/conditionalAccess/policies.');
  }
  const warnings = data['@odata.nextLink']
    ? ['Graph has more policies than this export contains. Results may be wrong until every page is included.']
    : [];
  return { entries: data.value, warnings };
}

function readPolicy(entry: unknown, index: number): Policy {
  const where = `Policy ${index + 1}`;
  if (!isObject(entry)) throw new ExportError(`${where} isn’t a policy. Nothing was loaded.`);
  if ('DisplayName' in entry || 'Conditions' in entry) {
    throw new ExportError(`This looks like a PowerShell export, which names its settings differently. ${POWERSHELL_HELP}`);
  }
  if (isCutShort(entry)) {
    throw new ExportError(`${where} is incomplete, because PowerShell’s ConvertTo-Json leaves out deeply nested settings unless it’s told not to. ${POWERSHELL_HELP}`);
  }
  return new PolicyReader(where).read(entry);
}

function isCutShort({ conditions, grantControls }: Json): boolean {
  return [conditions, grantControls]
    .flatMap((part) => (isObject(part) ? Object.values(part) : [part]))
    .some((value) => typeof value === 'string' && CUT_SHORT.test(value));
}

function policyWarnings(policy: Policy): string[] {
  const warnings: string[] = [];
  if (policy.uncertainSettings.length > 0) {
    warnings.push(`“${policy.displayName}” has settings that can’t be read for certain: ${policy.uncertainSettings.join(', ')}.`);
  }
  return warnings;
}

/** Reads one policy, noting anything a rule shouldn't rely on. */
class PolicyReader {
  private readonly uncertain: string[] = [];

  constructor(private readonly where: string) {}

  read(entry: Json): Policy {
    const state = this.text(entry, 'state', 'state');
    if (!STATES.includes(state)) this.fail('state');
    const conditions = this.object(entry, 'conditions', 'conditions');
    if (!conditions) this.fail('conditions');

    return {
      id: this.text(entry, 'id', 'id'),
      displayName: this.text(entry, 'displayName', 'displayName'),
      state: state as PolicyState,
      changedAt: readTime(entry.modifiedDateTime) ?? readTime(entry.createdDateTime),
      conditions: this.conditions(conditions),
      grantControls: this.grantControls(entry),
      sessionControls: this.object(entry, 'sessionControls', 'sessionControls'),
      uncertainSettings: this.uncertain,
    };
  }

  private conditions(source: Json): PolicyConditions {
    const path = 'conditions';
    const platforms = this.object(source, 'platforms', `${path}.platforms`);
    const locations = this.object(source, 'locations', `${path}.locations`);
    const devices = this.object(source, 'devices', `${path}.devices`);
    const flows = this.object(source, 'authenticationFlows', `${path}.authenticationFlows`);

    const conditions: PolicyConditions = {
      users: this.users(source),
      applications: this.applications(source),
      clientAppTypes: this.knownValues(source, 'clientAppTypes', path, CLIENT_APP_TYPES) as ClientAppType[],
      clientApplications: this.servicePrincipals(source),
      platforms: platforms && {
        includePlatforms: this.list(platforms, 'includePlatforms', `${path}.platforms`),
        excludePlatforms: this.list(platforms, 'excludePlatforms', `${path}.platforms`),
      },
      locations: locations && {
        includeLocations: this.list(locations, 'includeLocations', `${path}.locations`),
        excludeLocations: this.list(locations, 'excludeLocations', `${path}.locations`),
      },
      devices: devices && { deviceFilter: this.filter(devices, 'deviceFilter', `${path}.devices`) },
      signInRiskLevels: this.optionalList(source, 'signInRiskLevels', path),
      userRiskLevels: this.optionalList(source, 'userRiskLevels', path),
      servicePrincipalRiskLevels: this.optionalList(source, 'servicePrincipalRiskLevels', path),
      insiderRiskLevels: this.optionalText(source, 'insiderRiskLevels', path),
      authenticationFlows: flows && {
        transferMethods: this.optionalText(flows, 'transferMethods', `${path}.authenticationFlows`),
      },
    };

    this.flagUnknown(source, conditions, path);
    if (platforms) this.flagUnknown(platforms, conditions.platforms, `${path}.platforms`);
    if (locations) this.flagUnknown(locations, conditions.locations, `${path}.locations`);
    if (devices) this.flagUnknown(devices, conditions.devices, `${path}.devices`);
    if (flows) this.flagUnknown(flows, conditions.authenticationFlows, `${path}.authenticationFlows`);
    return conditions;
  }

  private users(conditions: Json): PolicyUsers | null {
    const path = 'conditions.users';
    const source = this.object(conditions, 'users', path);
    if (!source) {
      // Service principal policies may leave users out. Any other policy needs them.
      if (!conditions.clientApplications) this.uncertain.push(path);
      return null;
    }
    const users: PolicyUsers = {
      includeUsers: this.list(source, 'includeUsers', path),
      excludeUsers: this.list(source, 'excludeUsers', path),
      includeGroups: this.list(source, 'includeGroups', path),
      excludeGroups: this.list(source, 'excludeGroups', path),
      includeRoles: this.list(source, 'includeRoles', path),
      excludeRoles: this.list(source, 'excludeRoles', path),
      includeGuestsOrExternalUsers: this.guests(source, 'includeGuestsOrExternalUsers', path),
      excludeGuestsOrExternalUsers: this.guests(source, 'excludeGuestsOrExternalUsers', path),
    };
    this.flagUnknown(source, users, path);
    return users;
  }

  private servicePrincipals(conditions: Json): PolicyServicePrincipals | null {
    const path = 'conditions.clientApplications';
    const source = this.object(conditions, 'clientApplications', path);
    if (!source) return null;
    const principals: PolicyServicePrincipals = {
      includeServicePrincipals: this.list(source, 'includeServicePrincipals', path),
      excludeServicePrincipals: this.list(source, 'excludeServicePrincipals', path),
      servicePrincipalFilter: this.filter(source, 'servicePrincipalFilter', path),
    };
    this.flagUnknown(source, principals, path);
    return principals;
  }

  private guests(users: Json, key: string, path: string): GuestsOrExternalUsers | null {
    if (!(key in users)) this.uncertain.push(`${path}.${key}`);
    const source = this.object(users, key, `${path}.${key}`);
    return source && {
      guestOrExternalUserTypes: this.optionalText(source, 'guestOrExternalUserTypes', `${path}.${key}`),
      externalTenants: source.externalTenants ?? null,
    };
  }

  private applications(conditions: Json): PolicyApplications {
    const path = 'conditions.applications';
    const source = this.object(conditions, 'applications', path) ?? {};
    const applications: PolicyApplications = {
      includeApplications: this.list(source, 'includeApplications', path),
      excludeApplications: this.list(source, 'excludeApplications', path),
      includeUserActions: this.optionalList(source, 'includeUserActions', path),
      includeAuthenticationContextClassReferences: this.optionalList(
        source, 'includeAuthenticationContextClassReferences', path,
      ),
      applicationFilter: this.filter(source, 'applicationFilter', path),
    };
    this.flagUnknown(source, applications, path);
    return applications;
  }

  private grantControls(entry: Json): GrantControls | null {
    const path = 'grantControls';
    if (!(path in entry)) this.uncertain.push(path);
    const source = this.object(entry, path, path);
    if (!source) return null;

    // OR is the weaker reading, so it is the safe one when the export doesn't say.
    const operator = source.operator === 'AND' ? 'AND' : 'OR';
    if (source.operator !== operator) this.uncertain.push(`${path}.operator`);
    const grant: GrantControls = {
      operator,
      builtInControls: this.knownValues(source, 'builtInControls', path, BUILT_IN_CONTROLS),
      customAuthenticationFactors: this.optionalList(source, 'customAuthenticationFactors', path),
      termsOfUse: this.optionalList(source, 'termsOfUse', path),
      authenticationStrength: this.strength(source, path),
    };
    this.flagUnknown(source, grant, path);
    return grant;
  }

  private strength(grant: Json, parent: string): AuthenticationStrength | null {
    const path = `${parent}.authenticationStrength`;
    const source = this.object(grant, 'authenticationStrength', path);
    return source && {
      id: this.text(source, 'id', `${path}.id`),
      displayName: this.optionalText(source, 'displayName', path) ?? 'Unnamed strength',
      allowedCombinations: this.list(source, 'allowedCombinations', path),
    };
  }

  private filter(source: Json, key: string, parent: string): PolicyFilter | null {
    const path = `${parent}.${key}`;
    const filter = this.object(source, key, path);
    if (!filter) return null;
    if (filter.mode !== 'include' && filter.mode !== 'exclude') this.fail(`${path}.mode`);
    return { mode: filter.mode, rule: this.text(filter, 'rule', `${path}.rule`) };
  }

  /** A list that decides who or what is covered, so a missing one is flagged. */
  private list(source: Json, key: string, parent: string): string[] {
    if (source[key] === undefined || source[key] === null) this.uncertain.push(`${parent}.${key}`);
    return this.optionalList(source, key, parent);
  }

  private optionalList(source: Json, key: string, parent: string): string[] {
    const value = source[key] ?? [];
    if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
      this.fail(`${parent}.${key}`);
    }
    return value;
  }

  private knownValues(source: Json, key: string, parent: string, known: readonly string[]): string[] {
    const values = this.list(source, key, parent);
    if (values.some((value) => !known.includes(value))) this.uncertain.push(`${parent}.${key}`);
    return values;
  }

  private text(source: Json, key: string, path: string): string {
    const value = source[key];
    if (typeof value !== 'string') this.fail(path);
    return value;
  }

  private optionalText(source: Json, key: string, parent: string): string | null {
    const value = source[key] ?? null;
    if (value !== null && typeof value !== 'string') this.fail(`${parent}.${key}`);
    return value;
  }

  private object(source: Json, key: string, path: string): Json | null {
    const value = source[key] ?? null;
    if (value !== null && !isObject(value)) this.fail(path);
    return value;
  }

  private flagUnknown(source: Json, known: object | null, path: string): void {
    for (const [key, value] of Object.entries(source)) {
      const isMetadata = key.includes('@odata.');
      if (!isMetadata && !Object.hasOwn(known ?? {}, key) && !isEmpty(value)) {
        this.uncertain.push(`${path}.${key}`);
      }
    }
  }

  private fail(path: string): never {
    throw new ExportError(`${this.where} has a missing or unexpected value for ${path}. Nothing was loaded.`);
  }
}

/** Only used to spot two exports given in the wrong order, so a bad date is no reason to refuse the file. */
function readTime(value: unknown): number | null {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? null : time;
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmpty(value: unknown): boolean {
  return value === null || value === '' || (Array.isArray(value) && value.length === 0);
}
