import type { Source } from '../model/result';
import {
  adminsList,
  needsBothSignIns,
  needsSignIns,
  nonInteractiveLogs,
  signInLogs,
  toolsList,
  type Detection,
} from './detections';

/*
 * "Did your policies apply?": counts, for the sign-ins each attack would use, how often every policy applied.
 * The export shows what a policy says. Only the logs show what it did.
 */

const appliedPolicies: Source = {
  title: 'Policy results in the sign-in logs',
  url: 'https://learn.microsoft.com/en-us/graph/api/resources/appliedconditionalaccesspolicy?view=graph-rest-beta',
};
const signInDetails: Source = {
  title: 'Sign-in log details',
  url: 'https://learn.microsoft.com/en-us/entra/identity/monitoring-health/concept-sign-in-log-activity-details',
};

/**
 * Microsoft Learn lists these conditions by name only, but the logs store a number that adds them together.
 * The values come from Microsoft's own Graph library (Microsoft.Graph.Beta 4.74.0, ConditionalAccessConditions).
 */
const conditions: [value: number, name: string][] = [
  [1, 'app or action'],
  [2, 'user'],
  [4, 'platform'],
  [8, 'location'],
  [16, 'client app'],
  [32, 'sign-in risk'],
  [64, 'user risk'],
  [256, 'device state'],
  [512, 'device'],
  [8192, 'service principal'],
  [16384, 'service principal risk'],
  [32768, 'authentication flow'],
  [65536, 'insider risk'],
];

// Conditional Access isn't checked until the password is right, so other failures would look like gaps.
const reachedPolicies = `// Keeps sign-ins that got in or that a policy stopped. Policies aren't checked after a wrong password.
| where ResultType == "0" or ConditionalAccessStatus == "failure"`;

/** Counts each policy's results. `who` is the column that identifies the account. */
function countByPolicy(who: string, people: string): string {
  return `${reachedPolicies}
| mv-expand Policy = todynamic(ConditionalAccessPolicies)
| extend Name = tostring(Policy.displayName), Outcome = tostring(Policy.result)
| extend Missed = iff(Outcome endswith "AllAppsExclusion", "all-apps exclusion", tostring(Policy.conditionsNotSatisfied))
| where isnotempty(Name) and Outcome != "notEnabled"
| extend Result = case(
    Outcome in ("success", "failure"), "Applied",
    Outcome startswith "notApplied", "Not applied",
    Outcome startswith "reportOnlyNotApplied", "Report-only: not applied",
    Outcome startswith "reportOnly", "Report-only: would apply",
    Outcome)
| summarize SignIns = count(), ${people} = dcount(${who}) by Policy = Name, Result, Missed
// The log adds up the conditions that didn't match as one number. This turns it back into names.
| extend Code = tolong(Missed)
| extend DidNotMatch = case(Result !endswith "not applied", "", Code == 0, "not recorded", isnull(Code), Missed, trim_end(", ", strcat(
${conditions.map(([value, name]) => `    iff(binary_and(Code, ${value}) > 0, "${name}, ", "")`).join(',\n')})))
| project Policy, Result, SignIns, ${people}, DidNotMatch
| order by Policy asc, SignIns desc`;
}

const byUser = countByPolicy('UserId', 'Users');

// The policies column is text in one table and dynamic in the other. A plain union would split it in two.
const bothTables = `union
    (SigninLogs | extend ConditionalAccessPolicies = tostring(ConditionalAccessPolicies)),
    AADNonInteractiveUserSignInLogs`;

function policyCheck(check: { finds: string; signIns: string; watchFor: string; needs?: string; sources?: Source[]; count?: string }): Detection {
  return {
    finds: check.finds,
    query: `${check.signIns}\n${check.count ?? byUser}`,
    watchFor: check.watchFor,
    needs: check.needs ?? needsSignIns,
    sources: [appliedPolicies, signInDetails, ...(check.sources ?? [signInLogs])],
  };
}

