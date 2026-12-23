import { describe, expect, it } from 'vitest';
import { attacks } from '../attacks/catalogue';
import { parseExport } from '../model/parse-export';
import { samples } from './samples';

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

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
  const policies = new Map(outcome.policies.map((policy) => [policy.displayName, policy]));
  const examples = Object.entries(sample.examples);

  it('loads without warnings', () => {
    expect(outcome.warnings).toEqual([]);
    expect(policies.size).toBe(outcome.policies.length);
  });

  it('has an example result for every attack', () => {
    expect(Object.keys(sample.examples).sort()).toEqual(attacks.map((attack) => attack.id).sort());
  });

  it.each(examples)('%s only cites its own policies, in their real state', (id, example) => {
    expect(example.attackId).toBe(id);
    for (const { name, effect } of example.policies) {
      const policy = policies.get(name);
      const expected = {
        enabled: policy?.grantControls?.builtInControls.includes('block') ? 'blocks' : 'requires-control',
        enabledForReportingButNotEnforced: 'report-only',
        disabled: 'disabled',
      }[policy?.state ?? 'disabled'];
      expect(policy, name).toBeDefined();
      expect(effect).toBe(expected);
    }
  });

  it.each(examples)('%s lists every exclusion in the policies it cites', (_, example) => {
    const cited = example.exclusions.map(({ policyName, kind, value }) => `${policyName}: ${kind} ${value}`);
    const real = example.policies.flatMap(({ name }) => {
      const users = policies.get(name)!.conditions.users!;
      return [
        ...users.excludeUsers.map((value) => `${name}: user ${value}`),
        ...users.excludeGroups.map((value) => `${name}: group ${value}`),
        ...users.excludeRoles.map((value) => `${name}: role ${value}`),
        ...(users.excludeGuestsOrExternalUsers?.guestOrExternalUserTypes?.split(',') ?? [])
          .map((value) => `${name}: guest ${value}`),
      ];
    });
    expect(cited.sort()).toEqual(real.sort());
  });

  it.each(examples)('%s keeps to the result rules', (_, example) => {
    const active = example.policies.filter(({ effect }) => effect === 'blocks' || effect === 'requires-control');
    if (example.result === 'blocked') {
      expect(active.length).toBeGreaterThan(0);
      expect(example.exclusions).toEqual([]);
    }
    if (example.result === 'partial') expect(active.length).toBeGreaterThan(0);
    if (example.result === 'cant-tell') expect(example.cannotVerify.length).toBeGreaterThan(0);
  });

  it.each(examples)('%s links to Microsoft Learn', (_, example) => {
    expect(example.sources.length).toBeGreaterThan(0);
    for (const { url } of example.sources) expect(url).toMatch(/^https:\/\/learn\.microsoft\.com\//);
  });
});
