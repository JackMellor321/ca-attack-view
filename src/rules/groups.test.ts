import { describe, expect, it } from 'vitest';
import { attacks } from '../attacks/catalogue';
import { suggestChange } from '../attacks/next-change';
import { buildGrid, sortByWork } from '../attacks/policy-grid';
import { assess } from '../attacks/assess';
import type { Policy, PolicyUsers } from '../model/policy';
import { knownGroups } from '../testing/make-group';
import { makePolicy } from '../testing/make-policy';
import { adminCompromise, recommendedAdminRoles } from './admin-compromise';
import { passwordSpray } from './password-spray';
import { stolenAppSecret } from './stolen-app-secret';
import { tokenReplay } from './token-replay';
import { unmanagedDevice } from './unmanaged-device';

/** What the optional groups file changes. Empty groups protect nobody. A count never says who is covered. */

const groups = knownGroups({ empty: 0, empty2: 0, staff: 12, hidden: null });
const aimed = (users: Partial<PolicyUsers>, options: Parameters<typeof makePolicy>[0] = {}) =>
  makePolicy({ displayName: 'Pilot', grant: { builtInControls: ['mfa'] }, ...options, users: { includeUsers: [], groups, ...users } });
const everyone = (users: Partial<PolicyUsers> = {}) => aimed({ includeUsers: ['All'], ...users }, { id: 'all', displayName: 'Everyone' });

describe('a policy for an empty group', () => {
  it('protects nobody, and the result says so', () => {
    const result = passwordSpray([aimed({ includeGroups: ['empty'] })]);
    expect(result).toMatchObject({ result: 'gets-through', policies: [{ name: 'Pilot', effect: 'nobody' }] });
    expect(result.reason).toBe('“Pilot” could help here, but it applies only to an empty group, so it protects nobody.');
    expect(result.cannotVerify.join(' ')).toContain('since your groups file was made');
    expect(result.fix).toContain('Check whether the group in “Pilot” should be empty.');
    // It's still a policy that's on, so security defaults can't be.
    expect(result.cannotVerify.join(' ')).not.toContain('security defaults');
  });

  it('matches the ID whatever its case, and needs every group to be empty', () => {
    expect(passwordSpray([aimed({ includeGroups: ['EMPTY', 'empty2'] })]).result).toBe('gets-through');
    expect(passwordSpray([aimed({ includeGroups: ['empty', 'staff'] })]).result).toBe('cant-tell');
  });

  it.each([
    ['with a count that couldn’t be read', { includeGroups: ['hidden'] }],
    ['with a group missing from the file', { includeGroups: ['empty', 'gone'] }],
  ])('is still Can’t tell %s', (_, users) => {
    expect(passwordSpray([aimed(users)]).result).toBe('cant-tell');
  });

  it('is still Can’t tell if who it applies to couldn’t be read', () => {
    expect(passwordSpray([aimed({ includeGroups: ['empty'] }, { uncertainSettings: ['conditions.users.includeRoles'] })]).result).toBe('cant-tell');
  });

  it('still protects the other people it names', () => {
    expect(passwordSpray([aimed({ includeGroups: ['empty'], includeUsers: ['u'] })])).toMatchObject({ result: 'partial', partialReason: 'coverage-gap', policies: [{ effect: 'requires-control' }] });
    const admins = aimed({ includeGroups: ['empty'], includeRoles: recommendedAdminRoles }, { grant: { builtInControls: ['compliantDevice'] } });
    expect(adminCompromise([admins]).result).toBe('blocked');
    expect(passwordSpray([admins]).result).toBe('partial');
  });

  it('doesn’t weaken or strengthen the policies beside it', () => {
    expect(passwordSpray([everyone(), aimed({ includeGroups: ['empty'] })]).result).toBe('blocked');
    const limited = aimed({ includeUsers: ['u'] }, { id: '2', displayName: 'Some' });
    expect(passwordSpray([limited, aimed({ includeGroups: ['empty'] })])).toMatchObject({ result: 'partial', policies: [{ name: 'Some' }, { name: 'Pilot', effect: 'nobody' }] });
  });

  it('never counts when it’s off or report-only, and isn’t suggested', () => {
    for (const state of ['disabled', 'enabledForReportingButNotEnforced'] as const) {
      const policies = [aimed({ includeGroups: ['empty'] }, { state })];
      expect(passwordSpray(policies)).toMatchObject({ result: 'gets-through', policies: [] });
      expect(suggestChange(attacks, policies)).toMatchObject({ kind: 'none', mayHelp: [] });
    }
  });

  it('doesn’t hide a better policy that’s waiting to be turned on', () => {
    const ready = makePolicy({ id: '2', displayName: 'Ready', state: 'enabledForReportingButNotEnforced', grant: { builtInControls: ['mfa'] } });
    const result = passwordSpray([aimed({ includeGroups: ['empty'] }), ready]);
    expect(result.reason).toBe('The policy that would stop this is in report-only mode.');
    expect(result.fix).toContain('“Ready”');
    expect(result.policies).toContainEqual({ name: 'Pilot', effect: 'nobody' });
  });

  it('isn’t given credit for session controls', () => {
    const session = (sessionControls: Policy['sessionControls'], includeGroups: string[]) =>
      [aimed({ includeGroups }, { sessionControls, grant: {} })];
    const limited = { applicationEnforcedRestrictions: { isEnabled: true } };
    expect(unmanagedDevice(session(limited, ['staff'])).result).toBe('cant-tell');
    expect(unmanagedDevice(session(limited, ['empty']))).toMatchObject({ result: 'gets-through', policies: [{ effect: 'nobody' }] });
    const token = { secureSignInSession: { isEnabled: true } };
    expect(tokenReplay(session(token, ['staff'])).result).toBe('partial');
    const replay = tokenReplay(session(token, ['empty']));
    expect(replay).toMatchObject({ result: 'gets-through', policies: [{ effect: 'nobody' }] });
    expect(replay.reason).toContain('empty group');
  });

  it('isn’t mentioned for an attack it has nothing to do with', () => {
    expect(stolenAppSecret([aimed({ includeGroups: ['empty'] })]).policies).toEqual([]);
  });

  it('does no work in the grid', () => {
    const policies = [aimed({ includeGroups: ['empty'] })];
    expect(sortByWork(buildGrid(assess(attacks, policies), policies)).idle).toEqual(policies);
  });
});

