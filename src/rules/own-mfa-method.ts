import { attackRule } from './attack-rule';
import { stopsAddingMfaMethod } from './controls';
import { conditionalAccess, learn, modernClients } from './shared';

export const ownMfaMethod = attackRule({
  attackId: 'own-mfa-method',
  targets: [{ kind: 'everyone' }],
  routes: modernClients.map((route) => ({ ...route, action: 'urn:user:registersecurityinfo' })),
  stops: stopsAddingMfaMethod,
  reasons: {
    blocked: 'Nobody can add an MFA method with only a password.',
    exclusions: 'Adding an MFA method takes more than a password',
    gap: 'Adding an MFA method takes more than a password in some cases, but not all.',
    getsThrough: 'No policy protects the page where people add MFA methods.',
    notEnough: 'No policy that’s on protects adding an MFA method. Requiring MFA for apps doesn’t help an account that has no method yet.',
  },
  fixes: {
    exclusions: 'Check who is excluded. Microsoft suggests leaving guests out of this policy, and blocking them from adding methods outside trusted locations.',
    gap: 'Require MFA for the “Register security information” action for all users, wherever they are.',
    getsThrough: 'The aim is to require MFA for the “Register security information” action. Give new starters a Temporary Access Pass so they can meet it.',
    cantTell: 'Check the points below. A policy that requires MFA for the “Register security information” action would settle it.',
  },
  cannotVerify: [
    'Who hasn’t added an MFA method yet. Those accounts are the ones at risk.',
    'Whether an attacker already holds a signed-in session that has passed MFA. That could be enough to add a method.',
  ],
  sources: [
    learn('Protect security info registration', `${conditionalAccess}/policy-all-users-security-info-registration`),
    learn('How strengths apply to registration', 'https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strength-how-it-works'),
  ],
  lastChecked: '2026-12-23',
});
