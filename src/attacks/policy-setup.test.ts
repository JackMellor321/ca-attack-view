import { describe, expect, it } from 'vitest';
import { parseExport } from '../model/parse-export';
import type { Policy } from '../model/policy';
import { attacks } from './catalogue';
import { newPolicies } from './new-policies';
import { progress } from './next-change';
import { affectsSync, isObjectId, listPolicySettings, needsEmergencyGroup, placeholder, policyJson, settingsText, unknownTenant } from './policy-setup';

const group = '11111111-2222-4333-8444-555555555555';
const filled = { emergencyGroup: group, syncsFromAd: true };
const kind = (result: { result: string; partialReason?: string }) => result.partialReason ?? result.result;
const named = (name: string) => newPolicies.find((suggestion) => suggestion.name === name)!;

/** Reads a copied policy back the way Graph would export it: with an ID, and what Graph fills in. */
function exported(json: string, state?: string): Policy {
  const body = JSON.parse(json);
  if (body.conditions.users) Object.assign(body.conditions.users, { includeGuestsOrExternalUsers: null, excludeGuestsOrExternalUsers: null });
  if (body.grantControls.authenticationStrength) {
    expect(body.grantControls.authenticationStrength).toEqual({ id: '00000000-0000-0000-0000-000000000004' });
    body.grantControls.authenticationStrength.allowedCombinations = ['windowsHelloForBusiness', 'fido2', 'x509CertificateMultiFactor'];
  }
  const outcome = parseExport(JSON.stringify([{ ...body, id: 'new', state: state ?? body.state }]));
  if (!outcome.ok) throw new Error(outcome.error);
  expect(outcome.warnings).toEqual([]);
  return outcome.policies[0]!;
}

/** The attacks each one is meant to help with when it's the only policy. */
const intended: Record<string, string[]> = Object.fromEntries(newPolicies.map((suggestion) => [
  suggestion.name,
  attacks.filter(({ rule }) => progress(rule([suggestion.policy])) > progress(rule([]))).map(({ id }) => id),
]));

describe.each(newPolicies)('copying “$name”', (suggestion) => {
  it.each([unknownTenant, filled])('creates it in report-only mode, where it stops nothing yet', (tenant) => {
    const policy = exported(policyJson(suggestion, tenant));
    expect(policy).toMatchObject({ displayName: suggestion.name, state: 'enabledForReportingButNotEnforced' });
    for (const { rule } of attacks) expect(rule([policy]).result).toBe(rule([]).result);
  });

  it.each([unknownTenant, filled])('gives the result the page promised once it’s on', (tenant) => {
    const policy = exported(policyJson(suggestion, tenant), 'enabled');
    expect(intended[suggestion.name]).not.toEqual([]);
    for (const { rule } of attacks) {
      expect(kind(rule([policy]))).toBe(kind(rule([suggestion.policy])));
    }
  });

  it('has a placeholder until there’s a real group ID', () => {
    const has = needsEmergencyGroup(suggestion);
    for (const emergencyGroup of ['', 'Break glass', `${group}"`]) {
      expect(policyJson(suggestion, { ...filled, emergencyGroup }).includes(placeholder)).toBe(has);
    }
    const json = policyJson(suggestion, { ...filled, emergencyGroup: ` ${group} ` });
    expect(json).not.toContain(placeholder);
    expect(json.includes(`"${group}"`)).toBe(has);
  });

  it('lists every setting in Entra’s order, in words', () => {
    const settings = listPolicySettings(suggestion, filled);
    expect(settings.map(({ where }) => where)).toEqual(['Name', 'Users or workload identities', 'Target resources', 'Conditions', 'Grant', 'Session', 'Enable policy']);
    expect(settings.at(-1)!.set).toEqual(['Report-only']);
    // Anything without a name would show as a raw value from the policy.
    expect(settingsText(settings)).not.toMatch(/urn:|[0-9a-f]{8}-|compliantDevice|exchangeActiveSync|undefined/);
  });
});

it('leaves the sync account out only where Microsoft says to, and only if asked', () => {
  expect(newPolicies.filter(affectsSync).map(({ name }) => name)).toEqual(['Require MFA for all users', 'Require a managed device']);
  const role = 'd29b2b05-8046-44ba-8758-1e26182fcf32';
  for (const suggestion of newPolicies) {
    expect(policyJson(suggestion, filled).includes(role)).toBe(affectsSync(suggestion));
    expect(policyJson(suggestion, unknownTenant)).not.toContain(role);
  }
});

it('spells out the settings that are easiest to get wrong', () => {
  const text = (name: string) => settingsText(listPolicySettings(named(name)));
  expect(text('Block legacy authentication')).toContain('Tick only Exchange ActiveSync clients and Other clients');
  expect(text('Require phishing-resistant MFA for admins')).toMatch(/Global Administrator, .*User Administrator/);
  expect(text('Require a managed device')).toContain('Require one of the selected controls');
  expect(text('Block your own apps outside known locations')).toContain('Exclude: All trusted locations');
  expect(text('Require MFA to register security info')).toContain('Guest or external users, with every type ticked');
});

it('knows an object ID when it sees one', () => {
  expect(isObjectId(group)).toBe(true);
  expect(isObjectId(group.slice(1))).toBe(false);
  expect(isObjectId('')).toBe(false);
});
