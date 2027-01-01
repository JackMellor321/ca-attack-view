import { findLocation, isTrustedRange } from '../model/named-locations';
import type { Policy } from '../model/policy';
import { conditionalAccess, learn } from './shared';

export const networkConditions = learn('Network conditions', `${conditionalAccess}/concept-assignment-network`);

/** What still can't be proved about the places policies rely on. Most of it needs the named locations file. */
export function locationNotes(policies: Policy[]): string[] {
  const used = policies.flatMap(({ conditions: { locations } }) => (locations?.named
    ? [...locations.includeLocations, ...locations.excludeLocations].map((id) => ({ id, location: findLocation(locations.named!, id) })) : []));
  const trustedOnly = policies.some(({ conditions: { locations } }) => locations && !locations.named
    && [...locations.includeLocations, ...locations.excludeLocations].some(isTrustedRange));
  return [
    ...(trustedOnly
      ? ['Which IP ranges your trusted locations cover. The export doesn’t list them, so this assumes they’re only networks you control.'] : []),
    ...(used.some(({ location }) => location?.kind === 'country')
      ? ['Where a sign-in really comes from. Microsoft works out the country from the IP address, so an attacker can use a VPN or proxy to appear to be somewhere else.'] : []),
    ...(used.some(({ id }) => id === 'AllTrusted')
      ? ['Whether “All trusted locations” covers more than your file shows. It also includes any MFA trusted IPs, an older setting kept somewhere else.'] : []),
  ];
}
