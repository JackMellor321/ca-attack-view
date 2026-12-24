import type { Policy, PolicyConditions, PolicyUsers, GrantControls } from '../model/policy';
import type { AttackResult, Source } from '../model/result';
import { recommendedAdminRoles } from '../rules/admin-compromise';
import { conditionalAccess, learn } from '../rules/shared';
import { assess } from './assess';
import type { Attack } from './catalogue';
import { blocksOrdinaryUse, couldAffect, progress, type Move } from './next-change';

/** A policy worth creating, in words for the page and as data for the rules. */
export interface NewPolicy {
  name: string;
  who: string;
  leavesOut: string;
  apps: string;
  condition?: string;
  does: string;
  licence: string;
  /** What to sort out before turning it on. */
  before: string;
  source: Source;
  policy: Policy;
}

export interface NewPolicyPlan {
  /** In the order to add them. Each one's moves are what it adds to the ones above it. */
  add: { suggestion: NewPolicy; moves: Move[] }[];
  /** Policies in the export that already do the job of a new one, but aren't on. */
  turnOn: string[];
}

export const newPoliciesChecked = '2026-12-24';

const premium = 'Microsoft Entra ID P1';
const emergency = 'Your emergency access accounts';
const guestsToo = 'Your emergency access accounts, and all guests and external users';

/** In Microsoft's suggested order: foundations first, then what needs more preparation. */
export const newPolicies: NewPolicy[] = [
  {
    name: 'Block legacy authentication',
    who: 'All users',
    leavesOut: emergency,
    apps: 'All apps',
    condition: 'Client apps: Exchange ActiveSync and other clients',
    does: 'Blocks access',
    licence: premium,
    before: 'Filter the sign-in logs by client app to find old mail apps, printers and scripts that still use it.',
    source: learn('Block legacy authentication', `${conditionalAccess}/policy-block-legacy-authentication`),
    policy: build({ conditions: { clientAppTypes: ['exchangeActiveSync', 'other'] }, controls: ['block'] }),
  },
  {
    name: 'Require phishing-resistant MFA for admins',
    who: `The ${recommendedAdminRoles.length} admin roles Microsoft recommends`,
    leavesOut: emergency,
    apps: 'All apps',
    does: 'Requires the phishing-resistant MFA strength',
    licence: premium,
    before: 'Get every admin to register a passkey or similar first, or they could be locked out.',
    source: learn('Phishing-resistant MFA for admins', `${conditionalAccess}/policy-admin-phish-resistant-mfa`),
    policy: build({
      users: { includeUsers: [], includeRoles: recommendedAdminRoles },
      grant: {
        authenticationStrength: {
          id: '', displayName: 'Phishing-resistant MFA', allowedCombinations: ['windowsHelloForBusiness', 'fido2', 'x509CertificateMultiFactor'],
        },
      },
    }),
  },
  {
    name: 'Require MFA for all users',
    who: 'All users, including guests',
    leavesOut: emergency,
    apps: 'All apps',
    does: 'Requires MFA',
    licence: premium,
    before: 'Get everyone to register for MFA, and find any accounts used by scripts. They can’t do MFA. If you sync from on-premises AD, also leave out the Directory Synchronization Accounts role.',
    source: learn('Require MFA for all users', `${conditionalAccess}/policy-all-users-mfa-strength`),
    policy: build({ controls: ['mfa'] }),
  },
  {
    name: 'Require MFA to register security info',
    who: 'All users',
    leavesOut: guestsToo,
    apps: 'User action: Register security information',
    does: 'Requires MFA',
    licence: premium,
    before: 'New starters have no MFA method yet, so give them a Temporary Access Pass. It doesn’t work for guests, which is why they’re left out.',
    source: learn('Protect security info registration', `${conditionalAccess}/policy-all-users-security-info-registration`),
    policy: build({ users: { excludeUsers: ['GuestsOrExternalUsers'] }, action: 'urn:user:registersecurityinfo', controls: ['mfa'] }),
  },
  {
    name: 'Require MFA to register or join a device',
    who: 'All users',
    leavesOut: emergency,
    apps: 'User action: Register or join devices',
    does: 'Requires MFA',
    licence: premium,
    before: 'Set the older MFA option in device settings to No when you turn this on, or the policy won’t work properly.',
    source: learn('Require MFA for device registration', `${conditionalAccess}/policy-all-users-device-registration`),
    policy: build({ action: 'urn:user:registerdevice', controls: ['mfa'] }),
  },
  {
    name: 'Block device code flow',
    who: 'All users',
    leavesOut: emergency,
    apps: 'All apps',
    condition: 'Authentication flows: Device code flow',
    does: 'Blocks access',
    licence: premium,
    before: 'Check the sign-in logs for real use, such as meeting room devices, and exclude only what needs it.',
    source: learn('Block authentication flows', `${conditionalAccess}/policy-block-authentication-flows`),
    policy: build({ conditions: { authenticationFlows: { transferMethods: 'deviceCodeFlow' } }, controls: ['block'] }),
  },
  {
    name: 'Require a managed device',
    who: 'All users',
    leavesOut: guestsToo,
    apps: 'All apps',
    does: 'Requires a compliant or hybrid joined device',
    licence: `${premium}, and Microsoft Intune for compliant devices`,
    before: 'This is the biggest change here, because it stops personal devices. Set up a compliance policy in Intune and enrol devices first. If you sync from on-premises AD, also leave out the Directory Synchronization Accounts role.',
    source: learn('Require device compliance', `${conditionalAccess}/policy-all-users-device-compliance`),
    policy: build({ users: { excludeUsers: ['GuestsOrExternalUsers'] }, controls: ['compliantDevice', 'domainJoinedDevice'] }),
  },
  {
    name: 'Block your own apps outside known locations',
    who: 'Service principals registered in your tenant',
    leavesOut: 'Nothing',
    apps: 'All apps',
    condition: 'Locations: any, except the ones your apps run from',
    does: 'Blocks access',
    licence: 'Microsoft Entra Workload ID Premium',
    before: 'Find out which IP addresses each app signs in from, or you could stop a working app.',
    source: learn('Conditional Access for workload identities', `${conditionalAccess}/workload-identity`),
    policy: build({
      users: { includeUsers: ['None'], excludeGroups: [] },
      conditions: {
        clientApplications: { includeServicePrincipals: ['ServicePrincipalsInMyTenant'], excludeServicePrincipals: [], servicePrincipalFilter: null },
        locations: { includeLocations: ['All'], excludeLocations: ['AllTrusted'] },
      },
      controls: ['block'],
    }),
  },
];

