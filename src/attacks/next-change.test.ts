import { describe, expect, it } from 'vitest';
import type { Policy } from '../model/policy';
import { parseExport } from '../model/parse-export';
import { recommendedAdminRoles } from '../rules/admin-compromise';
import { samples, type Sample } from '../samples/samples';
import { makePolicy } from '../testing/make-policy';
import { attacks } from './catalogue';
import { suggestChange } from './next-change';
import { withTrial } from './trial';

const reportOnly = 'enabledForReportingButNotEnforced';
const mfa = { grant: { builtInControls: ['mfa'] } };
const block = { grant: { builtInControls: ['block'] } };
const deviceCode = { ...block, conditions: { authenticationFlows: { transferMethods: 'deviceCodeFlow' } } };
const legacy = { ...block, conditions: { clientAppTypes: ['exchangeActiveSync' as const, 'other' as const] } };

const suggest = (...policies: Policy[]) => suggestChange(attacks, policies);
function best(...policies: Policy[]) {
  const suggestion = suggest(...policies);
  if (suggestion?.kind !== 'turn-on') throw new Error(`Expected a policy, not ${suggestion?.kind}`);
  return suggestion;
}
const ids = (moves: { attack: { id: string } }[]) => moves.map(({ attack }) => attack.id).sort();

describe('the best next change', () => {
  it('is the policy that would stop the most attacks', () => {
    const found = best(makePolicy({ ...deviceCode, state: reportOnly }), makePolicy({ ...mfa, state: 'disabled' }));
    expect(found.index).toBe(1);
    expect(ids(found.stopped)).toEqual(['guest-access', 'legacy-authentication', 'password-spray']);
    expect(ids(found.partly)).toEqual(['admin-compromise']);
    expect(found.outOf).toBe(2);
  });

  it('sees that a policy for the last few platforms completes a set, though it does little alone', () => {
    const on = (includePlatforms: string[], excludePlatforms: string[] = []) => ({ conditions: { platforms: { includePlatforms, excludePlatforms } } });
    const common = ['android', 'iOS', 'windows', 'macOS', 'linux'];
    const found = best(
      ...common.map((platform) => makePolicy({ ...mfa, ...on([platform]) })),
      makePolicy({ ...block, ...on(['all'], common), state: reportOnly }),
    );
    expect(ids(found.stopped)).toEqual(['guest-access', 'legacy-authentication', 'password-spray']);
  });

  it('ranks stopping one attack above helping in part with several', () => {
    const someApps = makePolicy({
      state: reportOnly, grant: { builtInControls: ['compliantDevice'] }, applications: { includeApplications: ['Office365'] },
    });
    expect(best(someApps, makePolicy({ ...deviceCode, state: 'disabled' })).index).toBe(1);
    const alone = best(someApps);
    expect(alone.stopped).toEqual([]);
    expect(alone.partly.length).toBeGreaterThan(1);
  });

  it('counts an attack as stopped when only exclusions are left, and keeps the result Partial', () => {
    const { stopped } = best(makePolicy({ ...deviceCode, state: reportOnly, users: { excludeGroups: ['g'] } }));
    expect(stopped[0]).toMatchObject({ from: { result: 'gets-through' }, to: { result: 'partial', partialReason: 'exclusions-only' } });
  });

  it('prefers report-only to off when they stop as many, and names the other', () => {
    const found = best(
      makePolicy({ ...legacy, displayName: 'Legacy', state: 'disabled' }),
      makePolicy({ ...deviceCode, displayName: 'Device code', state: reportOnly }),
    );
    expect(found.index).toBe(1);
    expect(found.equals).toEqual(['Legacy']);
  });

  it('takes the policies that are already on into account', () => {
    const on = makePolicy(mfa);
    expect(best(on, makePolicy({ ...mfa, state: reportOnly }), makePolicy({ ...deviceCode, state: 'disabled' })).index).toBe(2);
  });

  it('tells apart two policies with the same name and ID', () => {
    expect(best(makePolicy({ state: 'disabled' }), makePolicy({ ...mfa, state: 'disabled' })).index).toBe(1);
  });
});

