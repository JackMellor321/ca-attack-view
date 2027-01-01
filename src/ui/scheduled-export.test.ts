import { describe, expect, it } from 'vitest';
import { makeCertificate, runOnce, saveExport, schedule } from './scheduled-export';

describe('the scheduled export', () => {
  it('saves Graph’s own response, which is the only form the page can read', () => {
    expect(saveExport).toContain('Invoke-MgGraphRequest');
    expect(saveExport).not.toMatch(/\| *ConvertTo-Json|Get-MgIdentityConditionalAccessPolicy/);
  });

  it('signs in with a certificate whose key can’t be exported, and never a secret', () => {
    expect(saveExport).toContain('-CertificateThumbprint');
    expect(saveExport).not.toMatch(/ClientSecret|ConvertTo-SecureString/);
    expect(makeCertificate).toContain('-KeyExportPolicy NonExportable');
  });

  it('sticks to plain characters, because Windows PowerShell misreads others', () => {
    expect([makeCertificate, saveExport, runOnce, schedule].join('')).toMatch(/^[\x20-\x7e\n]+$/);
  });

  it('schedules the same file it tells people to run', () => {
    for (const command of [runOnce, schedule]) expect(command).toContain('$HOME\\ca-exports\\Save-PolicyExport.ps1');
  });
});
