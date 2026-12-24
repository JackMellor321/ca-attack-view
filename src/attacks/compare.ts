import type { Policy } from '../model/policy';
import type { AttackResult, Exclusion } from '../model/result';
import { stable } from '../model/stable';
import { exclusionsOf } from '../rules/coverage';
import { assess } from './assess';
import type { Attack } from './catalogue';
import { couldAffect } from './next-change';

/**
 * Compares two exports of the same tenant by attack: which results changed, and which policy
 * changes explain it. Policies that changed without moving any attack are listed, not judged.
 */

/** One policy in both exports, or in only one of them. */
export type PolicyPair =
  | { before: Policy; after: Policy }
  | { before: Policy; after: null }
  | { before: null; after: Policy };

/** `unclear` means one side is Can't tell, so nothing proves which is better. */
export type Direction = 'worse' | 'better' | 'unclear' | 'same';

export interface Cause {
  /** `each`: any one of these would have done it. `together`: it took all of them. */
  kind: 'each' | 'together';
  /** Places in the comparison's pairs. */
  pairs: number[];
}

export interface ExclusionChange {
  pair: number;
  exclusion: Exclusion;
  change: 'added' | 'removed';
}

export interface AttackComparison {
  attack: Attack;
  before: AttackResult;
  after: AttackResult;
  direction: Direction;
  /** The result is the same, but the reason for it or who is left out isn't. */
  detailChanged: boolean;
  cause: Cause | null;
  /** Changes to who or what is left out by policies that help against the attack in both exports. */
  exclusions: ExclusionChange[];
}

export interface Comparison {
  pairs: PolicyPair[];
  attacks: AttackComparison[];
  /** Attacks whose rule crashed on either export, so there's nothing to compare. */
  failed: Attack[];
}

export function comparePolicies(attacks: Attack[], before: Policy[], after: Policy[]): Comparison {
  const pairs = pairPolicies(before, after);
  const changed = pairs.flatMap((pair, index) => (isChanged(pair) ? [index] : []));
  const old = resultsOf(attacks, before);
  const now = resultsOf(attacks, after);
  const failed: Attack[] = [];

  const compared = attacks.flatMap((attack): AttackComparison[] => {
    const from = old.get(attack.id);
    const to = now.get(attack.id);
    if (!from || !to) {
      failed.push(attack);
      return [];
    }
    const direction = directionOf(from, to);
    const exclusions = compareExclusions(attack, pairs);
    const sameReason = from.reason === to.reason;
    const detailChanged = direction === 'same' && (!sameReason || exclusions.length > 0);
    return [{
      attack, before: from, after: to, direction, detailChanged, exclusions,
      cause: direction !== 'same' ? findCause(attack, enabledOnly(pairs), changed, standing)
        : !sameReason ? findCause(attack, pairs, changed, ({ reason }) => reason)
        : detailChanged ? { kind: 'together', pairs: [...new Set(exclusions.map(({ pair }) => pair))] }
        : null,
    }];
  });
  return { pairs, attacks: compared, failed };
}

/**
 * Entra keeps a policy's ID when it's edited or renamed, so that's what matches. A policy that
 * was deleted and made again has a new ID, so what's left is matched by name if that's certain.
 */
export function pairPolicies(before: Policy[], after: Policy[]): PolicyPair[] {
  const unmatched = new Set(after);
  const partners = new Map<Policy, Policy>();
  const match = (policy: Policy, partner: Policy | undefined) => {
    if (!partner) return;
    partners.set(policy, partner);
    unmatched.delete(partner);
  };

  for (const policy of before) match(policy, [...unmatched].find(({ id }) => id === policy.id));
  const left = before.filter((policy) => !partners.has(policy));
  const spare = [...unmatched];
  for (const policy of left) {
    const named = ({ displayName }: Policy) => displayName === policy.displayName;
    if (left.filter(named).length === 1 && spare.filter(named).length === 1) match(policy, spare.find(named));
  }

  return [
    ...before.map((policy): PolicyPair => {
      const partner = partners.get(policy);
      return partner ? { before: policy, after: partner } : { before: policy, after: null };
    }),
    ...[...unmatched].map((policy): PolicyPair => ({ before: null, after: policy })),
  ];
}

/** Ignores when a policy was last saved, because saving it without a change moves the date. */
export function isChanged({ before, after }: PolicyPair): boolean {
  if (!before || !after) return true;
  return stable({ ...before, changedAt: null }) !== stable({ ...after, changedAt: null });
}

