import type { ClientAppType, Policy } from '../model/policy';
import type { AttackResult, AttackRule, Exclusion, PolicyEvidence, Source } from '../model/result';
import { stopsStolenPassword } from './controls';
import { locationNotes, networkConditions } from './location-notes';
import { exclusionsOf, guestTypeNames, measure, platformLimit, reachesNobody, type Coverage, type Judge, type Omission, type Route, type Target } from './coverage';

/** What's special about one attack. `attackRule` turns it into a rule. */
export interface AttackDefinition {
  attackId: string;
  targets: Target[];
  /** The attacker's main ways in. If none is stopped, the attack gets through. */
  routes: Route[];
  /** Lesser ways in, which also have to be closed for Blocked. */
  sideRoutes?: Route[];
  /** Does a policy's demand stop the attack? */
  stops: Judge;
  /** Does it at least make the attack harder? That's worth Partial, never Blocked. */
  hinders?: Judge;
  /**
   * The attacker needs only one opening. So if the only policies that apply have a control that
   * may not work anyway, and they certainly leave a gap, the attack gets through.
   */
  oneGapIsEnough?: boolean;
  /** Settings that may stop the attack, but depend on something outside the export. */
  mayStop?: (policy: Policy) => string | null;
  reasons: {
    blocked: string;
    /** Followed by "except for" and whoever is left out. */
    exclusions: string;
    gap: string;
    hindered?: string;
    getsThrough: string;
    /** Used instead when a policy asks for something, but not enough. */
    notEnough?: string;
  };
  /** Says which targets nothing covers. */
  describeMissing?: (missing: Target[]) => string;
  fixes: { exclusions: string; gap: string; getsThrough: string; cantTell: string };
  cannotVerify?: string[];
  sources: Source[];
  lastChecked: string;
}

const clientNames: Partial<Record<ClientAppType, string>> = {
  browser: 'browsers',
  mobileAppsAndDesktopClients: 'mobile and desktop apps',
  exchangeActiveSync: 'Exchange ActiveSync',
  other: 'other legacy clients',
};

export const securityDefaults =
  'Whether security defaults are on. No Conditional Access policy is, so they may be protecting this tenant.';

export function attackRule(attack: AttackDefinition): AttackRule {
  const rule: AttackRule = (policies) => {
    const on = policies.filter(({ state }) => state === 'enabled');
    const enabled = on.filter((policy) => !reachesNobody(policy));
    const main = survey(attack, enabled, attack.routes, attack.stops);
    const side = survey(attack, enabled, attack.sideRoutes ?? [], attack.stops);
    const hindered = attack.hinders ? survey(attack, enabled, attack.routes, attack.hinders) : [];
    const all = [...main, ...side];
    const maybe = enabled.flatMap((policy) => {
      const note = attack.mayStop?.(policy);
      return note ? [{ policy, note }] : [];
    });

    const outcome = decide(main, all, hindered, maybe.length > 0);
    const blocked = outcome.result === 'blocked';

    const findings = [...all, ...hindered];
    const helping = policiesIn(findings.filter(({ marginal }) => !marginal));
    const marginal = policiesIn(findings);
    const inactive = blocked ? [] : inactivePolicies(attack, policies);
    const forNobody = blocked ? [] : on.filter((policy) => !enabled.includes(policy) && wouldHelpSomeone(attack, policy));
    // What the result would be if every one of those were on.
    const potential = outcome.result === 'gets-through' && inactive.length
      ? rule(policies.map((policy) => (inactive.includes(policy) ? { ...policy, state: 'enabled' } : policy))) : null;
    const others = blocked ? [] : enabled.filter((policy) => !helping.has(policy));
    const notEnough = others.filter((policy) => fallsShort(attack, policy));
    const evidence: { policy: Policy; effect: PolicyEvidence['effect'] }[] = [
      ...enabled.filter((policy) => helping.has(policy)).map((policy) => ({ policy, effect: effectOf(policy) })),
      ...maybe.filter(({ policy }) => !helping.has(policy)).map(({ policy }) => ({ policy, effect: 'requires-control' as const })),
      ...others.filter((policy) => notEnough.includes(policy) || marginal.has(policy)).map((policy) => ({ policy, effect: 'not-enough' as const })),
      ...forNobody.map((policy) => ({ policy, effect: 'nobody' as const })),
      ...inactive.map((policy) => ({ policy, effect: inactiveEffect(policy) })),
    ];
    const exclusions = evidence.flatMap(({ policy }) => exclusionsOf(policy));
    const relying = enabled.filter((policy) => helping.has(policy));
    const locationsKnown = relying.some(({ conditions }) => conditions.locations?.named);

    return {
      attackId: attack.attackId,
      ...outcome,
      reason: explain(attack, outcome, { all, hindered, inactive, potential, notEnough, forNobody }),
      policies: evidence.map(({ policy, effect }) => ({ name: policy.displayName, effect })),
      exclusions,
      cannotVerify: unique([
        ...(blocked ? [] : [...all, ...hindered].flatMap(({ unknowns }) => unknowns)),
        ...(blocked ? [] : maybe.map(({ note }) => note)),
        ...limitsNote(outcome, all),
        ...locationNotes(blocked ? relying.filter(({ conditions }) => conditions.locations?.named) : relying),
        ...emptyGroupsNote(forNobody),
        ...excludedGroupsNote(exclusions),
        ...(attack.cannotVerify ?? []),
        // Security defaults only affect people.
        ...(on.length || attack.targets.some(({ kind }) => kind === 'own-apps') ? [] : [securityDefaults]),
      ]),
      fix: suggest(attack, outcome, inactive.filter((policy) => coversATarget(attack, policy)), forNobody),
      sources: locationsKnown && !attack.sources.some(({ url }) => url === networkConditions.url) ? [...attack.sources, networkConditions] : attack.sources,
      lastChecked: attack.lastChecked,
    };
  };
  return rule;
}

