import type { Group } from './groups';
import type { Policy } from './policy';

/** Why a result is Partial. Every Partial result must give one. */
export type PartialReason = 'exclusions-only' | 'coverage-gap';

export interface PolicyEvidence {
  name: string;
  /** What this policy does about the attack. */
  effect: 'blocks' | 'requires-control' | 'not-enough' | 'nobody' | 'report-only' | 'disabled';
}

export interface Exclusion {
  policyName: string;
  kind: 'user' | 'group' | 'role' | 'guest' | 'application' | 'service-principal';
  /** The ID or value exactly as exported. */
  value: string;
  /** Set for a group that the optional groups file lists. */
  group?: Group;
}

export interface Source {
  title: string;
  url: string;
}

interface ResultDetails {
  attackId: string;
  reason: string;
  policies: PolicyEvidence[];
  exclusions: Exclusion[];
  /** What the export cannot prove. */
  cannotVerify: string[];
  fix: string;
  sources: Source[];
  /** When the sources were last checked, as YYYY-MM-DD. */
  lastChecked: string;
}

/**
 * `gets-through` means no Conditional Access policy stops the attack.
 * It does not mean the attack is certain to succeed.
 */
export type AttackResult =
  | (ResultDetails & { result: 'partial'; partialReason: PartialReason })
  | (ResultDetails & { result: 'blocked' | 'gets-through' | 'cant-tell' });

/** Every attack rule has this shape: policies in, one result out. */
export type AttackRule = (policies: Policy[]) => AttackResult;
