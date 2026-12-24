import { describe, expect, it } from 'vitest';
import sme from '../samples/sme.json';
import { parseExport } from './parse-export';

const policy = () => structuredClone(sme.value[0]) as Record<string, any>;
const parse = (value: unknown) => parseExport(JSON.stringify(value));

function expectError(text: string) {
  const outcome = parseExport(text);
  if (outcome.ok) throw new Error('Expected the export to be rejected');
  return outcome.error;
}

function expectLoaded(value: unknown) {
  const outcome = parse(value);
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome;
}

describe('parseExport: accepted shapes', () => {
  it('loads every policy in the SME sample without warnings', () => {
    const loaded = expectLoaded(sme);
    expect(loaded.policies).toHaveLength(sme.value.length);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.policies.every((p) => p.uncertainSettings.length === 0)).toBe(true);
  });

  it('accepts a plain list of policies', () => {
    expect(expectLoaded([policy()]).policies).toHaveLength(1);
  });

  it('accepts an export with no policies', () => {
    expect(expectLoaded({ value: [] }).policies).toEqual([]);
  });

  it('ignores a byte order mark at the start of a file', () => {
    expect(parseExport(`\uFEFF${JSON.stringify(sme)}`).ok).toBe(true);
  });

  it('keeps a policy name as plain text', () => {
    const hostile = { ...policy(), displayName: '<img src=x onerror=alert(1)>' };
    expect(expectLoaded([hostile]).policies[0]?.displayName).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('parseExport: rejected input', () => {
  it('explains empty input', () => {
    expect(expectError('  ')).toContain('empty');
  });

  it('explains invalid JSON', () => {
    expect(expectError('{ "value": [')).toContain('valid JSON');
  });

  it.each(['null', '42', '"text"', '{}', '{"value":"no"}'])('rejects %s', (text) => {
    expect(expectError(text)).toContain('list of policies');
  });

  it('refuses far more policies than a tenant can have', () => {
    const many = (length: number) => JSON.stringify(Array.from({ length }, policy));
    expect(parseExport(many(500)).ok).toBe(true);
    expect(expectError(many(501))).toContain('501 policies');
  });

  it('recognises an error response from Graph', () => {
    const text = JSON.stringify({ error: { code: 'Forbidden', message: 'Nope' } });
    expect(expectError(text)).toContain('error from Microsoft Graph');
  });

  it('recognises PowerShell property names', () => {
    const text = JSON.stringify([{ DisplayName: 'CA001', State: 'enabled', Conditions: {} }]);
    expect(expectError(text)).toContain('PowerShell steps');
  });

  it('explains a policy on its own', () => {
    expect(expectError(JSON.stringify(policy()))).toContain('one policy on its own');
  });

  it.each([
    ['conditions', (p: Record<string, any>) => (p.conditions = 'System.Collections.Hashtable')],
    ['users', (p: Record<string, any>) => (p.conditions.users = 'System.Collections.Hashtable')],
    ['apps', (p: Record<string, any>) => (p.conditions.applications = '@{includeApplications=System.Object[]}')],
    ['a strength', (p: Record<string, any>) => (p.grantControls.authenticationStrength = 'System.Collections.Hashtable')],
  ])('explains when PowerShell cut %s short', (_, cut) => {
    const broken = policy();
    cut(broken);
    const error = expectError(JSON.stringify({ value: [policy(), broken] }));
    expect(error).toContain('Policy 2 is incomplete');
    expect(error).toContain('PowerShell steps');
  });

  it('doesn’t mistake a policy’s name for one that was cut short', () => {
    expect(expectLoaded([{ ...policy(), displayName: 'System.Object[]' }]).policies).toHaveLength(1);
  });

  it('names the policy and the setting at fault, and loads nothing', () => {
    const broken = { ...policy(), state: 'sometimes' };
    const error = expectError(JSON.stringify([policy(), broken]));
    expect(error).toContain('Policy 2');
    expect(error).toContain('state');
  });

  it('rejects a list setting that is not a list', () => {
    const broken = policy();
    broken.conditions.users.excludeGroups = 'everyone';
    expect(expectError(JSON.stringify([broken]))).toContain('conditions.users.excludeGroups');
  });

  it.each(['conditions', 'displayName', 'id'])('rejects a policy with no %s', (key) => {
    const broken = policy();
    delete broken[key];
    expect(expectError(JSON.stringify([broken]))).toContain(key);
  });
});

describe('parseExport: settings a rule must not trust', () => {
  const uncertain = (change: (p: Record<string, any>) => void) => {
    const changed = policy();
    change(changed);
    const loaded = expectLoaded([changed]);
    return { settings: loaded.policies[0]?.uncertainSettings, warnings: loaded.warnings };
  };

  it('flags an exclusion list that is missing, rather than assuming there are none', () => {
    const { settings, warnings } = uncertain((p) => delete p.conditions.users.excludeGroups);
    expect(settings).toEqual(['conditions.users.excludeGroups']);
    expect(warnings).toHaveLength(1);
  });

  it('flags a condition it does not know', () => {
    const { settings } = uncertain((p) => (p.conditions.moonPhase = ['full']));
    expect(settings).toEqual(['conditions.moonPhase']);
  });

  it.each([null, [], ''])('ignores an unknown condition set to %j', (value) => {
    expect(uncertain((p) => (p.conditions.moonPhase = value)).settings).toEqual([]);
  });

  it('flags a client app type it does not know', () => {
    const { settings } = uncertain((p) => (p.conditions.clientAppTypes = ['unknownFutureValue']));
    expect(settings).toEqual(['conditions.clientAppTypes']);
  });

  it('flags a grant control it does not know', () => {
    const { settings } = uncertain((p) => (p.grantControls.builtInControls = ['newControl']));
    expect(settings).toEqual(['grantControls.builtInControls']);
  });
});

describe('parseExport: missing operator', () => {
  it('loads the policy but flags the operator', () => {
    const changed = policy();
    changed.grantControls.operator = null;
    expect(expectLoaded([changed]).policies[0]?.uncertainSettings).toEqual(['grantControls.operator']);
  });
});

describe('parseExport: warnings', () => {
  it('warns when Graph says there are more pages', () => {
    const loaded = expectLoaded({ ...sme, '@odata.nextLink': 'https://graph.microsoft.com/next' });
    expect(loaded.warnings.join()).toContain('more policies');
  });

  it('reads service principals, and warns when their exclusions are missing', () => {
    const workload = policy();
    workload.conditions.clientApplications = { includeServicePrincipals: ['x'], excludeServicePrincipals: ['y'] };
    const loaded = expectLoaded([workload]);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.policies[0]?.conditions.clientApplications).toEqual({
      includeServicePrincipals: ['x'], excludeServicePrincipals: ['y'], servicePrincipalFilter: null,
    });

    workload.conditions.clientApplications = { includeServicePrincipals: ['x'] };
    expect(expectLoaded([workload]).warnings.join()).toContain('excludeServicePrincipals');
  });
});
