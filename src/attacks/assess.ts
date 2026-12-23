import type { Policy } from '../model/policy';
import type { AttackResult } from '../model/result';
import type { Attack } from './catalogue';

export type ResultKind = AttackResult['result'];

export type Assessment = { attack: Attack } & (
  | { status: 'assessed' | 'example'; result: AttackResult }
  | { status: 'not-built' | 'failed'; result: null }
);

/** Worst first, which is also the order results are listed in. */
export const resultKinds: ResultKind[] = ['gets-through', 'cant-tell', 'partial', 'blocked'];

/**
 * Runs every rule. Examples stand in for unwritten rules and must only be passed
 * for the fictional sample, never for an uploaded export.
 */
export function assess(
  attacks: Attack[],
  policies: Policy[],
  examples: Record<string, AttackResult> | null,
): Assessment[] {
  return attacks
    .map((attack) => assessOne(attack, policies, examples?.[attack.id]))
    .sort((a, b) => rank(a) - rank(b));
}

function assessOne(attack: Attack, policies: Policy[], example?: AttackResult): Assessment {
  if (attack.rule) {
    try {
      return { attack, status: 'assessed', result: attack.rule(policies) };
    } catch (error) {
      console.error(`The rule for ${attack.id} failed`, error);
      return { attack, status: 'failed', result: null };
    }
  }
  return example
    ? { attack, status: 'example', result: example }
    : { attack, status: 'not-built', result: null };
}

function rank({ status, result }: Assessment): number {
  if (result) return resultKinds.indexOf(result.result);
  return resultKinds.length + (status === 'failed' ? 0 : 1);
}

export function countResults(rows: Assessment[]): Record<ResultKind, number> {
  const counts = { 'gets-through': 0, 'cant-tell': 0, partial: 0, blocked: 0 };
  for (const { result } of rows) if (result) counts[result.result] += 1;
  return counts;
}

/** The page's main sentence. It leads with the worst news the results support. */
export function headline(rows: Assessment[]): string {
  const total = rows.filter((row) => row.result).length;
  const counts = countResults(rows);
  if (total === 0) return 'Your policies are loaded';
  if (counts['gets-through'] > 0) {
    return `${counts['gets-through']} of ${total} attacks ${counts['gets-through'] === 1 ? 'gets' : 'get'} through`;
  }
  if (counts['cant-tell'] > 0) return `This export can’t settle ${counts['cant-tell']} of ${total} attacks`;
  if (counts.partial > 0) return `No attack gets straight through, but ${counts.partial} ${counts.partial === 1 ? 'is' : 'are'} only partly stopped`;
  return total === 1 ? 'The one attack checked is blocked' : `All ${total} attacks are blocked`;
}
