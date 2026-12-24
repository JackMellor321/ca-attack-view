import { describe, expect, it } from 'vitest';
import { makePolicy } from '../testing/make-policy';
import { describeChange } from './describe-change';

const lines = (...args: Parameters<typeof describeChange>) => describeChange(...args).map(({ label, text }) => `${label}: ${text}`);

describe('describing a changed policy', () => {
  it('gives both values of a name, state or demand', () => {
    expect(lines(
      makePolicy({ displayName: 'Old', state: 'disabled', grant: { builtInControls: ['mfa'] } }),
      makePolicy({ displayName: 'New', grant: { builtInControls: ['block'] } }),
    )).toEqual(['Name: Old, now New', 'State: Off, now On', 'What it does: Requires MFA, now Blocks access']);
  });

  it('names an exclusion that was swapped for another, though the count is the same', () => {
    expect(lines(makePolicy({ users: { excludeGroups: ['a'] } }), makePolicy({ users: { excludeGroups: ['b'] } })))
      .toEqual(['Leaves out groups: added b; removed a']);
  });

  it('notices methods changing inside a strength that kept its name', () => {
    const strength = (allowedCombinations: string[]) =>
      makePolicy({ grant: { authenticationStrength: { id: 's', displayName: 'Strong', allowedCombinations } } });
    expect(lines(strength(['fido2']), strength(['fido2', 'sms']))).toEqual(['Allowed methods: added sms']);
  });

  it('names session controls that differ, whatever order their settings are in', () => {
    const session = (sessionControls: Record<string, unknown>) => makePolicy({ sessionControls });
    expect(lines(
      session({ a: { x: 1, y: 2 }, b: null, c: { on: true } }),
      session({ a: { y: 2, x: 1 }, c: { on: false } }),
    )).toEqual(['Session controls: c changed']);
  });

  it('never says nothing about a policy that changed', () => {
    const operator = (value: 'AND' | 'OR') => makePolicy({ grant: { operator: value, builtInControls: ['mfa'] } });
    expect(lines(operator('AND'), operator('OR'))).toEqual(['Other: a setting not listed here is different']);
  });
});
