import { describe, expect, it } from 'vitest';
import { addExtras, noExtraFiles, parseExtraFile } from '../model/extra-files';
import type { GrantControls, Policy } from '../model/policy';
import { everyCountry } from '../model/named-locations';
import { countryLocation, ipLocation } from '../testing/make-location';
import { makePolicy } from '../testing/make-policy';
import { adversaryInTheMiddle } from './adversary-in-the-middle';
import { passwordSpray } from './password-spray';
import { stolenAppSecret } from './stolen-app-secret';
import { tokenReplay } from './token-replay';

const file = [
  countryLocation('uk', ['GB']), countryLocation('uk and ireland', ['GB', 'IE']), countryLocation('ireland', ['IE']),
  countryLocation('uk or unknown', ['GB'], { includeUnknownCountriesAndRegions: true }), countryLocation('uk by gps', ['GB'], { countryLookupMethod: 'authenticatorAppGps' }),
  ipLocation('office', ['203.0.113.0/24'], true), ipLocation('company', ['203.0.112.0/20']), ipLocation('elsewhere', ['198.51.100.0/24']),
];
const known = (policies: Policy[], entries: object[] = file): Policy[] => {
  const outcome = parseExtraFile(JSON.stringify({ value: entries }), policies);
  if (!outcome.ok) throw new Error(outcome.error);
  return addExtras(policies, { ...noExtraFiles, ...outcome.extra });
};
type Options = NonNullable<Parameters<typeof makePolicy>[0]>;
const policy = (includeLocations: string[], excludeLocations: string[], control: string, options: Options = {}) => makePolicy({
  ...options, id: `${control} ${includeLocations}`, conditions: { ...options.conditions, locations: { includeLocations, excludeLocations } }, grant: { builtInControls: [control] },
});
const blockOutside = (place: string, options?: Options) => policy(['All'], [place], 'block', options);
const mfaInside = (place: string, options?: Options) => policy([place], [], 'mfa', options);
const result = (...policies: Policy[]) => passwordSpray(known(policies)).result;

