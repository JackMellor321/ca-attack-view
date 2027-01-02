import { describe, expect, it } from 'vitest';
import { noExtraFiles, type ExtraFiles } from '../model/extra-files';
import type { Policy } from '../model/policy';
import { passwordSpray } from '../rules/password-spray';
import { knownGroups } from '../testing/make-group';
import { makePolicy } from '../testing/make-policy';
import { confirmation, describeAdded, extrasNeeded, groupScript, invitation, whatExtrasAdd, whenNothingChanged } from './extra-content';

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

describe('the groups file', () => {
  const grouped = (state: Policy['state'] = 'enabled') => makePolicy({ state, users: { includeUsers: [], includeGroups: ['g'] } });
  const excluding = makePolicy({ users: { excludeGroups: ['g'] } });

  it('is asked for only when a policy that’s on applies to a group', () => {
    expect(extrasNeeded([grouped()])).toEqual(['groups']);
    expect(invite([grouped()])).toMatchObject({ title: 'Add your groups', missing: true });
    expect(invite([grouped()]).text).toBe('1 policy that’s on applies to a group, but an export doesn’t say if anyone is in it.');
    for (const policies of [[grouped('disabled')], [excluding], [makePolicy({ users: { includeGroups: ['g'] } })]]) expect(extrasNeeded(policies)).toEqual([]);
    expect(invite([excluding])).toMatchObject({ title: 'Add extra files', missing: false });
  });

  it('says what it can and can’t do', () => {
    const line = (policy: Policy) => whatExtrasAdd([policy]).find((text) => text.startsWith('Groups'));
    expect(line(grouped())).toContain('A policy for an empty group stops counting as help');
    expect(line(excluding)).toBe('Groups: names only. The report can name the groups your policies leave out and say how many users they have, but no result would change.');
    expect(line(makePolicy())).toMatch(/^Groups: no\./);
  });

  it('reports what was read', () => {
    const groups = { found: knownGroups({ g: 0, h: 4 }), warnings: [] };
    expect(describeAdded({ ...noExtraFiles, groups }, [grouped()])).toEqual([
      { kind: 'groups', title: 'Groups', text: '2 groups read. Your policies use 1 of them, and 1 of those has no users.' },
    ]);
  });
});

describe('the note when no result changed', () => {
  const groups = { found: knownGroups({ g: 2 }), warnings: [] };
  const naming = (group: string) => makePolicy({ users: { excludeGroups: [group] } });

  it('says the report names groups only when the policies use one that’s in the file', () => {
    expect(whenNothingChanged({ ...noExtraFiles, groups }, [naming('G')])).toBe('No attack result changed. The report now names your groups.');
    for (const policy of [makePolicy(), naming('gone')]) {
      expect(whenNothingChanged({ ...noExtraFiles, groups }, [policy])).toBe('No attack result changed.');
    }
  });

  it('mentions places only when a policy depends on location', () => {
    expect(whenNothingChanged({ ...noExtraFiles, locations }, [placed()])).toContain('which places it covers');
    expect(whenNothingChanged({ ...noExtraFiles, locations }, [makePolicy()])).toBe('No attack result changed.');
  });
});

describe('the script that counts groups', () => {
  const id = 'AAAAAAAA-1111-4111-8111-111111111111';
  const other = 'bbbbbbbb-1111-4111-8111-111111111111';
  const script = (includeGroups: string[], excludeGroups: string[] = []) => groupScript([makePolicy({ users: { includeGroups, excludeGroups } })]);

  it('asks about each group the policies use, once', () => {
    expect(script([id], [id.toLowerCase(), other])).toContain(`$ids = '${id.toLowerCase()}', '${other}'`);
  });

  it('never repeats anything from the export that isn’t a plain ID', () => {
    const hostile = [`${id}'; Remove-Item x; '`, `${id}\n`, '$(calc)', "'"];
    expect(script(hostile)).toBeNull();
    const mixed = script([...hostile, other])!;
    expect(mixed).toContain(`$ids = '${other}'\n`);
    expect(mixed).not.toMatch(/Remove-Item|calc/);
  });
});

describe('the confirmation after adding a file', () => {
  it('names each file and counts the results that changed', () => {
    const [one, two, three] = ['Named locations', 'Authentication strengths', 'Another file'].map((title) => ({ title }));
    expect(confirmation([one!], 1)).toEqual({ title: 'Named locations added', text: '1 result changed.' });
    expect(confirmation([one!, two!], 6)).toEqual({ title: 'Named locations and authentication strengths added', text: '6 results changed.' });
    expect(confirmation([one!, two!, three!], 0)).toEqual({ title: 'Named locations, authentication strengths and another file added', text: 'No result changed.' });
  });
});
