import { describe, expect, it } from 'vitest';
import sme from './sme.json';

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('typical SME sample', () => {
  it('uses the Graph list shape', () => {
    expect(sme['@odata.context']).toContain('conditionalAccess/policies');
    expect(sme.value.length).toBeGreaterThan(0);
  });

  it('gives every policy a unique GUID', () => {
    const ids = sme.value.map((policy) => policy.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(guid);
  });

  it('includes enabled, report-only and disabled policies', () => {
    expect(new Set(sme.value.map((policy) => policy.state))).toEqual(
      new Set(['enabled', 'enabledForReportingButNotEnforced', 'disabled']),
    );
  });
});