describe('policies for different places', () => {
  it('add up to Blocked when they cover everywhere between them', () => {
    const pair = [blockOutside('uk'), mfaInside('uk and ireland')];
    expect(passwordSpray(known(pair)).result).toBe('blocked');
    expect(passwordSpray(known(pair)).policies).toHaveLength(2);
  });

  it('are Can’t tell without the file', () => {
    expect(passwordSpray([blockOutside('uk'), mfaInside('uk')]).result).toBe('cant-tell');
  });

  it('can split one location’s countries between two policies', () => {
    expect(result(blockOutside('uk and ireland'), mfaInside('uk'), mfaInside('ireland'))).toBe('blocked');
    expect(result(blockOutside('uk and ireland'), mfaInside('uk'))).toBe('partial');
  });

  it('count IP ranges that sit inside bigger ones', () => {
    expect(result(blockOutside('office'), mfaInside('company'))).toBe('blocked');
    expect(result(blockOutside('company'), mfaInside('office'))).toBe('partial');
    expect(result(blockOutside('office'), policy(['All'], ['elsewhere'], 'mfa'))).toBe('blocked');
  });

  it.each([
    ['unknown countries are left open', [blockOutside('uk or unknown'), mfaInside('uk')]],
    ['an IP range might be in another country', [blockOutside('office'), mfaInside('uk')]],
    ['a country found by GPS may not match the same one found by IP address', [blockOutside('uk by gps'), mfaInside('uk')]],
    ['trusted locations can include MFA trusted IPs, which aren’t in the file', [blockOutside('AllTrusted'), mfaInside('office')]],
    ['no policy covers the rest of the world', [mfaInside('uk'), mfaInside('ireland')]],
    ['the location is missing from the file', [blockOutside('gone'), mfaInside('uk')]],
    ['the second policy leaves the same place out', [blockOutside('office'), policy(['All'], ['company'], 'mfa')]],
  ])('stay Partial when %s', (_, policies) => {
    expect(result(...policies)).toBe('partial');
  });

  it('count a trusted location as part of all trusted locations', () => {
    expect(result(blockOutside('office'), mfaInside('AllTrusted'))).toBe('blocked');
    expect(result(blockOutside('elsewhere'), mfaInside('AllTrusted'))).toBe('partial');
  });

  it.each(['disabled', 'enabledForReportingButNotEnforced'] as const)('never count one that’s %s', (state) => {
    expect(result(blockOutside('uk'), mfaInside('uk', { state }))).toBe('partial');
    expect(result(blockOutside('uk', { state }), mfaInside('uk', { state }))).toBe('gets-through');
  });

  it('are Partial when one leaves people out, even break-glass accounts', () => {
    const excluded = { users: { excludeUsers: ['break-glass'] } };
    expect(passwordSpray(known([blockOutside('uk'), mfaInside('uk', excluded)]))).toMatchObject({
      result: 'partial', partialReason: 'exclusions-only', exclusions: [{ kind: 'user', value: 'break-glass' }],
    });
  });

  it('still get through when what they ask for isn’t enough', () => {
    expect(adversaryInTheMiddle(known([policy(['All'], ['uk'], 'mfa'), mfaInside('uk')])).result).toBe('gets-through');
    expect(adversaryInTheMiddle(known([blockOutside('uk'), mfaInside('uk')])).result).toBe('partial');
  });

  it('add up along with policies for different platforms', () => {
    const on = (includePlatforms: string[], excludePlatforms: string[] = []) => ({ conditions: { platforms: { includePlatforms, excludePlatforms } } });
    expect(result(blockOutside('uk'), mfaInside('uk', on(['iOS'])), mfaInside('uk', on(['all'], ['iOS'])))).toBe('blocked');
    expect(result(blockOutside('uk'), mfaInside('uk', on(['iOS'])))).toBe('partial');
  });

  it('add up for apps that sign in as themselves', () => {
    const own = { users: { includeUsers: ['None'] }, conditions: { clientApplications: { includeServicePrincipals: ['ServicePrincipalsInMyTenant'], excludeServicePrincipals: [], servicePrincipalFilter: null } } };
    expect(stolenAppSecret(known([blockOutside('office', own)])).result).toBe('partial');
    expect(stolenAppSecret(known([blockOutside('office', own), policy(['company'], [], 'block', own)])).result).toBe('blocked');
  });
});

describe('a location known only by its ID', () => {
  const excluded = { users: { excludeUsers: ['break-glass'] } };

  it.each([
    ['a block everywhere else', blockOutside('uk')],
    ['a block there', policy(['uk'], [], 'block')],
    ['MFA everywhere else', policy(['All'], ['uk'], 'mfa')],
    ['a block outside it and trusted locations', policy(['All'], ['AllTrusted', 'uk'], 'block')],
  ])('makes %s Can’t tell, and says what’s missing', (_, unclear) => {
    const found = passwordSpray([unclear]);
    expect(found.result).toBe('cant-tell');
    expect(found.cannotVerify.join()).toContain('Adding your named locations file shows what’s inside.');
  });

  it('never hides an exclusion', () => {
    expect(passwordSpray([blockOutside('uk', excluded)])).toMatchObject({ result: 'cant-tell', exclusions: [{ kind: 'user', value: 'break-glass' }] });
  });

  it.each(['disabled', 'enabledForReportingButNotEnforced'] as const)('still gets through when the policy is %s', (state) => {
    expect(passwordSpray([blockOutside('uk', { state })]).result).toBe('gets-through');
    expect(tokenReplay([blockOutside('uk', { state })]).policies).toEqual([]);
  });

  it('doesn’t weaken a policy that applies everywhere', () => {
    expect(passwordSpray([blockOutside('uk'), makePolicy({ grant: { builtInControls: ['mfa'] } })]).result).toBe('blocked');
    expect(passwordSpray([blockOutside('uk'), makePolicy({ ...excluded, grant: { builtInControls: ['mfa'] } })])).toMatchObject({ result: 'partial', partialReason: 'exclusions-only' });
  });

  it('is still Can’t tell when the file can’t explain it', () => {
    for (const place of ['gone', 'uk by gps']) {
      const found = passwordSpray(known([blockOutside(place), policy(['All'], ['uk'], 'mfa', { state: 'disabled' })]));
      expect(found.result).toBe('cant-tell');
      expect(found.cannotVerify.join()).toContain('file doesn’t settle it');
    }
  });

  it('leaves trusted locations as Partial, and says what that relies on', () => {
    for (const rule of [passwordSpray, tokenReplay]) {
      const found = rule([blockOutside('AllTrusted')]);
      expect(found.result).toBe('partial');
      expect(found.cannotVerify.join()).toContain('Which IP ranges your trusted locations cover.');
    }
  });
});

