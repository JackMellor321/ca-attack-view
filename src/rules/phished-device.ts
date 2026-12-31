import { attackRule } from './attack-rule';
import { stopsAddingPhishedDevice } from './controls';
import { conditionalAccess, learn, modernClients, strengths } from './shared';

export const phishedDevice = attackRule({
  attackId: 'phished-device',
  targets: [{ kind: 'everyone' }],
  // A policy for the action covers both. A managed device policy has to, or the attacker uses the other.
  routes: modernClients.map((route) => ({ ...route, action: 'urn:user:registerdevice' })),
  oneGapIsEnough: true,
  stops: stopsAddingPhishedDevice,
  reasons: {
    blocked: 'Adding a device needs something a fake page can’t pass along.',
    exclusions: 'Adding a device needs something a fake page can’t pass along',
    gap: 'Adding a device needs something a fake page can’t pass along in some cases, but not all.',
    getsThrough: 'No policy protects adding a device, or asks for a managed one.',
    notEnough: 'No policy stops this for everyone. A fake page can pass along ordinary MFA, and policies for apps don’t cover adding a device.',
  },
  fixes: {
    exclusions: 'Keep the excluded accounts to emergency access only, and raise an alert whenever one adds a device.',
    gap: 'Require phishing-resistant MFA for the “Register or join devices” action for all users, wherever they are.',
    getsThrough: 'The aim is phishing-resistant MFA for the “Register or join devices” action. Windows Hello and device-bound passkeys don’t work for it, so test which methods your users can use first. If you need a managed device for all apps, make Intune’s compliance checks hard for an outsider’s device to pass.',
    cantTell: 'In Intune, check what a new device needs to count as compliant. Blocking personal devices from enrolling helps, but Microsoft says not to treat it as a security feature. Requiring phishing-resistant MFA for the “Register or join devices” action would settle it, but Windows Hello and device-bound passkeys don’t work there, so test it first.',
  },
  cannotVerify: [
    'Whether the attacker’s device could come to count as managed. Intune decides what’s compliant, and requiring a compliant device doesn’t stop a new one enrolling. A hybrid joined device must also be in your on-premises AD.',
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
