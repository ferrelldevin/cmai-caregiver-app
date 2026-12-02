# CMAI Tracker

A progressive web app (PWA) for caregivers. Log each agitated behavior as it happens, and see Cohen-Mansfield Agitation Inventory (CMAI) scores for every 14-day period. Works offline and installs to a phone's Home Screen.

Live app (demo data only): https://ferrelldevin.github.io/cmai-caregiver-app/

Built by Devin Ferrell during a university research lab's hands-on interview project (October 2026).

## What the lab asked for

> "We need to develop a CMAI form app that allows caregivers to record each time they observe a behavior listed in the CMAI, such as kicking or hitting. The app should save each observation and calculate the CMAI scores every 14 days. It should display the total score and individual scores for each behavior to help us track agitation patterns over time."

## The one design decision that matters

The CMAI isn't a count. It's a caregiver's look-back rating (1 to 7) of how often each behavior happened over the last two weeks (manual p.2, p.5). This app counts events, so it converts each 14-day count into a 1 to 7 rating with a written, tested rule. Nobody can change those ratings by hand, because the study compares them with a caregiver's own CMAI rating. The full rule is in [docs/scoring-spec.md](docs/scoring-spec.md). Every choice that still needs the lab's sign-off is tracked in [docs/review-register.md](docs/review-register.md).

## What it does

- **Log:** 29 tiles, one per CMAI behavior, each with an icon, a short name and today's count, in the four groups the manual uses (group tabs). "Most logged for this resident" puts the three behaviors logged most in the last two weeks on top. "What counts as each behavior?" opens one sheet with a short description of all 29 in our own words, what does not count, and the manual page for the full definition; holding a tile opens it at that behavior. A patient banner on every screen shows who is being logged for. You can undo a tap, or tap Edit to set when it happened (5 to 60 minutes ago, or a clock time), mark the time as approximate, or note what happened just before.
- **Today:** today's logs by hour and by behavior. Each log has Edit, to fix its time or delete a mistake. Deleting asks for a reason and a confirm; the log is kept, marked deleted, and stops counting, and every edit and delete is in a change history. On a quiet day, "Nothing to log today" records that the day was quiet rather than missed.
- **Two weeks:** one 14-day period at a time, answer first: what is lower or higher than last period (finished periods only; the period in progress says "so far"), and the busiest time of day. Then each behavior's rating and count against last period (Show all 29 brings back the rest), logs per day (a day with no log and no check-in shows "?", not zero), time of day, behavior groups with the manual's agitated mark, patterns to look into, and History of finished periods. Ratings come from the logs alone and nobody can change them, so they can be checked fairly against a caregiver's own rating. The total sits in a small chip beside the title, labeled secondary, because the manual advises reading individual behaviors. Earlier and later arrows change the period, which is kept in the URL; old Score addresses still open it.
- **Data:** a hub with patients on top and a row for each of the other jobs, each opening its own page. A welcome screen on first run; pseudonymous patient codes only, with delete (confirmed); six weeks of demo data, which can be removed; a backup file (JSON) that can be restored on this or another phone, plus CSVs (including check-ins and unlogged days per period); an install button where the browser supports it; Display settings for light, dark and high contrast; and a short page on how ratings are worked out.

## Run it

