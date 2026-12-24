import type { AttackRule } from '../model/result';
import { adminCompromise } from '../rules/admin-compromise';
import { adversaryInTheMiddle } from '../rules/adversary-in-the-middle';
import { deviceCodePhishing } from '../rules/device-code-phishing';
import { guestAccess } from '../rules/guest-access';
import { legacyAuthentication } from '../rules/legacy-authentication';
import { ownDevice } from '../rules/own-device';
import { ownMfaMethod } from '../rules/own-mfa-method';
import { passwordSpray } from '../rules/password-spray';
import { signInCodeTheft } from '../rules/sign-in-code-theft';
import { stolenAppSecret } from '../rules/stolen-app-secret';
import { tokenReplay } from '../rules/token-replay';
import { unmanagedDevice } from '../rules/unmanaged-device';
import * as detections from './detections';

export interface Technique {
  id: string;
  name: string;
}

export interface Attack {
  id: string;
  name: string;
  /** How the attack works, for someone who has never met it. */
  how: string;
  /** What it could cost the organisation, for someone who doesn't work in security. */
  impact: string;
  techniques: Technique[];
  /** How to look for the attack in the logs. */
  detection: detections.Detection;
  rule: AttackRule;
}

const cloudAccounts: Technique = { id: 'T1078.004', name: 'Cloud Accounts' };

export const attacks: Attack[] = [
  {
    id: 'password-spray',
    name: 'Password spray',
    how: 'The attacker tries a few common passwords against many accounts, staying under the lockout limit. Conditional Access can’t stop the guessing, but it can stop a guessed password being used.',
    impact: 'One weak password could open someone’s email and files.',
    techniques: [{ id: 'T1110.003', name: 'Password Spraying' }],
    detection: detections.passwordSpray,
    rule: passwordSpray,
  },
  {
    id: 'legacy-authentication',
    name: 'Legacy authentication',
    how: 'Older mail protocols can’t show an MFA prompt. An attacker with a stolen password signs in through one of them, hoping MFA is never asked for.',
    impact: 'A stolen password alone could open a mailbox, with MFA never asked for.',
    techniques: [cloudAccounts],
    detection: detections.legacyAuthentication,
    rule: legacyAuthentication,
  },
  {
    id: 'adversary-in-the-middle',
    name: 'Adversary-in-the-middle phishing',
    how: 'A fake sign-in page passes everything to the real one. The victim completes MFA as normal, and the attacker keeps the session cookie.',
    impact: 'The attacker could act as that person, reading their email and sending messages or invoices in their name.',
    techniques: [
      { id: 'T1557', name: 'Adversary-in-the-Middle' },
      { id: 'T1539', name: 'Steal Web Session Cookie' },
    ],
    detection: detections.adversaryInTheMiddle,
    rule: adversaryInTheMiddle,
  },
  {
    id: 'token-replay',
    name: 'Stolen token replay',
    how: 'Malware copies a sign-in token from a device where the user has already signed in. The attacker uses it from another machine, without a password or MFA.',
    impact: 'The attacker could use the account from their own computer until someone notices and ends the session.',
    techniques: [
      { id: 'T1550.004', name: 'Web Session Cookie' },
      { id: 'T1550.001', name: 'Application Access Token' },
    ],
    detection: detections.tokenReplay,
    rule: tokenReplay,
  },
  {
    id: 'device-code-phishing',
    name: 'Device code phishing',
    how: 'The attacker starts a device sign-in and sends the victim its code. The victim enters it on Microsoft’s real page and completes MFA, which signs the attacker in.',
    impact: 'One convincing message could give an attacker lasting access to someone’s email and files.',
    techniques: [
      { id: 'T1566.002', name: 'Spearphishing Link' },
      { id: 'T1528', name: 'Steal Application Access Token' },
    ],
    detection: detections.deviceCodePhishing,
    rule: deviceCodePhishing,
  },
  {
    id: 'sign-in-code-theft',
    name: 'Sign-in code theft (ConsentFix)',
    how: 'A fake page sends the victim to Microsoft’s real sign-in for a trusted tool, such as Azure CLI. It ends on an error page, and the victim is told to paste that page’s address back. The address holds a code that signs the attacker in.',
    impact: 'One convincing web page could let an attacker act as that person, even if they sign in with a passkey.',
    techniques: [
      { id: 'T1566.002', name: 'Spearphishing Link' },
      { id: 'T1528', name: 'Steal Application Access Token' },
    ],
    detection: detections.signInCodeTheft,
    rule: signInCodeTheft,
  },
  {
    id: 'admin-compromise',
    name: 'Admin account compromise',
    how: 'The attacker goes straight for an account with an admin role. One successful phish can be enough to control the tenant.',
    impact: 'The attacker could change security settings, create accounts and lock the real admins out.',
    techniques: [cloudAccounts],
    detection: detections.adminCompromise,
    rule: adminCompromise,
  },
  {
    id: 'unmanaged-device',
    name: 'Unmanaged device access',
    how: 'Someone with working credentials signs in from a device the organisation doesn’t manage, where nothing checks its security or limits what gets copied.',
    impact: 'Company data could end up on a personal or infected device that IT can’t check or wipe.',
    techniques: [cloudAccounts],
    detection: detections.unmanagedDevice,
    rule: unmanagedDevice,
  },
  {
    id: 'guest-access',
    name: 'Guest access',
    how: 'The attacker takes over an account in a partner organisation, then uses its guest access to reach your data.',
    impact: 'A break-in at a supplier or partner could expose whatever you’ve shared with their staff.',
    techniques: [{ id: 'T1199', name: 'Trusted Relationship' }, cloudAccounts],
    detection: detections.guestAccess,
    rule: guestAccess,
  },
  {
    id: 'own-mfa-method',
    name: 'Attacker adds their own MFA method',
    how: 'The attacker has the password for an account that never set up MFA. They sign in first and add their own phone, so MFA now protects the attacker.',
    impact: 'The attacker could keep using the account, and their sign-ins would look properly verified.',
    techniques: [
      { id: 'T1098.005', name: 'Device Registration' },
      { id: 'T1556.006', name: 'Multi-Factor Authentication' },
    ],
    detection: detections.ownMfaMethod,
    rule: ownMfaMethod,
  },
  {
    id: 'own-device',
    name: 'Attacker adds their own device',
    how: 'The attacker uses a stolen password to register their own computer in the tenant. The device then holds a long-lasting sign-in token.',
    impact: 'The attacker could keep getting in from a device that looks like it belongs to you.',
    techniques: [{ id: 'T1098.005', name: 'Device Registration' }],
    detection: detections.ownDevice,
    rule: ownDevice,
  },
  {
    id: 'stolen-app-secret',
    name: 'Stolen app secret',
    how: 'The attacker finds an app’s secret in a script or code repository, then signs in as the app. There’s no user involved, so nothing can ask for MFA.',
    impact: 'The attacker could do anything the app is allowed to do. For some apps, that includes reading every mailbox.',
    techniques: [{ id: 'T1552.001', name: 'Credentials In Files' }, cloudAccounts],
    detection: detections.stolenAppSecret,
    rule: stolenAppSecret,
  },
];
