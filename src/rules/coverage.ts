import type { Exclusion } from '../model/result';
import type { ClientAppType, Policy, PolicyConditions } from '../model/policy';
import type { Verdict } from './controls';
import { describeLocations } from '../model/describe-locations';
import { describeSize, findGroup, groupsWithPeople } from '../model/groups';
import { coversNowhere, unclearPlaces } from './location-reach';
import { policiesByRegion } from './regions';

/**
 * Works out how much of an attack a set of policies stops. The rules decide what counts
 * as stopping it. This file only deals with who, which apps and under what conditions.
 */

/** A set of people an attack can aim at, or your own apps signing in as themselves. Each one has to be covered. */
export type Target = { kind: 'everyone' } | { kind: 'own-apps' } | { kind: 'role'; id: string } | { kind: 'guest'; type: string };

/** One way in: a type of client, and perhaps a special sign-in flow. */
export interface Route {
  client: ClientAppType;
  flow?: 'deviceCodeFlow';
  /** Something the attacker does while signed in that policies can guard by name. */
  action?: UserAction;
}

/** `rest` stands for anything else, including a device that claims to be something unheard of. */
const COMMON_PLATFORMS = ['android', 'iOS', 'windows', 'macOS', 'linux'] as const;
const PLATFORMS = [...COMMON_PLATFORMS, 'windowsPhone', 'rest'] as const;
type Platform = (typeof PLATFORMS)[number];

/** Narrows a check to sign-ins from one platform, one region or both. */
interface Slice {
  platform?: Platform;
  /** Set when every policy being checked applies throughout the region, so locations no longer matter. */
  oneRegion?: boolean;
  /** Shared between regions, because a policy's own reach is the same in all of them. */
  known?: { reaches: Map<Policy, ReturnType<typeof reachOf>>; facts: Map<Policy, Facts> };
}

export type UserAction = 'urn:user:registersecurityinfo' | 'urn:user:registerdevice';

export interface Aim {
  target: Target;
  route: Route;
}

export type Judge = (policy: Policy) => Verdict;

/** Someone or something a policy leaves out. */
export type Omission = Pick<Exclusion, 'kind' | 'value'>;

/** How far one policy reaches. */
interface Reach {
  policy: Policy;
  /** What the export can't settle. */
  unknowns: string[];
  /** What the policy is confined to, such as "certain apps". */
  limits: string[];
  /** True when the policy only acts on sign-ins, users or apps Microsoft rates as risky. */
  onlyWhenRisky: boolean;
  omittedPeople: Omission[];
  omittedApps: Omission[];
}

export interface Coverage {
  /** `at-best-limited` means the export can't show it helps, and even then there'd be a gap. */
  status: 'covered' | 'excluded' | 'limited' | 'at-best-limited' | 'unknown' | 'none';
  /** Who or what is still left out once every policy is counted. Only set for `excluded`. */
  leftOut: Omission[];
  limits: string[];
  unknowns: string[];
  /** Policies that apply here and would stop the attack, at least in part. */
  policies: Policy[];
  /** They act only on platforms hardly anyone uses, so an attacker loses nothing by using another. */
  marginal?: boolean;
  /** Even if every uncertain policy helps, some people or platforms are left open for certain. */
  sureGap?: boolean;
}

/** What `limits` says about a policy for certain platforms. */
export const platformLimit = 'certain device platforms';
const usersLimit = 'certain users';
const rolesLimit = 'certain admin roles';
const gapLimits = [platformLimit, usersLimit, rolesLimit];

export const guestTypes = [
  'internalGuest', 'b2bCollaborationGuest', 'b2bCollaborationMember',
  'b2bDirectConnectUser', 'otherExternalUser', 'serviceProvider',
];

/** Names for `guestOrExternalUserTypes`, worded to sit inside a sentence. */
export const guestTypeNames = new Map([
  ['internalGuest', 'local guests'],
  ['b2bCollaborationGuest', 'B2B collaboration guests'],
  ['b2bCollaborationMember', 'B2B collaboration members'],
  ['b2bDirectConnectUser', 'B2B direct connect users'],
  ['otherExternalUser', 'other external users'],
  ['serviceProvider', 'service provider users'],
]);

