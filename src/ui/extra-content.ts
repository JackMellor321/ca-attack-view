import { locationsUsed, strengthsMissing, usesLocations, type ExtraFiles } from '../model/extra-files';
import { findGroup, groupsUsed } from '../model/groups';
import { findLocation } from '../model/named-locations';
import type { Policy } from '../model/policy';
import type { AttackResult } from '../model/result';
import { list } from '../rules/attack-rule';
import { addLocationsAdvice } from '../rules/location-reach';
import { isObjectId } from '../attacks/policy-setup';
import countGroups from './count-groups.ps1?raw';

/** The wording for the optional extra files, kept apart from the page so it can be tested. */

const graph = 'https://graph.microsoft.com/v1.0';
const save = (request: string, file: string) => `Invoke-MgGraphRequest -Method GET -Uri ${request} -OutputFilePath ${file}`;
const locationRequest = `${graph}/identity/conditionalAccess/namedLocations`;
const strengthRequest = `${graph}/policies/authenticationStrengthPolicies`;

export const extraTitles: Record<keyof ExtraFiles, string> = { locations: 'Named locations', strengths: 'Authentication strengths', groups: 'Groups' };

export const extraRequests = [
  { title: extraTitles.locations, request: locationRequest, command: save(locationRequest, 'locations.json') },
  { title: extraTitles.strengths, request: strengthRequest, command: save(strengthRequest, 'strengths.json') },
];

/** Graph counts one group at a time, so this asks about only the groups the policies use. Null if they use none. */
export function groupScript(policies: Policy[]): string | null {
  // The export is untrusted, and someone is about to run this.
  const ids = groupsUsed(policies).filter((id) => id === id.trim() && isObjectId(id));
  return ids.length ? countGroups.replace("'GROUP-IDS'", ids.map((id) => `'${id}'`).join(', ')) : null;
}

const isOn = ({ state }: Policy) => state === 'enabled';

/** The files that could change a result. Policies that aren't on don't protect anything, so they don't count. */
export function extrasNeeded(policies: Policy[]): (keyof ExtraFiles)[] {
  const on = policies.filter(isOn);
  return [
    ...(usesLocations(on) ? ['locations' as const] : []),
    ...(strengthsMissing(on) ? ['strengths' as const] : []),
    ...(on.some(dependsOnGroup) ? ['groups' as const] : []),
  ];
}

/** An empty group would make a difference. Someone in "All users" is covered whatever the group holds. */
function dependsOnGroup({ conditions: { users } }: Policy): boolean {
  return !!users?.includeGroups.length && !users.includeUsers.includes('All');
}

/** True when the named locations file could settle something this result leaves open. */
export function awaitsLocations({ result, cannotVerify }: AttackResult): boolean {
  return result === 'cant-tell' && cannotVerify.some((item) => item.includes(addLocationsAdvice));
}

