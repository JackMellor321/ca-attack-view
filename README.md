# CA Attack View

Reads a Microsoft Entra Conditional Access policy export and shows which common attacks the policies stop, which get through, and why. Everything runs in the browser.

In development. See `build-plan.md`.

## Run it

Needs Node 22.12 or later in the 22 line, or Node 24 or later. In PowerShell, use `npm.cmd` if `npm` is blocked by the execution policy.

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

GitHub keeps a release pull request up to date. Merging it updates `CHANGELOG.md`, sets the version and publishes a release.

## Add a finished rule to the page

In `src/attacks/catalogue.ts`, import the rule and replace `rule: null` for that attack. The page then uses the rule for uploads and for the sample tenant.

## Where things are

| Folder | Contents |
|---|---|
| `src/attacks` | The list of attacks, and the code that runs each rule |
| `src/model` | The shape of a policy and of a result, and the check on uploaded JSON |
| `src/rules` | One attack rule per file, with its tests |
| `src/samples` | Fictional tenants only, with example results for rules not written yet |
| `src/testing` | `makePolicy`, which builds policies for tests |
| `src/ui` | The parts of the page |
| `src/app.css` | Colours, font and spacing for the whole page |

Never commit a real tenant export.
