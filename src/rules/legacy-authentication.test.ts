import { describe, expect, it } from 'vitest';
import type { Policy } from '../model/policy';
import { makePolicy } from '../testing/make-policy';
import { legacyAuthentication } from './legacy-authentication';

const group = '11111111-1111-4111-8111-111111111111';
type Options = NonNullable<Parameters<typeof makePolicy>[0]>;

/** Enabled, all users, all apps, both legacy client types, and block. */
const fullBlock = (over: Options = {}): Policy =>
  makePolicy({
    displayName: 'Full block',
    grant: { builtInControls: ['block'] },
    ...over,
    conditions: { clientAppTypes: ['exchangeActiveSync', 'other'], ...over.conditions },
  });
const mfaForAll = (over: Options = {}): Policy =>
  makePolicy({ id: 'mfa', displayName: 'MFA', grant: { builtInControls: ['mfa'] }, ...over });

/** The ten results agreed in docs/design.md. */
describe('legacy authentication', () => {
  it('case 1: full block with no exclusions is Blocked', () => {
    expect(legacyAuthentication([fullBlock()])).toMatchObject({
      result: 'blocked', policies: [{ name: 'Full block', effect: 'blocks' }], exclusions: [],
    });
  });

  it('case 2: full block that is disabled Gets through', () => {
    expect(legacyAuthentication([fullBlock({ state: 'disabled' })])).toMatchObject({
      result: 'gets-through', policies: [{ name: 'Full block', effect: 'disabled' }],
    });
  });

  it('case 3: full block in report-only Gets through and names the policy', () => {
    const result = legacyAuthentication([fullBlock({ state: 'enabledForReportingButNotEnforced' })]);
    expect(result).toMatchObject({
      result: 'gets-through', policies: [{ name: 'Full block', effect: 'report-only' }],
    });
    expect(result.reason).toContain('report-only');
  });

  it('case 4: full block with one group excluded is Partial, exclusions only', () => {
    expect(legacyAuthentication([fullBlock({ users: { excludeGroups: [group] } })])).toMatchObject({
      result: 'partial',
      partialReason: 'exclusions-only',
      exclusions: [{ policyName: 'Full block', kind: 'group', value: group }],
    });
  });

  it('case 5: case 4 plus MFA for all users and apps, no exclusions, is Blocked', () => {
    const result = legacyAuthentication([fullBlock({ users: { excludeGroups: [group] } }), mfaForAll()]);
    expect(result.result).toBe('blocked');
    // The exclusion is harmless here, but it's still shown.
    expect(result.exclusions).toHaveLength(1);
  });

  it('case 6: MFA for all users, apps and client types, with no legacy block, is Blocked', () => {
    expect(legacyAuthentication([mfaForAll()]).result).toBe('blocked');
  });

  it('case 7: block that covers other but not exchangeActiveSync is Partial, coverage gap', () => {
    expect(legacyAuthentication([fullBlock({ conditions: { clientAppTypes: ['other'] } })])).toMatchObject({
      result: 'partial', partialReason: 'coverage-gap',
    });
  });

  it('case 8: two policies that each block one legacy client type is Blocked', () => {
    expect(legacyAuthentication([
      fullBlock({ id: '1', conditions: { clientAppTypes: ['other'] } }),
      fullBlock({ id: '2', conditions: { clientAppTypes: ['exchangeActiveSync'] } }),
    ]).result).toBe('blocked');
  });

  it("case 9: full block for one group only is Can't tell", () => {
    const result = legacyAuthentication([fullBlock({ users: { includeUsers: [], includeGroups: [group] } })]);
    expect(result.result).toBe('cant-tell');
    expect(result.cannotVerify.join(' ')).toContain(group);
  });

  it("case 10: full block with an unrecognised condition is Can't tell", () => {
    const result = legacyAuthentication([fullBlock({ uncertainSettings: ['conditions.moonPhase'] })]);
    expect(result.result).toBe('cant-tell');
    expect(result.cannotVerify.join(' ')).toContain('conditions.moonPhase');
  });

  it('is not stopped by MFA that covers modern clients only', () => {
    const modern = mfaForAll({ conditions: { clientAppTypes: ['browser', 'mobileAppsAndDesktopClients'] } });
    expect(legacyAuthentication([modern]).result).toBe('gets-through');
  });
});
