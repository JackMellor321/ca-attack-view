import { describe, expect, it } from 'vitest';
import { noExtraFiles, type ExtraFiles } from '../model/extra-files';
import type { Policy } from '../model/policy';
import { passwordSpray } from '../rules/password-spray';
import { makePolicy } from '../testing/make-policy';
import { extrasNeeded, invitation } from './extra-content';

const placed = (state: Policy['state'] = 'enabled') =>
  makePolicy({ state, grant: { builtInControls: ['block'] }, conditions: { locations: { includeLocations: ['All'], excludeLocations: ['office'] } } });
const unlisted = makePolicy({ grant: { authenticationStrength: { id: 's', displayName: 'S', allowedCombinations: [] } } });
const invite = (policies: Policy[], extras: ExtraFiles = noExtraFiles) => invitation(extras, policies, [passwordSpray(policies)]);
const locations = { found: new Map(), warnings: [] };

describe('the invitation to add extra files', () => {
  it('stands out and says why when a policy that’s on depends on a location', () => {
    const found = invite([placed()]);
    expect(found).toMatchObject({ title: 'Add your named locations', missing: true });
    expect(found.text).toContain('1 policy that’s on depends on where people sign in');
    expect(found.text).toContain('1 attack is marked Can’t tell, and your named locations could help settle it.');
  });

  it('stays quiet when only policies that aren’t on use locations', () => {
    for (const state of ['disabled', 'enabledForReportingButNotEnforced'] as const) {
      expect(extrasNeeded([placed(state)])).toEqual([]);
      const found = invite([placed(state)]);
      expect(found.missing).toBe(false);
      expect(found.text).toContain('won’t change a result yet');
    }
  });

  it('stays quiet when neither file is used', () => {
    expect(invite([makePolicy()])).toMatchObject({ title: 'Add extra files', missing: false });
  });

  it('asks only for what’s still missing', () => {
    expect(invite([placed(), unlisted]).title).toBe('Add your named locations and authentication strengths');
    const half = invite([placed(), unlisted], { ...noExtraFiles, locations });
    expect(half).toMatchObject({ title: 'Add your authentication strengths', missing: true });
    expect(half.text).toMatch(/^Added: named locations\. 1 policy that’s on names/);
    expect(invite([placed()], { ...noExtraFiles, locations })).toEqual({ title: 'Extra files', text: 'Added: named locations.', missing: false });
  });
});
