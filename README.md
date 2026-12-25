# CA Attack View

Reads a Microsoft Entra Conditional Access policy export and shows which common attacks the policies stop, which get through, and why. Everything runs in the browser, and the export is never sent anywhere. When someone opens a report on their own export, the page asks for one blank image so that it can be counted. They can turn that off. A visitor can choose to record their company’s name on a separate page, which has no access to the export.

It covers password spray, legacy authentication, adversary-in-the-middle phishing, stolen token replay, device code phishing, sign-in code theft (ConsentFix), admin compromise, unmanaged devices, guest access, an attacker adding their own MFA method or device, and stolen app secrets. Each result shows the policies behind it, the exclusions, what to change, what the export can't prove, and a KQL query for finding the attack in sign-in logs.

Opening an attack shows a small diagram of its steps, with the point where Conditional Access can step in and what your policies do there. The details are split into **Overview**, **How to fix it** and **Find it in your logs**.

A grid under the attacks shows every policy against every attack. Each square is what that policy does by itself, found by running the attack's own rule on it alone. A policy that isn't on is only ever drawn as an outline.

At the top, the report picks the best next change: the one policy that isn't on which would stop the most attacks if it were, with what to check first. It counts only what the export can prove, and never suggests one that would block nearly every sign-in.

It then suggests new policies. Each one has to improve an attack that this export doesn't show as stopped, on top of the policies already on and the suggestions before it. If a policy that isn't on already does the job, it says to turn that on instead. Each suggestion gives the licence, first step, Microsoft Learn source and every setting in the order Entra shows them. You can also copy or download it as JSON for Entra's **Upload policy file** or Microsoft Graph. It's always set to report-only, and it has an obvious placeholder until you add your emergency access group's ID, which stays in the page. Stolen token replay never gets one, because the export can't show whether token protection is already on.

You can also switch any policy on, off or to report-only in the report and see which results would change. That only happens on the page, and a trial is always labelled as one.

Near the end is a plain summary to paste into an email or a ticket, written for someone who doesn't work in security. It's hidden during a trial.

You can also compare an older export with a newer one. The page shows which attack results changed, and works out which policy changes caused each one by running the same rules on different mixes of the two. It also points out results that stayed the same while their exclusions changed. Both exports stay in the browser, and a comparison isn't counted.

If you want, you can add two extra files in the report: your named locations and your authentication strengths. They're optional, and without them every result is the same as before.

| Extra file | What it changes |
|---|---|
| Named locations | Names the places each policy covers. A Partial result can become Blocked if the policies cover everywhere between them, such as a block outside the UK and MFA inside it |
| Authentication strengths | Settles a Can't tell result when the export names a strength without listing its methods. Exports normally list them, so it's rarely needed |

The report says whether either would help with your export, and which results changed. A comparison never uses them, so a change is always down to a policy.

Each sample has its own link: `?sample=weak`, `?sample=typical`, `?sample=strong` and `?sample=comparison`. A report on a real export never changes the address, and a reload forgets it.

`build-plan.md` has the research and decisions. `deploy/README.md` explains how to put it online.

## What the results mean

| Result | Meaning |
|---|---|
| Gets through | No policy that is turned on stops it |
| Can't tell | The answer depends on something the export leaves out |
| Partial | Stopped for some, but there's an exclusion or a gap |
| Blocked | Stopped for everyone the attack targets, with no exclusions left open |

These describe Conditional Access policies only. Rules in a [policy plan](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-conditional-access-policy-plans) (preview) are enforced too, but they aren't in the export. "Gets through" doesn't mean the attack would succeed, and "Blocked" doesn't mean the tenant is safe.

## How the rules are checked

- Every rule has tests for passing, failing, report-only, disabled and exclusion cases.
- The three samples are tested against results worked out by hand from their policies.
- A separate sign-in simulator builds random policies and checks that the rules never claim more protection than it finds.
- Microsoft's own parser accepts every KQL query. The queries haven't been run against live logs.

The app hasn't been tested with a real tenant's export yet. Jack Mellor designed the project and its result model. Claude, an AI assistant, wrote the code and rules under that direction.

## Run it

Needs Node 22.13 or later in the 22 line, or Node 24 or later. In PowerShell, use `npm.cmd` if `npm` is blocked by the execution policy.

| Command | What it does |
|---|---|
| `npm install` | Installs the tools, once |
| `npm run test:watch` | Reruns tests every time you save |
| `npm test` | Runs all tests once |
| `npm run dev` | Opens the page locally with live reload |
| `npm run check` | Checks types |
| `npm run build` | Writes the finished site to `dist` |

## Versions and changelog

Start each commit message with a type, and the changelog writes itself.

| Start with | Use it for | Version change before 1.0 |
|---|---|---|
| `feat:` | Something new, such as a rule | 0.1.0 to 0.2.0 |
| `fix:` | A correction | 0.1.0 to 0.1.1 |
| `docs:`, `test:`, `chore:`, `ci:` | Everything else | None |

GitHub keeps a release pull request up to date. Merging it updates `CHANGELOG.md`, sets the version and publishes a release with the finished site attached.

## Add an attack

Write its rule and tests in `src/rules`, then add it to `src/attacks/catalogue.ts`, `src/attacks/detections.ts` and `src/attacks/steps.ts`, which holds the diagram. Most rules only describe who is targeted, how they sign in and what stops it. `coverage.ts` does the rest, with `regions.ts` for policies that cover different places.

## Where things are

| Folder | Contents |
|---|---|
| `src/attacks` | The list of attacks, their diagrams and log queries, and the code that runs each rule |
| `src/model` | The shape of a policy and of a result, and the checks on uploaded JSON, including the extra files |
| `src/rules` | One attack rule per file, the shared coverage check, and the tests |
| `src/samples` | Three fictional tenants, and a later export of one of them |
| `src/testing` | `makePolicy`, which builds policies for tests |
| `src/ui` | The parts of the page |
| `deploy` | The nginx config, the visit and report counters, the company name page, the private stats page and the hosting guide |
| `prerender.ts` | Writes the start page's text into `index.html` during the build, so search engines can read it |
| `design` | The source of the picture shown when someone shares a link |
| `public` | The icon, link picture, `robots.txt` and `sitemap.xml` |
| `src/app.css` | Colours, font and spacing for the whole page |

Never commit a real tenant export.