type Outcome =
  | { result: 'partial'; partialReason: 'exclusions-only' | 'coverage-gap' }
  | { result: 'blocked' | 'gets-through' | 'cant-tell' };
type Finding = Coverage & { target: Target; route: Route };

function survey({ targets, oneGapIsEnough }: AttackDefinition, policies: Policy[], routes: Route[], judge: Judge): Finding[] {
  const findings = routes.flatMap((route) =>
    targets.map((target) => {
      const coverage = measure(policies, { target, route }, judge);
      return { target, route, ...coverage, status: coverage.marginal ? 'none' : coverage.status };
    })) satisfies Finding[];
  const open = oneGapIsEnough
    && findings.some(({ status, sureGap }) => status === 'none' || sureGap)
    && findings.every(({ policies: cited }) => cited.every((policy) => judge(policy) === 'unknown'));
  return open ? findings.map((finding) => ({ ...finding, status: 'none', unknowns: [], marginal: true })) : findings;
}

function decide(main: Finding[], all: Finding[], hindered: Finding[], maybe: boolean): Outcome {
  const has = (findings: Finding[], ...wanted: Coverage['status'][]) =>
    findings.some(({ status }) => wanted.includes(status));

  if (all.every(({ status }) => status === 'covered')) return { result: 'blocked' };
  if (has(main, 'covered', 'excluded', 'limited')) {
    // Something is stopped. It's only Partial if there's a gap for certain.
    if (has(all, 'none', 'limited', 'at-best-limited')) return { result: 'partial', partialReason: 'coverage-gap' };
    if (!has(all, 'excluded')) return { result: 'cant-tell' };
    return { result: 'partial', partialReason: has(all, 'unknown') ? 'coverage-gap' : 'exclusions-only' };
  }
  if (has(hindered, 'covered', 'excluded', 'limited')) return { result: 'partial', partialReason: 'coverage-gap' };
  return { result: maybe || has(main, 'unknown', 'at-best-limited') || has(hindered, 'unknown', 'at-best-limited') ? 'cant-tell' : 'gets-through' };
}

/** Policies that aren't on, but would help if they were. */
function inactivePolicies(attack: AttackDefinition, policies: Policy[]): Policy[] {
  const routes = [...attack.routes, ...(attack.sideRoutes ?? [])];
  return policies.filter((policy) =>
    policy.state !== 'enabled'
    && [attack.stops, attack.hinders].some((judge) => judge && policiesIn(survey(attack, [policy], routes, judge)).size > 0));
}

