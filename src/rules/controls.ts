import type { UserAction } from './coverage';
import type { AuthenticationStrength, GrantControls, Policy } from '../model/policy';

/** Whether a control, or a whole policy, stops an attack. */
export type Verdict = 'yes' | 'no' | 'unknown';

/** Judges one built-in control, such as `mfa`. */
type ControlJudge = (control: string) => Verdict;
type StrengthJudge = (strength: AuthenticationStrength) => Verdict;

/** Methods that check the real site's address, so a fake page can't pass them on. */
const PHISHING_RESISTANT = ['fido2', 'windowsHelloForBusiness', 'x509CertificateMultiFactor'];
/** Combinations that a password, or a single other factor, can meet. */
const SINGLE_FACTOR = ['password', 'sms', 'email', 'federatedSingleFactor', 'x509CertificateSingleFactor', 'qrCodePin'];
/** Every method Microsoft documents. Graph sends `unknownFutureValue` in place of a newer one. */
const KNOWN_METHODS = [
  ...PHISHING_RESISTANT, ...SINGLE_FACTOR, 'voice', 'hardwareOath', 'softwareOath', 'microsoftAuthenticatorPush', 'deviceBasedPush',
  'temporaryAccessPassOneTime', 'temporaryAccessPassMultiUse', 'federatedMultiFactor',
];
/** These controls depend on settings or products the export says nothing about. */
const DEPENDS_ON_MORE = ['approvedApplication', 'compliantApplication', 'passwordChange', 'riskRemediation'];

/** The attacker has a password but no second factor and no managed device. */
export const stopsStolenPassword = judge(
  (control) => {
    if (['block', 'mfa', 'compliantDevice', 'domainJoinedDevice'].includes(control)) return 'yes';
    return 'unknown';
  },
  (strength) => judgeMethods(strength, (method) => !SINGLE_FACTOR.includes(method)),
);

/** The attacker relays the victim's sign-in, including any code or prompt. */
export const stopsPhishingProxy = judge(
  (control) => {
    if (['block', 'compliantDevice', 'domainJoinedDevice'].includes(control)) return 'yes';
    return DEPENDS_ON_MORE.includes(control) ? 'unknown' : 'no';
  },
  (strength) => judgeMethods(strength, (method) => PHISHING_RESISTANT.includes(method)),
);

/** The sign-in comes from a device the organisation doesn't manage. */
export const needsManagedDevice = judge(
  (control) => {
    if (['block', 'compliantDevice', 'domainJoinedDevice'].includes(control)) return 'yes';
    return ['approvedApplication', 'compliantApplication'].includes(control) ? 'unknown' : 'no';
  },
  () => 'no',
);

/**
 * The victim completes whatever is asked, so only a block counts. Microsoft says device
 * controls aren't supported with this flow, but not that they stop it.
 */
export const stopsDeviceCode = judge(
  (control) => {
    if (control === 'block') return 'yes';
    return ['compliantDevice', 'domainJoinedDevice'].includes(control) ? 'unknown' : 'no';
  },
  () => 'no',
);

/**
 * The victim signs in on their own device, so MFA is met and a managed device may be too.
 * Microsoft doesn't say whether the device is checked again when the attacker uses the code.
 */
export const stopsSignInCodeTheft = stopsDeviceCode;

/**
 * The attacker has a password for someone with no MFA method yet. A policy that names the
 * action asks for proof first. MFA on all apps doesn't, because it sends the attacker to
 * the page where a method is added. Device and block controls apply either way.
 */
export const stopsAddingMfaMethod = (policy: Policy): Verdict =>
  names(policy, 'urn:user:registersecurityinfo') ? stopsStolenPassword(policy) : needsManagedDevice(policy);

/** Microsoft says a policy for all apps needs a second one to protect this action. */
export const stopsAddingDevice = (policy: Policy): Verdict => {
  if (names(policy, 'urn:user:registerdevice')) return stopsStolenPassword(policy);
  return onlyBlocks(policy) === 'yes' ? 'unknown' : 'no';
};

/**
 * The attacker relays a sign-in to add their own device. A policy for apps doesn't stop that,
 * but needing a managed device could leave the new one useless. Intune decides, not the export.
 */
export const stopsAddingPhishedDevice = (policy: Policy): Verdict => {
  if (names(policy, 'urn:user:registerdevice')) return stopsPhishingProxy(policy);
  return needsManagedDevice(policy) === 'no' ? 'no' : 'unknown';
};

function names({ conditions }: Policy, action: UserAction): boolean {
  return conditions.applications.includeUserActions.includes(action);
}

export const onlyBlocks = judge((control) => (control === 'block' ? 'yes' : 'no'), () => 'no');

function judge(control: ControlJudge, strength: StrengthJudge): (policy: Policy) => Verdict {
  return ({ grantControls }) => (grantControls ? judgeGrant(grantControls, control, strength) : 'no');
}

/** With OR the attacker picks the easiest control. With AND they must meet them all. */
function judgeGrant(grant: GrantControls, control: ControlJudge, strength: StrengthJudge): Verdict {
  const verdicts: Verdict[] = [
    ...grant.builtInControls.map(control),
    ...(grant.authenticationStrength ? [strength(grant.authenticationStrength)] : []),
    ...grant.customAuthenticationFactors.map((): Verdict => 'unknown'),
    ...grant.termsOfUse.map((): Verdict => 'no'),
  ];
  if (verdicts.length === 0) return 'no';
  const [decisive, otherwise]: Verdict[] = grant.operator === 'AND' ? ['yes', 'no'] : ['no', 'yes'];
  if (verdicts.includes(decisive!)) return decisive!;
  return verdicts.includes('unknown') ? 'unknown' : otherwise!;
}

/** The attacker picks the easiest combination. One that includes an unfamiliar method might be easy too. */
function judgeMethods({ allowedCombinations }: AuthenticationStrength, accepts: (combination: string) => boolean): Verdict {
  if (allowedCombinations.length === 0) return 'unknown';
  const isKnown = (combination: string) => combination.split(',').every((method) => KNOWN_METHODS.includes(method.trim()));
  if (allowedCombinations.some((combination) => isKnown(combination) && !accepts(combination))) return 'no';
  return allowedCombinations.every(isKnown) ? 'yes' : 'unknown';
}

/** Session controls differ between API versions, so nothing about their shape is assumed. */
export function sessionControlIsOn(policy: Pick<Policy, 'sessionControls'>, name: string): boolean {
  const control = policy.sessionControls?.[name];
  return typeof control === 'object' && control !== null && 'isEnabled' in control && control.isEnabled === true;
}
