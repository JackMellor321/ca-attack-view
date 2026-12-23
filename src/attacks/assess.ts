import type { Policy } from '../model/policy';
import type { AttackResult } from '../model/result';
import type { Attack } from './catalogue';

export type ResultKind = AttackResult['result'];

export type Assessment = { attack: Attack } & (
  | { status: 'assessed'; result: AttackResult }
  | { status: 'failed'; result: null }
);

/** Worst first, which is also the order results are listed in. */
export const resultKinds: ResultKind[] = ['gets-through', 'cant-tell', 'partial', 'blocked'];

/** Runs every rule. If one crashes, it has no result, so the page never shows a guess. */
export function assess(attacks: Attack[], policies: Policy[]): Assessment[] {
  return attacks
    .map((attack) => assessOne(attack, policies))
    .sort((a, b) => rank(a) - rank(b));
}

function assessOne(attack: Attack, policies: Policy[]): Assessment {
  try {
    return { attack, status: 'assessed', result: attack.rule(policies) };
  } catch (error) {
    console.error(`The rule for ${attack.id} failed`, error);
    return { attack, status: 'failed', result: null };
  }
}

function rank({ result }: Assessment): number {
  return result ? resultKinds.indexOf(result.result) : resultKinds.length;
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