/** Would a policy for empty groups play a part if they had people in them? */
function wouldHelpSomeone(attack: AttackDefinition, policy: Policy): boolean {
  const { users } = policy.conditions;
  if (!users) return false;
  const { groups: _, ...unknown } = users;
  const filled: Policy = { ...policy, state: 'disabled', conditions: { ...policy.conditions, users: unknown } };
  return inactivePolicies(attack, [filled]).length > 0 || !!attack.mayStop?.(policy);
}

/** Would it cover everyone in at least one group the attack aims at? A pilot for a few users wouldn't. */
function coversATarget(attack: AttackDefinition, policy: Policy): boolean {
  return [attack.stops, attack.hinders].some((judge) => judge
    && survey(attack, [policy], attack.routes, judge).some(({ status }) => status === 'covered' || status === 'excluded'));
}

/** A policy that applies and demands extra proof, which this attack gets around. */
function fallsShort(attack: AttackDefinition, policy: Policy): boolean {
  if (attack.stops === stopsStolenPassword) return false;
  return policiesIn(survey(attack, [policy], attack.routes, stopsStolenPassword)).size > 0;
}

function explain(
  { reasons, describeMissing }: AttackDefinition,
  outcome: Outcome,
  { all, hindered, inactive, potential, notEnough, forNobody }:
  { all: Finding[]; hindered: Finding[]; inactive: Policy[]; potential: Outcome | null; notEnough: Policy[]; forNobody: Policy[] },
): string {
  if (outcome.result === 'blocked') return reasons.blocked;
  if (outcome.result === 'cant-tell') return 'The answer depends on something the export doesn’t show.';
  if (outcome.result === 'partial') {
    if (outcome.partialReason === 'exclusions-only') return `${reasons.exclusions}, except for ${describeOmissions(all.flatMap(({ leftOut }) => leftOut))}.`;
    const stopped = all.some(({ status }) => ['covered', 'excluded', 'limited'].includes(status));
    if (!stopped && reasons.hindered) {
      return [reasons.hindered, ...describeGaps(hindered, describeMissing)].join(' ');
    }
    return [reasons.gap, ...describeGaps(all, describeMissing)].join(' ');
  }
  if (notEnough.length && reasons.notEnough) return reasons.notEnough;
  if (potential && potential.result !== 'gets-through') return describeInactive(inactive, potential);
  if (forNobody[0]) return describeForNobody(forNobody);
  return reasons.getsThrough;
}

function describeForNobody(policies: Policy[]): string {
  const [first, ...others] = policies;
  return others.length
    ? `${policies.length} policies could help here, but they apply only to empty groups, so they protect nobody.`
    : `“${first!.displayName}” could help here, but it applies only to an empty group, so it protects nobody.`;
}

/** Says how much the policies that aren't on would help, so a narrow one isn't mistaken for the answer. */
function describeInactive(inactive: Policy[], potential: Outcome): string {
  const [first, ...others] = inactive;
  const state = first?.state === 'disabled' ? 'turned off' : 'in report-only mode';
  if (potential.result === 'blocked' || (potential.result === 'partial' && potential.partialReason === 'exclusions-only')) {
    const apart = potential.result === 'partial' ? ', apart from exclusions,' : '';
    return others.length
      ? `The policies that would stop this${apart} aren’t turned on.`
      : `The policy that would stop this${apart.replace('from', 'from its')} is ${state}.`;
  }
  if (potential.result === 'cant-tell') {
    return others.length
      ? `${inactive.length} policies might help, but they aren’t turned on.`
      : `The only policy that might help is ${state}.`;
  }
  return others.length
    ? `${inactive.length} policies would help in part, but they aren’t turned on.`
    : `The only policy that would help is ${state}, and it would help only in part.`;
}

function describeGaps(findings: Finding[], describeMissing?: (missing: Target[]) => string): string[] {
  const limits = unique(findings.filter(({ status }) => status === 'limited').flatMap((finding) => finding.limits));
  const routes = unique(findings.map(({ route }) => route.client));
  const openRoutes = routes.filter((client) =>
    findings.filter(({ route }) => route.client === client).every(({ status }) => status === 'none' || status === 'at-best-limited'));
  const missing = findings
    .filter(({ status, route }) => (status === 'none' || status === 'at-best-limited') && !openRoutes.includes(route.client))
    .map(({ target }) => target);
  return [
    ...(limits.length ? [`The policies cover only ${list(limits)}.`] : []),
    ...(openRoutes.length ? [`No policy reliably covers ${list(openRoutes.map((client) => clientNames[client] ?? client))}.`] : []),
    ...(missing.length && describeMissing ? [describeMissing(uniqueTargets(missing))] : []),
  ];
}

