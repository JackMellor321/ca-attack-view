import { findLocation, hasEveryCountry, isTrustedRange } from '../model/named-locations';
import type { Policy, PolicyConditions } from '../model/policy';

/** What can be said about where one policy applies. */

type Locations = NonNullable<PolicyConditions['locations']>;

/** Ends each note that the named locations file could settle, so the page can offer to add it. */
export const addLocationsAdvice = 'Adding your named locations file shows what’s inside.';

/**
 * Says what's missing when nobody can tell which places a policy covers, or null. An ID alone
 * could stand for every country. Trusted locations are only ever IP ranges an admin has vouched
 * for, so they count as a known, limited place.
 */
export function unclearPlaces({ displayName, conditions: { locations } }: Policy): string | null {
  if (!locations) return null;
  const { includeLocations, excludeLocations, named } = locations;
  const isKnown = (id: string) => {
    const location = named && findLocation(named, id);
    return id === 'All' || isTrustedRange(id) || (location !== undefined && location.kind !== 'other');
  };
  if (includeLocations.some(isKnown) && excludeLocations.every(isKnown)) return null;
  return `Which places “${displayName}” covers. ${named
    ? 'Your named locations file doesn’t settle it.'
    : `The export gives only a location’s ID, which could stand for anywhere. ${addLocationsAdvice}`}`;
}

/** True when the places a policy leaves out add up to every country it covers, so it stops nobody. */
export function coversNowhere({ includeLocations, excludeLocations, named }: Locations): boolean {
  if (!named) return false;
  const countries = (ids: string[]) => ids.flatMap((id) => {
    const location = findLocation(named, id);
    return location?.kind === 'country' ? [location] : [];
  });
  const leftOut = countries(excludeLocations);
  const codes = new Set(leftOut.flatMap((location) => [...location.codes]));
  // Addresses that match no country don't count, because an attacker only has to use one that does.
  if (hasEveryCountry(codes)) return true;
  const covered = countries(includeLocations);
  return covered.length > 0 && covered.length === includeLocations.length
    && covered.every((location) => [...location.codes].every((code) => codes.has(code))
      && (!location.includesUnknown || leftOut.some(({ includesUnknown }) => includesUnknown)));
}