export function measure(policies: Policy[], aim: Aim, judge: Judge): Coverage {
  const overall = measurePlatforms(policies, aim, judge);
  if (overall.status === 'covered' || overall.status === 'none') return overall;
  const regions = policiesByRegion(policies);
  if (!regions.length) return overall;

  const platforms = policies.some(({ conditions }) => conditions.platforms) ? PLATFORMS : [undefined];
  const slices = platforms.map((platform): Slice => ({ platform, oneRegion: true, known: { reaches: new Map(), facts: new Map() } }));
  const each: Coverage[] = [];
  for (const inRegion of regions) {
    for (const slice of slices) {
      const found = measureOn(inRegion, aim, judge, slice);
      // One open region is enough to leave the answer as it was.
      if (found.status !== 'covered' && (found.status !== 'excluded' || overall.status === 'excluded')) return overall;
      each.push(found);
    }
  }
  return addUp(each, policies, overall.unknowns);
}

/** For when every slice is covered, apart from exclusions. */
function addUp(each: Coverage[], policies: Policy[], unknowns: string[]): Coverage {
  const cited = policies.filter((policy) => each.some((found) => found.policies.includes(policy)));
  if (each.every(({ status }) => status === 'covered')) return { status: 'covered', leftOut: [], limits: [], unknowns: [], policies: cited };
  const leftOut = each.flatMap((found) => found.leftOut);
  return {
    status: 'excluded',
    leftOut: leftOut.filter((item, index) => leftOut.findIndex((other) => same(item, other)) === index),
    limits: [],
    unknowns,
    policies: cited,
  };
}

function measurePlatforms(policies: Policy[], aim: Aim, judge: Judge): Coverage {
  const overall = measureOn(policies, aim, judge);
  if (overall.status === 'covered' || !policies.some(({ conditions }) => conditions.platforms)) return overall;

  // Policies for different platforms can cover every sign-in between them, so look at one platform at a time.
  const each = PLATFORMS.map((platform) => measureOn(policies, aim, judge, { platform }));
  if (each.every(({ status }) => status === 'covered')
    || (overall.status !== 'excluded' && each.every(({ status }) => status === 'covered' || status === 'excluded'))) {
    return addUp(each, policies, overall.unknowns);
  }

  // Policies for different platforms may leave no gap between them.
  overall.sureGap &&= each.some(({ sureGap }) => sureGap);

  // Being stopped only on an unusual platform doesn't count for anything.
  const common = each.slice(0, COMMON_PLATFORMS.length);
  if (overall.status !== 'none' && common.every(({ status }) => status === 'none')) return { ...overall, unknowns: [], marginal: true };
  if (overall.status === 'limited' && !common.some(({ status }) => ['covered', 'excluded', 'limited'].includes(status))) {
    return { ...overall, status: common.some(({ status }) => status === 'unknown') ? 'unknown' : 'at-best-limited', limits: [] };
  }
  return overall;
}

