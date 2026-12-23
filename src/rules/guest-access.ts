import { attackRule, list } from './attack-rule';
import { stopsStolenPassword } from './controls';
import { guestTypeNames, guestTypes, type Target } from './coverage';
import { conditionalAccess, learn, modernClients } from './shared';

const nameOf = (target: Target) => (target.kind === 'guest' ? guestTypeNames.get(target.type) ?? target.type : '');

export const guestAccess = attackRule({
  attackId: 'guest-access',
  targets: guestTypes.map((type) => ({ kind: 'guest', type })),
  routes: modernClients,
  stops: stopsStolenPassword,
  reasons: {
    blocked: 'All six types of guest need more than a password, for every app.',
    exclusions: 'Guests need more than a password',
    gap: 'Some guest sign-ins need more than a password, but not all.',
    getsThrough: 'No policy asks guests for more than a password.',
  },
  describeMissing: (missing) => `No policy reliably covers ${list(missing.map(nameOf))}.`,
  fixes: {
    exclusions: 'Make sure the exclusions cover only emergency accounts and no guests.',
    gap: 'Require MFA for all six types of guest and all apps. Agree it with any IT provider first, so their support access keeps working.',
    getsThrough: 'The aim is MFA for all guest and external users.',
    cantTell: 'Check the points below. A policy that requires MFA for every type of guest would settle it.',
  },
  cannotVerify: [
    'Whether you trust MFA done in a guest’s home tenant. That’s set in cross-tenant access settings.',
    'How guests sign in. Authentication strengths only work for guests who use Microsoft Entra ID.',
  ],
  sources: [
    learn('Conditional Access for external users', 'https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access'),
    learn('Require MFA for external users', `${conditionalAccess}/policy-guests-mfa-strength`),
  ],
  lastChecked: '2026-12-23',
});