function describeOmissions(omissions: Omission[]): string {
  const values = (kind: Omission['kind']) => unique(omissions.filter((item) => item.kind === kind).map(({ value }) => value));
  const count = (kind: Omission['kind'], noun: string) => {
    const { length } = values(kind);
    return length ? [`${length} excluded ${noun}${length === 1 ? '' : 's'}`] : [];
  };
  const guests = values('guest');
  return list([
    ...count('group', 'group'),
    ...count('user', 'user'),
    ...count('role', 'role'),
    ...count('application', 'app'),
    ...count('service-principal', 'service principal'),
    ...(guests.length > 2 ? [`${guests.length} types of guest`] : guests.map((type) => guestTypeNames.get(type) ?? type)),
  ]);
}

function suggest({ fixes }: AttackDefinition, outcome: Outcome, worthTrying: Policy[], [forNobody]: Policy[]): string {
  if (outcome.result === 'blocked') return 'Nothing to change. If something ever needs an exclusion, keep it small and give it an end date.';
  if (outcome.result === 'cant-tell') return fixes.cantTell;
  if (outcome.result === 'partial') return outcome.partialReason === 'exclusions-only' ? fixes.exclusions : fixes.gap;
  const ready = worthTrying.find(({ state }) => state === 'enabledForReportingButNotEnforced');
  if (ready) return `Check in the sign-in logs what “${ready.displayName}” would have affected, then turn it on. ${fixes.getsThrough}`;
  if (worthTrying[0]) return `Try “${worthTrying[0].displayName}” in report-only mode, check its effect, then turn it on. ${fixes.getsThrough}`;
  if (forNobody) return `Check whether the group in “${forNobody.displayName}” should be empty. ${fixes.getsThrough}`;
  return fixes.getsThrough;
}

function limitsNote(outcome: Outcome, findings: Finding[]): string[] {
  if (outcome.result !== 'partial') return [];
  const found = findings.filter(({ status }) => status === 'limited');
  const compared = [...policiesIn(found)].some(({ conditions }) => conditions.locations?.named);
  const narrow = (limit: string) => found.some(({ limits }) => limits.includes(limit));
  return [
    ...(policiesIn(found).size > 1 && found.some(({ limits }) => limits.some((limit) => limit !== platformLimit))
      ? [compared
        ? 'Whether these policies fill each other’s gaps. This check doesn’t add up policies for different apps or people, and it can’t tell which country an IP range is in.'
        : 'Whether these policies fill each other’s gaps. This check doesn’t add up policies that each cover different apps, locations or people.'] : []),
    ...(narrow(platformLimit)
      ? ['Which platform a device really is. Microsoft goes by what the device says and doesn’t check it, so an attacker can claim to be one your policies leave out.'] : []),
  ];
}

/** A count is only true for the moment it was taken. */
export function emptyGroupsNote(policies: Policy[]): string[] {
  return policies.map(({ displayName }) =>
    `Whether anyone has joined the group in “${displayName}” since your groups file was made. People who can activate membership through Privileged Identity Management aren’t counted until they do.`);
}

export function excludedGroupsNote(exclusions: Exclusion[]): string[] {
  const groups = exclusions.filter(({ kind }) => kind === 'group');
  if (!groups.length) return [];
  return [`Who is in the excluded groups. ${groups.every(({ group }) => group)
    ? 'Your groups file gives names and counts, not members.' : 'The export lists group IDs, not members.'}`];
}

function policiesIn(findings: Finding[]): Set<Policy> {
  return new Set(findings.flatMap(({ policies }) => policies));
}

function effectOf(policy: Policy): PolicyEvidence['effect'] {
  return policy.grantControls?.builtInControls.includes('block') ? 'blocks' : 'requires-control';
}

export function inactiveEffect(policy: Policy): PolicyEvidence['effect'] {
  return policy.state === 'disabled' ? 'disabled' : 'report-only';
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)].filter((item) => item !== '');
}

function uniqueTargets(targets: Target[]): Target[] {
  return [...new Map(targets.map((target) => [JSON.stringify(target), target])).values()];
}

export function list(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
