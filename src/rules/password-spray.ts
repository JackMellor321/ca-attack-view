import { attackRule } from './attack-rule';
import { stopsStolenPassword } from './controls';
import { conditionalAccess, emergencyAccess, learn, legacyClients, modernClients } from './shared';

export const passwordSpray = attackRule({
  attackId: 'password-spray',
  targets: [{ kind: 'everyone' }],
  routes: modernClients,
  sideRoutes: legacyClients,
  stops: stopsStolenPassword,
  reasons: {
    blocked: 'A guessed password isn’t enough on its own, for any user or app.',
    exclusions: 'A guessed password isn’t enough on its own',
    gap: 'A guessed password is stopped for some sign-ins, but not all.',
    getsThrough: 'No policy asks for more than a password, so a guessed one is enough.',
  },
  fixes: {
    exclusions: 'Keep the excluded accounts to emergency access only, and raise an alert whenever one signs in. Remove any other exclusion.',
    gap: 'Require MFA for all users and all apps, and block legacy authentication, so no sign-in relies on a password alone.',
    getsThrough: 'The aim is MFA for all users and all apps.',
    cantTell: 'Check the points below in the Entra admin centre. A policy that requires MFA for all users and apps would settle it.',
  },
  cannotVerify: [
    'Whether every user has registered for MFA. If not, an attacker could register first.',
    'Whether per-user MFA is on for anyone.',
  ],
  sources: [learn('Require MFA for all users', `${conditionalAccess}/policy-all-users-mfa-strength`), emergencyAccess],
  lastChecked: '2026-12-23',
});