/** With a slice, looks only at sign-ins in it. */
function measureOn(policies: Policy[], aim: Aim, judge: Judge, slice: Slice = {}): Coverage {
  const reaches: Reach[] = [];
  const cited: Policy[] = [];
  for (const policy of policies) {
    const reach = slice.known?.reaches.get(policy) ?? reachOf(policy, aim, judge, slice);
    slice.known?.reaches.set(policy, reach);
    if (reach === 'none') continue;
    cited.push(policy);
    if (reach !== 'left-out') reaches.push(reach);
  }

  const complete = reaches.filter(({ unknowns, limits }) => !unknowns.length && !limits.length);
  const limited = reaches.filter(({ unknowns, limits }) => !unknowns.length && limits.length);
  const uncertain = reaches.filter(({ unknowns }) => unknowns.length);

  // A block always wins, so one with no gaps settles it.
  const block = complete.find(({ policy, omittedPeople, omittedApps }) =>
    policy.grantControls?.builtInControls.includes('block') && !omittedPeople.length && !omittedApps.length);
  if (block) return { status: 'covered', leftOut: [], limits: [], unknowns: [], policies: [block.policy] };

  // Every gap is checked against every other policy, so work each policy out only once.
  const known = slice.known?.facts ?? new Map<Policy, Facts>();
  const factsOf = (policy: Policy) => {
    const facts = known.get(policy) ?? { base: conditionsOf(policy, aim, judge, slice), people: omittedPeople(policy) };
    known.set(policy, facts);
    return facts;
  };
  // A policy can't close its own gaps, so policies that leave out the same things have the same gaps open.
  const distinct = new Map(complete.map((reach) => [JSON.stringify([reach.omittedPeople, reach.omittedApps]), reach]));
  const leftOut = [...distinct.values()]
    .map((reach) => openGaps(reach, policies, aim, judge, factsOf, slice))
    .sort((a, b) => a.length - b.length)[0];
  const covered = leftOut?.length === 0;

  return {
    status: covered ? 'covered'
      : leftOut ? 'excluded'
      : limited.length ? 'limited'
      : uncertain.length ? (uncertain.every(({ onlyWhenRisky, limits }) => onlyWhenRisky || limits.length) ? 'at-best-limited' : 'unknown')
      : 'none',
    leftOut: leftOut ?? [],
    limits: limited.flatMap(({ limits }) => limits),
    unknowns: covered ? [] : uncertain.flatMap(({ unknowns }) => unknowns),
    policies: cited,
    // Different locations don't count, because an attacker is unlikely to be in the one left open.
    sureGap: !complete.length && !limited.length && uncertain.every(({ limits }) => limits.some((limit) => gapLimits.includes(limit))),
  };
}

/** Everyone and everything a policy leaves out, for display. */
export function exclusionsOf(policy: Policy): Exclusion[] {
  const people = omittedPeople(policy);
  const guests = people.filter(({ kind }) => kind === 'guest').map(({ value }) => value);
  return [
    ...people.filter(({ kind }) => kind !== 'guest'),
    ...(guests.length ? [{ kind: 'guest' as const, value: guests.join(',') }] : []),
    ...omittedApps(policy),
  ].map((omission) => {
    const group = omission.kind === 'group' && findGroup(policy.conditions.users?.groups, omission.value);
    return { policyName: policy.displayName, ...omission, ...(group && { group }) };
  });
}

/** True when a policy applies only to groups that the optional groups file shows are empty. */
export function reachesNobody(policy: Policy): boolean {
  return !!policy.conditions.users?.includeGroups.length && peopleOf(policy, { kind: 'everyone' }) === 'none';
}

/** What closing a gap needs to know about each other policy. */
interface Facts {
  base: ReturnType<typeof conditionsOf>;
  people: Omission[];
}

/** An exclusion does no harm if other policies stop the attack for whoever or whatever it leaves out. */
function openGaps(
  reach: Reach, policies: Policy[], aim: Aim, judge: Judge, factsOf: (policy: Policy) => Facts, slice: Slice = {},
): Omission[] {
  const others = policies.filter((policy) => policy !== reach.policy);

  const closesPerson = (person: Omission) => others.some((other) => {
    const { base, people } = factsOf(other);
    if (base === 'none' || base.unknowns.length || base.limits.length || base.omittedApps.length) return false;
    const included = includesPerson(other, person) || peopleOf(other, aim.target) === 'all';
    return included && people.every((omitted) => cannotOverlap(omitted, person));
  });

  const closesApp = (app: Omission) => others.some((other) => {
    const base = conditionsOf(other, aim, judge, slice, app.value);
    if (base === 'none' || base.unknowns.length || base.limits.length) return false;
    if (base.omittedApps.some(({ value }) => value === app.value)) return false;
    // People both policies leave out are dealt with above.
    return peopleOf(other, aim.target) === 'all'
      && relevantOmissions(other, aim.target).every((omitted) => reach.omittedPeople.some((known) => same(known, omitted)));
  });

  return [
    ...reach.omittedPeople.filter((person) => !closesPerson(person)),
    ...reach.omittedApps.filter((app) => !closesApp(app)),
  ];
}

