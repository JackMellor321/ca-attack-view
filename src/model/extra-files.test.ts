import { describe, expect, it } from 'vitest';
import { countryLocation, ipLocation } from '../testing/make-location';
import { groupEntry, knownGroups } from '../testing/make-group';
import { makePolicy } from '../testing/make-policy';
import { describeLocations } from './describe-locations';
import { addExtras, noExtraFiles, parseExtraFile } from './extra-files';
import { compareRanges, joinRanges, readCidr } from './named-locations';

const read = (value: unknown, policies = [makePolicy()]) => parseExtraFile(JSON.stringify(value), policies);
const locations = (...entries: object[]) => {
  const outcome = read({ value: entries });
  if (!outcome.ok || !outcome.extra.locations) throw new Error('not read');
  return outcome.extra.locations.found;
};
const strength = (id: string, allowedCombinations: string[]) => ({ id, displayName: 'Keys only', policyType: 'custom', allowedCombinations });

describe('an extra file', () => {
  it('is recognised as named locations or authentication strengths', () => {
    expect(read({ value: [ipLocation('office', ['203.0.113.0/24'])] })).toMatchObject({ ok: true, extra: { locations: {} } });
    expect(read({ value: [strength('s', ['fido2'])] })).toMatchObject({ ok: true, extra: { strengths: {} } });
  });

  it.each([
    ['text that isn’t JSON', '{', 'valid JSON'],
    ['an error from Graph', '{"error":{}}', 'error from Microsoft Graph'],
    ['an empty list', '{"value":[]}', 'empty'],
    ['a policy export', JSON.stringify({ value: [{ id: '1', conditions: {} }] }), 'policy export'],
    ['a PowerShell object', JSON.stringify([{ Id: '1', DisplayName: 'x' }]), 'PowerShell'],
    ['something else', JSON.stringify({ value: [{ id: '1', displayName: 'x' }] }), 'isn’t a named location'],
    ['no list', '3', 'contain a list'],
    ['a bad entry', JSON.stringify({ value: [null] }), 'Entry 1'],
    ['ranges that aren’t a list', JSON.stringify({ value: [{ id: '1', displayName: 'x', ipRanges: 'all' }] }), 'ipRanges'],
    ['methods that aren’t text', JSON.stringify({ value: [strength('s', [1] as never)] }), 'allowedCombinations'],
    ['two entries with one ID', JSON.stringify({ value: [ipLocation('a', ['1.1.1.1/32']), ipLocation('A', ['2.2.2.2/32'])] }), 'share an ID'],
  ])('refuses %s', (_, text, message) => {
    expect(parseExtraFile(text, [])).toMatchObject({ ok: false, error: expect.stringContaining(message) });
  });

  it('refuses locations from another tenant, and warns when one is missing', () => {
    const policy = makePolicy({ conditions: { locations: { includeLocations: ['All'], excludeLocations: ['office', 'home'] } } });
    expect(read({ value: [ipLocation('other', ['1.1.1.1/32'])] }, [policy])).toMatchObject({ ok: false, error: expect.stringContaining('same tenant') });
    expect(read({ value: [ipLocation('OFFICE', ['1.1.1.1/32'])] }, [policy])).toMatchObject({
      ok: true, extra: { locations: { warnings: [expect.stringContaining('1 location your policies use isn’t')] } },
    });
  });

  it('warns when Graph has another page', () => {
    expect(read({ value: [strength('s', ['fido2'])], '@odata.nextLink': 'x' })).toMatchObject({ extra: { strengths: { warnings: [expect.stringContaining('more entries')] } } });
  });

  it('never compares a location it can’t fully read', () => {
    const found = locations(
      ipLocation('bad', ['203.0.113.0/24', '999.0.0.1/8']), ipLocation('none', []), countryLocation('gps', ['GB'], { countryLookupMethod: 'authenticatorAppGps' }),
      countryLocation('odd', ['United Kingdom']), { '@odata.type': '#microsoft.graph.compliantNetworkNamedLocation', id: 'gsa', displayName: 'GSA' },
    );
    expect([...found.values()].map(({ kind }) => kind)).toEqual(Array(5).fill('other'));
  });
});

describe('the groups file', () => {
  const policy = makePolicy({ users: { includeUsers: [], includeGroups: ['Staff'], excludeGroups: ['glass'] } });

  it('keeps each group’s name and count, and nothing else', () => {
    const outcome = read({ value: [{ ...groupEntry('staff', 12, 'All staff'), members: [{ displayName: 'Someone' }] }, groupEntry('glass', null)] }, [policy]);
    expect(outcome).toEqual({ ok: true, extra: { groups: {
      found: new Map([['staff', { id: 'staff', name: 'All staff', users: 12 }], ['glass', { id: 'glass', name: 'glass', users: null }]]), warnings: [],
    } } });
  });

  it.each([-1, 1.5, '12', undefined, true])('refuses a count of %s', (count) => {
    expect(read({ value: [groupEntry('staff', count)] }, [policy])).toMatchObject({ ok: false });
  });

  it('refuses a plain list of groups, which has no counts', () => {
    expect(read({ value: [{ id: 'staff', displayName: 'x', groupTypes: [], securityEnabled: true }] }, [policy]))
      .toMatchObject({ ok: false, error: expect.stringContaining('doesn’t count') });
  });

  it('refuses groups from another tenant, and warns when some are missing', () => {
    expect(read({ value: [groupEntry('other', 1)] }, [policy])).toMatchObject({ ok: false, error: expect.stringContaining('same tenant') });
    expect(read({ value: [groupEntry('staff', 1)] }, [policy])).toMatchObject({
      ok: true, extra: { groups: { warnings: [expect.stringContaining('1 group your policies use isn’t in the groups file')] } },
    });
  });

  it('is added to every policy that names people', () => {
    const found = knownGroups({ staff: 3 });
    const [added] = addExtras([policy], { ...noExtraFiles, groups: { found, warnings: [] } });
    expect(added!.conditions.users!.groups).toBe(found);
    expect(policy.conditions.users!.groups).toBeUndefined();
  });
});

