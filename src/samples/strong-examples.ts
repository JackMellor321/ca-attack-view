import type { AttackResult, Exclusion } from '../model/result';
import { checked, conditionalAccess, groupMembers, learn } from './example-parts';

/** Hand-written results for the fictional tenant that has done nearly everything right. */

const blockLegacy = 'CA01 Block legacy authentication';
const blockFlows = 'CA02 Block device code flow and authentication transfer';
const adminStrength = 'CA03 Phishing-resistant MFA for admins';
const staffStrength = 'CA04 Phishing-resistant MFA for staff';
const staffDevice = 'CA05 Compliant device for staff';
const guestMfa = 'CA06 MFA for guests and partners';

const guestTypes = [
  'internalGuest', 'b2bCollaborationGuest', 'b2bCollaborationMember',
  'b2bDirectConnectUser', 'otherExternalUser', 'serviceProvider',
];

function emergency(policyName: string): Exclusion {
  return { policyName, kind: 'group', value: '7d3a9e52-1c08-4b6f-8e71-0fa4d25c96b3' };
}

/** The staff policies leave out the emergency group and every type of guest. */
function staffExclusions(policyName: string): Exclusion[] {
  return [emergency(policyName), ...guestTypes.map((value): Exclusion => ({ policyName, kind: 'guest', value }))];
}

export const strongExamples: Record<string, AttackResult> = {
  'password-spray': {
    attackId: 'password-spray',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'A guessed password is no use for staff accounts, except in the excluded emergency group.',
    policies: [
      { name: staffStrength, effect: 'requires-control' },
      { name: blockLegacy, effect: 'blocks' },
    ],
    exclusions: staffExclusions(staffStrength),
    cannotVerify: [groupMembers],
    fix: 'Keep the emergency group to its emergency accounts, and raise an alert whenever one signs in.',
    sources: [
      learn('Require MFA for all users', `${conditionalAccess}/policy-all-users-mfa-strength`),
      learn('Manage emergency access accounts', 'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access'),
    ],
    lastChecked: checked,
  },
  'legacy-authentication': {
    attackId: 'legacy-authentication',
    result: 'blocked',
    reason: 'Legacy sign-ins are blocked for every user and app, with no exclusions.',
    policies: [{ name: blockLegacy, effect: 'blocks' }],
    exclusions: [],
    cannotVerify: [],
    fix: 'Nothing to change. If something ever needs an exclusion, give it an end date.',
    sources: [learn('Block legacy authentication', `${conditionalAccess}/policy-block-legacy-authentication`)],
    lastChecked: checked,
  },
  'adversary-in-the-middle': {
    attackId: 'adversary-in-the-middle',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'Staff need a method that won’t work on a fake sign-in page. The emergency group and guests are left out.',
    policies: [
      { name: staffStrength, effect: 'requires-control' },
      { name: staffDevice, effect: 'requires-control' },
    ],
    exclusions: [...staffExclusions(staffStrength), ...staffExclusions(staffDevice)],
    cannotVerify: [groupMembers],
    fix: 'Give the emergency accounts passkeys as well. For guests, consider trusting MFA from chosen partner tenants, then asking for a phishing-resistant method.',
    sources: [
      learn('Authentication strengths', 'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths'),
      learn('Authentication strengths for external users', 'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strength-external-users'),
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
    result: 'blocked',
    reason: 'Device code sign-in is blocked for every user and app, with no exclusions.',
    policies: [{ name: blockFlows, effect: 'blocks' }],
    exclusions: [],
    cannotVerify: [],
    fix: 'Nothing to change.',
    sources: [learn('Block authentication flows', `${conditionalAccess}/policy-block-authentication-flows`)],
    lastChecked: checked,
  },
  'admin-compromise': {
    attackId: 'admin-compromise',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'The 14 roles Microsoft recommends need phishing-resistant MFA. Only the emergency group is left out.',
    policies: [{ name: adminStrength, effect: 'requires-control' }],
    exclusions: [emergency(adminStrength)],
    cannotVerify: ['Who holds each admin role.', 'Whether other roles or custom roles carry similar power.', groupMembers],
    fix: 'Protect the emergency accounts with passkeys and raise an alert whenever one signs in.',
    sources: [
      learn('Phishing-resistant MFA for admins', `${conditionalAccess}/policy-admin-phish-resistant-mfa`),
      learn('Manage emergency access accounts', 'https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access'),
    ],
    lastChecked: checked,
  },
  'unmanaged-device': {
    attackId: 'unmanaged-device',
    result: 'partial',
    partialReason: 'exclusions-only',
    reason: 'Staff need a compliant device for every app. The emergency group and guests are left out.',
    policies: [{ name: staffDevice, effect: 'requires-control' }],
    exclusions: staffExclusions(staffDevice),
    cannotVerify: ['How strict the compliance rules in Intune are.', groupMembers],
    fix: 'Limit what guests can download in SharePoint, since their devices can’t be checked here.',
    sources: [learn('Require device compliance', `${conditionalAccess}/policy-all-users-device-compliance`)],
    lastChecked: checked,
  },
  'guest-access': {
    attackId: 'guest-access',
    result: 'partial',
    partialReason: 'coverage-gap',
    reason: 'Five of the six guest types need MFA. Service provider users, such as an IT support company, are missed.',
    policies: [{ name: guestMfa, effect: 'requires-control' }],
    exclusions: [],
    cannotVerify: ['Whether you trust MFA done in a guest’s home tenant. That’s set in cross-tenant access settings.'],
    fix: 'Add service provider users to the guest policy. Agree it with the provider first, so their support access keeps working.',
    sources: [
      learn('Conditional Access for external users', 'https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access'),
      learn('Require MFA for external users', `${conditionalAccess}/policy-guests-mfa-strength`),
    ],
    lastChecked: checked,
  },
};