function reachOf(policy: Policy, aim: Aim, judge: Judge, slice: Slice = {}): Reach | 'none' | 'left-out' {
  const { target } = aim;
  const base = conditionsOf(policy, aim, judge, slice);
  if (base === 'none') return 'none';
  const people = peopleOf(policy, target);
  if (people === 'none') return 'none';
  if (omittedPeople(policy).some((omitted) => isTarget(omitted, target))) return 'left-out';

  return {
    policy,
    unknowns: [...base.unknowns, ...(typeof people === 'object' && 'unknown' in people ? [people.unknown] : [])],
    limits: [...base.limits, ...(typeof people === 'object' && 'limit' in people ? [people.limit] : [])],
    onlyWhenRisky: base.onlyWhenRisky,
    omittedPeople: relevantOmissions(policy, target),
    omittedApps: base.omittedApps,
  };
}

/** Everything except who the policy applies to. `app` asks about one app instead of all of them. */
function conditionsOf(
  policy: Policy, { target, route }: Aim, judge: Judge, { platform, oneRegion = false }: Slice, app?: string,
): 'none' | Pick<Reach, 'unknowns' | 'limits' | 'onlyWhenRisky' | 'omittedApps'> {
  const { conditions, uncertainSettings } = policy;
  // Policies for service principals don't affect people, and the other way round.
  if ((conditions.clientApplications !== null) !== (target.kind === 'own-apps')) return 'none';

  const unsure = (path: string) => uncertainSettings.some((setting) => setting.startsWith(path));
  const unknowns = uncertainSettings.map((setting) => `“${policy.displayName}” has a setting this check can’t read: ${setting}.`);
  const limits: string[] = [];

  const verdict = judge(policy);
  if (verdict === 'no' && !unsure('grantControls')) return 'none';
  if (verdict === 'unknown') unknowns.push(`Whether the control in “${policy.displayName}” would stop this attack.`);

  const clients = conditions.clientAppTypes;
  if (!clients.includes('all') && !clients.includes(route.client) && !unsure('conditions.clientAppTypes')) return 'none';

  const flows = conditions.authenticationFlows?.transferMethods?.split(',').map((flow) => flow.trim()) ?? [];
  const specialFlows = flows.filter((flow) => flow !== '' && flow !== 'none');
  if (specialFlows.length && !(route.flow && specialFlows.includes(route.flow))) return 'none';

  const apps = conditions.applications;
  if (app !== undefined && apps.includeApplications.includes(app)) {
    // The policy names this app, so nothing more is needed.
  } else if (route.action && apps.includeUserActions.includes(route.action)) {
    // The policy guards this action by name.
  } else if (!apps.includeApplications.includes('All')) {
    const some = apps.includeApplications.some((id) => id !== 'None') || apps.applicationFilter !== null;
    // A policy for certain apps says nothing about an action.
    if ((!some || route.action) && !unsure('conditions.applications')) return 'none';
    if (some) limits.push('certain apps');
  }

  if (platform && conditions.platforms && !unsure('conditions.platforms') && !includesPlatform(conditions.platforms, platform)) return 'none';
  // In a region, every policy being checked is known to apply, so neither of these matters.
  const unclear = oneRegion ? null : unclearPlaces(policy);
  if (!oneRegion && conditions.locations && coversNowhere(conditions.locations)) return 'none';
  if (unclear) unknowns.push(unclear);
  limits.push(...narrowedBy(conditions, { platform: platform !== undefined, region: oneRegion || unclear !== null }));
  unknowns.push(...decidedElsewhere(policy));
  return { unknowns, limits, onlyWhenRisky: appliesOnlyWhenRisky(conditions), omittedApps: omittedApps(policy) };
}

function includesPlatform(platforms: NonNullable<PolicyConditions['platforms']>, platform: Platform): boolean {
  if (platform !== 'rest') {
    return ['all', platform].some((id) => platforms.includePlatforms.includes(id)) && !platforms.excludePlatforms.includes(platform);
  }
  // An exclusion this list doesn't have could be any of the rest.
  return platforms.includePlatforms.includes('all') && platforms.excludePlatforms.every((id) => (PLATFORMS as readonly string[]).includes(id));
}

