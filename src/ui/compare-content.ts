import { isChanged, looksReversed, looksUnrelated, type AttackComparison, type Comparison, type Direction, type PolicyPair } from '../attacks/compare';
import type { Policy } from '../model/policy';
import { policyPlans } from './limits';
import type { Exclusion } from '../model/result';

/** The wording of a comparison, kept apart from the page so it can be tested. */

export const groupTitles: Record<Exclude<Direction, 'same'>, { title: string; about: string }> = {
  worse: { title: 'Worse than before', about: 'The policies that are on now do less about these.' },
  better: { title: 'Better than before', about: 'The policies that are on now do more about these.' },
  unclear: { title: 'Changed, but can’t say which way', about: 'One of the exports leaves out something the answer depends on.' },
};

/** Worst news first, like the report's headline. */
export function compareHeadline(rows: AttackComparison[]): string {
  const count = (direction: Direction) => rows.filter((row) => row.direction === direction).length;
  const [worse, better, unclear] = [count('worse'), count('better'), count('unclear')];
  const attacks = (number: number) => `${number} ${number === 1 ? 'attack' : 'attacks'}`;
  if (worse && better) return `Protection got worse for ${attacks(worse)} and better for ${better}`;
  if (worse) return `Protection got worse for ${attacks(worse)}`;
  if (better) return `Protection got better for ${attacks(better)}`;
  if (unclear) return `${unclear} ${unclear === 1 ? 'result' : 'results'} changed, but the exports can’t say which way`;
  return 'No attack result changed';
}

export interface Side {
  name: string;
  policies: Policy[];
  warnings: string[];
}

/** What to read before trusting the comparison. */
export function compareWarnings({ pairs, failed }: Comparison, older: Side, newer: Side): string[] {
  const anyOn = ({ policies }: Side) => policies.some(({ state }) => state === 'enabled');
  return [
    ...(looksReversed(pairs) ? ['These may be the wrong way round. A policy in the older export was changed more recently than the same policy in the newer one.'] : []),
    ...(looksUnrelated(pairs) ? ['These exports have no policies in common, so they may be from different tenants.'] : []),
    ...(anyOn(older) && anyOn(newer) ? []
      : [`No policy is on in ${!anyOn(older) && !anyOn(newer) ? 'either export' : anyOn(older) ? 'the newer export' : 'the older export'}, so security defaults may have been protecting the tenant. Neither export shows them, so the real change could be different.`]),
    ...older.warnings.map((warning) => `Older export: ${warning}`),
    ...newer.warnings.map((warning) => `Newer export: ${warning}`),
    ...failed.map(({ name }) => `The check for ${name} stopped with an error, so it can’t be compared.`),
  ];
}

export function causeTitle({ cause }: AttackComparison): string {
  if (!cause || cause.pairs.length < 2) return 'What caused it';
  return cause.kind === 'each' ? 'What caused it: any one of these was enough' : 'What caused it: these changes together';
}

export interface PolicyChange {
  /** A short name to point to in print, such as "C1". */
  ref: string;
  /** Its place in the comparison's pairs. */
  index: number;
  pair: PolicyPair;
  name: string;
  kind: 'Added' | 'Removed' | 'Changed';
  /** The attacks it had a part in, by moving the result or by changing who is left out. */
  affects: string[];
}

export function listPolicyChanges({ pairs, attacks }: Comparison): PolicyChange[] {
  return pairs
    .flatMap((pair, index) => (isChanged(pair) ? [{ pair, index }] : []))
    .map(({ pair, index }, place) => ({
      ref: `C${place + 1}`,
      index,
      pair,
      name: (pair.after ?? pair.before)!.displayName,
      kind: !pair.before ? 'Added' : !pair.after ? 'Removed' : 'Changed',
      affects: attacks
        .filter(({ cause, exclusions }) => cause?.pairs.includes(index) || exclusions.some((change) => change.pair === index))
        .map(({ attack }) => attack.name),
    }));
}

export interface LeftOut {
  title: string;
  /** Whether the policies are on, so the exclusions apply today. */
  on: boolean;
  exclusions: Exclusion[];
}

/**
 * Who and what the policies behind the newer result leave out. Policies that aren't on are kept apart:
 * their exclusions change nothing yet, but anyone about to turn one on has to see them.
 */
export function listLeftOut({ after }: AttackComparison): LeftOut[] {
  const by = (on: boolean) => {
    const names = new Set(after.policies.filter(({ effect }) => (effect !== 'report-only' && effect !== 'disabled') === on).map(({ name }) => name));
    return after.exclusions.filter(({ policyName }) => names.has(policyName));
  };
  return [
    { title: 'Left out now', on: true, exclusions: by(true) },
    { title: 'Left out by policies that aren’t on', on: false, exclusions: by(false) },
  ].filter(({ exclusions }) => exclusions.length > 0);
}

export function isNewlyLeftOut({ exclusions }: AttackComparison, value: string): boolean {
  return exclusions.some(({ change, exclusion }) => change === 'added' && exclusion.value === value);
}

export const compareLimits: [title: string, text: string][] = [
  ['Changes to groups and locations', 'Someone can join an excluded group, or a named location can grow, without either export changing.'],
  [policyPlans.title, 'Rules in a policy plan, a preview feature, are enforced too. Microsoft Graph lists them separately, so neither export includes them.'],
  ['Security defaults', 'They aren’t in either export, so turning them on or off doesn’t show here.'],
  ['Per-user MFA', 'This older setting isn’t in either export and may add protection.'],
];

/** Keeps a break-glass group that every policy leaves out from filling a page. Unchanged policies have no reference to use instead. */
export function shortenNames(names: string[]): string {
  const inFull = names.join(', ');
  return inFull.length <= 240 || names.length <= 4 ? inFull : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more policies`;
}
