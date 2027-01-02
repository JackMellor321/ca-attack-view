/**
 * Each attack as a short chain of steps, for the diagram. Every chain has one check, which is
 * where a Conditional Access policy can step in. The step after it is what the attacker gets.
 */

export type StepIcon =
  | 'account' | 'admin' | 'app' | 'browser' | 'code' | 'data' | 'device' | 'error-page' | 'files'
  | 'mail' | 'malware' | 'microsoft' | 'organisation' | 'phone' | 'attacker' | 'token' | 'victim';

export interface Step {
  icon: StepIcon;
  /** Who or what the step happens to. */
  who: string;
  what: string;
  /** Run or controlled by the attacker. */
  hostile?: boolean;
}

export interface AttackSteps {
  before: Step[];
  /** What stops the attack here, or limits it. A whole sentence, so it isn't read as what the policies already do. */
  check: string;
  /** What the attacker gets if nothing does. */
  after: Step;
}

export const passwordSpray: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Attacker', what: 'Tries a few common passwords on many accounts', hostile: true },
    { icon: 'microsoft', who: 'Microsoft sign-in', what: 'Accepts one guess as the right password' },
  ],
  check: 'Asking for MFA or blocking the sign-in stops it here.',
  after: { icon: 'mail', who: 'Email and files', what: 'Open to the attacker with a guessed password' },
};

export const legacyAuthentication: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Attacker', what: 'Has a stolen password', hostile: true },
    { icon: 'app', who: 'Older mail protocol', what: 'Can’t show an MFA prompt' },
  ],
  check: 'Blocking legacy sign-ins stops it here. So does asking for MFA, which they can’t provide.',
  after: { icon: 'mail', who: 'Email', what: 'Can be sent from the account with the password alone' },
};

export const adversaryInTheMiddle: AttackSteps = {
  before: [
    { icon: 'victim', who: 'Victim', what: 'Follows a link and signs in' },
    { icon: 'browser', who: 'Fake sign-in page', what: 'Passes everything to the real one', hostile: true },
    { icon: 'microsoft', who: 'Microsoft sign-in', what: 'Sees the password and MFA it asked for' },
  ],
  check: 'Phishing-resistant MFA or a managed device stops it here.',
  after: { icon: 'token', who: 'Session cookie', what: 'Kept by the attacker, who is now signed in' },
};

export const tokenReplay: AttackSteps = {
  before: [
    { icon: 'device', who: 'Victim’s device', what: 'Holds a token from an earlier sign-in' },
    { icon: 'malware', who: 'Malware', what: 'Copies the token', hostile: true },
    { icon: 'attacker', who: 'Attacker’s computer', what: 'Uses the token to get a new one', hostile: true },
  ],
  check: 'Token protection or blocking unknown locations helps here, but only in part.',
  after: { icon: 'mail', who: 'Email and files', what: 'Open without a password or MFA' },
};

export const deviceCodePhishing: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Attacker', what: 'Starts a device sign-in and gets its code', hostile: true },
    { icon: 'victim', who: 'Victim', what: 'Is sent the code' },
    { icon: 'microsoft', who: 'Microsoft’s real page', what: 'Takes the code, and the victim completes MFA' },
  ],
  check: 'Blocking device code flow stops it here.',
  after: { icon: 'token', who: 'Attacker’s device', what: 'Is signed in as the victim' },
};

export const signInCodeTheft: AttackSteps = {
  before: [
    { icon: 'browser', who: 'Fake page', what: 'Sends the victim to sign in to a trusted tool', hostile: true },
    { icon: 'microsoft', who: 'Microsoft’s real page', what: 'The victim signs in, with MFA or a passkey' },
    { icon: 'error-page', who: 'Error page', what: 'Its address holds a code, which the victim pastes back' },
    { icon: 'attacker', who: 'Attacker', what: 'Uses the code', hostile: true },
  ],
  check: 'Blocking unknown locations limits it here, but doesn’t stop it.',
  after: { icon: 'token', who: 'Trusted tool', what: 'Signed in as the victim' },
};

export const adminCompromise: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Attacker', what: 'Picks someone with an admin role', hostile: true },
    { icon: 'admin', who: 'Admin', what: 'Is phished' },
    { icon: 'microsoft', who: 'Microsoft sign-in', what: 'Gets the admin’s real details' },
  ],
  check: 'Phishing-resistant MFA or a managed device stops it here.',
  after: { icon: 'organisation', who: 'Your tenant', what: 'Under the attacker’s control' },
};

export const unmanagedDevice: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Someone with a login', what: 'Has working credentials', hostile: true },
    { icon: 'device', who: 'Unmanaged device', what: 'Nothing checks its security' },
    { icon: 'microsoft', who: 'Microsoft sign-in', what: 'Accepts the credentials' },
  ],
  check: 'Asking for a managed device stops it here.',
  after: { icon: 'files', who: 'Company data', what: 'Copied to a device IT can’t check or wipe' },
};

export const guestAccess: AttackSteps = {
  before: [
    { icon: 'organisation', who: 'Partner organisation', what: 'The attacker takes over an account there' },
    { icon: 'account', who: 'Guest account', what: 'Is used to sign in to your tenant', hostile: true },
  ],
  check: 'Asking every type of guest for MFA stops it here.',
  after: { icon: 'files', who: 'Shared data', what: 'Whatever that guest can reach' },
};

export const ownMfaMethod: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Attacker', what: 'Has a stolen password', hostile: true },
    { icon: 'account', who: 'Victim’s account', what: 'Has never set up MFA' },
    { icon: 'microsoft', who: 'Security info page', what: 'Offers to add an MFA method' },
  ],
  check: 'Asking for MFA on the “Register security information” action stops it here.',
  after: { icon: 'phone', who: 'Attacker’s phone', what: 'Now passes MFA for the account' },
};

export const ownDevice: AttackSteps = {
  before: [
    { icon: 'attacker', who: 'Attacker', what: 'Has a stolen password', hostile: true },
    { icon: 'device', who: 'Attacker’s computer', what: 'Asks to join your tenant', hostile: true },
  ],
  check: 'Asking for MFA on the “Register or join devices” action stops it here.',
  after: { icon: 'token', who: 'Long-lasting token', what: 'Held by a device that looks like yours' },
};

export const phishedDevice: AttackSteps = {
  before: [
    { icon: 'victim', who: 'Victim', what: 'Signs in on a fake page, MFA included' },
    { icon: 'attacker', who: 'Attacker', what: 'Is refused by apps that need a managed device', hostile: true },
    { icon: 'device', who: 'Attacker’s computer', what: 'Uses the phished sign-in to join your tenant', hostile: true },
  ],
  check: 'Asking for phishing-resistant MFA on the “Register or join devices” action stops it here.',
  after: { icon: 'token', who: 'Long-lasting token', what: 'Reaches apps too, if Intune accepts the device' },
};

export const stolenAppSecret: AttackSteps = {
  before: [
    { icon: 'code', who: 'Script or repository', what: 'Has an app’s secret left in it' },
    { icon: 'attacker', who: 'Attacker', what: 'Copies the secret', hostile: true },
    { icon: 'microsoft', who: 'Microsoft sign-in', what: 'Signs the app in, with no user to ask for MFA' },
  ],
  check: 'Blocking the app outside known IP addresses limits it here.',
  after: { icon: 'data', who: 'App permissions', what: 'Everything the app is allowed to do' },
};
