import type { Source } from '../model/result';

/** Wording and links shared by the hand-written example results. */

/** When the example results' sources were last checked. */
export const checked = '2026-12-23';

export const conditionalAccess = 'https://learn.microsoft.com/en-us/entra/identity/conditional-access';

export const groupMembers = 'Who is in the excluded groups. The export lists group IDs, not members.';

export function learn(title: string, url: string): Source {
  return { title, url };
}
