import { groupsUsed, type Group, type Groups } from './groups';
import { joinRanges, findLocation, readCidr, type NamedLocation, type NamedLocations } from './named-locations';
import type { AuthenticationStrength, Policy } from './policy';

/**
 * Three optional files that say what some IDs in a policy export stand for: named locations,
 * authentication strengths and groups. Without them, every result is the same as from the export alone.
 */

/** Found by lower-case ID. */
type Strengths = ReadonlyMap<string, AuthenticationStrength>;

export interface ExtraFiles {
  locations: { found: NamedLocations; warnings: string[] } | null;
  strengths: { found: Strengths; warnings: string[] } | null;
  groups: { found: Groups; warnings: string[] } | null;
}

export const noExtraFiles: ExtraFiles = { locations: null, strengths: null, groups: null };

export type ExtraOutcome =
  | { ok: true; extra: Partial<ExtraFiles> }
  | { ok: false; error: string };

type Json = Record<string, unknown>;

/** Entra allows 195 IP locations, and far fewer of anything else. */
const MAX_ENTRIES = 1000;
const STRENGTH_METHODS = 'grantControls.authenticationStrength.allowedCombinations';

/** Stops the whole file being read. Its message is shown to the person as it stands. */
class FileError extends Error {}

/** Reads untrusted text. It works out which of the three files it is, so nobody has to say. */
export function parseExtraFile(text: string, policies: Policy[]): ExtraOutcome {
  try {
    const { entries, warnings } = readList(text);
    if (entries.some((entry) => 'allowedCombinations' in entry)) {
      const found = byId(entries.map(readStrength));
      return { ok: true, extra: { strengths: { found, warnings } } };
    }
    if (entries.some((entry) => 'userCount' in entry)) {
      const found = byId(entries.map(readGroup));
      return { ok: true, extra: { groups: { found, warnings: [...warnings, ...groupWarnings(found, groupsUsed(policies))] } } };
    }
    const found = byId(entries.map(readLocation));
    const used = locationsUsed(policies);
    if (used.length && !used.some((id) => findLocation(found, id))) {
      throw new FileError('None of the locations your policies use are in this file. Check that both files come from the same tenant.');
    }
    return { ok: true, extra: { locations: { found, warnings: [...warnings, ...locationWarnings(found, used)] } } };
  } catch (error) {
    if (error instanceof FileError) return { ok: false, error: error.message };
    throw error;
  }
}

function readList(text: string): { entries: Json[]; warnings: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new FileError('This isn’t valid JSON. Check that the whole response was copied, including the last bracket.');
  }
  if (isObject(data) && 'error' in data) {
    throw new FileError('This is an error from Microsoft Graph, not a list. Check your permissions and run the request again.');
  }
  const list = isObject(data) ? data.value : data;
  if (!Array.isArray(list)) throw new FileError('This JSON doesn’t contain a list. Use the full response from one of the requests shown here.');
  if (list.length === 0) throw new FileError('This list is empty, so there’s nothing to add.');
  if (list.length > MAX_ENTRIES) throw new FileError(`This has ${list.length} entries, which is more than one tenant can have.`);
  const entries = list.map((entry, index) => {
    if (!isObject(entry)) throw new FileError(`Entry ${index + 1} isn’t a location, a strength or a group. Nothing was added.`);
    if ('DisplayName' in entry) throw new FileError('This looks like a PowerShell export, which names its settings differently. Use the command shown here instead.');
    if ('conditions' in entry) throw new FileError('This is a policy export. To check a different one, go back to the start page.');
    return entry;
  });
  const more = isObject(data) && data['@odata.nextLink'];
  return { entries, warnings: more ? ['Graph has more entries than one of your extra files contains, so some may be missing.'] : [] };
}

function readStrength(entry: Json, index: number): AuthenticationStrength {
  const { allowedCombinations } = entry;
  if (!isListOfText(allowedCombinations)) fail(index, 'allowedCombinations');
  return { id: text(entry, 'id', index), displayName: text(entry, 'displayName', index), allowedCombinations };
}

/** Takes only these three values, so a file that lists members can't bring their names into the report. */
function readGroup(entry: Json, index: number): Group {
  const { userCount } = entry;
  const counted = typeof userCount === 'number' && Number.isSafeInteger(userCount) && userCount >= 0;
  if (!counted && userCount !== null) fail(index, 'userCount');
  return { id: text(entry, 'id', index), name: text(entry, 'displayName', index), users: counted ? userCount : null };
}

function groupWarnings(found: Groups, used: string[]): string[] {
  const missing = used.filter((id) => !found.has(id)).length;
  if (used.length && missing === used.length) {
    throw new FileError('None of the groups your policies use are in this file. Check that both files come from the same tenant.');
  }
  return missing ? [`${missing} ${missing === 1 ? 'group your policies use isn’t' : 'groups your policies use aren’t'} in the groups file. It may be older than the export, or a policy may still name a deleted group.`] : [];
}

