import type { AttackComparison, Comparison, Direction } from '../attacks/compare';
import { looksReversed, looksUnrelated } from '../attacks/compare';
import type { Policy } from '../model/policy';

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
