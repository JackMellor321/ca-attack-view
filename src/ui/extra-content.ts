import { locationsUsed, strengthsMissing, usesLocations, type ExtraFiles } from '../model/extra-files';
import { findLocation } from '../model/named-locations';
import type { Policy } from '../model/policy';
import type { AttackResult } from '../model/result';
import { list } from '../rules/attack-rule';
import { addLocationsAdvice } from '../rules/location-reach';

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

const isOn = ({ state }: Policy) => state === 'enabled';

/** The files that could change a result. Policies that aren't on don't protect anything, so they don't count. */
export function extrasNeeded(policies: Policy[]): (keyof ExtraFiles)[] {
  const on = policies.filter(isOn);
  return [...(usesLocations(on) ? ['locations' as const] : []), ...(strengthsMissing(on) ? ['strengths' as const] : [])];
}

/** True when the named locations file could settle something this result leaves open. */
export function awaitsLocations({ result, cannotVerify }: AttackResult): boolean {
  return result === 'cant-tell' && cannotVerify.some((item) => item.includes(addLocationsAdvice));
}

/** What the closed panel says. It only stands out while a file that could change a result is missing. */
export function invitation(extras: ExtraFiles, policies: Policy[], results: AttackResult[]): { title: string; text: string; missing: boolean } {
  const missing = extrasNeeded(policies).filter((kind) => !extras[kind]);
  const added = (['locations', 'strengths'] as const).filter((kind) => extras[kind]).map((kind) => extraTitles[kind].toLowerCase());
  if (!missing.length) {
    return {
      title: added.length ? 'Extra files' : 'Add extra files', missing: false,
      text: added.length ? `Added: ${added.join(' and ')}.`
        : usesLocations(policies) || strengthsMissing(policies) ? 'Only policies that aren’t on use your named locations or authentication strengths, so adding them won’t change a result yet.'
          : 'You can add named locations and authentication strengths, but they won’t change anything for this export.',
    };
  }
  const waiting = results.filter(awaitsLocations).length;
  const on = policies.filter(isOn);
  const placed = on.filter((policy) => usesLocations([policy])).length;
  const unlisted = strengthsMissing(on);
  return {
    title: `Add your ${missing.map((kind) => extraTitles[kind].toLowerCase()).join(' and ')}`, missing: true,
    text: [
      ...(added.length ? [`Added: ${added.join(' and ')}.`] : []),
      ...(missing.includes('locations') ? [
        `${placed === 1 ? '1 policy that’s on depends' : `${placed} policies that are on depend`} on where people sign in, but an export doesn’t say what your locations contain.`,
        ...(waiting ? [`${waiting === 1 ? '1 attack is' : `${waiting} attacks are`} marked Can’t tell, and your named locations could help settle ${waiting === 1 ? 'it' : 'them'}.`] : []),
      ] : []),
      ...(missing.includes('strengths') ? [
        `${unlisted === 1 ? '1 policy that’s on names an authentication strength' : `${unlisted} policies that are on name an authentication strength`} without saying which methods it allows.`,
      ] : []),
    ].join(' '),
  };
}

/** Says honestly whether each file is worth fetching for this export. */
export function whatExtrasAdd(policies: Policy[]): string[] {
  const locations = locationsUsed(policies).length;
  const missing = strengthsMissing(policies);
  const anyStrength = policies.some(({ grantControls }) => grantControls?.authenticationStrength);
  return [
    usesLocations(policies)
      ? `Named locations: yes. Your policies use ${locations ? count(locations, 'named location') : 'all trusted locations'}, and the file says what’s inside. ${usesLocations(policies.filter(isOn))
        ? 'That can settle a Can’t tell, and a Partial can become Blocked if your policies cover every place between them.'
        : 'Those policies aren’t on, so no result changes yet.'}`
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

/** Confirms what was added and whether it made a difference. */
export function confirmation(added: { title: string }[], changed: number): { title: string; text: string } {
  const titles = added.map(({ title }, index) => (index ? title.toLowerCase() : title));
  return {
    title: `${list(titles)} added`,
    text: changed ? `${count(changed, 'result')} changed.` : 'No result changed.',
  };
}
