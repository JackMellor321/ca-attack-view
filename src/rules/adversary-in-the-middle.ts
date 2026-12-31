import { attackRule } from './attack-rule';
import { stopsPhishingProxy } from './controls';
import { modernClients, protectingTokens, strengths } from './shared';

export const adversaryInTheMiddle = attackRule({
  attackId: 'adversary-in-the-middle',
  targets: [{ kind: 'everyone' }],
  routes: modernClients,
  stops: stopsPhishingProxy,
  reasons: {
    blocked: 'Every sign-in needs something a fake page can’t pass along.',
    exclusions: 'Sign-ins need something a fake page can’t pass along',
    gap: 'Some sign-ins need something a fake page can’t pass along, but not all.',
    getsThrough: 'No policy asks for phishing-resistant MFA or a managed device.',
    notEnough: 'The policies ask for proof that a fake sign-in page can pass along, such as ordinary MFA.',
  },
  fixes: {
    exclusions: 'Give the excluded accounts passkeys as well. If guests are excluded, trust MFA from chosen partner tenants, then ask those guests for a phishing-resistant method.',
    gap: 'Extend phishing-resistant MFA, or the managed device requirement, to all users and all apps.',
    getsThrough: 'The aim is phishing-resistant MFA, starting with admins, or a compliant device.',
    cantTell: 'Check the points below in the Entra admin centre. Requiring the built-in phishing-resistant MFA strength would settle it.',
  },
  cannotVerify: [
    'Whether the attacker could go on to add a device of their own, if you rely on managed devices. “Phishing, then adding a device” covers that.',
  ],
  sources: [strengths, protectingTokens],
  lastChecked: '2026-12-23',
});