function narrowedBy({ platforms, locations }: PolicyConditions, settled: { platform: boolean; region: boolean }): string[] {
  const platformNarrowed = !settled.platform && platforms
    && (!platforms.includePlatforms.includes('all') || platforms.excludePlatforms.length > 0);
  const locationNarrowed = !settled.region && locations
    && (!locations.includeLocations.includes('All') || locations.excludeLocations.length > 0);
  return [...(platformNarrowed ? [platformLimit] : []), ...(locationNarrowed ? [locations.named ? describeLocations(locations, locations.named) : 'certain locations'] : [])];
}

/** Conditions that depend on something Microsoft works out at sign-in. */
function decidedElsewhere({ displayName, conditions }: Policy): string[] {
  return [
    ...(appliesOnlyWhenRisky(conditions)
      ? [`Whether Microsoft would rate the sign-in, user or app as risky enough for “${displayName}” to apply.`] : []),
    ...(conditions.devices?.deviceFilter ? [`Which devices match the filter in “${displayName}”.`] : []),
  ];
}

/** Choosing every level, including "none", is the same as having no risk condition. */
function appliesOnlyWhenRisky({ signInRiskLevels, userRiskLevels, servicePrincipalRiskLevels, insiderRiskLevels }: PolicyConditions): boolean {
  const partOfRange = (levels: string[]) =>
    levels.length > 0 && !['none', 'low', 'medium', 'high'].every((level) => levels.includes(level));
  return partOfRange(signInRiskLevels) || partOfRange(userRiskLevels) || partOfRange(servicePrincipalRiskLevels) || insiderRiskLevels !== null;
}

function peopleOf(policy: Policy, target: Target): 'all' | 'none' | { unknown: string } | { limit: string } {
  if (target.kind === 'own-apps') return ownAppsOf(policy);
  const users = policy.conditions.users;
  if (!users) return policy.uncertainSettings.some((path) => path.startsWith('conditions.users')) ? { unknown: '' } : 'none';
  if (users.includeUsers.includes('All')) return 'all';

  const guests = users.includeGuestsOrExternalUsers;
  const namedGuests = splitTypes(guests?.guestOrExternalUserTypes);
  const everyGuest = users.includeUsers.includes('GuestsOrExternalUsers');
  const people = users.includeUsers.filter((id) => !['None', 'GuestsOrExternalUsers'].includes(id));

  if (target.kind === 'role' && users.includeRoles.includes(target.id)) return 'all';
  if (target.kind === 'guest') {
    if (everyGuest) return 'all';
    if (namedGuests.includes(target.type)) {
      if (tenantScope(guests?.externalTenants) === 'all' || target.type === 'internalGuest') return 'all';
      return tenantScope(guests?.externalTenants) === 'some'
        ? { limit: 'certain partner tenants' }
        : { unknown: `Which partner tenants “${policy.displayName}” covers.` };
    }
  }
  const groups = groupsWithPeople(policy);
  if (groups.length) {
    const named = groups.map((id) => {
      const group = findGroup(users.groups, id);
      return group ? `“${group.name}”${group.users === null ? '' : ` (${describeSize(group.users)})`}` : id;
    });
    const counted = groups.some((id) => findGroup(users.groups, id)?.users);
    return { unknown: `Who is in the group that “${policy.displayName}” applies to: ${named.join(', ')}.${counted ? ' A count doesn’t say who they are.' : ''}` };
  }
  if (people.length && target.kind !== 'everyone') {
    return { unknown: `Who the users named in “${policy.displayName}” are. The export lists only their IDs.` };
  }
  if (target.kind !== 'everyone') return 'none';
  const some = people.length || users.includeRoles.length || everyGuest || namedGuests.length;
  if (some) return { limit: users.includeRoles.length && !people.length && !namedGuests.length ? rolesLimit : usersLimit };
  return 'none';
}

