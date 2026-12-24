import { compareRanges, findLocation, type NamedLocation, type NamedLocations } from '../model/named-locations';
import type { Policy, PolicyConditions } from '../model/policy';

/**
 * Policies for different places can cover every sign-in between them, such as a block outside
 * the UK and MFA inside it. This splits the world into regions, so each can be checked by
 * itself. It needs the optional named locations file, and never guesses how two places relate.
 */
interface Region {
  /** Null for everywhere that no policy leaves out. */
  place: { id: string } | { country: string } | null;
  named: NamedLocations;
}

type Locations = NonNullable<PolicyConditions['locations']>;
type Relation = 'inside' | 'outside' | 'unsure';

/** Stands for addresses that match no country. */
const UNKNOWN_COUNTRY = '?';

/** Every attack asks about the same policies several times over. */
const known = new WeakMap<Policy[], Policy[][]>();

/**
 * For each region, the policies that apply throughout it. A policy that might only apply to
 * part of a region is left out of it, because it can't prove anything there.
 */
export function policiesByRegion(policies: Policy[]): Policy[][] {
  let found = known.get(policies);
  if (!found) {
    found = regionsOf(policies).map((region) => policies.filter(({ conditions: { locations } }) => !locations || appliesThroughout(locations, region)));
    known.set(policies, found);
  }
  return found;
}

/** Together these make up everywhere. Empty when there's nothing to split, or no file to split it with. */
function regionsOf(policies: Policy[]): Region[] {
  const conditions = policies.flatMap(({ conditions: { locations } }) => (locations ? [locations] : []));
  const named = conditions.find((locations) => locations.named)?.named;
  // Only a policy for everywhere can reach the places nobody has listed.
  if (!named || !conditions.some(({ includeLocations }) => includeLocations.includes('All'))) return [];

  const leftOut = unique(conditions.flatMap(({ excludeLocations }) => excludeLocations));
  const mentioned = unique(conditions.flatMap(({ includeLocations, excludeLocations }) => [...includeLocations, ...excludeLocations]));
  const byCountry = mentioned.flatMap((id) => {
    const location = findLocation(named, id);
    return location?.kind === 'country' ? [location] : [];
  });

  const ids = leftOut.filter((id) => findLocation(named, id)?.kind !== 'country');
  // Countries that are in all the same locations get the same answer, so one of them is enough.
  const alike = new Map<string, string>();
  for (const id of leftOut) {
    const location = findLocation(named, id);
    if (location?.kind !== 'country') continue;
    for (const country of [...location.codes, ...(location.includesUnknown ? [UNKNOWN_COUNTRY] : [])]) {
      alike.set(byCountry.map((other) => (hasCountry(other, country) ? '1' : '0')).join(''), country);
    }
  }
  return [null, ...ids.map((id) => ({ id })), ...[...alike.values()].map((country) => ({ country }))].map((place) => ({ place, named }));
}

function appliesThroughout({ includeLocations, excludeLocations }: Locations, { place, named }: Region): boolean {
  if (!includeLocations.some((id) => id === 'All' || (place && relate(place, id, named) === 'inside'))) return false;
  // By definition, nothing in the last region is left out of any policy.
  return !place || excludeLocations.every((id) => relate(place, id, named) === 'outside');
}

function relate(place: NonNullable<Region['place']>, id: string, named: NamedLocations): Relation {
  if ('id' in place && place.id.toLowerCase() === id.toLowerCase()) return 'inside';
  const other = findLocation(named, id);
  if ('country' in place) {
    // An IP range could be in any country.
    return other?.kind === 'country' ? (hasCountry(other, place.country) ? 'inside' : 'outside') : 'unsure';
  }
  const own = findLocation(named, place.id);
  if (own?.kind !== 'ip') return 'unsure';
  // "All trusted" can also hold MFA trusted IPs, which the file doesn't list, so nothing is certain to be outside it.
  if (id === 'AllTrusted') return own.trusted ? 'inside' : 'unsure';
  if (other?.kind !== 'ip') return 'unsure';
  return compare(own, other);
}

type IpLocation = Extract<NamedLocation, { kind: 'ip' }>;
/** The same pairs come up for every attack, and a location can have 2,000 ranges. */
const compared = new WeakMap<IpLocation, WeakMap<IpLocation, Relation>>();

function compare(inner: IpLocation, outer: IpLocation): Relation {
  const others = compared.get(inner) ?? new WeakMap<IpLocation, Relation>();
  compared.set(inner, others);
  let relation = others.get(outer);
  if (!relation) {
    const found = compareRanges(inner.ranges, outer.ranges);
    relation = found === 'overlaps' ? 'unsure' : found;
    others.set(outer, relation);
  }
  return relation;
}

function hasCountry({ codes, includesUnknown }: Extract<NamedLocation, { kind: 'country' }>, country: string): boolean {
  return country === UNKNOWN_COUNTRY ? includesUnknown : codes.has(country);
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}
