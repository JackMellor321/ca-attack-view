import type { Policy } from './policy';

/**
 * Names and sizes of the groups that policies use. The policy export gives only their IDs, so this
 * comes from an optional file. It never holds members, so it can't say who a policy covers.
 */
export interface Group {
  id: string;
  /** Untrusted text from the upload. Never render it as HTML. */
  name: string;
  /** Users in the group or in groups nested inside it, guests included. Null if they couldn't be counted. */
  users: number | null;
}

/** Found by lower-case ID. */
export type Groups = ReadonlyMap<string, Group>;

export function findGroup(groups: Groups | undefined, id: string): Group | undefined {
  return groups?.get(id.toLowerCase());
}

/** For example "12 users". Empty if they couldn't be counted. */
export function describeSize(users: number | null): string {
  return users === null ? '' : users === 0 ? 'no users' : `${users} user${users === 1 ? '' : 's'}`;
}

/** The groups a policy applies to, without any that are known to be empty. */
export function groupsWithPeople({ conditions: { users }, uncertainSettings }: Policy): string[] {
  if (!users) return [];
  // If part of who it applies to couldn't be read, an empty group proves nothing.
  if (uncertainSettings.some((path) => path.startsWith('conditions.users'))) return users.includeGroups;
  return users.includeGroups.filter((id) => findGroup(users.groups, id)?.users !== 0);
}

/** The IDs of every group that policies include or exclude. */
export function groupsUsed(policies: Policy[]): string[] {
  const ids = policies.flatMap(({ conditions: { users } }) => [...(users?.includeGroups ?? []), ...(users?.excludeGroups ?? [])]);
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}
