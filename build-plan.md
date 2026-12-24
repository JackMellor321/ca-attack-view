# CA Attack View: build plan

Researched 23 December 2026 against live Microsoft Learn pages and MITRE ATT&CK 20.2. Jack delegated the stack and the ten expected results to Claude the same day.

**Changes since this plan was written**
- Jack chose for Claude to write all eight rules, so the owners in section 4 no longer apply.
- All eight original attacks are built, including "Unmanaged device access". Attacks 9 to 11 were added later at Jack's request: an attacker adding their own MFA method, an attacker adding their own device, and a stolen app secret. Attack 12, sign-in code theft (ConsentFix), was added on 24 December 2026 when Jack asked for more development.
- Jack asked for visits to be counted. Cloudflare counts them in front of the site, so the page sends nothing for that.
- Jack also asked for opened reports to be counted. The page asks its own site for one blank image at a fixed address, with nothing from the export, and the visitor can turn that off. This is the one exception to the no analytics rule.

**Summary**
- Stack: Svelte 5, Vite, TypeScript and Vitest.
- Attack list: keep seven, two of them reframed. Swap "Unmanaged device access" for "Attacker registers their own MFA method or device".
- Biggest design problem: a well-run tenant can never score Blocked, because Microsoft recommends the exclusions that force Partial.
- Scope: put four attacks online first, then add the rest.

## 1. Tech stack

| | A. No UI framework | **B. Svelte 5 (chosen)** | C. React |
|---|---|---|---|
| Speed | Least code to load | Very light: the starter page is about 11 kB compressed | Heavier runtime |
| Rich, custom interface | All by hand | Components, animation and scoped styles built in | Biggest choice of ready-made parts |
| Ease of reading | Good at first, messy as it grows | Close to plain HTML, CSS and JavaScript | More concepts to learn |
| Untrusted text | You must remember to escape it | Escaped by default | Escaped by default |

All three use Vite to build, TypeScript to catch misspelt policy fields, and Vitest for tests.

**Why B:** Jack asked for the best looks, speed, customisability and functionality in something he can still run. That changed the first pick, which had no framework. The rules stay plain TypeScript and never touch Svelte.

- TypeScript stays on version 6, because Svelte's type checker only has experimental support for version 7.
- Vitest 5 needs Node 22.12 or later in the 22 line, or Node 24.
- Types disappear at build time, so uploaded JSON still needs checking in the browser.
- nginx on the Pi only serves the built folder. Node isn't needed there.

## 2. Attack list

ATT&CK mappings are my judgement. IDs and names were checked against MITRE's published data.

### Checks every rule shares

| Check | Fields |
|---|---|
| Is it on? | `state`: only `enabled` counts |
| Who? | `conditions.users`, include and exclude, for users, groups, roles and guests |
| Which apps? | `conditions.applications`, include and exclude, plus `applicationFilter` |
| Is it narrowed? | `clientAppTypes`, `platforms`, `locations`, `devices`, `signInRiskLevels`, `userRiskLevels`, `insiderRiskLevels`, `authenticationFlows` |
| What does it demand? | `grantControls`, including `operator` |

**The export never shows:** group members, who holds a role, what a named location contains, per-user MFA, or which MFA methods people have registered.

