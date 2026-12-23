import { attackRule } from './attack-rule';
import { needsManagedDevice, sessionControlIsOn } from './controls';
import { conditionalAccess, grantControls, learn, modernClients } from './shared';

export const unmanagedDevice = attackRule({
  attackId: 'unmanaged-device',
  targets: [{ kind: 'everyone' }],
  routes: modernClients,
  stops: needsManagedDevice,
  mayStop: ({ displayName, sessionControls }) => {
    const limited = sessionControls && ['applicationEnforcedRestrictions', 'cloudAppSecurity']
      .some((name) => sessionControlIsOn({ sessionControls }, name));
    return limited
      ? `What “${displayName}” does on unmanaged devices. It hands the decision to SharePoint, Exchange or Defender for Cloud Apps.`
      : null;
  },
  reasons: {
    blocked: 'Every sign-in needs a managed device.',
    exclusions: 'Sign-ins need a managed device',
    gap: 'Some sign-ins need a managed device, but not all.',
    getsThrough: 'No policy asks for a managed device.',
    notEnough: 'The policies ask for proof of who is signing in, but not for a managed device.',
  },
  fixes: {
    exclusions: 'Remove exclusions that aren’t for emergency access. Where guests are left out, limit what they can download in SharePoint.',
    gap: 'Require a compliant or hybrid joined device for all users, apps and platforms.',
    getsThrough: 'The aim is a compliant or hybrid joined device for all users. Test it in report-only mode, because it affects every personal device.',
    cantTell: 'Check the points below. Requiring a compliant or hybrid joined device would settle it.',
  },
  cannotVerify: ['How strict the compliance rules in Intune are.'],
  sources: [learn('Require device compliance', `${conditionalAccess}/policy-all-users-device-compliance`), grantControls],
  lastChecked: '2026-12-23',
});