describe('a policy that blocks every ordinary sign-in', () => {
  const lockdown = { ...block, displayName: 'Lockdown', state: 'disabled' as const };

  it.each([
    ['for everyone', makePolicy(lockdown)],
    ['with an exclusion', makePolicy({ ...lockdown, users: { excludeGroups: ['g'] } })],
    ['in browsers', makePolicy({ ...lockdown, conditions: { clientAppTypes: ['browser'] } })],
    ['for every app of your own', makePolicy({
      ...lockdown, users: { includeUsers: ['None'] },
      conditions: { clientApplications: { includeServicePrincipals: ['ServicePrincipalsInMyTenant'], excludeServicePrincipals: [], servicePrincipalFilter: null } },
    })],
  ])('is never suggested %s', (_, policy) => {
    expect(suggest(policy)).toEqual({ kind: 'none', mayHelp: [], tooBroad: ['Lockdown'] });
    expect(best(policy, makePolicy({ ...deviceCode, state: reportOnly })).index).toBe(1);
  });

  it('doesn’t rule out a block limited to some locations', () => {
    const abroad = makePolicy({ ...lockdown, conditions: { locations: { includeLocations: ['All'], excludeLocations: ['AllTrusted'] } } });
    expect(best(abroad).index).toBe(0);
  });
});

describe('when no policy would help for certain', () => {
  it('says so if every policy is on, or there are none', () => {
    const nothing = { kind: 'none', mayHelp: [], tooBroad: [] };
    expect(suggest()).toEqual(nothing);
    expect(suggest(makePolicy(mfa))).toEqual(nothing);
  });

  it('doesn’t claim a result the export can’t prove', () => {
    const pilot = makePolicy({ ...mfa, displayName: 'Pilot', state: reportOnly, users: { includeUsers: [], includeGroups: ['g'] } });
    expect(suggest(pilot)).toEqual({ kind: 'none', mayHelp: ['Pilot'], tooBroad: [] });
  });

  it('suggests nothing when every attack is already stopped', () => {
    const rule = attacks.find(({ id }) => id === 'device-code-phishing')!;
    expect(suggestChange([rule], [makePolicy(deviceCode), makePolicy({ ...mfa, state: 'disabled' })])).toBeNull();
  });
});

describe('the checks before turning it on', () => {
  it('depend on why the policy might not be on', () => {
    expect(best(makePolicy({ ...mfa, state: reportOnly })).checks[0]).toContain('report-only mode for a reason');
    expect(best(makePolicy({ ...mfa, state: 'disabled' })).checks[0]).toContain('Find out why it’s off');
  });

  it('don’t rely on report-only mode for user actions, which it can’t test', () => {
    const register = { ...mfa, applications: { includeApplications: [], includeUserActions: ['urn:user:registerdevice'] } };
    for (const state of [reportOnly, 'disabled'] as const) {
      const checks = best(makePolicy({ ...register, state })).checks.join(' ');
      expect(checks).toContain('Report-only mode can’t test');
      expect(checks).not.toContain('sign-in logs');
    }
  });

  it('cover emergency access, blocks and security defaults only where they matter', () => {
    const open = best(makePolicy({ ...deviceCode, state: reportOnly })).checks.join(' ');
    expect(open).toContain('leaves nobody out');
    expect(open).toContain('blocks access');
    expect(open).toContain('security defaults');

    const careful = best(makePolicy(legacy), makePolicy({ ...mfa, state: reportOnly, users: { excludeGroups: ['g'] } })).checks.join(' ');
    expect(careful).toContain('Check that its exclusions include');
    expect(careful).not.toMatch(/blocks access|security defaults/);
  });
});

