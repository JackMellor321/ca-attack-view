import type { Group, Groups } from '../model/groups';

/** One entry of the optional groups file. */
export function groupEntry(id: string, userCount: unknown, displayName = id) {
  return { id, displayName, userCount };
}

/** What the file says, for tests that start from policies. */
export function knownGroups(users: Record<string, number | null>): Groups {
  return new Map(Object.entries(users).map(([id, count]): [string, Group] => [id.toLowerCase(), { id, name: `Name of ${id}`, users: count }]));
}