**Optional extra files (agreed 24 December 2026):** the report can also read [named locations](https://learn.microsoft.com/en-us/graph/api/conditionalaccessroot-list-namedlocations?view=graph-rest-1.0) and [authentication strengths](https://learn.microsoft.com/en-us/graph/api/authenticationstrengthroot-list-policies?view=graph-rest-1.0). Without them, every result stays as the policy export alone gives it. The rules never guess how two places relate: an IP range isn't matched to a country, GPS countries aren't matched to IP ones, and "All trusted locations" may include MFA trusted IPs that the file doesn't list.

Sources: [policy](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesspolicy?view=graph-rest-1.0), [conditions](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessconditionset?view=graph-rest-1.0), [users](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessusers?view=graph-rest-1.0), [apps](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessapplications?view=graph-rest-1.0), [grant controls](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccessgrantcontrols?view=graph-rest-1.0)

### The eight attacks

| # | Attack | Verdict | ATT&CK | What stops it, and the extra fields | What the export can't tell us |
|---|---|---|---|---|---|
| 1 | Password spray | Keep | T1110.003 Password Spraying | `mfa` or an `authenticationStrength` for all users and apps | Whether a user has registered MFA yet. If not, the attacker may register first (attack 8) |
| 2 | Legacy authentication | Keep, widen the rule | T1078.004 Cloud Accounts | `clientAppTypes` covering `exchangeActiveSync` and `other`, with `block`, **or** a control legacy clients can't meet | Whether SMTP AUTH is still on, and which accounts use it |
| 3 | Adversary-in-the-middle phishing | Keep | T1557 Adversary-in-the-Middle, T1539 Steal Web Session Cookie | Every method in `authenticationStrength.allowedCombinations` is phishing-resistant, or `compliantDevice` / `domainJoinedDevice` | How strict the Intune compliance policies are |
| 4 | Stolen token replay | Keep, cap at Partial, build last | T1550.004 Web Session Cookie, T1550.001 Application Access Token | `sessionControls.secureSignInSession` | Which devices and app versions support token protection |
| 5 | Device code phishing | Keep | T1566.002 Spearphishing Link, T1528 Steal Application Access Token | `authenticationFlows.transferMethods` includes `deviceCodeFlow`, with `block` | Whether excluded accounts are really Teams or shared devices |
| 6 | Admin account compromise | Keep | T1078.004 Cloud Accounts | `includeRoles` against Microsoft's 14 recommended roles, plus the strength test from attack 3 | Who holds each role. Custom roles and roles scoped to an administrative unit aren't enforced |
| 7 | Compromised guest or partner account | Reframe "Guest access" | T1199 Trusted Relationship, T1078.004 | MFA covering all six types in `guestOrExternalUserTypes`, and `externalTenants` | Whether you trust the guest's home-tenant MFA or device claims |
| 8 | Attacker registers their own MFA method or device | **Swap in** | T1556.006 Multi-Factor Authentication, T1098.005 Device Registration | `includeUserActions` with `urn:user:registersecurityinfo` and `urn:user:registerdevice` | The tenant-wide device setting that also requires MFA to join |

### Evidence and traps

1. **Password spray.** Conditional Access runs [after the first factor](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-legacy-authentication), so the attacker can still learn that a password is right. Say "use of a guessed password". Control: [MFA for all users](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-mfa-strength).
2. **Legacy authentication.** The design only looks for a block. Microsoft says legacy sign-ins are also [blocked by grant controls such as MFA or a compliant device](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-conditions#client-apps), because those clients can't meet them. The attack is also shrinking: Exchange Online has [removed Basic authentication](https://learn.microsoft.com/en-us/exchange/clients-and-mobile-in-exchange-online/deprecation-of-basic-authentication-exchange-online) for everything except SMTP AUTH, which [starts being switched off by default in late January 2027](https://techcommunity.microsoft.com/blog/exchange/reminder-smtp-auth-basic-authentication-will-be-disabled-by-default-soon/4583078).
3. **Adversary-in-the-middle.** Test the allowed methods, never the strength's name, because admins can build custom ones. The resistant values are `fido2`, `windowsHelloForBusiness` and `x509CertificateMultiFactor`. "MFA **or** compliant device" fails, because the attacker takes the easier route. Sources: [strengths](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-authentication-strengths), [compliant device](https://learn.microsoft.com/en-us/entra/identity/devices/protecting-tokens-microsoft-entra-id).
4. **Token replay.** Token protection covers [certain native apps, platforms and services](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection), with browser support limited to a preview, so Blocked is never honest. Microsoft's own sources also disagree on the field: the [v1.0 page](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesssessioncontrols?view=graph-rest-1.0) omits it, the [beta page](https://learn.microsoft.com/en-us/graph/api/resources/conditionalaccesssessioncontrols?view=graph-rest-beta) lists it, and Microsoft's v1.0 TypeScript types include it. If the field is missing, return Can't tell.
5. **Device code phishing.** MFA doesn't help, because the victim completes it on the real Microsoft page. Microsoft recommends [blocking the flow wherever possible](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-block-authentication-flows). Its [Teams devices guidance](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-teams-devices-device-code-flow) also excludes the Device Registration Service app, so explain that exclusion.
6. **Admin compromise.** Roles and limits: [phishing-resistant MFA for admins](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-admin-phish-resistant-mfa). Microsoft separately [enforces MFA on its admin portals](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication), even for break-glass accounts. That isn't in the export.
7. **Guests.** "All users" [includes B2B guests](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-users-groups). Authentication strengths [only work for guests who sign in with Microsoft Entra ID](https://learn.microsoft.com/en-us/entra/external-id/authentication-conditional-access), not email passcode or Google guests.
8. **Rogue registration.** Sources: [security info](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-security-info-registration), [device registration](https://learn.microsoft.com/en-us/entra/identity/conditional-access/policy-all-users-device-registration). These policies often exclude trusted locations, which makes them Partial. All-resources policies can also reach registration, so check [how the two interact](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-cloud-apps#user-actions) before writing this rule.

**Why swap out "Unmanaged device access"?** It describes a circumstance, not an attack, and its main control is already tested in attack 3. Its other control, app-enforced restrictions, depends on [SharePoint](https://learn.microsoft.com/en-us/sharepoint/control-access-from-unmanaged-devices) and Exchange settings the export doesn't hold.

## 3. Problems in the design

### Wrong

| Problem | Suggested fix |
|---|---|
| **Good tenants never score Blocked.** Microsoft says to [exclude emergency accounts](https://learn.microsoft.com/en-us/entra/identity/role-based-access-control/security-emergency-access) from policies that block or restrict sign-in. Any exclusion means Partial, so the strong sample looks much like the weak one | Keep the rule, but make Partial say why: "exclusions only" or "coverage gap" |
| **Exclusions are judged per policy.** An account excluded from one policy may be fully covered by another | Apply the exclusion rule only where no other enabled policy closes the gap. Agreed as case 5 below, which narrows the hard rule |
| **A group-only policy reads as Partial.** The group could be empty or hold everyone | Return Can't tell and name the group ID |
| **AND/OR is never mentioned.** "MFA or compliant device" and "MFA and compliant device" give different answers | With `OR`, judge the weakest option. With `AND`, one strong control is enough |

### Missing

| Gap | Suggested fix |
|---|---|
| Conditions that quietly narrow a policy, such as trusted locations or risk levels | One shared "is this policy narrowed?" check, used by every rule |
| Input shapes: Graph wraps policies in `value` and may split long lists with `@odata.nextLink`. PowerShell exports usually use different capitalisation | Accept the Graph shape, warn if there is a next page, and explain any rejection |
| Policies for service principals and agents | List them as "not assessed" |
| Rules go stale. Three relevant behaviours changed in 2026: [app exclusions](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-enforcement-resource-exclusions), [approved client apps](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-grant#require-approved-client-app) and [device code in security defaults](https://learn.microsoft.com/en-us/entra/fundamentals/security-defaults) | Give every rule a "last checked" date and show it |
| Proof that data stays in the browser | An nginx content security policy with `connect-src 'none'`, which visitors can inspect. It stops background uploads to anywhere. It doesn't stop the page asking its own site for a file, which is how reports are counted |
| A sharper security defaults note. They [can't run alongside enabled policies](https://learn.microsoft.com/en-us/microsoft-365/enterprise/microsoft-365-secure-sign-in?view=o365-worldwide#mfa) | If any policy is enabled, say defaults are off. If none are, warn that defaults may be protecting the tenant |

"Gets through" should therefore mean "no Conditional Access policy stops it", not "the attack will succeed".

### Too ambitious

- **Hosting comes last.** Move it into step 1, so there is a live link early.
- **Eight attacks and three samples before launch.** Launch after step 2 with legacy authentication, password spray, device code and admin compromise.
- **KQL for everything.** Write it only for attacks that are live.

## 4. Build step 1: legacy authentication end to end

| # | Task | Owner | Done when |
|---|---|---|---|
| 1 | Decide how Partial works (section 5) | Jack | Done, 23 December 2026 |
| 2 | Create the project, test runner and folders | Claude | Done |
| 3 | Write the result and policy types | Claude | Written. You can explain each field |
| 4 | Confirm or correct the expected results below | Jack | Done: delegated to Claude and accepted as written |
| 5 | Build a fictional SME tenant and a small test-policy helper | Claude | Done |
| 6 | Validate uploaded JSON | Claude | Bad input gives a clear message and loads nothing |
| 7 | Rule, part 1: cases 1 to 3 | Jack | Those tests pass |
| 8 | Rule, part 2: exclusions, cases 4 and 5 | Jack | Those tests pass |
| 9 | Rule, part 3: other controls and combined policies, cases 6 to 8 | Jack | Those tests pass |
| 10 | Rule, part 4: Can't tell, cases 9 and 10 | Jack | All ten pass |
| 11 | Review the rule and try to break it | Claude | Every weak spot has a test |
| 12 | Build a plain page: upload, paste, sample, result, detail | Claude | The sample shows its expected result |
| 13 | Test a policy named with HTML in it | Claude | It shows as plain text |
| 14 | Write the nginx config | Claude | The security policy blocks outside requests |
| 15 | Deploy to the Pi | Jack | The page loads on mellorsec.co.uk |

You write each test before the rule code that passes it.

### Expected results

"Full block" means enabled, all users, all apps, both legacy client types, and `block`.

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

### Check in a lab tenant

Learn doesn't settle these:
- Does a v1.0 export include `secureSignInSession` when token protection is on?
- Does requiring a compliant device stop device code phishing? Learn only says the managed-device control [isn't supported with that flow](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-grant#require-microsoft-entra-hybrid-joined-device). Until tested, don't count it as protection.

## 5. Decided: how Partial works

Jack chose this on 23 December 2026: a policy whose only gap is an exclusion stays Partial, and every Partial result carries a reason, either "exclusions only" or "coverage gap".
