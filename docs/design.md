# Design record

What CA Attack View is meant to do, how each result is reached, and why. The research was done on 23, 24 and 31 December 2026 against live Microsoft Learn pages and MITRE ATT&CK 20.2. Each rule in `src/rules` lists its own sources and the date they were last checked.

## The question

Given these Conditional Access policies, which attacks still work?

It would be a failure if the tool:
- said "Blocked" when the export can't prove it
- became another generic best-practice checklist
- let any tenant data leave the browser

A sign-in simulator and a client report were also considered. The first overlaps with Microsoft's What If tool, and the second with existing products.

**Out of scope:** a live tenant connection, claims about individual users, automatic fixes, accounts and saved data.

## How it fits together

Policy JSON → checked → a simple policy model → each attack's rule → results → page

A rule is a function that takes policies and returns one result. It never touches the page, so it can be tested by itself. Policy names are untrusted, and are only ever shown as text.

## How results are decided

| Decision | Why |
|---|---|
| Only policies that are on count | Report-only and disabled policies stop nothing, though the report names them |
| Partial says why: "exclusions only" or "coverage gap" | Microsoft says to [exclude emergency accounts](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access), so a well-run tenant is often Partial. Without a reason it would look like a weak one |
| An exclusion doesn't count if another policy that's on covers it | All matching policies apply together. The exclusion is still shown |
| A policy for one group gives Can't tell | The group could be empty or hold everyone |
| With OR, the weakest option is judged. With AND, one strong control is enough | The attacker takes the easiest route |
| Authentication strengths are judged by their allowed methods, never their name | Admins can create their own |
| An unrecognised condition gives Can't tell | It might narrow the policy |
| "Gets through" means no Conditional Access policy stops it | The attack could still fail for another reason |

### What every rule checks

| Check | Fields |
|---|---|
| Is it on? | `state`: only `enabled` counts |
| Who? | `conditions.users`, include and exclude, for users, groups, roles and guests |
| Which apps? | `conditions.applications`, include and exclude, plus `applicationFilter` |
| Is it narrowed? | `clientAppTypes`, `platforms`, `locations`, `devices`, `signInRiskLevels`, `userRiskLevels`, `insiderRiskLevels`, `authenticationFlows` |
| What does it demand? | `grantControls`, including `operator` |

**The export never shows:** group members, who holds a role, what a named location contains, per-user MFA, which MFA methods people have registered, or which accounts are service accounts.