describe('a group with people in it', () => {
  it('is named, but never said to cover anyone', () => {
    const result = passwordSpray([aimed({ includeGroups: ['staff'] })]);
    expect(result.result).toBe('cant-tell');
    expect(result.cannotVerify).toContain('Who is in the group that “Pilot” applies to: “Name of staff” (12 users). A count doesn’t say who they are.');
  });
});

describe('an excluded group', () => {
  it('keeps the result at Partial and shows its name and count, even when it’s empty', () => {
    for (const [id, users] of [['staff', 12], ['empty', 0]] as const) {
      const result = passwordSpray([everyone({ excludeGroups: [id] })]);
      expect(result).toMatchObject({
        result: 'partial', partialReason: 'exclusions-only', exclusions: [{ kind: 'group', value: id, group: { name: `Name of ${id}`, users } }],
      });
      expect(result.cannotVerify).toContain('Who is in the excluded groups. Your groups file gives names and counts, not members.');
    }
  });

  it('is shown by ID if the file doesn’t have it', () => {
    const result = passwordSpray([everyone({ excludeGroups: ['gone'] })]);
    expect(result.exclusions).toEqual([{ policyName: 'Everyone', kind: 'group', value: 'gone' }]);
    expect(result.cannotVerify.join(' ')).toContain('The export lists group IDs, not members.');
  });
});

it('an empty group gives every attack the same result as leaving the group out', () => {
  const grants = [['mfa'], ['block'], ['compliantDevice']];
  for (const { rule } of attacks) {
    for (const builtInControls of grants) {
      for (const users of [{}, { includeUsers: ['u'] }, { includeRoles: recommendedAdminRoles }]) {
        const build = (includeGroups: string[]) => aimed({ ...users, includeGroups }, { grant: { builtInControls } });
        expect(rule([build(['empty'])]).result).toBe(rule([build([])]).result);
      }
    }
  }
});
