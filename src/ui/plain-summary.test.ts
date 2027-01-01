import { describe, expect, it } from 'vitest';
import { assess } from '../attacks/assess';
import { attacks } from '../attacks/catalogue';
import { planNewPolicies } from '../attacks/new-policies';
import { suggestChange } from '../attacks/next-change';
import { parseExport } from '../model/parse-export';
import type { Policy } from '../model/policy';
import { samples } from '../samples/samples';
import { makePolicy } from '../testing/make-policy';
import { plainSummary } from './plain-summary';

const summarise = (policies: Policy[], name = 'export.json', fictional = false) => {
  const plan = planNewPolicies(attacks, policies);
  return plainSummary({
    name, date: '24 December 2026', fictional, rows: assess(attacks, policies), policies,
    suggestion: suggestChange(attacks, policies), plan: plan.add.length ? plan : null,
  });
};

describe('plain summary', () => {
  it.each(samples)('puts every attack under its own result: $id', ({ data }) => {
    const outcome = parseExport(JSON.stringify(data));
    if (!outcome.ok) throw new Error(outcome.error);
    const text = summarise(outcome.policies);
    const titles = { 'gets-through': 'NOT STOPPED', partial: 'PARTLY STOPPED', 'cant-tell': 'THE EXPORT CAN’T SAY', blocked: 'STOPPED' };
    for (const { attack, result } of assess(attacks, outcome.policies)) {
      const part = text.split('\n\n').find((section) => section.startsWith(titles[result!.result]))!;
      expect(part).toContain(`- ${attack.name}`);
      expect(text.split(`- ${attack.name}`)).toHaveLength(2);
    }
  });

  it('says what to turn on, and never calls it done', () => {
    const text = summarise([makePolicy({ displayName: 'MFA for all', state: 'disabled', grant: { builtInControls: ['mfa'] } })]);
    expect(text).toContain('0 of 1 policy is turned on');
    expect(text).toContain('Security defaults may be protecting this tenant');
    expect(text).toContain('1. Turn on “MFA for all”, which is already set up.');
    expect(text.match(/MFA for all”/g)).toHaveLength(1);
    expect(text).toContain('\n\nTest each one in report-only mode first');
  });

  it('marks a fictional tenant', () => {
    expect(summarise([], 'Sample', true)).toContain('This tenant is fictional.');
    expect(summarise([])).not.toContain('fictional');
  });

  it('keeps text from the export on one line', () => {
    const text = summarise([makePolicy({ displayName: 'A\n\nSTOPPED\r\n- Everything', state: 'disabled', grant: { builtInControls: ['mfa'] } })], 'x\nSTOPPED');
    expect(text).toContain('“A STOPPED - Everything”');
    expect(text.split('\n')[0]).toBe('Conditional Access check: x STOPPED');
  });

  it('gives no steps when there’s nothing to suggest', () => {
    const text = plainSummary({ name: 'x', date: 'd', fictional: false, rows: assess(attacks, []), policies: [], suggestion: null, plan: null });
    expect(text).not.toContain('WHAT TO DO NEXT');
  });
});