function readLocation(entry: Json, index: number): NamedLocation {
  const isIp = 'ipRanges' in entry;
  const isCountry = 'countriesAndRegions' in entry;
  const type = entry['@odata.type'];
  if ('groupTypes' in entry || 'securityEnabled' in entry) {
    throw new FileError('This lists groups but doesn’t count who’s in them. Use the groups script shown here instead.');
  }
  if (!isIp && !isCountry && !(typeof type === 'string' && type.endsWith('NamedLocation'))) {
    throw new FileError(`Entry ${index + 1} isn’t a named location, an authentication strength or a counted group. Nothing was added.`);
  }
  const base = { id: text(entry, 'id', index), name: text(entry, 'displayName', index) };
  const other = (about: string): NamedLocation => ({ ...base, kind: 'other', about });

  if (isIp) {
    if (!Array.isArray(entry.ipRanges)) fail(index, 'ipRanges');
    const ranges = entry.ipRanges.map((range) => (isObject(range) && typeof range.cidrAddress === 'string' ? readCidr(range.cidrAddress) : null));
    const readable = ranges.filter((range) => range !== null);
    if (!ranges.length || readable.length < ranges.length) return other('IP ranges this check can’t read');
    return { ...base, kind: 'ip', trusted: entry.isTrusted === true, ranges: joinRanges(readable), listed: ranges.length };
  }
  if (isCountry) {
    const codes = entry.countriesAndRegions;
    if (!isListOfText(codes)) fail(index, 'countriesAndRegions');
    if (!codes.length || !codes.every((code) => /^[A-Z]{2}$/i.test(code))) return other('countries this check can’t read');
    const lookup = entry.countryLookupMethod ?? 'clientIpAddress';
    if (lookup !== 'clientIpAddress') return other(lookup === 'authenticatorAppGps' ? 'countries, by GPS' : 'countries, by a method this check doesn’t know');
    return { ...base, kind: 'country', codes: new Set(codes.map((code) => code.toUpperCase())), includesUnknown: entry.includeUnknownCountriesAndRegions === true };
  }
  return other('a type this check can’t compare');
}

function locationWarnings(found: NamedLocations, used: string[]): string[] {
  const missing = used.filter((id) => !findLocation(found, id)).length;
  return missing ? [`${missing} ${missing === 1 ? 'location your policies use isn’t' : 'locations your policies use aren’t'} in the named locations file. It may be older than the export.`] : [];
}

/** The IDs of the named locations that policies point to. */
export function locationsUsed(policies: Policy[]): string[] {
  const ids = policies.flatMap(({ conditions: { locations } }) => [...(locations?.includeLocations ?? []), ...(locations?.excludeLocations ?? [])]);
  // The last one stands for MFA trusted IPs, which aren't a named location.
  return [...new Set(ids.map((id) => id.toLowerCase()))].filter((id) => !['all', 'alltrusted', '00000000-0000-0000-0000-000000000000'].includes(id));
}

/** Does any policy depend on locations at all, including "all trusted locations"? */
export function usesLocations(policies: Policy[]): boolean {
  return locationsUsed(policies).length > 0
    || policies.some(({ conditions: { locations } }) => [locations?.includeLocations, locations?.excludeLocations].some((ids) => ids?.includes('AllTrusted')));
}

/** Strengths that the export names without saying which methods they allow. */
export function strengthsMissing(policies: Policy[]): number {
  return policies.filter(({ grantControls }) => grantControls?.authenticationStrength?.allowedCombinations.length === 0).length;
}

/** Adds what the extra files say to copies of the policies. The export's own values always win. */
export function addExtras(policies: Policy[], { locations, strengths, groups }: ExtraFiles): Policy[] {
  if (!locations && !strengths && !groups) return policies;
  return policies.map((policy) => {
    const place = policy.conditions.locations;
    const detailed = locations && place
      ? { ...policy, conditions: { ...policy.conditions, locations: { ...place, named: locations.found } } } : policy;
    const { users } = detailed.conditions;
    const sized = groups && users
      ? { ...detailed, conditions: { ...detailed.conditions, users: { ...users, groups: groups.found } } } : detailed;
    return strengths ? addMethods(sized, strengths.found) : sized;
  });
}

function addMethods(policy: Policy, strengths: Strengths): Policy {
  const grant = policy.grantControls;
  const strength = grant?.authenticationStrength;
  const found = strength && strengths.get(strength.id.toLowerCase());
  if (!found || strength.allowedCombinations.length || !found.allowedCombinations.length) return policy;
  return {
    ...policy,
    grantControls: { ...grant, authenticationStrength: found },
    uncertainSettings: policy.uncertainSettings.filter((setting) => setting !== STRENGTH_METHODS),
  };
}

function byId<T extends { id: string }>(items: T[]): ReadonlyMap<string, T> {
  const found = new Map(items.map((item) => [item.id.toLowerCase(), item]));
  if (found.size < items.length) throw new FileError('Two entries in this file share an ID, so it can’t be relied on. Nothing was added.');
  return found;
}

function text(entry: Json, key: string, index: number): string {
  const value = entry[key];
  if (typeof value !== 'string') fail(index, key);
  return value;
}

function fail(index: number, key: string): never {
  throw new FileError(`Entry ${index + 1} has a missing or unexpected value for ${key}. Nothing was added.`);
}

function isListOfText(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