Needs Node 22 (pinned in `.nvmrc`; with [fnm](https://github.com/Schniz/fnm), run `fnm use`). Open the folder in VS Code and accept the recommended extensions.

```bash
npm ci            # exact versions from package-lock.json; also installs the pre-commit hook
npm test          # unit tests, including the 19 hand-scored cases from docs/test-cases.json
npm run lint      # ESLint
npm run typecheck # TypeScript
npm run dev       # http://localhost:5173
npm run build     # production build in dist/, with service worker
npm run preview   # serve the build at http://localhost:4173
npm run storybook # design mockup of the five-step flow at http://localhost:6006
```

**Study mode.** Features built before the principal investigator's sign-off ship switched off. Every switch is in `src/study/settings.ts` (register F-48), and the mode is fixed when the app is built, so nobody can turn a feature on from a phone. `npm run build` and `npm run dev` make the caregiver build, which is what GitHub Pages serves. To try the features awaiting sign-off, start the lab build. In Git Bash: `VITE_STUDY_MODE=lab npm run dev`. In PowerShell: `$env:VITE_STUDY_MODE="lab"; npm run dev`, then `Remove-Item Env:VITE_STUDY_MODE` when done. Settings > About says which mode is running.

The pre-commit hook formats (Prettier) and lints the files you stage, and scans them for secrets if [gitleaks](https://github.com/gitleaks/gitleaks) is installed. Existing files are formatted when they are next edited, not all at once.

Checks and deploy (`.github/workflows/pages.yml`): every pull request runs lint, type check, unit tests with coverage floors, `npm audit`, the build, and every browser check plus the axe audit (`npm run checks`). A push to `main` runs the same and, if all pass, publishes to GitHub Pages. Dependabot proposes dependency updates once a month (`.github/dependabot.yml`).

## How the code is organized

| Folder         | What's in it                                                                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/scoring/` | The CMAI items and the scoring engine. Pure functions, no screens or storage, so they can be tested and reused on other platforms.                               |
| `src/data/`    | Local storage (IndexedDB through Dexie), demo data, export, restore and delete.                                                                                  |
| `src/ui/`      | The four screens.                                                                                                                                                |
| `src/mockup/`  | A design mockup of the five-step flow (Login, Log, Score, Report, Settings) for Storybook. Made-up data; not part of the app build.                              |
| `docs/`        | Scoring spec, hand-scorable test cases, research notes, agreement study materials (`agreement/`), audit reports (`audits/`), usability materials (`usability/`). |
| `tests/`       | Runs the engine against every case in `docs/test-cases.json`.                                                                                                    |

## For the other platform builds

`docs/scoring-spec.md` and `docs/test-cases.json` don't depend on any platform. If the iOS and Android versions pass the same cases, all three apps give the same scores for the same logs.

## Privacy

Data stays on the device until someone presses Export. Patients are codes, never names. This is a prototype: see the IRB note below before any real use.

## How this was built

The code, the scoring spec and the test cases were written by an AI coding agent (Claude) working from my written requirements. I wrote the requirements, set the study's rules (for example, that nobody can change the app's rating; see [design note 007](docs/design/notes/007-locked-scores-and-soft-delete.md)), reviewed every change, and made the release decisions. Feedback and suggestions from my teammates on the interview project shaped the app. The test cases' expected answers are fixed numbers in `scripts/make-test-cases.mjs`, worked out from the spec and never generated by the engine, so the tests check the engine against the spec. The git history shows who committed each file.

## Permissions and citations

- **CMAI terms.** "The CMAI is copyrighted but can be used free of charge for non-commercial purposes. For other uses, please contact the original author to seek permission." Source: Dementia Outcomes Measurement Suite, UNSW, https://dementiaresearch.org.au/doms/behaviour
- **CMAI content is not ours.** Item names, rating anchors and the reworded descriptions are adapted from the manual (© 1991 Cohen-Mansfield) and are not under the MIT License. See [NOTICE](NOTICE).
- **Code:** MIT (see [LICENSE](LICENSE)). Dependencies have no copyleft licenses (`docs/audits/`).
- **Permission request to the author:** deferred until the lab decides whether to adopt the app (register item P-01). It will ask about showing reworded definitions in the app, keeping them in this public repo, and lab reuse.
- **No paper PDFs in the repo.** Papers are cited by DOI, PMID or URL in [docs/research-notes.md](docs/research-notes.md). `references/` and `*.pdf` are in `.gitignore`.
- **IRB:** no real patient data has been used. Demo data and the agreement stories are fictional. Any use with real residents or caregivers' real logs needs the university's IRB review first (and HIPAA safeguards if the data come from a clinic or nursing home).

## Review register

This is an interview prototype. Lab sign-off on scoring choices, author permission and IRB review come later, if the lab adopts the app. Until then, every open item is tracked in [docs/review-register.md](docs/review-register.md). Each one has an ID, the default this build uses, its evidence, who signs off, and the gate it belongs to (G0 interview demo, G1 lab adoption, G2 real-world use). Rule changes are recorded in its decision log.

## What would prove this right

Checks by someone or something other than the author (full list: register section V):

| Check                                                                                                          | Status                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lab approves the count-to-rating rule (`docs/scoring-spec.md`)                                                 | Deferred until lab adoption (D-01, D-02)                                                                                                                                                                                                                                                |
| Two independent raters score the 12 stories on paper; app within 1 point of each on 88%+ of items (manual p.7) | Materials ready (`docs/agreement/`), not run                                                                                                                                                                                                                                            |
| Recall check: did the literature search find the studies a published review included?                          | Done. The evidence map missed 11 of 11 studies in a Cochrane review (Möhler 2023), because it was scoped to the app's questions, not to interventions                                                                                                                                   |
| Every citation resolves and none is retracted                                                                  | 31 of 40 sources Crossref-verified; none retracted. 3 are marked unverified (Cohen-Mansfield 1992 and 1996, and the Yao 2023 DOI); the rest are web pages or a protocol. Sources that shaped the app are in `docs/research-notes.md`; the wider reading is kept outside the repo (V-05) |
| Lighthouse and axe (WCAG 2.2 AA)                                                                               | Done: Lighthouse accessibility 100, axe 0 violations after fixes (`docs/audits/`)                                                                                                                                                                                                       |
| End-to-end check of the production build, including offline reload (headless Chromium)                         | Done 2026-10-23 (V-10)                                                                                                                                                                                                                                                                  |
| Offline test on a real iPhone                                                                                  | Passed 2026-10-23 (V-03): logging and saved data held in airplane mode. Scores and export offline not yet itemized                                                                                                                                                                      |
| Written permission from the CMAI author                                                                        | Deferred until lab adoption (P-01)                                                                                                                                                                                                                                                      |

## Proposed, not built

Each waits on a lab decision or the agreement study (register section F).

- **Day-14 prompt for likely 7s:** when a behavior has 3 to 6 clustered days, ask at review whether it happened several times an hour on most days.
- **Medication-change marker:** mark the date of a medication change on the charts, with a baseline period logged before it.
- **Rater print view:** 14-day per-behavior counts on one page, for a rater's CMAI interview.
- **Target behaviors:** pick 1 to 3 behaviors that matter most and sort them to the top.
- **MCID reference band:** show a total change next to published meaningful-change values (Liu 2025; Meunier 2024).

## Design

Every change follows [`docs/process/change-process.md`](docs/process/change-process.md): problem and evidence, shaped options, every state designed, verified in every mode, recorded. Design decisions that change navigation, data or scoring get a note in [`docs/design/notes/`](docs/design/notes/). What to build next, in what order, and which work may start now are in [`docs/process/build-plan.md`](docs/process/build-plan.md).

Layouts are tried first in the mockup: `npm run storybook`, then change a screen's Controls panel (layout, columns, score order) or the Theme and Text switches in the toolbar. Saving `src/mockup/Screens.tsx` or `mockup.css` reloads the page. The mockup uses the app's tokens and scoring rule, so what works there carries over, but it is not the app: real screens change only through the review and one pull request per requirement.

Visual design follows public health design systems (NHS, USWDS), Apple and Material patterns, and research on older users and patient identification. Light and dark mode are under Settings, Display, where "Match phone" (the default) follows the phone's Dark Mode. High contrast is there too, and turns on by itself when the phone's Increase Contrast setting is on. Palette, type and the reasons for each are in [`docs/design/design-brief.md`](docs/design/design-brief.md).

## License

The code is MIT licensed (see [LICENSE](LICENSE)). The CMAI item content is © Cohen-Mansfield and is not covered by the MIT License; it is used under the author's non-commercial terms. See [NOTICE](NOTICE).
