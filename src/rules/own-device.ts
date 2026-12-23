import { attackRule } from './attack-rule';
import { stopsAddingDevice } from './controls';
import { conditionalAccess, learn } from './shared';

export const ownDevice = attackRule({
  attackId: 'own-device',
  targets: [{ kind: 'everyone' }],
  // Policies for this action can't be limited to a type of client, so one is enough.
  routes: [{ client: 'mobileAppsAndDesktopClients', action: 'urn:user:registerdevice' }],
  stops: stopsAddingDevice,
  reasons: {
    blocked: 'Nobody can register or join a device with only a password.',
    exclusions: 'Adding a device takes more than a password',
    gap: 'Adding a device takes more than a password in some cases, but not all.',
    getsThrough: 'No policy protects registering or joining a device.',
    notEnough: 'No policy that’s on protects registering or joining a device. Policies for apps don’t cover it.',
  },
  fixes: {
    exclusions: 'Keep the excluded accounts to emergency access only, and raise an alert whenever one adds a device.',
    gap: 'Require MFA for the “Register or join devices” action for all users, wherever they are.',
    getsThrough: 'The aim is to require MFA for the “Register or join devices” action. Then set the older MFA option in device settings to No, or the policy won’t work properly.',
    cantTell: 'Check the points below. A policy that requires MFA for the “Register or join devices” action would settle it.',
  },
  cannotVerify: [
    'Whether device settings already ask for MFA to add a device. If that older option is on, a policy for this action isn’t properly enforced.',
    'Whether every user has registered for MFA. If not, an attacker could register first.',
  ],
  sources: [
    learn('Require MFA for device registration', `${conditionalAccess}/policy-all-users-device-registration`),
    learn('User actions', `${conditionalAccess}/concept-conditional-access-cloud-apps#user-actions`),
    learn('Why app policies need a second policy', 'https://learn.microsoft.com/en-us/windows-365/link/conditional-access-policies'),
  ],
  lastChecked: '2026-12-23',
});
