import type { Source } from '../model/result';

export interface Detection {
  /** What a match means, in one sentence. */
  finds: string;
  /** A KQL query for Microsoft Sentinel or a Log Analytics workspace. */
  query: string;
  /** Harmless causes, blind spots and what to tune. */
  watchFor: string;
  /** Logs and licences the query relies on. */
  needs: string;
  sources: Source[];
}

const tables = 'https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables';
export const signInLogs: Source = { title: 'SigninLogs table', url: `${tables}/signinlogs` };
export const nonInteractiveLogs: Source = {
  title: 'AADNonInteractiveUserSignInLogs table',
  url: `${tables}/aadnoninteractiveusersigninlogs`,
};
const riskTypes: Source = {
  title: 'Risk detections',
  url: 'https://learn.microsoft.com/en-us/entra/id-protection/concept-identity-protection-risks',
};
export const needsSignIns = 'Microsoft Entra sign-in logs.';
export const needsBothSignIns = 'Microsoft Entra sign-in logs, including non-interactive user sign-ins.';

export const passwordSpray: Detection = {
  finds: 'One IP address failing to sign in to many accounts within an hour.',
  query: `SigninLogs
| where TimeGenerated > ago(1d)
// 50126 is a wrong password. 50053 is a locked account or a blocked IP address.
| where ResultType in ("50126", "50053")
| summarize
    Accounts = dcount(UserPrincipalName),
    Attempts = count(),
    Examples = make_set(UserPrincipalName, 10)
    by IPAddress, Hour = bin(TimeGenerated, 1h)
| where Accounts >= 10
| order by Accounts desc`,
  watchFor: 'An office behind one IP address can look the same, so adjust the threshold. Sprays spread over many addresses will be missed.',
  needs: needsSignIns,
  sources: [
    signInLogs,
    { title: 'Password spray investigation', url: 'https://learn.microsoft.com/en-us/security/zero-trust/security-operations-playbook-password-spray' },
    { title: 'Sign-in error codes', url: 'https://learn.microsoft.com/en-us/entra/identity-platform/reference-error-codes' },
  ],
};

