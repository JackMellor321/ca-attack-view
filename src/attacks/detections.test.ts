import { describe, expect, it } from 'vitest';
import { attacks } from './catalogue';
import { serviceAccounts } from './detections';

const policyChecks = attacks.map(({ id, policyCheck }) => ({ id: `${id} policies`, detection: policyCheck }));

describe.each([...attacks, ...policyChecks, { id: 'service-accounts', detection: serviceAccounts }])('detection for $id', ({ detection }) => {
  it('is limited to a recent period', () => {
    expect(detection.query).toMatch(/TimeGenerated > ago\(/);
  });

  it('explains itself and says what it needs', () => {
    expect(detection.finds).not.toBe('');
    expect(detection.watchFor).not.toBe('');
    expect(detection.needs).not.toBe('');
  });

  it('links to Microsoft Learn', () => {
    expect(detection.sources.length).toBeGreaterThan(0);
    for (const { url } of detection.sources) expect(url).toMatch(/^https:\/\/learn\.microsoft\.com\//);
  });
});

describe.each(attacks)('policy check for $id', ({ detection, policyCheck }) => {
  it('counts every kind of result for each policy', () => {
    for (const outcome of ['"success", "failure"', '"notApplied"', '"reportOnlyNotApplied"', '"reportOnly"']) {
      expect(policyCheck.query).toContain(outcome);
    }
    expect(policyCheck.query).toMatch(/summarize SignIns = count\(\).* by Policy = Name, Result/);
  });

  it('leaves out sign-ins that failed before any policy was checked', () => {
    expect(policyCheck.query).toContain('| where ResultType == "0" or ConditionalAccessStatus == "failure"');
  });

  it('only counts sign-ins that matter to the attack', () => {
    const [before] = policyCheck.query.split('// Keeps sign-ins');
    expect(before).toMatch(/\| (where (?!TimeGenerated)|join )|^(AADNonInteractive|AADServicePrincipal)/m);
  });

  it('is a different query from the one that looks for the attack', () => {
    expect(policyCheck.query).not.toBe(detection.query);
  });
});