it('gives the same answer as running every rule on every policy, without the shortcuts', () => {
  let seed = 20261224;
  const pick = <T>(items: readonly T[]): T => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return items[(seed >>> 8) % items.length]!;
  };
  const progress = ({ result, partialReason }: { result: string; partialReason?: string }) =>
    result === 'blocked' || partialReason === 'exclusions-only' ? 2 : result === 'partial' ? 1 : 0;
  const seen = { 'turn-on': 0, none: 0, nothing: 0 };

  for (let round = 0; round < 400; round += 1) {
    const policies = Array.from({ length: 2 + (round % 5) }, () => makePolicy({
      state: pick(['enabled', 'disabled', reportOnly]),
      users: {
        includeUsers: pick([['All'], ['All'], ['All'], [], ['u']]), includeGroups: pick([[], [], ['g']]),
        includeRoles: pick([[], [], recommendedAdminRoles]), excludeGroups: pick([[], [], ['g'], ['h']]), excludeRoles: pick([[], [], [], [recommendedAdminRoles[0]!]]),
      },
      applications: pick([{}, {}, {}, { includeApplications: ['a'] }, { excludeApplications: ['a'] },
        { includeApplications: [], includeUserActions: [pick(['urn:user:registersecurityinfo', 'urn:user:registerdevice'])] }]),
      conditions: {
        clientAppTypes: pick([['all'], ['all'], ['browser'], ['mobileAppsAndDesktopClients'], ['exchangeActiveSync', 'other']]),
        authenticationFlows: pick([null, null, { transferMethods: 'deviceCodeFlow' }]),
        locations: pick([null, null, null, { includeLocations: ['All'], excludeLocations: ['AllTrusted'] }]),
      },
      grant: { builtInControls: pick([['mfa'], ['block'], ['compliantDevice']]) },
      sessionControls: pick([null, null, null, { secureSignInSession: { isEnabled: true } }]),
    }));
    const found = suggestChange(attacks, policies);
    seen[found?.kind ?? 'nothing'] += 1;
    if (!found) continue;

    const before = attacks.map(({ rule }) => rule(policies));
    const gains = policies.map((policy, index) => {
      if (policy.state === 'enabled' || (found.kind === 'none' && found.tooBroad.length)) return null;
      const after = attacks.map(({ rule }) => rule(withTrial(policies, { [index]: 'enabled' })));
      const better = after.filter((result, i) => progress(result) > progress(before[i]!));
      const stopped = better.filter((result) => progress(result) === 2).length;
      return { stopped, partly: better.length - stopped };
    });
    if (found.kind === 'turn-on') {
      expect({ stopped: found.stopped.length, partly: found.partly.length }, JSON.stringify(policies)).toEqual(gains[found.index]);
    } else {
      for (const gain of gains) if (gain) expect(gain, JSON.stringify(policies)).toEqual({ stopped: 0, partly: 0 });
    }
  }
  expect(seen['turn-on']).toBeGreaterThan(100);
  expect(seen.none).toBeGreaterThan(20);
  // It runs every rule thousands of times, which can pass the usual five seconds on a busy machine.
}, 30_000);

/** Worked out by reading each sample's policies. */
const expected: Record<Sample['id'], unknown> = {
  weak: { kind: 'turn-on', name: 'MFA for everyone - TEST', stopped: ['guest-access'], partly: [], equals: ['Block old mail apps'] },
  sme: { kind: 'turn-on', name: 'CA004 Block device code flow', stopped: ['device-code-phishing'], partly: [], equals: [] },
  strong: { kind: 'none' },
};

it.each(samples)('the $id sample gets the expected suggestion', ({ id, data }) => {
  const outcome = parseExport(JSON.stringify(data));
  if (!outcome.ok) throw new Error(outcome.error);
  const found = suggestChange(attacks, outcome.policies);
  expect(found?.kind === 'turn-on'
    ? { kind: found.kind, name: outcome.policies[found.index]!.displayName, stopped: ids(found.stopped), partly: ids(found.partly), equals: found.equals }
    : { kind: found?.kind }).toEqual(expected[id]);
});
