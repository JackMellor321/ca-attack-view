import { attackRule } from './attack-rule';
import { stopsDeviceCode } from './controls';
import { conditionalAccess, grantControls, learn, modernClients } from './shared';

export const deviceCodePhishing = attackRule({
  attackId: 'device-code-phishing',
  targets: [{ kind: 'everyone' }],
  routes: modernClients.map((route) => ({ ...route, flow: 'deviceCodeFlow' })),
  stops: stopsDeviceCode,
  reasons: {
    blocked: 'Device code sign-in is blocked for every user and app.',
    exclusions: 'Device code sign-in is blocked',
    gap: 'Device code sign-in is blocked in some cases, but not all.',
    getsThrough: 'No policy blocks device code sign-in.',
    notEnough: 'No policy that’s on blocks device code sign-in. MFA doesn’t help, because the victim completes it.',
  },
  fixes: {
    exclusions: 'Check that everything excluded really needs device code sign-in, such as a meeting room device. Limit those accounts to a known location.',
    gap: 'Block device code flow for all users and all apps, then exclude only what needs it.',
    getsThrough: 'The aim is to block device code flow for all users and all apps.',
    cantTell: 'Block device code flow for all users and all apps, which would settle it. Check the sign-in logs for genuine use first.',
  },
  cannotVerify: ['Whether any device, such as a meeting room screen, relies on device code sign-in.'],
  sources: [
    learn('Block authentication flows', `${conditionalAccess}/policy-block-authentication-flows`),
    learn('Authentication flows', `${conditionalAccess}/concept-authentication-flows`),
    grantControls,
  ],
  lastChecked: '2026-12-23',
});