/** True when a policy was changed more recently in the export given as the older one. */
export function looksReversed(pairs: PolicyPair[]): boolean {
  return pairs.some(({ before, after }) =>
    before && after && before.id === after.id
    && before.changedAt !== null && after.changedAt !== null && before.changedAt > after.changedAt);
}

/** True when nothing links the two exports. */
export function looksUnrelated(pairs: PolicyPair[]): boolean {
  const has = (side: keyof PolicyPair) => pairs.some((pair) => pair[side]);
  return has('before') && has('after') && !pairs.some(({ before, after }) => before && after);
}

const order = ['gets-through', 'coverage-gap', 'exclusions-only', 'blocked'];

function standing(result: AttackResult): string {
  return result.result === 'partial' ? result.partialReason : result.result;
}

function directionOf(before: AttackResult, after: AttackResult): Direction {
  const [from, to] = [standing(before), standing(after)];
  if (from === to) return 'same';
  if (from === 'cant-tell' || to === 'cant-tell') return 'unclear';
  return order.indexOf(to) > order.indexOf(from) ? 'better' : 'worse';
}

function resultsOf(attacks: Attack[], policies: Policy[]): Map<string, AttackResult> {
  return new Map(assess(attacks, policies).flatMap(({ attack, result }) => (result ? [[attack.id, result] as const] : [])));
}

/** A policy that isn't on can't change a result, only the reason given for it. Leaving them out is much faster. */
function enabledOnly(pairs: PolicyPair[]): PolicyPair[] {
  const on = (policy: Policy | null) => (policy?.state === 'enabled' ? policy : null);
  return pairs.map(({ before, after }) => ({ before: on(before), after: on(after) }) as PolicyPair);
}

/**
 * Applies the policy changes to the older export in different combinations and runs the rule
 * again each time, to find which are enough to give the newer result.
 */
function findCause(
  attack: Attack, pairs: PolicyPair[], changed: number[], read: (result: AttackResult) => string,
): Cause | null {
  // Leaving out policies that play no part in this attack saves most of the work in a large export.
  const matters = new Set(pairs.flatMap(({ before, after }, index) =>
    [before, after].some((policy) => policy && couldAffect(policy, attack)) ? [index] : []));
  const outcome = (applied: Set<number>) => {
    const policies = pairs.flatMap((pair, index) => {
      const policy = applied.has(index) ? pair.after : pair.before;
      return policy && matters.has(index) ? [policy] : [];
    });
    const [row] = assess([attack], policies);
    return row?.result ? read(row.result) : null;
  };

  const candidates = changed.filter((index) => matters.has(index));
  const goal = outcome(new Set(candidates));
  if (goal === outcome(new Set())) return null;
  const alone = candidates.filter((index) => outcome(new Set([index])) === goal);
  if (alone.length) return { kind: alone.length === 1 ? 'together' : 'each', pairs: alone };

  // Put changes back one at a time for as long as the result holds. What's left is all needed.
  const needed = new Set(candidates);
  for (let shrinking = true; shrinking;) {
    shrinking = false;
    for (const index of [...needed]) {
      needed.delete(index);
      if (outcome(needed) === goal) shrinking = true;
      else needed.add(index);
    }
  }
  return needed.size ? { kind: 'together', pairs: [...needed].sort((a, b) => a - b) } : null;
}

function compareExclusions(attack: Attack, pairs: PolicyPair[]): ExclusionChange[] {
  return pairs.flatMap(({ before, after }, pair) => {
    if (before?.state !== 'enabled' || after?.state !== 'enabled') return [];
    const old = exclusionsOf(before);
    const now = exclusionsOf(after);
    const missingFrom = (list: Exclusion[]) => ({ kind, value }: Exclusion) =>
      !list.some((item) => item.kind === kind && item.value === value);
    const changes: ExclusionChange[] = [
      ...now.filter(missingFrom(old)).map((exclusion): ExclusionChange => ({ pair, exclusion, change: 'added' })),
      ...old.filter(missingFrom(now)).map((exclusion): ExclusionChange => ({ pair, exclusion, change: 'removed' })),
    ];
    return changes.length && helps(attack, before) && helps(attack, after) ? changes : [];
  });
}

/** Does the policy, by itself, do anything to stop the attack? */
function helps(attack: Attack, policy: Policy): boolean {
  const [alone] = assess([attack], [policy]);
  return alone?.result?.policies.some(({ effect }) => effect === 'blocks' || effect === 'requires-control') ?? false;
}
