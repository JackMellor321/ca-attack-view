import { findLocation, hasEveryCountry, type NamedLocation, type NamedLocations } from './named-locations';
import type { PolicyConditions } from './policy';

/** Says where a policy applies, once the named locations are known. */

type Locations = NonNullable<PolicyConditions['locations']>;

/** A longer list would swamp a sentence, so it's only counted. */
const MOST_NAMES = 3;

const countryNames = new Intl.DisplayNames('en-GB', { type: 'region', fallback: 'code' });

/** For example "sign-ins from outside “London office” (2 IP ranges)". */
export function describeLocations({ includeLocations, excludeLocations }: Locations, named: NamedLocations): string {
  const places = (ids: string[]) => {
    if (ids.length > MOST_NAMES) return `${ids.length} named locations`;
    return join(ids.map((id) => describePlace(id, named)));
  };
  if (includeLocations.includes('All')) {
    return excludeLocations.length ? `sign-ins from outside ${places(excludeLocations)}` : 'sign-ins from anywhere';
  }
  return `sign-ins from ${places(includeLocations) || 'nowhere'}${excludeLocations.length ? `, except from ${places(excludeLocations)}` : ''}`;
}

function describePlace(id: string, named: NamedLocations): string {
  if (id === 'AllTrusted') {
    const trusted = [...named.values()].filter((location) => location.kind === 'ip' && location.trusted);
    const names = trusted.length > MOST_NAMES ? `${trusted.length} named locations` : join(trusted.map(({ name }) => `“${name}”`));
    return `all trusted locations (${names || 'none in your file'})`;
  }
  const location = findLocation(named, id);
  return location ? `“${location.name}” (${describeContents(location)})` : 'a location that isn’t in your file';
}

function describeContents(location: NamedLocation): string {
  if (location.kind === 'other') return location.about;
  if (location.kind === 'ip') return `${location.listed} IP ${location.listed === 1 ? 'range' : 'ranges'}`;
  const codes = [...location.codes];
  const countries = hasEveryCountry(location.codes) ? ['every country'] : codes.length > MOST_NAMES ? [`${codes.length} countries`] : codes.map((code) => countryNames.of(code) ?? code);
  return join([...countries, ...(location.includesUnknown ? ['unknown countries'] : [])]);
}

function join(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}