describe('a location that holds every country', () => {
  const half = everyCountry.length / 2;
  const places = [
    ...file, countryLocation('everywhere', everyCountry), countryLocation('all but uk', everyCountry.filter((code) => code !== 'GB')),
    countryLocation('first half', everyCountry.slice(0, half)), countryLocation('second half', everyCountry.slice(half)),
  ];

  it.each([
    ['a block outside it', [blockOutside('everywhere')], 'gets-through'],
    ['a block outside two that add up to it', [policy(['All'], ['first half', 'second half'], 'block')], 'gets-through'],
    ['a policy that leaves out the only country it covers', [policy(['uk'], ['uk and ireland'], 'block')], 'gets-through'],
    ['a block outside all but one country', [blockOutside('all but uk')], 'partial'],
    ['a block outside it, with MFA inside', [blockOutside('everywhere'), mfaInside('everywhere')], 'blocked'],
  ] as const)('%s', (_, policies, expected) => {
    expect(passwordSpray(known([...policies], places)).result).toBe(expected);
  });

  it('doesn’t count for token replay either', () => {
    expect(tokenReplay(known([blockOutside('everywhere')], places))).toMatchObject({ result: 'cant-tell', policies: [] });
  });
});

describe('wording with the file', () => {
  it('names the places, what can’t be proved and the source', () => {
    const found = passwordSpray(known([blockOutside('uk')]));
    expect(found.reason).toContain('The policies cover only sign-ins from outside “uk” (United Kingdom).');
    expect(found.cannotVerify.join()).toContain('VPN or proxy');
    expect(found.sources.at(-1)?.url).toContain('concept-assignment-network');
  });

  it('says that trusted locations can hold more than the file shows', () => {
    expect(passwordSpray(known([blockOutside('AllTrusted')])).cannotVerify.join()).toContain('MFA trusted IPs');
  });

  it('names the places for token replay, and stops saying they’re unknown', () => {
    const before = tokenReplay([blockOutside('office')]);
    const after = tokenReplay(known([blockOutside('office')]));
    expect(before).toMatchObject({ result: 'cant-tell', cannotVerify: [expect.stringContaining('named locations file'), expect.any(String)] });
    expect(after.cannotVerify.join()).not.toContain('Which places');
    expect(after).toMatchObject({ result: 'partial', reason: expect.stringContaining('outside “office” (1 IP range)') });
  });
});

