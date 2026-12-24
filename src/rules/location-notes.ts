import { findLocation } from '../model/named-locations';
import type { Policy } from '../model/policy';
import { conditionalAccess, learn } from './shared';

export const networkConditions = learn('Network conditions', `${conditionalAccess}/concept-assignment-network`);

/** What still can't be proved once the named locations are known. Says nothing without that file. */
export function locationNotes(policies: Policy[]): string[] {
  const used = policies.flatMap(({ conditions: { locations } }) => (locations?.named
    ? [...locations.includeLocations, ...locations.excludeLocations].map((id) => ({ id, location: findLocation(locations.named!, id) })) : []));
  return [
    ...(used.some(({ location }) => location?.kind === 'country')
      ? ['Where a sign-in really comes from. Microsoft works out the country from the IP address, so an attacker can use a VPN or proxy to appear to be somewhere else.'] : []),
    ...(used.some(({ id }) => id === 'AllTrusted')
      ? ['Whether “All trusted locations” covers more than your file shows. It also includes any MFA trusted IPs, an older setting kept somewhere else.'] : []),
  ];
}