describe('adding the files to policies', () => {
  const named = (allowedCombinations: string[]) => makePolicy({
    grant: { authenticationStrength: { id: 'S', displayName: 'Unnamed strength', allowedCombinations } },
    uncertainSettings: ['grantControls.authenticationStrength.allowedCombinations', 'conditions.other'],
  });
  const strengths = { ...noExtraFiles, strengths: { found: new Map([['s', strength('s', ['fido2'])]]), warnings: [] } };

  it('leaves the policies alone without any', () => {
    const policies = [makePolicy()];
    expect(addExtras(policies, noExtraFiles)).toBe(policies);
  });

  it('fills in methods the export leaves out, and nothing else', () => {
    const [policy] = addExtras([named([])], strengths);
    expect(policy!.grantControls!.authenticationStrength).toMatchObject({ displayName: 'Keys only', allowedCombinations: ['fido2'] });
    expect(policy!.uncertainSettings).toEqual(['conditions.other']);
  });

  it('keeps the export’s own methods', () => {
    const before = named(['password,sms']);
    expect(addExtras([before], strengths)).toEqual([before]);
  });
});

describe('IP ranges', () => {
  it.each([
    ['203.0.113.0/24', 256n], ['6.5.4.3/32', 1n], ['2001:db8::/64', 1n << 64n], ['2001:4898:80e8:7:d92a:7695:fda1:9d62/48', 1n << 80n], ['::/0', 1n << 128n],
  ])('reads %s', (cidr, size) => {
    const range = readCidr(cidr)!;
    expect(range.to - range.from + 1n).toBe(size);
  });

  it.each(['203.0.113.0', '203.0.113.0/33', '1.2.3/8', '256.1.1.1/8', '2001:db8::1::/64', '1:2:3/64', '1:2:3:4:5:6:7:8:9/64', '2001:db8::/129', 'x/8', ''])('refuses %s', (cidr) => {
    expect(readCidr(cidr)).toBeNull();
  });

  it('starts from the beginning of the range', () => {
    expect(readCidr('203.0.113.77/24')).toEqual(readCidr('203.0.113.0/24'));
  });

  const ranges = (...cidrs: string[]) => joinRanges(cidrs.map((cidr) => readCidr(cidr)!));
  it.each([
    [['10.0.0.0/25', '10.0.0.128/25'], ['10.0.0.0/24'], 'inside'],
    [['10.0.0.0/24'], ['10.0.0.128/25', '10.0.0.0/25'], 'inside'],
    [['10.0.0.0/24'], ['10.0.0.0/25'], 'overlaps'],
    [['10.0.0.0/24', '10.9.0.0/24'], ['10.0.0.0/16'], 'overlaps'],
    [['10.0.0.0/24'], ['10.0.1.0/24', '9.255.0.0/16'], 'outside'],
    [['255.255.255.255/32'], ['::/128'], 'outside'],
  ] as const)('%j against %j is %s', (inner, outer, expected) => {
    expect(compareRanges(ranges(...inner), ranges(...outer))).toBe(expected);
  });
});

describe('describing where a policy applies', () => {
  const found = locations(
    ipLocation('London office', ['203.0.113.0/24', '198.51.100.0/24'], true), countryLocation('Home', ['GB', 'IE'], { includeUnknownCountriesAndRegions: true }),
    countryLocation('Many', ['US', 'CA', 'FR', 'DE']),
  );
  const where = (includeLocations: string[], excludeLocations: string[] = []) => describeLocations({ includeLocations, excludeLocations }, found);

  it.each([
    [where(['All'], ['london office']), 'sign-ins from outside “London office” (2 IP ranges)'],
    [where(['Many'], ['Home']), 'sign-ins from “Many” (4 countries), except from “Home” (United Kingdom, Ireland and unknown countries)'],
    [where(['All'], ['AllTrusted']), 'sign-ins from outside all trusted locations (“London office”)'],
    [where(['All'], ['gone']), 'sign-ins from outside a location that isn’t in your file'],
    [where(['a', 'b', 'c', 'd']), 'sign-ins from 4 named locations'],
    [where(['All']), 'sign-ins from anywhere'],
  ])('%s', (text, expected) => expect(text).toBe(expected));
});
