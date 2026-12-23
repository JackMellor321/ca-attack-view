import type { ResultKind } from '../attacks/assess';
import type { AttackResult, Exclusion, PolicyEvidence } from '../model/result';

export const resultLabels: Record<ResultKind, { name: string; meaning: string }> = {
  'gets-through': { name: 'Gets through', meaning: 'No policy that’s turned on stops it.' },
  'cant-tell': { name: 'Can’t tell', meaning: 'The answer depends on something the export leaves out.' },
  partial: { name: 'Partial', meaning: 'Stopped for some, but there’s a gap or an exclusion.' },
  blocked: { name: 'Blocked', meaning: 'Stopped for the whole target group, with no exclusions.' },
};

export const effectLabels: Record<PolicyEvidence['effect'], string> = {
  blocks: 'Blocks it',
  'requires-control': 'Asks for more than a password',
  'report-only': 'Report-only, so it doesn’t protect',
  disabled: 'Off, so it doesn’t protect',
};

export const exclusionLabels: Record<Exclusion['kind'], string> = {
  user: 'User',
  group: 'Group',
  role: 'Role',
  guest: 'Guest type',
  application: 'App',
};

export function resultName(result: AttackResult): string {
  if (result.result !== 'partial') return resultLabels[result.result].name;
  return result.partialReason === 'exclusions-only' ? 'Partial: exclusions only' : 'Partial: coverage gap';
}