export const legacyAuthentication: Detection = {
  finds: 'Accounts that signed in with a legacy client in the last 30 days.',
  query: `union SigninLogs, AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(30d)
| where ResultType == "0"
| where isnotempty(ClientAppUsed)
| where ClientAppUsed !in~ ("Browser", "Mobile Apps and Desktop clients")
| summarize SignIns = count(), LastSeen = max(TimeGenerated)
    by UserPrincipalName, ClientAppUsed, AppDisplayName
| order by SignIns desc`,
  watchFor: 'Printers, scanners and old scripts often show up. Run this before you block legacy authentication, then again afterwards.',
  needs: needsBothSignIns,
  sources: [
    signInLogs,
    nonInteractiveLogs,
    { title: 'Block legacy authentication', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-legacy-authentication' },
  ],
};

export const adversaryInTheMiddle: Detection = {
  finds: 'Accounts that Microsoft has flagged for a phishing proxy or an unusual token.',
  query: `AADUserRiskEvents
| where TimeGenerated > ago(14d)
| where RiskEventType in ("attackerinTheMiddle", "anomalousToken")
| where RiskState == "atRisk"
| project DetectedDateTime, UserPrincipalName, RiskEventType, RiskLevel, IpAddress, Location
| order by DetectedDateTime desc`,
  watchFor: 'If it’s real, a password reset isn’t enough. Revoke the user’s sessions, then check for new inbox rules and MFA methods.',
  needs: 'Microsoft Entra risk logs and Entra ID P2.',
  sources: [{ title: 'AADUserRiskEvents table', url: `${tables}/aaduserriskevents` }, riskTypes],
};

export const tokenReplay: Detection = {
  finds: 'One sign-in session used from more than one country on the same day.',
  query: `union SigninLogs, AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(1d)
| where ResultType == "0"
| where isnotempty(SessionId) and isnotempty(Location)
| summarize
    Countries = make_set(Location),
    Addresses = make_set(IPAddress, 20),
    Apps = make_set(AppDisplayName, 20)
    by UserPrincipalName, SessionId
| where array_length(Countries) > 1`,
  watchFor: 'VPNs, travel and mobile networks cause harmless matches. An attacker in the same country won’t show up.',
  needs: needsBothSignIns,
  sources: [
    signInLogs,
    nonInteractiveLogs,
    { title: 'Token theft investigation', url: 'https://learn.microsoft.com/en-us/security/zero-trust/security-operations-playbook-token-theft' },
  ],
};

export const deviceCodePhishing: Detection = {
  finds: 'Every successful device code sign-in in the last 30 days.',
  query: `SigninLogs
| where TimeGenerated > ago(30d)
| where ResultType == "0"
| where AuthenticationProtocol == "deviceCode"
| project TimeGenerated, UserPrincipalName, AppDisplayName, ResourceDisplayName, IPAddress, Location
| order by TimeGenerated desc`,
  watchFor: 'Meeting room devices and command-line tools use this legitimately. Anything from an ordinary user needs a closer look.',
  needs: needsSignIns,
  sources: [
    signInLogs,
    { title: 'Authentication flows', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-authentication-flows' },
  ],
};

/** The Microsoft tools ConsentFix is known to abuse. */
export const toolsList = `let Tools = dynamic([
    "04b07795-8ddb-461a-bbee-02f9e1bf7b46", // Microsoft Azure CLI
    "1950a258-227b-4e31-a9cf-717495945fc2", // Microsoft Azure PowerShell
    "14d82eec-204b-4c2f-b7e8-296a70dab67e", // Microsoft Graph Command Line Tools
    "aebc6443-996d-45c2-90f0-388ff96faa56"  // Visual Studio Code
]);`;

export const signInCodeTheft: Detection = {
  finds: 'A command-line tool used by one person from more than one IP address in the same session.',
  query: `${toolsList}
union SigninLogs, AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(7d)
| where ResultType == "0"
| where AppId in (Tools)
| where isnotempty(SessionId)
| summarize
    Addresses = make_set(IPAddress, 20),
    Resources = make_set(ResourceDisplayName, 20),
    FirstSeen = min(TimeGenerated)
    by UserPrincipalName, AppDisplayName, SessionId
| where array_length(Addresses) > 1`,
  watchFor: 'VPNs and changing networks cause harmless matches, so start with people who have no reason to use these tools. Other Microsoft apps can be abused in the same way and won’t show up.',
  needs: needsBothSignIns,
  sources: [
    signInLogs,
    nonInteractiveLogs,
    { title: 'Defender alerts, including ConsentFix', url: 'https://learn.microsoft.com/en-us/defender-for-identity/alerts-xdr' },
  ],
};

/** Needs Microsoft Sentinel's user behaviour analytics, which fills IdentityInfo. */
export const adminsList = `let Admins = IdentityInfo
| where TimeGenerated > ago(14d)
| summarize arg_max(TimeGenerated, AssignedRoles) by AccountObjectId
| where tostring(AssignedRoles) has "Administrator";`;

export const adminCompromise: Detection = {
  finds: 'Admins signing in from an IP address they haven’t used in the previous two weeks.',
  query: `${adminsList}
let KnownAddresses = SigninLogs
| where TimeGenerated between (ago(15d) .. ago(1d))
| where ResultType == "0"
| distinct UserId, IPAddress;
SigninLogs
| where TimeGenerated > ago(1d)
| where ResultType == "0"
| join kind=inner Admins on $left.UserId == $right.AccountObjectId
| join kind=leftanti KnownAddresses on UserId, IPAddress
| project TimeGenerated, UserPrincipalName, AssignedRoles, AppDisplayName, IPAddress, Location, AuthenticationRequirement`,
  watchFor: 'Home broadband and mobile addresses change often. IdentityInfo lists built-in roles only, so custom roles are missed.',
  needs: 'Microsoft Entra sign-in logs, and Microsoft Sentinel with UEBA turned on.',
  sources: [
    signInLogs,
    { title: 'IdentityInfo table', url: 'https://learn.microsoft.com/en-us/azure/sentinel/ueba-reference#identityinfo-table' },
  ],
};

export const unmanagedDevice: Detection = {
  finds: 'Staff sign-ins from devices that are neither managed nor compliant.',
  query: `SigninLogs
| where TimeGenerated > ago(7d)
| where ResultType == "0" and UserType =~ "member"
| extend
    Managed = coalesce(tobool(DeviceDetail.isManaged), false),
    Compliant = coalesce(tobool(DeviceDetail.isCompliant), false)
| where not(Managed) and not(Compliant)
| summarize SignIns = count(), LastSeen = max(TimeGenerated)
    by UserPrincipalName, AppDisplayName, System = tostring(DeviceDetail.operatingSystem)
| order by SignIns desc`,
  watchFor: 'Some browsers don’t pass on device details, so a managed device can appear here. Use it to see who a device policy would affect.',
  needs: needsSignIns,
  sources: [
    signInLogs,
    { title: 'Device conditions', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-conditions' },
  ],
};

export const guestAccess: Detection = {
  finds: 'Guests who signed in without being asked for MFA.',
  query: `SigninLogs
| where TimeGenerated > ago(30d)
| where ResultType == "0" and UserType =~ "guest"
| where AuthenticationRequirement == "singleFactorAuthentication"
| summarize SignIns = count(), LastSeen = max(TimeGenerated), Apps = make_set(AppDisplayName, 20)
    by UserPrincipalName, HomeTenantId, CrossTenantAccessType
| order by SignIns desc`,
  watchFor: 'Look for partners you no longer work with. Remove guests who don’t need access.',
  needs: needsSignIns,
  sources: [
    signInLogs,
    { title: 'Conditional Access for external users', url: 'https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access' },
  ],
};

export const ownMfaMethod: Detection = {
  finds: 'MFA methods added from an IP address the user hasn’t signed in from in the previous two weeks.',
  query: `let KnownAddresses = SigninLogs
| where TimeGenerated between (ago(15d) .. ago(1d))
| where ResultType == "0"
| distinct UserId, IPAddress;
AuditLogs
| where TimeGenerated > ago(1d)
| where LoggedByService == "Authentication Methods"
| where OperationName startswith "User registered security info"
| where Result =~ "success"
| extend
    UserId = tostring(InitiatedBy.user.id),
    User = tostring(InitiatedBy.user.userPrincipalName),
    IPAddress = tostring(InitiatedBy.user.ipAddress)
| join kind=leftanti KnownAddresses on UserId, IPAddress
| project TimeGenerated, User, IPAddress, ResultDescription
| order by TimeGenerated desc`,
  watchFor: 'New starters always show up, so check them against your joiners list. For anyone else, ask the user whether they added it.',
  needs: 'Microsoft Entra audit logs and sign-in logs.',
  sources: [
    { title: 'AuditLogs table', url: `${tables}/auditlogs` },
    signInLogs,
    { title: 'Security info audit events', url: 'https://learn.microsoft.com/en-us/entra/identity/authentication/howto-registration-mfa-sspr-combined-troubleshoot' },
  ],
};

export const ownDevice: Detection = {
  finds: 'Devices registered or joined without MFA in the last 30 days.',
  query: `SigninLogs
| where TimeGenerated > ago(30d)
| where ResultType == "0"
| where ResourceDisplayName == "Device Registration Service"
| where AuthenticationRequirement == "singleFactorAuthentication"
| project TimeGenerated, UserPrincipalName, IPAddress, Location, AppDisplayName
| order by TimeGenerated desc`,
  watchFor: 'New laptops and phones appear here if you don’t ask for MFA yet. Check that each user recognises the device.',
  needs: needsSignIns,
  sources: [
    signInLogs,
    { title: 'Security operations for devices', url: 'https://learn.microsoft.com/en-us/entra/architecture/security-operations-devices' },
  ],
};

export const phishedDevice: Detection = {
  finds: 'Users refused for not having a managed device, who then added a device within a day.',
  query: `let Refused = SigninLogs
| where TimeGenerated > ago(30d)
// 53000 means the device isn't compliant. 53001 means it isn't domain joined.
| where ResultType in ("53000", "53001")
| project UserId, RefusedAt = TimeGenerated, RefusedIP = IPAddress, RefusedApp = AppDisplayName;
SigninLogs
| where TimeGenerated > ago(30d)
| where ResultType == "0"
| where ResourceDisplayName == "Device Registration Service"
| project UserId, UserPrincipalName, AddedAt = TimeGenerated, AddedIP = IPAddress, Location, AuthenticationRequirement
| join kind=inner Refused on UserId
| where AddedAt between (RefusedAt .. (RefusedAt + 1d))
| summarize Refusals = count(), FirstRefused = min(RefusedAt), RefusedIPs = make_set(RefusedIP, 10), RefusedApps = make_set(RefusedApp, 10)
    by UserPrincipalName, AddedAt, AddedIP, Location, AuthenticationRequirement
| order by AddedAt desc`,
  watchFor: 'Someone setting up a new laptop or phone looks the same, so ask the user. An address or country they don’t normally use is the strongest sign. MFA being met doesn’t clear it, because the fake page passes it along.',
  needs: needsSignIns,
  sources: [
    signInLogs,
    { title: 'Conditional Access error codes', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/troubleshoot-conditional-access' },
    { title: 'Security operations for devices', url: 'https://learn.microsoft.com/en-us/entra/architecture/security-operations-devices' },
  ],
};

export const stolenAppSecret: Detection = {
  finds: 'Apps signing in from an IP address they haven’t used in the previous two weeks.',
  query: `let KnownAddresses = AADServicePrincipalSignInLogs
| where TimeGenerated between (ago(15d) .. ago(1d))
| where ResultType == "0"
| distinct ServicePrincipalId, IPAddress;
AADServicePrincipalSignInLogs
| where TimeGenerated > ago(1d)
| where ResultType == "0"
| join kind=leftanti KnownAddresses on ServicePrincipalId, IPAddress
| summarize SignIns = count(), Resources = make_set(ResourceDisplayName, 20)
    by ServicePrincipalName, ServicePrincipalId, IPAddress, Location, ServicePrincipalCredentialKeyId
| order by SignIns desc`,
  watchFor: 'Cloud services change address often, so start with the apps that have the most access. If one is real, remove the secret as well as blocking the app.',
  needs: 'Microsoft Entra service principal sign-in logs, which you have to turn on separately.',
  sources: [
    { title: 'AADServicePrincipalSignInLogs table', url: `${tables}/aadserviceprincipalsigninlogs` },
    { title: 'Conditional Access for workload identities', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/workload-identity' },
  ],
};

/** Not an attack. It finds the accounts a policy export can't name. */
export const serviceAccounts: Detection = {
  finds: 'User accounts that were never asked for MFA in the last 30 days, busiest first.',
  query: `union SigninLogs, AADNonInteractiveUserSignInLogs
| where TimeGenerated > ago(30d)
| where ResultType == "0"
| where UserType !~ "Guest"
| summarize
    UserPrincipalName = take_any(UserPrincipalName),
    DaysSeen = dcount(bin(TimeGenerated, 1d)),
    SignIns = count(),
    AskedForMfa = countif(AuthenticationRequirement == "multiFactorAuthentication"),
    NoPolicyApplied = countif(ConditionalAccessStatus == "notApplied"),
    // ropc means an app sent the password itself, as scripts do.
    PasswordSentByApp = countif(AuthenticationProtocol == "ropc"),
    Addresses = dcount(IPAddress),
    Apps = make_set(AppDisplayName, 5)
    by UserId
| where AskedForMfa == 0
| project-away AskedForMfa
| order by DaysSeen desc, SignIns desc`,
  watchFor: 'People show up too if nothing asks them for MFA, or if it was met earlier. Look for few apps and addresses, activity every day including weekends, or passwords sent by an app. Accounts that only run every few months will be missed. Service principals aren’t here, as only policies aimed at them apply.',
  needs: 'Microsoft Entra sign-in logs, including non-interactive user sign-ins, already collected for 30 days. Without a workspace, Entra keeps 30 days with P1 or P2, and 7 days without.',
  sources: [
    signInLogs,
    nonInteractiveLogs,
    { title: 'Service accounts and Conditional Access', url: 'https://learn.microsoft.com/en-us/entra/identity/conditional-access/plan-conditional-access#user-exclusions' },
    { title: 'Reading MFA in the sign-in logs', url: 'https://learn.microsoft.com/en-us/entra/identity/authentication/howto-mfa-reporting' },
    { title: 'How long Entra keeps logs', url: 'https://learn.microsoft.com/en-us/entra/identity/monitoring-health/reference-reports-data-retention' },
  ],
};
