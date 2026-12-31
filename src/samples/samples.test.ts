import { describe, expect, it } from 'vitest';
import { attacks } from '../attacks/catalogue';
import { parseExport } from '../model/parse-export';
import { sampleAddress, sampleFromAddress, samples } from './samples';

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Worked out by reading each sample's policies, not by running the rules. */
const expected = {
  weak: {
    'password-spray': 'coverage-gap', 'legacy-authentication': 'gets-through', 'adversary-in-the-middle': 'gets-through',
    'token-replay': 'cant-tell', 'device-code-phishing': 'gets-through', 'sign-in-code-theft': 'gets-through', 'admin-compromise': 'coverage-gap',
    'unmanaged-device': 'gets-through', 'guest-access': 'gets-through',
    'own-mfa-method': 'gets-through', 'own-device': 'gets-through', 'phished-device': 'gets-through', 'stolen-app-secret': 'gets-through',
  },
  sme: {
    'password-spray': 'exclusions-only', 'legacy-authentication': 'exclusions-only', 'adversary-in-the-middle': 'gets-through',
    'token-replay': 'cant-tell', 'device-code-phishing': 'gets-through', 'sign-in-code-theft': 'gets-through', 'admin-compromise': 'coverage-gap',
    'unmanaged-device': 'gets-through', 'guest-access': 'exclusions-only',
    'own-mfa-method': 'gets-through', 'own-device': 'gets-through', 'phished-device': 'gets-through', 'stolen-app-secret': 'gets-through',
  },
  strong: {
    'password-spray': 'exclusions-only', 'legacy-authentication': 'blocked', 'adversary-in-the-middle': 'exclusions-only',
    'token-replay': 'cant-tell', 'device-code-phishing': 'blocked', 'sign-in-code-theft': 'cant-tell', 'admin-compromise': 'exclusions-only',
    'unmanaged-device': 'exclusions-only', 'guest-access': 'coverage-gap',
    'own-mfa-method': 'exclusions-only', 'own-device': 'exclusions-only', 'phished-device': 'cant-tell', 'stolen-app-secret': 'gets-through',
  },
};

it('offers a weak, a typical and a strong tenant', () => {
  expect(samples.map((sample) => sample.id)).toEqual(['weak', 'sme', 'strong']);
});

it('gives every policy in every sample its own GUID', () => {
  const ids = samples.flatMap((sample) => sample.data.value.map((policy) => policy.id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) expect(id).toMatch(guid);
});

describe.each(samples)('$id sample', (sample) => {
  const outcome = parseExport(JSON.stringify(sample.data));
  if (!outcome.ok) throw new Error(outcome.error);

  it('loads without warnings', () => {
    expect(outcome.warnings).toEqual([]);
  });

  it('gets the results worked out by hand', () => {
    const results = Object.fromEntries(attacks.map(({ id, rule }) => {
      const result = rule(outcome.policies);
      return [id, result.result === 'partial' ? result.partialReason : result.result];
    }));
    expect(results).toEqual(expected[sample.id]);
  });
});

describe('links to a sample', () => {
  it('open the sample they name', () => {
    for (const link of [...samples.map(({ id }) => id), 'comparison' as const]) expect(sampleFromAddress(sampleAddress(link))).toBe(link);
    expect(sampleAddress('sme')).toBe('?sample=typical');
  });

  it.each(['', '?sample=', '?sample=toString', '?other=weak'])('ignore %j', (search) => {
    expect(sampleFromAddress(search)).toBeNull();
  });
});