function ownAppsOf({ displayName, conditions: { clientApplications } }: Policy): 'all' | 'none' | { unknown: string } | { limit: string } {
  if (!clientApplications) return 'none';
  if (clientApplications.servicePrincipalFilter) return { unknown: `Which service principals match the filter in “${displayName}”.` };
  if (clientApplications.includeServicePrincipals.includes('ServicePrincipalsInMyTenant')) return 'all';
  return clientApplications.includeServicePrincipals.some((id) => id !== 'None') ? { limit: 'certain service principals' } : 'none';
}

function tenantScope(externalTenants: unknown): 'all' | 'some' | 'unknown' {
  if (typeof externalTenants !== 'object' || externalTenants === null || !('membershipKind' in externalTenants)) return 'unknown';
  if (externalTenants.membershipKind === 'all') return 'all';
  return externalTenants.membershipKind === 'enumerated' ? 'some' : 'unknown';
}

function omittedPeople({ conditions: { users, clientApplications } }: Policy): Omission[] {
  if (clientApplications) {
    return clientApplications.excludeServicePrincipals
      .filter((id) => id !== 'None').map((value) => ({ kind: 'service-principal', value }));
  }
  if (!users) return [];
  const everyGuest = users.excludeUsers.includes('GuestsOrExternalUsers');
  const guests = everyGuest ? guestTypes : splitTypes(users.excludeGuestsOrExternalUsers?.guestOrExternalUserTypes);
  const list = (kind: Omission['kind'], values: string[]) => values.map((value): Omission => ({ kind, value }));
  return [
    ...list('user', users.excludeUsers.filter((id) => !['None', 'GuestsOrExternalUsers'].includes(id))),
    ...list('group', users.excludeGroups),
    ...list('role', users.excludeRoles),
    ...list('guest', guests),
  ];
}

function omittedApps({ conditions: { applications } }: Policy): Omission[] {
  const filter = applications.applicationFilter?.mode === 'exclude' ? [`Apps matching: ${applications.applicationFilter.rule}`] : [];
  return [...applications.excludeApplications.filter((id) => id !== 'None'), ...filter]
    .map((value) => ({ kind: 'application', value }));
}

function relevantOmissions(policy: Policy, target: Target): Omission[] {
  return omittedPeople(policy).filter((omitted) =>
    !(target.kind === 'guest' && omitted.kind === 'guest' && omitted.value !== target.type));
}

function includesPerson({ conditions: { users, clientApplications } }: Policy, person: Omission): boolean {
  if (person.kind === 'service-principal') {
    return !clientApplications?.servicePrincipalFilter && !!clientApplications?.includeServicePrincipals.includes(person.value);
  }
  if (!users) return false;
  switch (person.kind) {
    case 'user': return users.includeUsers.includes(person.value);
    case 'group': return users.includeGroups.includes(person.value);
    case 'role': return users.includeRoles.includes(person.value);
    case 'guest':
      return users.includeUsers.includes('GuestsOrExternalUsers')
        || (splitTypes(users.includeGuestsOrExternalUsers?.guestOrExternalUserTypes).includes(person.value)
          && (person.value === 'internalGuest' || tenantScope(users.includeGuestsOrExternalUsers?.externalTenants) === 'all'));
    default: return false;
  }
}

/** Two user IDs, guest types or service principals are never the same. Groups and roles may share members. */
function cannotOverlap(a: Omission, b: Omission): boolean {
  return a.kind === b.kind && ['user', 'guest', 'service-principal'].includes(a.kind) && a.value !== b.value;
}

function isTarget(omitted: Omission, target: Target): boolean {
  return (target.kind === 'role' && omitted.kind === 'role' && omitted.value === target.id)
    || (target.kind === 'guest' && omitted.kind === 'guest' && omitted.value === target.type);
}

function same(a: Omission, b: Omission): boolean {
  return a.kind === b.kind && a.value === b.value;
}

function splitTypes(types: string | null | undefined): string[] {
  return (types ?? '').split(',').map((type) => type.trim()).filter((type) => type !== '' && type !== 'none');
}
