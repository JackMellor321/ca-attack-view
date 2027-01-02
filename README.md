# CA Attack View

[![Checks](https://github.com/JackMellor321/ca-attack-view/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JackMellor321/ca-attack-view/actions/workflows/ci.yml)

**Given your Conditional Access policies, which attacks still work?**

CA Attack View reads a Microsoft Entra Conditional Access policy export and shows which of 13 common attacks the policies stop, which get through, and why. It runs in the browser, and the export is never sent anywhere.

**[Open the site](https://attack-view.mellorsec.co.uk/)**, or go straight to a fictional tenant: [weak](https://attack-view.mellorsec.co.uk/?sample=weak), [typical](https://attack-view.mellorsec.co.uk/?sample=typical), [strong](https://attack-view.mellorsec.co.uk/?sample=strong) or [a before and after](https://attack-view.mellorsec.co.uk/?sample=comparison).

Add `attack` and an attack's id from `src/attacks/catalogue.ts` to open a report at that attack, such as `?attack=device-code-phishing` or `?sample=typical&attack=device-code-phishing`.

![The attack list for the typical sample tenant. Most attacks get through, one can't be judged from the export, and the rest are partly stopped.](docs/report.png)

## Why it starts from attacks

Most Conditional Access tools compare a tenant with a list of recommended policies. This one starts from what an attacker does, then works out whether any policy stands in the way.

That changes the answers. Requiring MFA for everyone passes most checklists, but it doesn't stop a phishing page that relays the sign-in, or device code phishing, where the victim completes the MFA prompt for the attacker.

The attacks are password spray, legacy authentication, adversary-in-the-middle phishing, stolen token replay, device code phishing, sign-in code theft (ConsentFix), admin account compromise, unmanaged devices, guest access, an attacker adding their own MFA method, an attacker adding their own device, phishing followed by adding a device, and stolen app secrets.

## What a report gives you

- **A result for each attack**, with the policies behind it, every exclusion, what to change and what the export can't prove. Each links to its Microsoft Learn sources and has two KQL queries: one for finding the attack in the logs, and one for counting how often each policy applied to the sign-ins it uses.
- **The best next change:** the policy you already have but haven't turned on that would stop the most attacks.
- **New policies** for the remaining gaps, as JSON that is always set to report-only.
- **A trial mode** that shows what would change if you switched a policy on or off. It never touches your tenant.
- **A comparison** of two exports, showing which policy changes caused each new result. It includes a PowerShell script for saving a dated export every week.
- **A printable report** and a plain summary for someone who doesn't work in security.

## What the results mean

| Result | Meaning |
|---|---|
| Gets through | No policy that is turned on stops it |
| Can't tell | The answer depends on something the export leaves out |
| Partial | Stopped for some, but there's an exclusion or a gap |
| Blocked | Stopped for everyone the attack targets, with no exclusions left open |

These describe Conditional Access policies only. "Gets through" doesn't mean the attack would succeed, and "Blocked" doesn't mean the tenant is safe.

## Design decisions

- **It never guesses.** A policy aimed at one group gives "Can't tell", because an export holds group IDs and not members. The one exception is a group that an optional file shows is empty, which protects nobody.
- **Report-only and disabled policies never count** as protection.
- **Exclusions always show**, including emergency access accounts. One leaves a result at Partial unless another policy covers the gap.
- **Policies are judged together.** Two policies that each cover half an attack can add up to Blocked. Where a policy accepts "MFA or a compliant device", the attacker is assumed to pick the easier one.
- **The export is untrusted input.** Its shape is checked before use, and its values are only ever shown as text. The site's security policy also refuses background uploads (`connect-src 'none'`).

[docs/design.md](docs/design.md) has the reasoning, the control that stops each attack, and what still needs a lab test.

## How the rules are tested

- Every rule has tests for passing, failing, report-only, disabled and exclusion cases.
- The three sample tenants are tested against results worked out by hand from their policies.
- A separate, much simpler sign-in simulator makes up random policies and tries sign-ins against them. A test fails if a rule says "Blocked" and any sign-in gets in, or "Gets through" and any is stopped.
- Microsoft's own parser accepts every KQL query.

GitHub runs the type check, the tests and a build on every change to the code before it goes live.

## Known limits

- It has been tried on two real exports, including comparing them.
- One result has been checked against a real sign-in. The policy to block device code flow was in report-only, and Entra's sign-in log showed it would have blocked the sign-in if it were on. The other results haven't been checked this way.
- Four of the eight suggested policies have been uploaded to a real tenant through Entra's **Upload policy file**. The other four haven't been tried.
- The KQL queries haven't been run on live logs. The ones that count how often policies applied have been run on made-up logs in Microsoft's Kusto emulator.
- The steps for saving an export every week haven't been run from start to finish on a real tenant.
- It can't tell which accounts are service accounts. The report says so and has a log search for finding likely ones.
- Security defaults, per-user MFA and [policy plans](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-policy-plans) (preview) aren't in the export, so the report says so instead of judging them.
- The script that counts groups has been run on one real tenant, against its first five groups instead of ones its policies use. The page read the file, but the counts haven't been confirmed against Entra. They're a snapshot and never say who is in a group.
- Three optional files, for named locations, authentication strengths and groups, can settle some results. Without them, the report uses the policy export alone.

## Who did what

Jack Mellor chose the idea, the attack-first approach, the four results and the rules about what the tool may claim, and decided what was added. Claude, an AI assistant, researched the Microsoft documentation, proposed the stack and expected results, and wrote the code, attack rules and tests under that direction. Commits written with Claude are marked in the history.

## Privacy

The export stays in the browser. The site does keep some simple counts:

- Cloudflare counts page views, with no cookies.
- When someone opens a report on their own export, the page asks for one blank image so it can be counted. Nothing from the export goes with it, and a tick box turns it off.
- A separate, optional page lets a visitor record their company's name. It can't see the export. Only that page loads a script from Cloudflare, to check that the visitor is a person.

The code for all of this is in `deploy`.

## Run it

Needs Node 22.13 or later in the 22 line, or Node 24 or later. In PowerShell, use `npm.cmd` if the execution policy blocks `npm`.

| Command | What it does |
|---|---|
| `npm install` | Installs the tools, once |
| `npm run dev` | Opens the page locally with live reload |
| `npm test` | Runs all tests once |
| `npm run test:watch` | Reruns tests every time you save |
| `npm run check` | Checks types |
| `npm run build` | Writes the finished site to `dist` |

Built with Svelte 5, TypeScript, Vite and Vitest. [deploy/README.md](deploy/README.md) explains how it's hosted, on a Raspberry Pi behind a Cloudflare Tunnel.

## Where things are

| Folder | Contents |
|---|---|
| `src/rules` | One attack rule per file, the shared coverage check, and the tests |
| `src/attacks` | The list of attacks, their diagrams and log queries, and the code that runs each rule |
| `src/model` | The shape of a policy and of a result, and the checks on uploaded JSON |
| `src/samples` | Three fictional tenants, and a later export of one of them |
| `src/testing` | Helpers that build policies for tests |
| `src/ui` | The parts of the page |
| `deploy` | The nginx config, the counters, the company name page, the private stats page and the hosting guide |
| `docs` | The design record |

## Change it

To add an attack, write its rule and tests in `src/rules`, then add it to `catalogue.ts`, `detections.ts` and `steps.ts` in `src/attacks`. Most rules only describe who is targeted, how they sign in and what stops it. `coverage.ts` does the rest.

Start each commit message with a type, such as `feat:`, `fix:` or `docs:`. GitHub uses them to keep a release pull request up to date, and merging that writes the changelog and publishes the release.

Never commit a real tenant export.

## Licence

[MIT](LICENSE). The Syne font (SIL Open Font License 1.1) and Lucide icons (ISC) keep their own licences.

Not affiliated with Microsoft or MITRE.
