import type { Assessment } from '../attacks/assess';
import type { Suggestion } from '../attacks/next-change';
import type { Policy } from '../model/policy';
import type { AttackResult, Exclusion, PolicyEvidence, Source } from '../model/result';
import { exclusionsOf } from '../rules/coverage';
import { groupExclusions } from './result-labels';

/** Gathers what the printed report shows once at the end, so each attack can point to it. */

export interface ReportExclusion {
  /** A short name to point to, such as "E1". */
  ref: string;
  kind: Exclusion['kind'];
  value: string;
  policies: string[];
}

/** Every exclusion in every policy, whether or not an attack involves the policy. */
export function listExclusions(policies: Policy[]): ReportExclusion[] {
  return groupExclusions(policies.flatMap(exclusionsOf)).map((exclusion, index) => ({ ref: `E${index + 1}`, ...exclusion }));
}

const nouns: Record<Exclusion['kind'], [one: string, many: string]> = {
  user: ['user', 'users'],
  group: ['group', 'groups'],
  role: ['role', 'roles'],
  guest: ['set of guests', 'sets of guests'],
  application: ['app', 'apps'],
  'service-principal': ['service principal', 'service principals'],
};

/** For example "2 groups and 1 user (E1, E2 and E4)". */
export function describeExclusions(result: AttackResult, all: ReportExclusion[]): string {
  const found = groupExclusions(result.exclusions);
  if (!found.length) return 'None in the policies involved';
  const counts = [...new Set(found.map(({ kind }) => kind))].map((kind) => {
    const { length } = found.filter((exclusion) => exclusion.kind === kind);
    return `${length} ${nouns[kind][length === 1 ? 0 : 1]}`;
  });
  const refs = all.filter(({ kind, value }) => found.some((item) => item.kind === kind && item.value === value)).map(({ ref }) => ref);
  return `${join(counts)} (${join(refs)})`;
}

/** Policies with the same part in an attack, listed together. */
export function groupPolicies(result: AttackResult): { effect: PolicyEvidence['effect']; names: string[] }[] {
  const effects = [...new Set(result.policies.map(({ effect }) => effect))];
  return effects.map((effect) => ({ effect, names: result.policies.filter((policy) => policy.effect === effect).map(({ name }) => name) }));
}

/** About two lines on paper. A longer list of names uses the policies' short references instead. */
const MOST_TEXT = 160;

/** Each policy's reference is its place in the policy table, such as "P3". */
export function namePolicies(names: string[], policies: Policy[]): string {
  const inFull = names.join(', ');
  if (inFull.length <= MOST_TEXT) return inFull;
  return names.map((name) => {
    const places = policies.flatMap(({ displayName }, index) => (displayName === name ? [index + 1] : []));
    // Two policies can share a name. A reference would then have to guess which one is meant.
    return places.length === 1 ? `P${places[0]}` : name;
  }).join(', ');
}

/** What the suggestion comes to, for the page and the printed report. */
export function describeSuggestion(suggestion: Suggestion, policies: Policy[]): string {
  if (suggestion.kind === 'none') {
    const off = policies.some(({ state }) => state !== 'enabled');
    return [
      off ? 'Turning on one of the policies already here wouldn’t stop more attacks for certain.'
        : policies.length ? 'Every policy in this export is already on.' : 'There’s no policy here to turn on.',
      suggestion.mayHelp.length ? `The export can’t prove whether ${quote(suggestion.mayHelp)} would help.` : '',
      suggestion.tooBroad.length ? `${quote(suggestion.tooBroad)} would block nearly every sign-in, so turning on a policy like that isn’t suggested.` : '',
      'The next step is a new policy or a change to one that’s on. Open an attack that isn’t stopped to see what it needs.',
    ].filter(Boolean).join(' ');
  }
  const { index, stopped, partly, equals, outOf } = suggestion;
  const name = `“${policies[index]!.displayName}”`;
  const attacks = (count: number) => `${count} more ${count === 1 ? 'attack' : 'attacks'}`;
  const helps = stopped.length
    ? `stop ${attacks(stopped.length)}${stopped.some(({ to }) => to.result === 'partial') ? ', apart from exclusions' : ''}${partly.length ? `, and help in part with ${partly.length}` : ''}`
    : `help with ${attacks(partly.length)}, but only in part`;
  return [
    `If it were on, ${name} would ${helps}.`,
    outOf === 1 ? 'It’s the only policy that isn’t on.'
      : equals.length ? `${quote(equals)} would do as much.`
        : outOf === 2 ? 'The other policy that isn’t on would do less.'
        : `The other ${outOf - 1} policies that aren’t on would do less.`,
  ].join(' ');
}

function quote(names: string[]): string {
  const shown = names.slice(0, 3).map((name) => `“${name}”`);
  return join(names.length > 3 ? [...shown, `${names.length - 3} more`] : shown);
}

export function listSources(rows: Assessment[], extra: Source[] = []): Source[] {
  const sources = [...rows.flatMap(({ attack, result }) => [
    ...(result?.sources ?? []),
    ...attack.techniques.map(({ id, name }) => ({ title: `${id} ${name}`, url: techniqueUrl(id) })),
  ]), ...extra];
  return [...new Map(sources.map((source) => [source.url, source])).values()];
}

export function techniqueUrl(id: string): string {
  return `https://attack.mitre.org/techniques/${id.replace('.', '/')}/`;
}

function join(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}
