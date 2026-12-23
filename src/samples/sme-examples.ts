import type { AttackResult, Exclusion, Source } from '../model/result';

/**
 * Hand-written results for the fictional SME tenant. They stand in for rules that
 * aren't written yet, and the page labels each one as an example. Once an attack
 * has a rule, its example is no longer used.
 */

const emergencyGroup = 'fabc5143-6ccf-5b07-b986-045d88b79348';
const secondGroup = 'e18093e0-4558-547a-abce-980e1163d5b6';
const checked = '2026-12-23';

const adminMfa = 'CA001 Require MFA for admins';
const mfaForAll = 'CA002 Require MFA for all users';
const blockLegacy = 'CA003 Block legacy authentication';
const blockDeviceCode = 'CA004 Block device code flow';
const guestMfa = 'CA005 Require MFA for guests';
const compliantDevice = 'CA006 Require compliant Windows device for Microsoft 365';

const conditionalAccess = 'https://learn.microsoft.com/en-us/entra/identity/conditional-access';

function excluded(policyName: string, value = emergencyGroup): Exclusion {
  return { policyName, kind: 'group', value };
}

function learn(title: string, url: string): Source {
  return { title, url };
}

const groupMembers = 'Who is in the excluded groups. The export lists group IDs, not members.';

export const smeExamples: Record<string, AttackResult> = {
  'password-spray': {
    attackId: 'password-spray',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'A guessed password isn’t enough for most sign-ins, but two groups are left out of the policies that stop it.',
    policies: [
      { name: mfaForAll, effect: 'requires-control' },
      { name: blockLegacy, effect: 'blocks' },
    ],
    exclusions: [excluded(mfaForAll), excluded(blockLegacy), excluded(blockLegacy, secondGroup)],
    cannotVerify: [groupMembers, 'Whether every user has registered for MFA. If not, an attacker could register first.'],
    fix: 'Keep the emergency access group small and monitored. Find out why the second group is excluded from the legacy authentication block, then remove it.',
    sources: [learn('Require MFA for all users', `${conditionalAccess}/policy-all-users-mfa-strength`)],
    lastChecked: checked,
  },
  'legacy-authentication': {
    attackId: 'legacy-authentication',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'Legacy sign-ins are blocked for everyone except two excluded groups.',
    policies: [{ name: blockLegacy, effect: 'blocks' }],
    exclusions: [excluded(blockLegacy), excluded(blockLegacy, secondGroup)],
    cannotVerify: [groupMembers, 'Whether SMTP AUTH is still switched on in Exchange Online.'],
    fix: 'Check the sign-in logs for legacy sign-ins by the second group. Move anything that still needs them to modern authentication, then remove the exclusion.',
    sources: [
      learn('Block legacy authentication', `${conditionalAccess}/policy-block-legacy-authentication`),
      learn('Client apps condition', `${conditionalAccess}/concept-conditional-access-conditions#client-apps`),
    ],
    lastChecked: checked,
  },
  'adversary-in-the-middle': {
    attackId: 'adversary-in-the-middle',
    result: 'gets-through',
    reason: 'The policies ask for ordinary MFA, which a fake sign-in page can pass along.',
    policies: [
      { name: mfaForAll, effect: 'requires-control' },
      { name: compliantDevice, effect: 'disabled' },
    ],
    exclusions: [excluded(mfaForAll)],
    cannotVerify: [],
    fix: 'Require the phishing-resistant MFA strength, starting with admins, or require a compliant device.',
    sources: [
      learn('Authentication strengths', 'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths'),
      learn('Protecting tokens', 'https://learn.microsoft.com/en-us/entra/identity/devices/protecting-tokens-microsoft-entra-id'),
    ],
    lastChecked: checked,
  },
  'token-replay': {
    attackId: 'token-replay',
    result: 'cant-tell',
    reason: 'No policy shows token protection, but the export may leave that setting out.',
    policies: [],
    exclusions: [],
    cannotVerify: ['Whether token protection is on. Microsoft’s v1.0 documentation doesn’t list the setting.'],
    fix: 'Look for token protection under Session in the Entra admin centre. It covers only some apps and platforms.',
    sources: [learn('Token protection', `${conditionalAccess}/concept-token-protection`)],
    lastChecked: checked,
  },
  'device-code-phishing': {
    attackId: 'device-code-phishing',
    result: 'gets-through',
    reason: 'The only policy that blocks device code sign-in is in report-only mode.',
    policies: [{ name: blockDeviceCode, effect: 'report-only' }],
    exclusions: [excluded(blockDeviceCode)],
    cannotVerify: ['Whether any device, such as a meeting room screen, relies on device code sign-in.'],
    fix: 'Check the sign-in logs for genuine device code use, exclude only what needs it, then turn the policy on.',
    sources: [learn('Block authentication flows', `${conditionalAccess}/policy-block-authentication-flows`)],
    lastChecked: checked,
  },
  'admin-compromise': {
    attackId: 'admin-compromise',
    result: 'partial',
    partialReason: 'coverage-gap',
    reason: 'Admins need MFA, which stops a stolen password, but not a phishing-resistant method.',
    policies: [
      { name: adminMfa, effect: 'requires-control' },
      { name: mfaForAll, effect: 'requires-control' },
    ],
    exclusions: [excluded(adminMfa), excluded(mfaForAll)],
    cannotVerify: ['Who holds each admin role.', groupMembers],
    fix: 'Require the phishing-resistant MFA strength for at least the 14 admin roles Microsoft recommends.',
    sources: [learn('Phishing-resistant MFA for admins', `${conditionalAccess}/policy-admin-phish-resistant-mfa`)],
    lastChecked: checked,
  },
  'unmanaged-device': {
    attackId: 'unmanaged-device',
    result: 'gets-through',
    reason: 'The only policy that asks for a managed device is turned off.',
    policies: [{ name: compliantDevice, effect: 'disabled' }],
    exclusions: [excluded(compliantDevice)],
    cannotVerify: ['Whether SharePoint or Exchange limits what unmanaged devices can do.'],
    fix: 'Require a compliant or hybrid joined device. Test in report-only mode first. The disabled policy covers only Windows and Office 365, so turning it on would still leave gaps.',
    sources: [learn('Require device compliance', `${conditionalAccess}/policy-all-users-device-compliance`)],
    lastChecked: checked,
  },
  'guest-access': {
    attackId: 'guest-access',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'Guests need MFA through the policy for all users, except anyone in the excluded group.',
    policies: [
      { name: mfaForAll, effect: 'requires-control' },
      { name: guestMfa, effect: 'requires-control' },
    ],
    exclusions: [excluded(mfaForAll), excluded(guestMfa)],
    cannotVerify: ['Whether you trust MFA done in a guest’s home tenant. That’s set in cross-tenant access settings.', groupMembers],
    fix: 'Make sure the excluded group contains only emergency accounts and no guests.',
    sources: [
      learn('Users and groups in Conditional Access', `${conditionalAccess}/concept-conditional-access-users-groups`),
      learn('Conditional Access for external users', 'https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access'),
    ],
    lastChecked: checked,
  },
};