describe('an authentication strength filled in from the file', () => {
  const grant: Partial<GrantControls> = { authenticationStrength: { id: 's', displayName: 'S', allowedCombinations: [] } };
  const unlisted = (options: Options = {}) => makePolicy({ ...options, grant, uncertainSettings: ['grantControls.authenticationStrength.allowedCombinations'] });
  const allowing = (...allowedCombinations: string[]) => [{ id: 's', displayName: 'S', allowedCombinations }];

  it('turns Can’t tell into a firm answer either way', () => {
    expect(adversaryInTheMiddle([unlisted()]).result).toBe('cant-tell');
    expect(adversaryInTheMiddle(known([unlisted()], allowing('fido2'))).result).toBe('blocked');
    expect(adversaryInTheMiddle(known([unlisted()], allowing('fido2', 'password,sms'))).result).toBe('gets-through');
  });

  it('still respects state and exclusions', () => {
    for (const state of ['disabled', 'enabledForReportingButNotEnforced'] as const) {
      expect(adversaryInTheMiddle(known([unlisted({ state })], allowing('fido2'))).result).toBe('gets-through');
    }
    expect(adversaryInTheMiddle(known([unlisted({ users: { excludeGroups: ['g'] } })], allowing('fido2')))).toMatchObject({ result: 'partial', partialReason: 'exclusions-only' });
  });
});

/*
 * Checks the regions against a simpler model: made-up locations and policies, tried from one
 * address at a time. Every address has a country that the rules are never told.
 */
it('never says Blocked when a sign-in from somewhere would succeed', () => {
  let seed = 25122026;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 8) / 0x1000000;
  };
  const some = <T>(items: readonly T[], chance: number) => items.filter(() => next() < chance);
  const countries = ['GB', 'IE', 'FR', null];
  const blocks = Array.from({ length: 8 }, (_, index) => `10.0.0.${index * 32}/27`);
  const addresses = [...blocks.keys(), 99].flatMap((block) => countries.map((country) => ({ block, country })));
  let [blocked, needed] = [0, 0];

  for (let round = 0; round < 4000; round += 1) {
    const places = Array.from({ length: 4 }, (_, index) => {
      if (next() < 0.5) {
        const codes = some(['GB', 'IE', 'FR'], 0.5);
        const unknown = next() < 0.3;
        const list = codes.length ? codes : ['GB'];
        return { entry: countryLocation(`p${index}`, list, { includeUnknownCountriesAndRegions: unknown }), trusted: false, has: (from: (typeof addresses)[number]) => (from.country ? list.includes(from.country) : unknown) };
      }
      const chosen = some([...blocks.keys()], 0.4);
      const list = chosen.length ? chosen : [0];
      const trusted = next() < 0.5;
      return { entry: ipLocation(`p${index}`, list.map((block) => blocks[block]!), trusted), trusted, has: (from: (typeof addresses)[number]) => list.includes(from.block) };
    });
    // Block 99 stands for an MFA trusted IP, which no file lists.
    const isIn = (id: string, from: (typeof addresses)[number]) =>
      id === 'All' || (id === 'AllTrusted' ? from.block === 99 || places.some((place) => place.trusted && place.has(from)) : places[Number(id.slice(1))]!.has(from));
    const ids = [...places.keys()].map((index) => `p${index}`).concat('AllTrusted');
    const policies = Array.from({ length: 2 + Math.floor(next() * 3) }, () => policy(next() < 0.5 ? ['All'] : some(ids, 0.4), some(ids, 0.2), next() < 0.5 ? 'block' : 'mfa'));

    let detailed: Policy[];
    try {
      detailed = known(policies, places.map(({ entry }) => entry));
    } catch { continue; }
    if (passwordSpray(detailed).result !== 'blocked') continue;
    blocked += 1;
    if (passwordSpray(policies).result !== 'blocked') needed += 1;
    for (const from of addresses) {
      const stopped = policies.some(({ conditions: { locations } }) =>
        locations!.includeLocations.some((id) => isIn(id, from)) && !locations!.excludeLocations.some((id) => isIn(id, from)));
      expect(stopped, JSON.stringify({ from, places, policies })).toBe(true);
    }
  }
  // Without plenty that rely on the file, this would prove nothing.
  expect(blocked).toBeGreaterThan(100);
  expect(needed).toBeGreaterThan(50);
});
