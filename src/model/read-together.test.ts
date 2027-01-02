import { describe, expect, it } from 'vitest';
import { sampleComparison, samples } from '../samples/samples';
import { groupEntry } from '../testing/make-group';
import { countryLocation } from '../testing/make-location';
import { groupsUsed } from './groups';
import { readTogether } from './read-together';

const file = (name: string, data: unknown) => ({ name, text: JSON.stringify(data) });
const policies = file('policies.json', samples[0]!.data);
const locations = file('locations.json', { value: [countryLocation('uk', ['GB'])] });
const strengths = file('strengths.json', { value: [{ id: 's', displayName: 'S', allowedCombinations: ['fido2'] }] });
const errorFor = (...files: { name: string; text: string }[]) => {
  const outcome = readTogether(files);
  return outcome.ok ? null : outcome.error;
};

describe('files chosen together', () => {
  it('reads an export alone, as before', () => {
    expect(readTogether([policies])).toMatchObject({ ok: true, name: 'policies.json', extras: { locations: null, strengths: null } });
    expect(readTogether([file('empty.json', { value: [] })])).toMatchObject({ ok: true, policies: [] });
  });

  it('works out which file is which, in any order', () => {
    for (const files of [[policies, locations, strengths], [strengths, locations, policies]]) {
      const outcome = readTogether(files);
      if (!outcome.ok) throw new Error(outcome.error);
      expect(outcome.name).toBe('policies.json');
      expect(outcome.extras.locations?.found.has('uk')).toBe(true);
      expect(outcome.extras.strengths?.found.has('s')).toBe(true);
    }
  });

  it('asks for the export when only optional files are chosen', () => {
    expect(errorFor(locations)).toContain('choose both files together');
    expect(errorFor(locations, strengths)).toContain('None of these files is a policy export');
  });

  it('refuses two exports, or two files of one kind', () => {
    expect(errorFor(policies, file('older.json', sampleComparison.older.data))).toContain('More than one');
    expect(errorFor(policies, locations, { ...locations, name: 'again.json' })).toMatch(/^again\.json: another/);
  });

  it('reads groups too, but only from the same tenant', () => {
    const sme = file('policies.json', samples.find(({ id }) => id === 'sme')!.data);
    const alone = readTogether([sme]);
    const [id] = alone.ok ? groupsUsed(alone.policies) : [];
    const groups = (entry: string) => file('groups.json', { value: [groupEntry(entry, 2)] });
    const outcome = readTogether([groups(id!), sme]);
    expect(outcome.ok && outcome.extras.groups?.found.get(id!)?.users).toBe(2);
    expect(errorFor(sme, groups('other'))).toMatch(/^groups\.json: None of the groups/);
  });

  it('loads nothing if one file is bad, and says which', () => {
    expect(errorFor(policies, { name: 'bad.json', text: '{' })).toMatch(/^bad\.json: This isn’t valid JSON/);
    expect(errorFor(locations, { name: 'bad.json', text: '{' })).toMatch(/^bad\.json: This isn’t valid JSON/);
    expect(errorFor(policies, file('locations.json', { value: [] }))).toMatch(/^locations\.json: This list is empty/);
    expect(errorFor({ name: 'bad.json', text: '{' })).toMatch(/^This isn’t valid JSON/);
  });

  it('refuses a pile of files', () => {
    expect(errorFor(...Array.from({ length: 11 }, () => policies))).toContain('11 files');
  });
});
