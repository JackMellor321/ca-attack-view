import { attackRule } from './attack-rule';
import { stopsAddingPhishedDevice } from './controls';
import { conditionalAccess, learn, strengths } from './shared';

export const phishedDevice = attackRule({
  attackId: 'phished-device',
  targets: [{ kind: 'everyone' }],
  // Policies for this action can't be limited to a type of client, so one is enough.
  routes: [{ client: 'mobileAppsAndDesktopClients', action: 'urn:user:registerdevice' }],
  stops: stopsAddingPhishedDevice,
  reasons: {
    blocked: 'Adding a device needs something a fake page can’t pass along.',
    exclusions: 'Adding a device needs something a fake page can’t pass along',
    gap: 'Adding a device needs something a fake page can’t pass along in some cases, but not all.',
    getsThrough: 'No policy protects adding a device, or asks for a managed one.',
    notEnough: 'Ordinary MFA doesn’t stop this, as a fake page can pass it along. Policies for apps don’t cover adding a device.',
  },
  fixes: {
    exclusions: 'Keep the excluded accounts to emergency access only, and raise an alert whenever one adds a device.',
    gap: 'Require phishing-resistant MFA for the “Register or join devices” action for all users, wherever they are.',
    getsThrough: 'The aim is phishing-resistant MFA for the “Register or join devices” action. Windows Hello and device-bound passkeys don’t work for it, so test which methods your users can use first. Outside Conditional Access, block personal devices from enrolling in Intune.',
    cantTell: 'In Intune, block personal devices from enrolling and check what a device needs to count as compliant. Requiring phishing-resistant MFA for the “Register or join devices” action would settle it, but Windows Hello and device-bound passkeys don’t work there, so test it first.',
  },
  cannotVerify: [
    'Whether Intune would let the attacker’s device enrol, and what it needs to count as compliant. Requiring a compliant device doesn’t stop a new one enrolling.',
    'Whether device settings already ask for MFA to add a device. If that older option is on, a policy for this action isn’t properly enforced.',
  ],
  sources: [
    learn('User actions', `${conditionalAccess}/concept-conditional-access-cloud-apps#user-actions`),
    learn('Require MFA for device registration', `${conditionalAccess}/policy-all-users-device-registration`),
    learn('Compliant device policies and Intune enrolment', `${conditionalAccess}/policy-alt-all-users-compliant-hybrid-or-mfa`),
    learn('Intune enrolment restrictions', 'https://learn.microsoft.com/en-us/intune/device-enrollment/restrictions'),
    learn('Security operations for devices', 'https://learn.microsoft.com/en-us/entra/architecture/security-operations-devices#device-registrations-and-joins-outside-policy'),
    strengths,
  ],
  lastChecked: '2026-12-31',
});
