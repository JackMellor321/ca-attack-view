import { attackRule } from './attack-rule';
import { sessionControlIsOn, stopsSignInCodeTheft } from './controls';
import { conditionalAccess, learn, modernClients, protectingTokens } from './shared';

/**
 * Known as ConsentFix. Conditional Access can block an authentication flow only for device
 * code and authentication transfer, so there's no setting that blocks this one by itself.
 */
export const signInCodeTheft = attackRule({
  attackId: 'sign-in-code-theft',
  targets: [{ kind: 'everyone' }],
  routes: modernClients,
  stops: stopsSignInCodeTheft,
  mayStop: (policy) => (sessionControlIsOn(policy, 'secureSignInSession')
    ? `Whether token protection in “${policy.displayName}” covers what the attacker signs in to. It supports only some apps and platforms.` : null),
  reasons: {
    blocked: 'Every sign-in is blocked, so there’s no code to steal.',
    exclusions: 'Sign-ins are blocked',
    gap: 'Some sign-ins are blocked, which limits where a stolen code or its tokens work.',
    getsThrough: 'No policy limits where a stolen sign-in code can be used.',
    notEnough: 'No policy that’s on stops this. MFA doesn’t help, even with a passkey, because the victim signs in on the real page.',
  },
  fixes: {
    exclusions: 'Check that everyone excluded really needs to sign in from anywhere.',
    gap: 'Keep the allowed locations small. Outside Conditional Access, set “Assignment required” on Azure CLI, Azure PowerShell and similar tools, then assign only the staff who use them.',
    getsThrough: 'Outside Conditional Access, set “Assignment required” on Azure CLI, Azure PowerShell and similar tools, then assign only the staff who use them. It doesn’t apply to Global Administrators. In Conditional Access, blocking sign-ins from outside your known networks limits where a stolen code works.',
    cantTell: 'Don’t rely on managed devices or token protection for this. Outside Conditional Access, set “Assignment required” on Azure CLI, Azure PowerShell and similar tools, then assign only the staff who use them. It doesn’t apply to Global Administrators.',
  },
  cannotVerify: [
    'Whether a managed device would make a difference. The victim may be using one, and Microsoft doesn’t say if it’s checked again when the attacker uses the code.',
    'Which tools need assignment. That’s set on each app, not in a policy.',
  ],
  sources: [
    learn('Defender alerts, including ConsentFix', 'https://learn.microsoft.com/en-us/defender-for-identity/alerts-xdr'),
    learn('Authentication flows', `${conditionalAccess}/concept-authentication-flows`),
    learn('Network conditions', `${conditionalAccess}/concept-assignment-network`),
    learn('Restrict an app to certain users', 'https://learn.microsoft.com/en-us/entra/identity-platform/howto-restrict-your-app-to-a-set-of-users'),
    protectingTokens,
  ],
  lastChecked: '2026-12-24',
});
