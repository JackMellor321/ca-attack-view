import type { Policy } from '../model/policy';
import type { AttackResult, Source } from '../model/result';
import { onlyBlocks } from '../rules/controls';
import { measure, type Aim } from '../rules/coverage';
import { conditionalAccess, learn, modernClients } from '../rules/shared';
import { assess } from './assess';
import type { Attack } from './catalogue';

/**
 * Which one policy that isn't on would stop the most attacks if it were? It turns on each
 * in turn and runs the same rules again. It never invents a policy the export doesn't have.
 */
export type Suggestion =
  | {
    kind: 'turn-on';
    /** The policy's place in the export, because names and IDs can repeat. */
    index: number;
    /** Attacks that would be Blocked, or stopped for everyone but the exclusions. */
    stopped: Move[];
    /** Attacks that would be stopped only in part. */
    partly: Move[];
    /** Other policies that would do as much. */
    equals: string[];
    /** How many policies aren't on. */
    outOf: number;
    /** What to do before turning it on. */
    checks: string[];
  }
  | {
    kind: 'none';
    /** Policies that might help, but the export can't prove it. */
    mayHelp: string[];
    /** Policies left out because they would block nearly every sign-in. */
    tooBroad: string[];
  };

export interface Move {
  attack: Attack;
  from: AttackResult;
  to: AttackResult;
}

export const suggestionSources: Source[] = [
  learn('Plan a Conditional Access deployment', `${conditionalAccess}/plan-conditional-access`),
  learn('Report-only mode', `${conditionalAccess}/concept-conditional-access-report-only`),
  learn('Security defaults', 'https://learn.microsoft.com/en-us/entra/fundamentals/security-defaults'),
];

/** Null when every attack is already stopped, so there's nothing to suggest. */
export function suggestChange(attacks: Attack[], policies: Policy[]): Suggestion | null {
  const before = new Map(assess(attacks, policies).map(({ attack, result }) => [attack.id, result]));
  if ([...before.values()].every((result) => !result || progress(result) === STOPPED)) return null;

  // A stopped attack can't improve, so there's no need to check it again.
  const open = attacks.filter(({ id }) => {
    const result = before.get(id);
    return result && progress(result) !== STOPPED;
  });
  const off = policies.flatMap((policy, index) => (policy.state === 'enabled' ? [] : [{ policy, index }]));
  const tooBroad = off.filter(({ policy }) => blocksOrdinaryUse(policy));
  // Policies that stay off can't change a result, only its wording. Leaving them out is much faster.
  const enabled = policies.filter(({ state }) => state === 'enabled');
  const unproven = new Set(assess(open, enabled).flatMap(({ attack, result }) => (result?.result === 'cant-tell' ? [attack.id] : [])));
  const candidates = off.filter((entry) => !tooBroad.includes(entry)).map(({ policy, index }) => {
    const affected = open.filter((attack) => couldAffect(policy, attack));
    const moves = assess(affected, [...enabled, { ...policy, state: 'enabled' }]).flatMap(({ attack, result: to }): Move[] => {
      const from = before.get(attack.id);
      return from && to ? [{ attack, from, to }] : [];
    });
    const better = moves.filter(({ from, to }) => progress(to) > progress(from));
    return {
      policy,
      index,
      stopped: better.filter(({ to }) => progress(to) === STOPPED),
      partly: better.filter(({ to }) => progress(to) !== STOPPED),
      mayHelp: moves.some(({ attack, to }) => to.result === 'cant-tell' && !unproven.has(attack.id)),
    };
  });

  type Candidate = (typeof candidates)[number];
  const compare = (a: Candidate, b: Candidate) => b.stopped.length - a.stopped.length || b.partly.length - a.partly.length;
  // Sorting keeps the export's order for a tie. Report-only wins one, because its effect may already be in the logs.
  const [best, ...others] = candidates
    .filter(({ stopped, partly }) => stopped.length || partly.length)
    .sort((a, b) => compare(a, b) || Number(a.policy.state === 'disabled') - Number(b.policy.state === 'disabled'));

  if (!best) {
    return {
      kind: 'none',
      mayHelp: candidates.filter(({ mayHelp }) => mayHelp).map(({ policy }) => policy.displayName),
      tooBroad: tooBroad.map(({ policy }) => policy.displayName),
    };
  }
  return {
    kind: 'turn-on',
    index: best.index,
    stopped: best.stopped,
    partly: best.partly,
    equals: others.filter((other) => compare(best, other) === 0).map(({ policy }) => policy.displayName),
    outOf: off.length,
    checks: checksFor(best.policy, policies.some(({ state }) => state === 'enabled')),
  };
}

/**
 * A quick check that saves most of the work in a large export. A policy that plays no part
 * in an attack on its own can't change that attack's result alongside others either. One for
 * certain platforms might, because it can cover the last ones the others leave open.
 */
export function couldAffect(policy: Policy, attack: Attack): boolean {
  if (policy.conditions.platforms) return true;
  const [alone] = assess([attack], [{ ...policy, state: 'enabled' }]);
  return alone?.result?.result !== 'gets-through' || alone.result.policies.some(({ effect }) => effect !== 'not-enough' && effect !== 'nobody');
}

const STOPPED = 2;

/** Can't tell scores nothing, so an unproven result never counts as an improvement. */
export function progress(result: AttackResult): number {
  if (result.result === 'blocked') return STOPPED;
  if (result.result === 'partial') return result.partialReason === 'exclusions-only' ? STOPPED : 1;
  return 0;
}

/**
 * Blocking all sign-ins stops nearly every attack, along with everyone's work. Such a policy
 * is most likely kept for an emergency, so it would be terrible advice.
 */
export function blocksOrdinaryUse(policy: Policy): boolean {
  const aims: Aim[] = [
    ...modernClients.map((route): Aim => ({ target: { kind: 'everyone' }, route })),
    { target: { kind: 'own-apps' }, route: { client: 'mobileAppsAndDesktopClients' } },
  ];
  return aims.some((aim) => ['covered', 'excluded'].includes(measure([policy], aim, onlyBlocks).status));
}

function checksFor({ state, conditions, grantControls }: Policy, anyOn: boolean): string[] {
  const untestable = conditions.applications.includeUserActions.length > 0;
  const { users } = conditions;
  const leavesOut = users && [...users.excludeUsers, ...users.excludeGroups, ...users.excludeRoles]
    .some((value) => !['None', 'GuestsOrExternalUsers'].includes(value));
  return [
    state === 'disabled'
      ? 'Find out why it’s off. It may be unfinished, or kept for an emergency.'
      : 'It may be in report-only mode for a reason, so ask whoever set it up.',
    untestable
      ? 'Report-only mode can’t test a policy for user actions, so try it with a small pilot group first.'
      : state === 'disabled'
        ? 'Put it in report-only mode first, then check in the sign-in logs who it would affect.'
        : 'Check in the sign-in logs who it would have affected.',
    ...(grantControls?.builtInControls.includes('block')
      ? ['It blocks access, so make sure nobody it applies to needs what it blocks.'] : []),
    // A policy for service principals can't lock a person out.
    ...(conditions.clientApplications ? [] : [leavesOut
      ? 'Check that its exclusions include your emergency access accounts. The export shows only IDs.'
      : 'It leaves nobody out by user, group or role. Exclude your emergency access accounts first, which would make its results Partial.']),
    ...(anyOn ? [] : ['No policy is on, so security defaults may be protecting this tenant. They have to be turned off to use Conditional Access, so have policies ready to replace all they do.']),
  ];
}
