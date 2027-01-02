import type { ResultKind } from '../attacks/assess';
import { guestTypeNames, guestTypes } from '../rules/coverage';
import { nameOf } from '../model/entra-names';
import { describeSize } from '../model/groups';
import type { AttackResult, Exclusion, PolicyEvidence } from '../model/result';

export const resultLabels: Record<ResultKind, { name: string; meaning: string }> = {
  'gets-through': { name: 'Gets through', meaning: 'No policy that’s turned on stops it.' },
  'cant-tell': { name: 'Can’t tell', meaning: 'The answer depends on something the export leaves out.' },
  partial: { name: 'Partial', meaning: 'Stopped for some, but there’s a gap or an exclusion.' },
  blocked: { name: 'Blocked', meaning: 'Stopped for the whole target group, with no exclusions.' },
};

export const effectLabels: Record<PolicyEvidence['effect'], string> = {
  blocks: 'Blocks it',
  'requires-control': 'Asks for more than a password',
  'not-enough': 'On, but doesn’t stop this attack',
  nobody: 'On, but only for an empty group',
  'report-only': 'Report-only, so it doesn’t protect',
  disabled: 'Off, so it doesn’t protect',
};

export const exclusionLabels: Record<Exclusion['kind'], string> = {
  user: 'User',
  group: 'Group',
  role: 'Role',
  guest: 'Guests:',
  application: 'App',
  'service-principal': 'Service principal',
};

export function resultName(result: AttackResult): string {
  if (result.result !== 'partial') return resultLabels[result.result].name;
  return result.partialReason === 'exclusions-only' ? 'Partial: exclusions only' : 'Partial: coverage gap';
}

export interface GroupedExclusion {
  kind: Exclusion['kind'];
  value: string;
  /** Set for built-in roles and Microsoft's own apps, which have the same ID in every tenant, and for groups in the groups file. */
  name?: string;
  /** How many users a group has, such as "2 users", if the groups file says. */
  size?: string;
  policies: string[];
}

/** Lists each exclusion once, with every policy that has it. Guest types get readable names. */
export function groupExclusions(exclusions: Exclusion[]): GroupedExclusion[] {
  const groups = new Map<string, GroupedExclusion>();
  for (const { kind, value, policyName, group: known } of exclusions) {
    const key = `${kind} ${value}`;
    const name = kind === 'role' || kind === 'application' ? nameOf(kind, value) : known?.name;
    const size = known && describeSize(known.users);
    const group = groups.get(key) ?? { kind, value: kind === 'guest' ? nameGuests(value) : value, ...(name && { name }), ...(size && { size }), policies: [] };
    if (!group.policies.includes(policyName)) group.policies.push(policyName);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function nameGuests(value: string): string {
  const types = value.split(',');
  if (guestTypes.every((type) => types.includes(type))) return 'every type of guest or external user';
  return types.map((type) => guestTypeNames.get(type) ?? type).join(', ');
}
