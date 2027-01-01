import { locationsUsed, strengthsMissing, usesLocations, type ExtraFiles } from '../model/extra-files';
import { findLocation } from '../model/named-locations';
import type { Policy } from '../model/policy';

/** The wording for the optional extra files, kept apart from the page so it can be tested. */

const graph = 'https://graph.microsoft.com/v1.0';
const save = (request: string, file: string) => `Invoke-MgGraphRequest -Method GET -Uri ${request} -OutputFilePath ${file}`;
const locationRequest = `${graph}/identity/conditionalAccess/namedLocations`;
const strengthRequest = `${graph}/policies/authenticationStrengthPolicies`;

export const extraTitles: Record<keyof ExtraFiles, string> = { locations: 'Named locations', strengths: 'Authentication strengths' };

export const extraRequests = [
  { title: extraTitles.locations, request: locationRequest, command: save(locationRequest, 'locations.json') },
  { title: extraTitles.strengths, request: strengthRequest, command: save(strengthRequest, 'strengths.json') },
];

/** Says honestly whether each file is worth fetching for this export. */
export function whatExtrasAdd(policies: Policy[]): string[] {
  const locations = locationsUsed(policies).length;
  const missing = strengthsMissing(policies);
  const anyStrength = policies.some(({ grantControls }) => grantControls?.authenticationStrength);
  return [
    usesLocations(policies)
      ? `Named locations: yes. Your policies use ${locations ? count(locations, 'named location') : 'all trusted locations'}, and the file says what’s inside. That can settle a Can’t tell, and a Partial can become Blocked if your policies cover every place between them.`
      : 'Named locations: no. None of your policies depends on location, so this file wouldn’t change anything.',
    missing
      ? `Authentication strengths: yes. ${missing === 1 ? 'One policy names a strength' : `${missing} policies name a strength`} without saying which methods it allows.`
      : anyStrength
        ? 'Authentication strengths: no. Your export already lists the methods each one allows.'
        : 'Authentication strengths: no. None of your policies uses one.',
  ];
}

export function describeAdded({ locations, strengths }: ExtraFiles, policies: Policy[]): { kind: keyof ExtraFiles; title: string; text: string }[] {
  const used = locations ? locationsUsed(policies).filter((id) => findLocation(locations.found, id)).length : 0;
  const filled = strengths ? policies.filter(({ grantControls }) => {
    const strength = grantControls?.authenticationStrength;
    return strength && !strength.allowedCombinations.length && strengths.found.get(strength.id.toLowerCase())?.allowedCombinations.length;
  }).length : 0;
  return [
    ...(locations ? [{
      kind: 'locations' as const, title: extraTitles.locations,
      text: `${count(locations.found.size, 'location')} read. Your policies use ${used || 'none'} of them${usesLocations(policies) && !used ? ' by name' : ''}.`,
    }] : []),
    ...(strengths ? [{
      kind: 'strengths' as const, title: extraTitles.strengths,
      text: `${count(strengths.found.size, 'strength')} read. ${filled ? `This filled in the methods for ${count(filled, 'policy', 'policies')}.` : 'Nothing was missing from your export, so none were needed.'}`,
    }] : []),
  ];
}

export function extraWarnings({ locations, strengths }: ExtraFiles): string[] {
  return [...new Set([...(locations?.warnings ?? []), ...(strengths?.warnings ?? [])])];
}

function count(number: number, one: string, many = `${one}s`): string {
  return `${number} ${number === 1 ? one : many}`;
}
