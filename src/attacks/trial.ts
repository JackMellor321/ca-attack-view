import type { Policy, PolicyState } from '../model/policy';
import type { AttackResult } from '../model/result';
import type { Assessment } from './assess';

/**
 * "What if this policy were on?" Policies are known by their place in the export,
 * because nothing stops an uploaded file repeating a name or an ID.
 */
export type Trial = Record<number, PolicyState>;

export interface TrialChange {
  index: number;
  name: string;
  /** The real state in the export. */
  from: PolicyState;
  to: PolicyState;
}

export function withTrial(policies: Policy[], trial: Trial): Policy[] {
  return policies.map((policy, index) => ({ ...policy, state: trial[index] ?? policy.state }));
}

export function listChanges(policies: Policy[], trial: Trial): TrialChange[] {
  return policies.flatMap((policy, index) => {
    const to = trial[index] ?? policy.state;
    return to === policy.state ? [] : [{ index, name: policy.displayName, from: policy.state, to }];
  });
}

/** The old result of each attack whose result is now different. */
export function changedResults(before: Assessment[], after: Assessment[]): Map<string, AttackResult> {
  const now = new Map(after.map(({ attack, result }) => [attack.id, kindOf(result)]));
  return new Map(before.flatMap(({ attack, result }) =>
    result && now.get(attack.id) !== kindOf(result) ? [[attack.id, result] as const] : []));
}

function kindOf(result: AttackResult | null): string | undefined {
  return result?.result === 'partial' ? result.partialReason : result?.result;
}