export const passwordSpray = policyCheck({
  finds: 'How often each policy applied when someone signed in with a password in the last 7 days.',
  signIns: `SigninLogs
| where TimeGenerated > ago(7d)
| where AuthenticationDetails has "Password"`,
  watchFor: 'Your MFA policy should apply to nearly all of these. Look into any it missed because of the user or app, as a guessed password could be enough there.',
});

export const legacyAuthentication = policyCheck({
  finds: 'How often each policy applied to sign-ins from legacy clients in the last 30 days.',
  signIns: `${bothTables}
| where TimeGenerated > ago(30d)
| where isnotempty(ClientAppUsed)
| where ClientAppUsed !in~ ("Browser", "Mobile Apps and Desktop clients")`,
  watchFor: 'The policy that blocks legacy authentication should apply to all of these. No rows can mean nobody tried a legacy client, so it doesn’t prove the block works.',
  needs: needsBothSignIns,
  sources: [signInLogs, nonInteractiveLogs],
});

export const adversaryInTheMiddle = policyCheck({
  finds: 'How often each policy applied to browser sign-ins from unmanaged devices in the last 7 days. A sign-in through a phishing proxy looks like one of these.',
  signIns: `SigninLogs
| where TimeGenerated > ago(7d)
| where ClientAppUsed =~ "Browser"
| extend
    Managed = coalesce(tobool(DeviceDetail.isManaged), false),
    Compliant = coalesce(tobool(DeviceDetail.isCompliant), false)
| where not(Managed) and not(Compliant)`,
  watchFor: 'Look for the policy that needs a managed device or phishing-resistant MFA. “Applied” for an ordinary MFA policy is no comfort here, because a fake page can pass that MFA along.',
});

