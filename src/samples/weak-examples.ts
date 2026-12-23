import type { AttackResult, Exclusion } from '../model/result';
import { checked, conditionalAccess, learn } from './example-parts';

/** Hand-written results for the fictional tenant that started on MFA and never finished. */

const adminMfa = 'MFA for Global Admins';
const testMfa = 'MFA for everyone - TEST';
const blockLegacy = 'Block old mail apps';

const excludedUser: Exclusion = {
  policyName: adminMfa,
  kind: 'user',
  value: '5b0e7c1d-3f64-4a27-9d18-c2a6e04f7b93',
};
const perUserMfa = 'Whether per-user MFA is switched on for anyone. It isn’t in the export.';

export const weakExamples: Record<string, AttackResult> = {
  'password-spray': {
    attackId: 'password-spray',
    result: 'partial',
    partialReason: 'coverage-gap',
    reason: 'Only Global Administrators need MFA. For everyone else, a guessed password is enough.',
    policies: [
      { name: adminMfa, effect: 'requires-control' },
      { name: testMfa, effect: 'report-only' },
      { name: blockLegacy, effect: 'disabled' },
    ],
    exclusions: [excludedUser],
    cannotVerify: [perUserMfa],
    fix: 'Check the results of the report-only policy, make sure people have registered for MFA, then turn it on.',
    sources: [learn('Require MFA for all users', `${conditionalAccess}/policy-all-users-mfa-strength`)],
    lastChecked: checked,
  },
  'legacy-authentication': {
    attackId: 'legacy-authentication',
    result: 'gets-through',
    reason: 'The only policy that blocks legacy sign-ins is turned off.',
    policies: [{ name: blockLegacy, effect: 'disabled' }],
    exclusions: [],
    cannotVerify: ['Whether SMTP AUTH is still switched on in Exchange Online.'],
    fix: 'Look for legacy sign-ins in the logs, move anything that still uses them, then turn the policy on.',
    sources: [learn('Block legacy authentication', `${conditionalAccess}/policy-block-legacy-authentication`)],
    lastChecked: checked,
  },
  'adversary-in-the-middle': {
    attackId: 'adversary-in-the-middle',
    result: 'gets-through',
    reason: 'Most users have no MFA, and the ordinary MFA asked of admins can be passed along by a fake sign-in page.',
    policies: [{ name: adminMfa, effect: 'requires-control' }],
    exclusions: [excludedUser],
    cannotVerify: [],
    fix: 'Turn on MFA for everyone first. Then require the phishing-resistant MFA strength, starting with admins.',
    sources: [
      learn('Authentication strengths', 'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths'),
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
    fix: 'Look for token protection under Session in the Entra admin centre. In this tenant, MFA for everyone matters more.',
    sources: [learn('Token protection', `${conditionalAccess}/concept-token-protection`)],
    lastChecked: checked,
  },
  'device-code-phishing': {
    attackId: 'device-code-phishing',
    result: 'gets-through',
    reason: 'No policy blocks device code sign-in.',
    policies: [],
    exclusions: [],
    cannotVerify: ['Whether any device, such as a meeting room screen, relies on device code sign-in.'],
    fix: 'Add a policy that blocks device code flow. Start in report-only mode and check what uses it.',
    sources: [learn('Block authentication flows', `${conditionalAccess}/policy-block-authentication-flows`)],
    lastChecked: checked,
  },
  'admin-compromise': {
    attackId: 'admin-compromise',
    result: 'partial',
    partialReason: 'coverage-gap',
    reason: 'Only one admin role needs MFA. Exchange, SharePoint, security and other admins can sign in with just a password.',
    policies: [
      { name: adminMfa, effect: 'requires-control' },
      { name: testMfa, effect: 'report-only' },
    ],
    exclusions: [excludedUser],
    cannotVerify: ['Who holds each admin role.', 'Whether the excluded user is an emergency access account.'],
    fix: 'Require the phishing-resistant MFA strength for at least the 14 admin roles Microsoft recommends.',
    sources: [learn('Phishing-resistant MFA for admins', `${conditionalAccess}/policy-admin-phish-resistant-mfa`)],
    lastChecked: checked,
  },
  'unmanaged-device': {
    attackId: 'unmanaged-device',
    result: 'gets-through',
    reason: 'No policy asks for a managed device.',
    policies: [],
    exclusions: [],
    cannotVerify: ['Whether SharePoint or Exchange limits what unmanaged devices can do.'],
    fix: 'Once MFA is on for everyone, require a compliant or hybrid joined device. Test in report-only mode first.',
    sources: [learn('Require device compliance', `${conditionalAccess}/policy-all-users-device-compliance`)],
    lastChecked: checked,
  },
  'guest-access': {
    attackId: 'guest-access',
    result: 'gets-through',
    reason: 'The only policy that would ask guests for MFA is in report-only mode.',
    policies: [{ name: testMfa, effect: 'report-only' }],
    exclusions: [],
    cannotVerify: ['How many guests the tenant has, or what they can open.'],
    fix: 'Turning on MFA for all users covers guests too.',
    sources: [learn('Require MFA for external users', `${conditionalAccess}/policy-guests-mfa-strength`)],
    lastChecked: checked,
  },
};
