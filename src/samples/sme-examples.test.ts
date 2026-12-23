import { describe, expect, it } from 'vitest';
import { attacks } from '../attacks/catalogue';
import sme from './sme.json';
import { smeExamples } from './sme-examples';

const policies = new Map(sme.value.map((policy) => [policy.displayName, policy]));
const examples = Object.entries(smeExamples);

describe('example results for the SME sample', () => {
  it('has one for every attack', () => {
    expect(Object.keys(smeExamples).sort()).toEqual(attacks.map((attack) => attack.id).sort());
  });

  it.each(examples)('%s only cites policies in the sample, in their real state', (id, example) => {
    expect(example.attackId).toBe(id);
    for (const { name, effect } of example.policies) {
      const state = policies.get(name)?.state;
      const expected = { enabledForReportingButNotEnforced: 'report-only', disabled: 'disabled' }[state ?? ''];
      if (expected) expect(effect).toBe(expected);
      else expect(['blocks', 'requires-control']).toContain(effect);
      expect(state).toBeDefined();
    }
  });

  it.each(examples)('%s only cites exclusions in the sample', (_, example) => {
    for (const { policyName, value } of example.exclusions) {
      expect(policies.get(policyName)?.conditions.users.excludeGroups).toContain(value);
    }
  });

  it.each(examples)('%s links to Microsoft Learn', (_, example) => {
    expect(example.sources.length).toBeGreaterThan(0);
    for (const { url } of example.sources) expect(url).toMatch(/^https:\/\/learn\.microsoft\.com\//);
  });
});
