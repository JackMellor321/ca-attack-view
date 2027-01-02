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
import { phishedDevice } from '../rules/phished-device';
import { stolenAppSecret } from '../rules/stolen-app-secret';
import { tokenReplay } from '../rules/token-replay';
import { unmanagedDevice } from '../rules/unmanaged-device';
import * as detections from './detections';
import * as policyChecks from './policy-checks';
import * as steps from './steps';

export interface Technique {
  id: string;
  name: string;
}

export interface Attack {
  id: string;
  name: string;
  /** For places too narrow for the full name. */
  shortName: string;
  /** How the attack works, for someone who has never met it. */
  how: string;
  /** What it could cost the organisation, for someone who doesn't work in security. */
  impact: string;
  techniques: Technique[];
  /** The same story as `how`, for the diagram. */
  steps: steps.AttackSteps;
  /** How to look for the attack in the logs. */
  detection: detections.Detection;
  /** How to check, in the logs, whether each policy applied to the sign-ins this attack uses. */
  policyCheck: detections.Detection;
  rule: AttackRule;
}

const cloudAccounts: Technique = { id: 'T1078.004', name: 'Cloud Accounts' };

export const attacks: Attack[] = [
  {
    id: 'password-spray',
    name: 'Password spray',
    shortName: 'Password spray',
    how: 'The attacker tries a few common passwords against many accounts, staying under the lockout limit. Conditional Access can’t stop the guessing, but it can stop a guessed password being used.',
    impact: 'One weak password could open someone’s email and files.',
    techniques: [{ id: 'T1110.003', name: 'Password Spraying' }],
    steps: steps.passwordSpray,
    detection: detections.passwordSpray,
    policyCheck: policyChecks.passwordSpray,
    rule: passwordSpray,
  },
  {
    id: 'legacy-authentication',
    name: 'Legacy authentication',
    shortName: 'Legacy sign-in',
    how: 'Older mail protocols can’t show an MFA prompt. An attacker with a stolen password signs in through one of them, hoping MFA is never asked for.',
    impact: 'A stolen password alone could be enough to send email as that person, with MFA never asked for. It no longer opens the mailbox in Exchange Online, where Microsoft has removed password-only access to read email.',
    techniques: [cloudAccounts],
    steps: steps.legacyAuthentication,
    detection: detections.legacyAuthentication,
    policyCheck: policyChecks.legacyAuthentication,
    rule: legacyAuthentication,
  },
  {
    id: 'adversary-in-the-middle',
    name: 'Adversary-in-the-middle phishing',
    shortName: 'Phishing proxy',
    how: 'A fake sign-in page passes everything to the real one. The victim completes MFA as normal, and the attacker keeps the session cookie.',
    impact: 'The attacker could act as that person, reading their email and sending messages or invoices in their name.',
    techniques: [
      { id: 'T1557', name: 'Adversary-in-the-Middle' },
      { id: 'T1539', name: 'Steal Web Session Cookie' },
    ],
    steps: steps.adversaryInTheMiddle,
    detection: detections.adversaryInTheMiddle,
    policyCheck: policyChecks.adversaryInTheMiddle,
    rule: adversaryInTheMiddle,
  },
  {
    id: 'token-replay',
    name: 'Stolen token replay',
    shortName: 'Token replay',
    how: 'Malware copies a sign-in token from a device where the user has already signed in. The attacker uses it from another machine, without a password or MFA.',
    impact: 'The attacker could use the account from their own computer until someone notices and ends the session.',
    techniques: [
      { id: 'T1550.004', name: 'Web Session Cookie' },
      { id: 'T1550.001', name: 'Application Access Token' },
    ],
    steps: steps.tokenReplay,
    detection: detections.tokenReplay,
    policyCheck: policyChecks.tokenReplay,
    rule: tokenReplay,
  },
  {
    id: 'device-code-phishing',
    name: 'Device code phishing',
    shortName: 'Device code',
    how: 'The attacker starts a device sign-in and sends the victim its code. The victim enters it on Microsoft’s real page and completes MFA, which signs the attacker in.',
    impact: 'One convincing message could give an attacker lasting access to someone’s email and files.',
    techniques: [
      { id: 'T1566.002', name: 'Spearphishing Link' },
      { id: 'T1528', name: 'Steal Application Access Token' },
    ],
    steps: steps.deviceCodePhishing,
    detection: detections.deviceCodePhishing,
    policyCheck: policyChecks.deviceCodePhishing,
    rule: deviceCodePhishing,
  },
  {
    id: 'sign-in-code-theft',
    name: 'Sign-in code theft (ConsentFix)',
    shortName: 'Sign-in code',
    how: 'A fake page sends the victim to Microsoft’s real sign-in for a trusted tool, such as Azure CLI. It ends on an error page, and the victim is told to paste that page’s address back. The address holds a code that signs the attacker in.',
    impact: 'One convincing web page could let an attacker act as that person, even if they sign in with a passkey.',
    techniques: [
      { id: 'T1566.002', name: 'Spearphishing Link' },
      { id: 'T1528', name: 'Steal Application Access Token' },
    ],
    steps: steps.signInCodeTheft,
    detection: detections.signInCodeTheft,
    policyCheck: policyChecks.signInCodeTheft,
    rule: signInCodeTheft,
  },
  {
    id: 'admin-compromise',
    name: 'Admin account compromise',
    shortName: 'Admin account',
    how: 'The attacker goes straight for an account with an admin role. One successful phish can be enough to control the tenant.',
    impact: 'The attacker could change security settings, create accounts and lock the real admins out.',
    techniques: [cloudAccounts],
    steps: steps.adminCompromise,
    detection: detections.adminCompromise,
    policyCheck: policyChecks.adminCompromise,
    rule: adminCompromise,
  },
  {
    id: 'unmanaged-device',
    name: 'Unmanaged device access',
    shortName: 'Unmanaged device',
    how: 'Someone with working credentials signs in from a device the organisation doesn’t manage, where nothing checks its security or limits what gets copied.',
    impact: 'Company data could end up on a personal or infected device that IT can’t check or wipe.',
    techniques: [cloudAccounts],
    steps: steps.unmanagedDevice,
    detection: detections.unmanagedDevice,
    policyCheck: policyChecks.unmanagedDevice,
    rule: unmanagedDevice,
  },
  {
    id: 'guest-access',
    name: 'Guest access',
    shortName: 'Guest access',
    how: 'The attacker takes over an account in a partner organisation, then uses its guest access to reach your data.',
    impact: 'A break-in at a supplier or partner could expose whatever you’ve shared with their staff.',
    techniques: [{ id: 'T1199', name: 'Trusted Relationship' }, cloudAccounts],
    steps: steps.guestAccess,
    detection: detections.guestAccess,
    policyCheck: policyChecks.guestAccess,
    rule: guestAccess,
  },
  {
    id: 'own-mfa-method',
    name: 'Attacker adds their own MFA method',
    shortName: 'Attacker’s MFA',
    how: 'The attacker has the password for an account that never set up MFA. They sign in first and add their own phone, so MFA now protects the attacker.',
    impact: 'The attacker could keep using the account, and their sign-ins would look properly verified.',
    techniques: [
      { id: 'T1098.005', name: 'Device Registration' },
      { id: 'T1556.006', name: 'Multi-Factor Authentication' },
    ],
    steps: steps.ownMfaMethod,
    detection: detections.ownMfaMethod,
    policyCheck: policyChecks.ownMfaMethod,
    rule: ownMfaMethod,
  },
  {
    id: 'own-device',
    name: 'Attacker adds their own device',
    shortName: 'Attacker’s device',
    how: 'The attacker uses a stolen password to register their own computer in the tenant. The device then holds a long-lasting sign-in token.',
    impact: 'The attacker could keep getting in from a device that looks like it belongs to you.',
    techniques: [{ id: 'T1098.005', name: 'Device Registration' }],
    steps: steps.ownDevice,
    detection: detections.ownDevice,
    policyCheck: policyChecks.ownDevice,
    rule: ownDevice,
  },
  {
    id: 'phished-device',
    name: 'Phishing, then adding a device',
    shortName: 'Phished device',
    how: 'A fake sign-in page passes the victim’s password and MFA to Microsoft. Where a managed device is needed to reach apps, the attacker uses the phished sign-in to register a device of their own, then tries to get it accepted as managed.',
    impact: 'The attacker could get past a managed device rule, and keep getting in from a device that looks like it belongs to you.',
    techniques: [
      { id: 'T1557', name: 'Adversary-in-the-Middle' },
      { id: 'T1098.005', name: 'Device Registration' },
    ],
    steps: steps.phishedDevice,
    detection: detections.phishedDevice,
    policyCheck: policyChecks.phishedDevice,
    rule: phishedDevice,
  },
  {
    id: 'stolen-app-secret',
    name: 'Stolen app secret',
    shortName: 'App secret',
    how: 'The attacker finds an app’s secret in a script or code repository, then signs in as the app. There’s no user involved, so nothing can ask for MFA.',
    impact: 'The attacker could do anything the app is allowed to do. For some apps, that includes reading every mailbox.',
    techniques: [{ id: 'T1552.001', name: 'Credentials In Files' }, cloudAccounts],
    steps: steps.stolenAppSecret,
    detection: detections.stolenAppSecret,
    policyCheck: policyChecks.stolenAppSecret,
    rule: stolenAppSecret,
  },
];