**Optional extra files:** the report can also read [named locations](https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-namedlocations?view=graph-rest-1.0) and [authentication strengths](https://learn.microsoft.com/en-us/graph/api/authenticationstrengthroot-list-policies?view=graph-rest-1.0). Without them, every result stays as the policy export alone gives it. A location known only by its ID could stand for [every country](https://learn.microsoft.com/en-us/graph/api/resources/countrynamedlocation?view=graph-rest-1.0), so a policy that relies on one is Can't tell. If the file shows that a policy leaves out every country, it counts as no help. "All trusted locations" stays Partial, because only [IP ranges an admin has marked](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-assignment-network#trusted-locations) count as trusted. The report says it relies on that. The rules never guess how two places relate: an IP range isn't matched to a country, GPS countries aren't matched to IP ones, and "All trusted locations" may include MFA trusted IPs that the file doesn't list.

**The optional groups file** holds each group's name and number of users, and never who they are. Only a count of zero changes a result:

| What the file shows | What the rules do |
|---|---|
| Every group a policy applies to is empty, and it names nobody else | It protects nobody, so it doesn't count. The result says why |
| Some groups are empty | Those are ignored. Everyone else the policy names still counts |
| A group has users | Still Can't tell. A count doesn't say who they are |
| A count is missing or couldn't be read | Still Can't tell |
| An excluded group is empty | Still Partial. Someone could join it at any time |

Conditional Access [applies to nested groups](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-users-groups), so the script counts users through [transitive members](https://learn.microsoft.com/en-us/graph/api/group-list-transitivemembers?view=graph-rest-1.0), guests included. Devices and the nested groups themselves aren't counted. Dynamic groups are counted as they stand. Groups with hidden membership get no count, because reading their members needs another permission. People who can activate membership through Privileged Identity Management [aren't members until they do](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/groups-role-settings), so the report says an empty group may not stay empty.

Sources: [policy](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesspolicy?view=graph-rest-1.0), [conditions](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessconditionset?view=graph-rest-1.0), [users](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessusers?view=graph-rest-1.0), [apps](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessapplications?view=graph-rest-1.0), [grant controls](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessgrantcontrols?view=graph-rest-1.0)

## What stops each attack

ATT&CK mappings are a judgement. The IDs and names were checked against MITRE's published data.

| Attack | ATT&CK | What stops it |
|---|---|---|
| Password spray | T1110.003 | MFA, a managed device or a block, for all users and apps |
| Legacy authentication | T1078.004 | A block, or any control legacy clients can't meet |
| Adversary-in-the-middle phishing | T1557, T1539 | Phishing-resistant methods only, a managed device or a block |
| Stolen token replay | T1550.004, T1550.001 | Token protection or a location block, both Partial at best. Only blocking every sign-in gives Blocked |
| Device code phishing | T1566.002, T1528 | A block that covers the device code flow |
| Sign-in code theft (ConsentFix) | T1566.002, T1528 | A block |
| Admin account compromise | T1078.004 | The same as adversary-in-the-middle, across Microsoft's 14 recommended roles |
| Unmanaged device access | T1078.004 | A compliant or hybrid joined device, or a block |
| Guest access | T1199, T1078.004 | MFA, a managed device or a block, for all six guest types |
| Attacker adds their own MFA method | T1098.005, T1556.006 | MFA on the "Register security information" action, a managed device or a block |
| Attacker adds their own device | T1098.005 | MFA on the "Register or join devices" action |
| Phishing, then adding a device | T1557, T1098.005 | Phishing-resistant MFA on the "Register or join devices" action. A managed device for all apps gives Can't tell |
| Stolen app secret | T1552.001, T1078.004 | A block that covers the tenant's own apps |

### Evidence and traps

1. **Password spray.** Conditional Access runs [after the first factor](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-legacy-authentication), so the attacker can still learn that a password is right. The tool only claims to stop a guessed password being used. Control: [MFA for all users](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-mfa-strength).
2. **Legacy authentication.** A block isn't the only answer. Microsoft says legacy sign-ins are also [blocked by grant controls such as MFA or a compliant device](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-conditions#client-apps), because those clients can't meet them. The attack is also shrinking: Exchange Online has [removed Basic authentication](https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online) for everything except SMTP AUTH, which [starts being switched off by default in late January 2027](https://techcommunity.microsoft.com/blog/exchange/reminder-smtp-auth-basic-authentication-will-be-disabled-by-default-soon/4583078).
3. **Adversary-in-the-middle.** Test the allowed methods, never the strength's name, because admins can build custom ones. The resistant values are `fido2`, `windowsHelloForBusiness` and `x509CertificateMultiFactor`. "MFA **or** compliant device" fails, because the attacker takes the easier route. Sources: [strengths](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths), [compliant device](https://learn.microsoft.com/en-us/entra/identity/devices/protecting-tokens-microsoft-entra-id).
4. **Token replay.** Token protection covers [certain native apps, platforms and services](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection), with browser support limited to a preview, so it earns Partial at best. Microsoft's own sources also disagree on the field: the [v1.0 page](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesssessioncontrols?view=graph-rest-1.0) omits it, the [beta page](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesssessioncontrols?view=graph-rest-beta) lists it, and Microsoft's v1.0 TypeScript types include it. If the field is missing, return Can't tell.
5. **Device code phishing.** MFA doesn't help, because the victim completes it on the real Microsoft page. Microsoft recommends [blocking the flow wherever possible](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-authentication-flows). Its [Teams devices guidance](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-teams-devices-device-code-flow) also excludes the Device Registration Service app.
6. **Admin compromise.** Roles and limits: [phishing-resistant MFA for admins](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-admin-phish-resistant-mfa). Microsoft separately [enforces MFA on its admin portals](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication), even for break-glass accounts. That isn't in the export.
7. **Guests.** "All users" [includes B2B guests](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-users-groups). Authentication strengths [only work for guests who sign in with Microsoft Entra ID](https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access), not email passcode or Google guests.
8. **Attacker adds their own MFA method or device.** Two attacks with two different controls, so each has its own rule. Sources: [security info](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-security-info-registration), [device registration](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-device-registration). These policies often exclude trusted locations, which makes them Partial. MFA for all apps doesn't count for either attack: it sends an attacker with a password to the page where a method is added, and Microsoft says registering a device needs [a policy of its own](https://learn.microsoft.com/en-us/windows-365/link/conditional-access-policies).
9. **Sign-in code theft (ConsentFix).** The victim signs in on Microsoft's real page and is tricked into handing over the code. No Conditional Access setting blocks this flow by itself. A location block limits where the code works, so it earns Partial at best. The main fix, "Assignment required" on tools such as Azure CLI, sits outside Conditional Access, and the report says so.
10. **Stolen app secret.** Policies for users don't apply to an app signing in as itself, and apps can't do MFA. A block, usually by location, is [the only control](https://learn.microsoft.com/en-us/entra/identity/conditional-access/workload-identity), and it needs a Workload Identities licence.
11. **Unmanaged device access.** Only a block or a compliant or hybrid joined device counts. App-enforced restrictions depend on [SharePoint](https://learn.microsoft.com/en-us/sharepoint/control-access-from-unmanaged-devices) and Exchange settings the export doesn't hold, so they give Can't tell.
12. **Phishing, then adding a device.** This follows adversary-in-the-middle phishing in a tenant that needs a managed device. The phished sign-in can't reach apps, so the attacker uses it to add a device. The results were agreed before the rule was written:

| Policies that are on, for all users | Result |
|---|---|
| Phishing-resistant MFA on the action | Blocked, or Partial with exclusions |
| A managed device or a block for all apps, without the policy above | Can't tell, unless the policy certainly leaves some users, platforms or clients open, which gives Gets through. Intune decides whether the new device could enrol and count as compliant, and [requiring a compliant device doesn't stop enrolment](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-alt-all-users-compliant-hybrid-or-mfa) |
| Neither, "managed device **or** MFA", or only ordinary MFA on the action | Gets through |

That ordinary MFA on the action can be relayed is inferred from how this phishing works. Microsoft doesn't say it about adding a device. The action [only offers MFA and authentication strengths, and doesn't support Windows Hello or device-bound passkeys](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-cloud-apps#user-actions), so the tool doesn't suggest a ready-made policy for it. Intune can block personal devices from enrolling, but Microsoft says enrolment restrictions [aren't security features](https://learn.microsoft.com/en-us/intune/device-enrollment/restrictions), so the report doesn't present that as a fix.

A separate row was chosen over notes on the two existing attacks, because ordinary MFA stops a stolen password but not live phishing.

## The first rule's expected results

Legacy authentication was built first, end to end. These ten results were agreed before its rule was written, and `legacy-authentication.test.ts` checks them.

"Full block" means on, all users, all apps, both legacy client types, and `block`.

| Case | Policies | Expected |
|---|---|---|
| 1 | Full block, no exclusions | Blocked |
| 2 | Full block, disabled | Gets through |
| 3 | Full block, report-only | Gets through, naming the policy |
| 4 | Full block, one group excluded | Partial: exclusions only |
| 5 | Case 4, plus MFA for all users and apps with no exclusions | Blocked |
| 6 | MFA for all users, apps and client types, with no legacy block | Blocked |
| 7 | Block covers `other` but not `exchangeActiveSync` | Partial: coverage gap |
| 8 | Two policies, each blocking one legacy client type | Blocked |
| 9 | Full block, but for one group only | Can't tell |
| 10 | Full block, with an unrecognised condition | Can't tell |

## Stack

| | A. No UI framework | **B. Svelte 5 (chosen)** | C. React |
|---|---|---|---|
| Speed | Least code to load | Very light: the starter page is about 11 kB compressed | Heavier runtime |
| Rich, custom interface | All by hand | Components, animation and scoped styles built in | Biggest choice of ready-made parts |
| Ease of reading | Good at first, messy as it grows | Close to plain HTML, CSS and JavaScript | More concepts to learn |
| Untrusted text | You must remember to escape it | Escaped by default | Escaped by default |

All three use Vite to build, TypeScript to catch misspelt policy fields, and Vitest for tests.

Svelte was chosen for the interface it allows at a small size. The rules are plain TypeScript and never touch it. TypeScript stays on version 6, because Svelte's type checker only has experimental support for version 7.

## Privacy

- The site's security policy includes `connect-src 'none'`, which visitors can inspect. It stops background uploads to anywhere. It doesn't stop the page asking its own site for a file.
- Opened reports are counted that way: one blank image at a fixed address, with nothing from the export. The visitor can turn it off.
- Cloudflare counts visits in front of the site, so the page sends nothing for that.

## Still to check in a lab tenant

Microsoft Learn doesn't settle these:
- Does a v1.0 export include `secureSignInSession` when token protection is on?
- Does requiring a compliant device stop device code phishing? Learn only says the managed-device control [isn't supported with that flow](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-grant#require-microsoft-entra-hybrid-joined-device). Until it's tested, the result is Can't tell.
- Does a compliant-device policy for all apps protect adding an MFA method? The rule assumes it does.
- Does MFA for all apps leave registering a device unprotected? The rule assumes it does.
- Which phishing-resistant methods work for the "Register or join devices" action, and does requiring them stop a relayed sign-in?