export const tokenReplay = policyCheck({
  finds: 'How often each policy applied when an app used a token it already had, in the last day.',
  signIns: `AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(1d)`,
  watchFor: 'Token protection only covers some apps and platforms, so expect “Not applied” for the rest. This log is large, so lengthen the period with care. Stolen browser cookies may show up in the interactive log instead.',
  needs: 'Microsoft Entra non-interactive user sign-in logs.',
  sources: [
    nonInteractiveLogs,
    { title: 'Token protection', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection' },
  ],
});

export const deviceCodePhishing = policyCheck({
  finds: 'How often each policy applied to device code sign-ins in the last 30 days.',
  signIns: `SigninLogs
| where TimeGenerated > ago(30d)
| where AuthenticationProtocol == "deviceCode"`,
  watchFor: 'The policy that blocks device code flow should apply to all of these, apart from any accounts you left out on purpose. No rows can mean nobody used a device code, so it doesn’t prove the block works.',
  sources: [
    signInLogs,
    { title: 'Authentication flows', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-authentication-flows' },
  ],
});

export const signInCodeTheft = policyCheck({
  finds: 'How often each policy applied to sign-ins with the command-line tools this attack abuses, in the last 7 days.',
  signIns: `${toolsList}
${bothTables}
| where TimeGenerated > ago(7d)
| where AppId in (Tools)`,
  watchFor: 'If you block these tools for most people, that policy should apply to everyone except the admins and developers you left out. “Applied” for an ordinary MFA policy doesn’t help, as the victim completes the MFA.',
  needs: needsBothSignIns,
  sources: [signInLogs, nonInteractiveLogs],
});

export const adminCompromise = policyCheck({
  finds: 'How often each policy applied to admin sign-ins in the last 7 days.',
  signIns: `${adminsList}
SigninLogs
| where TimeGenerated > ago(7d)
| join kind=inner Admins on $left.UserId == $right.AccountObjectId`,
  watchFor: 'Your admin policies should apply to nearly all of these. If one was missed because of the user, check who was excluded. Emergency access accounts should rarely sign in at all.',
  needs: 'Microsoft Entra sign-in logs, and Microsoft Sentinel with UEBA turned on.',
  sources: [
    signInLogs,
    { title: 'IdentityInfo table', url: 'https://learn.microsoft.com/en-us/azure/sentinel/ueba-reference#identityinfo-table' },
  ],
});

export const unmanagedDevice = policyCheck({
  finds: 'How often each policy applied to staff sign-ins from unmanaged devices in the last 7 days.',
  signIns: `SigninLogs
| where TimeGenerated > ago(7d)
| where UserType =~ "member"
| extend
    Managed = coalesce(tobool(DeviceDetail.isManaged), false),
    Compliant = coalesce(tobool(DeviceDetail.isCompliant), false)
| where not(Managed) and not(Compliant)`,
  watchFor: 'Your device policy should apply to nearly all of these. Where it was missed because of the platform or client app, that’s a way round it. Some browsers don’t pass on device details, so a managed device can appear here.',
});

export const guestAccess = policyCheck({
  finds: 'How often each policy applied to guest sign-ins in the last 30 days.',
  signIns: `SigninLogs
| where TimeGenerated > ago(30d)
| where UserType =~ "guest"`,
  watchFor: 'A policy can include all users and still leave guests out. If your MFA policy was missed because of the user, check its guest exclusions.',
});

export const ownMfaMethod = policyCheck({
  finds: 'How often each policy applied when someone opened My Sign-Ins, where people add MFA methods, in the last 30 days.',
  signIns: `SigninLogs
| where TimeGenerated > ago(30d)
| where AppId == "19db86c3-b2b9-44cc-b339-36da233a3be2" // My Sign-Ins`,
  watchFor: 'Look for the policy on the “Register security information” action. People also open My Sign-Ins for other reasons, so some “Not applied” is normal. Methods added when another app asks for them aren’t counted here.',
  sources: [
    signInLogs,
    { title: 'Protect security info registration', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-security-info-registration' },
  ],
});

const addingADevice = `SigninLogs
| where TimeGenerated > ago(30d)
| where ResourceDisplayName == "Device Registration Service"`;
const deviceSources: Source[] = [
  signInLogs,
  { title: 'Require MFA for device registration', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-device-registration' },
];

export const ownDevice = policyCheck({
  finds: 'How often each policy applied when someone registered or joined a device in the last 30 days.',
  signIns: addingADevice,
  watchFor: 'Look for the policy on the “Register or join devices” action. Microsoft exempts some device registration sign-ins from Conditional Access, so some “Not applied” is by design.',
  sources: deviceSources,
});

export const phishedDevice = policyCheck({
  finds: 'How often each policy applied when someone who had passed MFA registered or joined a device in the last 30 days. A phished sign-in looks like one of these.',
  signIns: `${addingADevice}
| where AuthenticationRequirement == "multiFactorAuthentication"`,
  watchFor: 'Look for phishing-resistant MFA on the “Register or join devices” action. “Applied” for an ordinary MFA policy isn’t enough, as a fake page can pass that MFA along. Microsoft exempts some device registration sign-ins, so some “Not applied” is by design.',
  sources: deviceSources,
});

export const stolenAppSecret = policyCheck({
  finds: 'How often each policy applied to apps signing in as themselves in the last 7 days.',
  signIns: `AADServicePrincipalSignInLogs
| where TimeGenerated > ago(7d)`,
  count: countByPolicy('ServicePrincipalId', 'Apps'),
  watchFor: 'Only policies aimed at workload identities can apply here, and only to apps registered in your own tenant. If nothing applies, a stolen secret would work from anywhere.',
  needs: 'Microsoft Entra service principal sign-in logs, which you have to turn on separately.',
  sources: [
    { title: 'AADServicePrincipalSignInLogs table', url: 'https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/aadserviceprincipalsigninlogs' },
    { title: 'Conditional Access for workload identities', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/workload-identity' },
  ],
});
