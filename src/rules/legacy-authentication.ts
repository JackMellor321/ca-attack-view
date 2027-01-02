import { attackRule } from './attack-rule';
import { stopsStolenPassword } from './controls';
import { conditionalAccess, learn, legacyClients } from './shared';

/** Legacy clients can't show an MFA prompt or prove a device, so those controls stop them too. */
export const legacyAuthentication = attackRule({
  attackId: 'legacy-authentication',
  targets: [{ kind: 'everyone' }],
  routes: legacyClients,
  stops: stopsStolenPassword,
  reasons: {
    blocked: 'Legacy sign-ins are stopped for every user and app.',
    exclusions: 'Legacy sign-ins are stopped',
    gap: 'Legacy sign-ins are stopped in some cases, but not all.',
    getsThrough: 'No policy that covers legacy sign-ins blocks them or asks for anything they can’t provide.',
  },
  fixes: {
    exclusions: 'Look for legacy sign-ins by the excluded accounts. Move anything that still needs them to modern authentication, then remove the exclusion.',
    gap: 'Block both Exchange ActiveSync and other clients, for all users and all apps.',
    getsThrough: 'The aim is to block Exchange ActiveSync and other clients, for all users and all apps.',
    cantTell: 'Check the points below in the Entra admin centre. A policy that blocks legacy clients for all users would settle it.',
  },
  cannotVerify: ['Whether SMTP AUTH is still switched on in Exchange Online.'],
  sources: [
    learn('Block legacy authentication', `${conditionalAccess}/policy-block-legacy-authentication`),
    learn('Client apps condition', `${conditionalAccess}/concept-conditional-access-conditions#client-apps`),
    learn('Basic authentication in Exchange Online', 'https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online'),
  ],
  lastChecked: '2027-01-02',
});
