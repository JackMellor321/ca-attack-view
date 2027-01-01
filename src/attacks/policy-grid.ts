import type { Policy } from '../model/policy';
import type { AttackResult } from '../model/result';
import type { Assessment, ResultKind } from './assess';
import type { Attack } from './catalogue';

/**
 * What one policy does about one attack by itself. For a policy that isn't on, it's what the
 * policy would do if it were, so a mark must never be shown without saying which it is.
 */
export type Mark = 'stops' | 'stops-except' | 'in-part' | 'unclear' | 'none';

export interface GridRow {
  policy: Policy;
  /** One for each attack, in the grid's order. */
  marks: Mark[];
}

export interface PolicyGrid {
  attacks: { attack: Attack; result: AttackResult }[];
  rows: GridRow[];
}

/** An attack whose rule crashed has no result, so it's left out. */
export function buildGrid(assessments: Assessment[], policies: Policy[]): PolicyGrid {
  const attacks = assessments.flatMap(({ attack, result }) => (result ? [{ attack, result }] : []));
  const nothing = attacks.map(({ attack }) => attack.rule([]).result);
  return {
    attacks,
    rows: policies.map((policy) => ({ policy, marks: attacks.map(({ attack }, index) => markFor(attack, policy, nothing[index]!)) })),
  };
}

/** Runs the attack's own rule on this policy and no other. `nothing` is the result with no policies at all. */
function markFor(attack: Attack, policy: Policy, nothing: ResultKind): Mark {
  let alone: AttackResult;
  try {
    alone = attack.rule([{ ...policy, state: 'enabled' }]);
  } catch (error) {
    console.error(`The rule for ${attack.id} failed on one policy`, error);
    return 'unclear';
  }
  if (alone.result === 'blocked') return 'stops';
  if (alone.result === 'partial') return alone.partialReason === 'exclusions-only' ? 'stops-except' : 'in-part';
  // With no policies at all, some attacks are Can't tell anyway. That's only down to this policy if it's cited.
  if (alone.result === 'cant-tell') return nothing !== 'cant-tell' || alone.policies.length ? 'unclear' : 'none';
  // It closes only a lesser way in, such as legacy clients for password spray.
  if (alone.policies.some(({ effect }) => effect === 'blocks' || effect === 'requires-control')) return 'in-part';
  return 'none';
}

const definite: Mark[] = ['stops', 'stops-except', 'in-part'];

/** Policies that are on, split by whether they do anything. */
export function sortByWork({ rows }: PolicyGrid): { busiest: Policy[]; most: number; idle: Policy[] } {
  const on = rows.filter(({ policy }) => policy.state === 'enabled')
    .map(({ policy, marks }) => ({ policy, count: marks.filter((mark) => definite.includes(mark)).length, idle: marks.every((mark) => mark === 'none') }));
  const most = Math.max(0, ...on.map(({ count }) => count));
  return {
    busiest: most ? on.filter(({ count }) => count === most).map(({ policy }) => policy) : [],
    most,
    idle: on.filter(({ idle }) => idle).map(({ policy }) => policy),
  };
}