/** What the closed panel says. It only stands out while a file that could change a result is missing. */
export function invitation(extras: ExtraFiles, policies: Policy[], results: AttackResult[]): { title: string; text: string; missing: boolean } {
  const missing = extrasNeeded(policies).filter((kind) => !extras[kind]);
  const added = (['locations', 'strengths', 'groups'] as const).filter((kind) => extras[kind]).map((kind) => extraTitles[kind].toLowerCase());
  if (!missing.length) {
    return {
      title: added.length ? 'Extra files' : 'Add extra files', missing: false,
      text: added.length ? `Added: ${list(added)}.`
        : usesLocations(policies) || strengthsMissing(policies) || policies.some(dependsOnGroup) ? 'Only policies that aren’t on depend on what these files hold, so adding them won’t change a result yet.'
          : groupsUsed(policies).length ? 'You can add your groups, so the report names them. No file would change a result for this export.'
            : 'You can add named locations, authentication strengths and groups, but they won’t change anything for this export.',
    };
  }
  const waiting = results.filter(awaitsLocations).length;
  const on = policies.filter(isOn);
  const placed = on.filter((policy) => usesLocations([policy])).length;
  const unlisted = strengthsMissing(on);
  const grouped = on.filter(dependsOnGroup).length;
  return {
    title: `Add your ${list(missing.map((kind) => extraTitles[kind].toLowerCase()))}`, missing: true,
    text: [
      ...(added.length ? [`Added: ${list(added)}.`] : []),
      ...(missing.includes('locations') ? [
        `${placed === 1 ? '1 policy that’s on depends' : `${placed} policies that are on depend`} on where people sign in, but an export doesn’t say what your locations contain.`,
        ...(waiting ? [`${waiting === 1 ? '1 attack is' : `${waiting} attacks are`} marked Can’t tell, and your named locations could help settle ${waiting === 1 ? 'it' : 'them'}.`] : []),
      ] : []),
      ...(missing.includes('strengths') ? [
        `${unlisted === 1 ? '1 policy that’s on names an authentication strength' : `${unlisted} policies that are on name an authentication strength`} without saying which methods it allows.`,
      ] : []),
      ...(missing.includes('groups') ? [
        `${grouped === 1 ? '1 policy that’s on applies to a group' : `${grouped} policies that are on apply to groups`}, but an export doesn’t say if anyone is in ${grouped === 1 ? 'it' : 'them'}.`,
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
    policies.some(dependsOnGroup)
      ? `Groups: yes. ${policies.filter(isOn).some(dependsOnGroup) ? 'A policy for an empty group stops counting as help. ' : 'The policies that apply to groups aren’t on, so no result changes yet. '}The report also names each group and says how many users it has. It still can’t say who they are.`
      : groupsUsed(policies).length
        ? 'Groups: names only. The report can name the groups your policies leave out and say how many users they have, but no result would change.'
        : 'Groups: no. None of your policies uses one.',
  ];
}

export function describeAdded({ locations, strengths, groups }: ExtraFiles, policies: Policy[]): { kind: keyof ExtraFiles; title: string; text: string }[] {
  const used = locations ? locationsUsed(policies).filter((id) => findLocation(locations.found, id)).length : 0;
  const filled = strengths ? policies.filter(({ grantControls }) => {
    const strength = grantControls?.authenticationStrength;
    return strength && !strength.allowedCombinations.length && strengths.found.get(strength.id.toLowerCase())?.allowedCombinations.length;
  }).length : 0;
  const named = groups ? groupsUsed(policies).flatMap((id) => groups.found.get(id) ?? []) : [];
  const empty = named.filter(({ users }) => users === 0).length;
  return [
    ...(locations ? [{
      kind: 'locations' as const, title: extraTitles.locations,
      text: `${count(locations.found.size, 'location')} read. Your policies use ${used || 'none'} of them${usesLocations(policies) && !used ? ' by name' : ''}.`,
    }] : []),
    ...(strengths ? [{
      kind: 'strengths' as const, title: extraTitles.strengths,
      text: `${count(strengths.found.size, 'strength')} read. ${filled ? `This filled in the methods for ${count(filled, 'policy', 'policies')}.` : 'Nothing was missing from your export, so none were needed.'}`,
    }] : []),
    ...(groups ? [{
      kind: 'groups' as const, title: extraTitles.groups,
      text: `${count(groups.found.size, 'group')} read. Your policies use ${named.length || 'none'} of them${empty ? `, and ${empty} of those ${empty === 1 ? 'has' : 'have'} no users` : ''}.`,
    }] : []),
  ];
}

/** Says what the files added to the report when they left every result alone. */
export function whenNothingChanged({ locations, groups }: ExtraFiles, policies: Policy[]): string {
  return [
    'No attack result changed.',
    ...(locations && usesLocations(policies) ? ['Where a policy depends on location, the report now says which places it covers.'] : []),
    ...(groupsUsed(policies).some((id) => findGroup(groups?.found, id)) ? ['The report now names your groups.'] : []),
  ].join(' ');
}

export function extraWarnings({ locations, strengths, groups }: ExtraFiles): string[] {
  return [...new Set([locations, strengths, groups].flatMap((file) => file?.warnings ?? []))];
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
