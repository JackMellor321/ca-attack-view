import { describe, expect, it } from 'vitest';
import { attacks } from './catalogue';
import { serviceAccounts } from './detections';

describe.each([...attacks, { id: 'service-accounts', detection: serviceAccounts }])('detection for $id', ({ detection }) => {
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