/**
 * Works out which new policies this export needs. Each has to improve an attack the export
 * doesn't show as stopped, on top of the policies already on and the new ones before it.
 */
export function planNewPolicies(attacks: Attack[], policies: Policy[]): NewPolicyPlan {
  const on = policies.filter(({ state }) => state === 'enabled');
  const off = policies.filter((policy) => policy.state !== 'enabled' && !blocksOrdinaryUse(policy));
  const current = new Map(assess(attacks, policies).flatMap(({ attack, result }): [string, AttackResult][] => (result ? [[attack.id, result]] : [])));
  const plan: NewPolicyPlan = { add: [], turnOn: [] };

  const gainsFrom = (policy: Policy, among: Attack[]): Move[] => {
    const open = among.filter((attack) => {
      const now = current.get(attack.id);
      return now && now.result !== 'blocked' && couldAffect(policy, attack);
    });
    return assess(open, [...on, { ...policy, state: 'enabled' }]).flatMap(({ attack, result: to }): Move[] => {
      const from = current.get(attack.id);
      return from && to && progress(to) > progress(from) ? [{ attack, from, to }] : [];
    });
  };
  const adopt = (policy: Policy, moves: Move[]) => {
    on.push({ ...policy, state: 'enabled' });
    for (const { attack, to } of moves) current.set(attack.id, to);
  };

  for (const suggestion of newPolicies) {
    const moves = gainsFrom(suggestion.policy, attacks);
    if (!moves.length) continue;

    // There's no point creating a policy the tenant already has.
    const existing = off.find((policy) => {
      const own = new Map(gainsFrom(policy, moves.map(({ attack }) => attack)).map(({ attack, to }) => [attack.id, to]));
      return moves.every(({ attack, to }) => {
        const result = own.get(attack.id);
        return result && progress(result) >= progress(to);
      });
    });
    if (existing) {
      adopt(existing, gainsFrom(existing, attacks));
      plan.turnOn.push(existing.displayName);
    } else {
      adopt(suggestion.policy, moves);
      plan.add.push({ suggestion, moves });
    }
  }
  return plan;
}

interface Settings {
  users?: Partial<PolicyUsers>;
  /** Guards a user action instead of all apps. */
  action?: string;
  conditions?: Partial<PolicyConditions>;
  controls?: string[];
  grant?: Partial<GrantControls>;
}

function build({ users, action, conditions, controls = [], grant }: Settings): Policy {
  return {
    id: '',
    displayName: 'New policy',
    state: 'enabled',
    conditions: {
      users: {
        includeUsers: ['All'], excludeUsers: [], includeGroups: [], excludeGroups: ['Emergency access accounts'], includeRoles: [], excludeRoles: [],
        includeGuestsOrExternalUsers: null, excludeGuestsOrExternalUsers: null, ...users,
      },
      applications: {
        includeApplications: action ? [] : ['All'], excludeApplications: [], includeUserActions: action ? [action] : [],
        includeAuthenticationContextClassReferences: [], applicationFilter: null,
      },
      clientAppTypes: ['all'], clientApplications: null, platforms: null, locations: null, devices: null,
      signInRiskLevels: [], userRiskLevels: [], servicePrincipalRiskLevels: [], insiderRiskLevels: null, authenticationFlows: null,
      ...conditions,
    },
    grantControls: { operator: 'OR', builtInControls: controls, customAuthenticationFactors: [], termsOfUse: [], authenticationStrength: null, ...grant },
    sessionControls: null,
    uncertainSettings: [],
  };
}
