import { attackRule } from './attack-rule';
import { onlyBlocks } from './controls';
import { conditionalAccess, learn } from './shared';

/** Apps can't do MFA, so a block is the only control Microsoft offers for them. */
export const stolenAppSecret = attackRule({
  attackId: 'stolen-app-secret',
  targets: [{ kind: 'own-apps' }],
  routes: [{ client: 'mobileAppsAndDesktopClients' }],
  stops: onlyBlocks,
  reasons: {
    blocked: 'Every app registered in this tenant is blocked from signing in as itself.',
    exclusions: 'Your own apps are blocked from signing in as themselves',
    gap: 'Your own apps are blocked from signing in as themselves in some cases, but not all.',
    getsThrough: 'No policy covers apps that sign in as themselves. Policies for users don’t apply to them.',
  },
  fixes: {
    exclusions: 'Check that every excluded app still needs access, and replace its secret with a managed identity where you can.',
    gap: 'Keep the allowed locations as small as you can, and cover every app you own. Replace secrets with managed identities where possible.',
    getsThrough: 'The aim is to block your own apps from signing in outside known IP addresses. That needs Workload Identities Premium. Without it, replace secrets with managed identities where you can.',
    cantTell: 'Check the points below. A policy that blocks your own apps outside known IP addresses would give a firmer answer.',
  },
  cannotVerify: [
    'Which apps have secrets, and what they can reach.',
    'Apps from other organisations, apps shared between tenants and managed identities. These policies can’t cover them.',
  ],
  sources: [
    learn('Conditional Access for workload identities', `${conditionalAccess}/workload-identity`),
    learn('Service principals in a policy', 'https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessclientapplications?view=graph-rest-1.0'),
  ],
  lastChecked: '2026-12-23',
});
