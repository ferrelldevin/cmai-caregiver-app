# 030. Open, tap, done: the caregiver path

2026-11-20 · Register: F-65 · Status: direction from the principal investigator, relayed by Devin 2026-11-18; plan picked by Devin by card 2026-11-20 · No storage change · No scoring change

## Problem

The PI's direction (relayed by Devin, 2026-11-18): simplify the app as much as possible to reduce caregiver burden; opening the phone and logging a behavior must not take multiple steps; simple, user-friendly, modern, and still complete.

The app was used at phone size (390 x 844) on main 5a89a7c with made-up demo data, in both builds:

| From opening the app                           | Caregiver build | Lab build          |
| ---------------------------------------------- | --------------- | ------------------ |
| Taps to a logged behavior, during a shift      | 1               | 1                  |
| Taps to a logged behavior, start of a shift    | 1               | 6                  |
| Behaviors one tap away without scrolling       | 11 of 29        | 8 of 29            |
| Behaviors that need a second tap (a group tab) | 18              | 18                 |
| Screen used before the first tile              | 234 to 278 px   | 340 px             |
| Taps to move a log 5 minutes earlier           | 3               | 6                  |
| First-time setup before the first log          | 1 tap, 1 code   | 36 taps, 8 screens |

The caregiver build already logs in one tap. The risk is the features waiting behind lab switches: turned on as built, they put steps in front of the tap.

## Rule

Nothing is asked before the tap. Everything else comes after the tap and is optional, or lives in Settings. Every later feature is judged against this first.

## Options

1. Leave the lab features as built and decide at each sign-off. Each one adds a little; together they add the six taps above.
2. **Chosen:** fix the path now, in eight small pull requests, each reversible on its own.

## Steps

One pull request each, in this order. A step is done when its criteria pass in the app.

1. **Lab notes only in the lab build** (build plan 4.8). "Open: R4", "Open: D-17" and "Open: D-18" are notes from the lab to itself and showed on a caregiver's Today and Two weeks.
2. **Log starts with tiles.** The title, the three-line instruction and the backup reminder leave Log; today's count moves into the top bar.
3. **All 29 behaviors on one page**, the group tabs kept as jump links, so no behavior needs two taps.
4. **Edits fill in their own reason** (a time change is "wrong time", a behavior change is "wrong behavior"). Delete still asks for a reason and a confirm (D-14).
5. **Who is logging is remembered; the PIN is switched off** (Devin, by card 2026-11-20). The phone's own lock is the login. The PIN code stays in the repo, off. This changes the assumed answer for R1 (F-46) and goes to the PI in the review packet.
6. **The "I'm here" strip leaves Log**; a watch still starts with the first log and ends after four quiet hours (D-25).
7. **One "Lab and research" row in Settings** holds exports, the clock check, demo data and roles.
8. **The app always opens on Log.**

CMAI item wording, locked ratings and the delete rule do not change in any step.

## Acceptance criteria, step 1

1. The words "Open:" are written in one place, `src/ui/OpenLabel.tsx`; screens only pass an ID and a sentence.
2. The component renders nothing with `labView` off, for every kind of ID (`tests/openLabel.test.ts`), and the caregiver build's Today and Two weeks contain no "Open:" text (`e2e/today.cjs`, `e2e/twoweeks.cjs`).
3. Lab build: the three notes show with their own words; D-, F-, P- and V- IDs link to the review register, and the link says where it goes and that it opens a new tab; R4 is a requirement, not a register row, so it is plain text (`tests/openLabel.test.ts`, `e2e/lab-labels.cjs`).
4. axe WCAG 2.2 AA, 0 violations with the notes showing, in four display modes, each confirmed as the mode drawn (`e2e/lab-labels.cjs`).

### Review, step 1

Codex (Devin-Desktop, 2026-11-20) read the code diff and found five things, all checked against the code and fixed: the register link did not say where it goes or that it opens a new tab; the check that the D-18 note names its evidence had been dropped; the four display modes were asked for but never confirmed as drawn; only D- links were tested; and nothing tested the component itself with the switch off. Sent to Codex: the code diff only, no CMAI item wording, made-up data only.

## Acceptance criteria, step 2

What sat above the tiles on Log, and where it went:

| It was                                   | It is now                                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| The title "Log a behavior"               | Gone from the screen. The page heading stays for screen readers, and the Log tab is lit                    |
| "N logged today", a link to Today        | A count on the Today tab, spoken as "Today N so far". The tab opens Today, as the link did                 |
| Three lines on how to log                | Shown on Log only until a resident has a first log. Always the first lines of the "what counts" sheet      |
| "Last backup: never" with a Back up link | A dot on the Settings tab, spoken as "Settings backup due". The Backup row in Settings reads "Backup due." |

The plan said the count would move into the top bar. It went on the Today tab instead: at 320 px the top bar's second line already wraps, and a count on the tab that opens Today needs no explaining.

1. With a resident who has logs, the first tile starts within 110 px of the top at 390 x 844 (it was 234 to 278 px), and Log shows no title, how-to line or backup line (`e2e/today.cjs`, `e2e/flows.cjs`).
2. A resident with no logs sees the how-to line, and it leaves with the first log (`e2e/rollover.cjs`). The "what counts" sheet opens with it (`e2e/navigation.cjs`).
3. The Today tab shows today's count and says it in words; it clears at midnight and when the app comes back on a new day (`e2e/today.cjs`, `e2e/rollover.cjs`).
4. A real resident with logs and no backup in a week puts a dot on Settings, said in words, and the Backup row in Settings reads "Backup due." ahead of when the last one was; nothing about backup is on Log (`e2e/flows.cjs`, `tests/backupReminder.test.ts` for the rule, unchanged).
5. Every tab's spoken name starts with the words shown on it (WCAG 2.5.3); axe WCAG 2.2 AA, 0 violations in four modes (`docs/audits/axe-run.cjs`).

### Review, step 2

Codex on Devin-Desktop, 2026-11-20, on the code diff. Two findings, both checked against the code and fixed:

1. The dot said "backup due" only to screen readers; a sighted caregiver saw a dot and, in Settings, only "Never exported". The Backup row now reads "Backup due." in words.
2. The check that a hold does not log counted whether the Today badge existed, so a hold that logged a second event would have passed. It now compares the number.

## Acceptance criteria, step 3

All 29 behaviors are on one page under their four group headings. The four group names stay as a bar, pinned under the resident bar while the page scrolls; a name brings its group's tiles under the bar. The bar hides nothing, so it is a set of jump buttons, not tabs.

Measured at 390 x 844 on demo data: 15 of 29 behaviors are one tap from opening the app with no scroll (it was 11). The other 14 are one scroll, or one tap on a group name, away; never more than before, when 18 needed a tab tap.

1. Log holds all 29 tiles under four headings; nothing on it has a tab, tab list or tab panel role (`e2e/navigation.cjs`).
2. A group name scrolls its heading to just under the bar, with its first tile in view and clear of both bars, and moves focus to the heading so Tab goes on to that group's first tile. The bar stays pinned under the resident bar and marks the group at the top of the page, one at a time (`e2e/navigation.cjs`).
3. With "reduce motion" on, the jump does not animate (`src/ui/LogScreen.tsx`, `jump`).
4. On a 320 x 568 phone the four names fit one row, each 44 px tall, with no sideways scroll (`e2e/navigation.cjs`). With larger text they wrap.
5. Log opens at its first tile when the first patient arrives, wherever the welcome page was scrolled to (`e2e/navigation.cjs`). This was wrong before on a small phone and showed more once the page grew.
6. Logging, holding a tile, "It stopped", edit and undo work as before from any group, in both builds (every check in `e2e/`).
7. axe WCAG 2.2 AA, 0 violations in four modes (`docs/audits/axe-run.cjs`).

Known limit: axe counts a tile that is scrolled part-way under a pinned bar as too small a target. Any scrolled list under a pinned bar does this, and scrolling shows the whole tile. `e2e/it-stopped.cjs` audits the confirmation twice for that reason: with the page as the tap left it, for every rule but target size, and with the page at the top, for every rule.

The mark on the bar means "the group at the top of the page". One exception: a short last group cannot reach the top, so a group asked for by name keeps the mark while the page is at its end and the group is in view. A scroll by hand drops the exception (`e2e/navigation.cjs`).

### Review, step 3

Codex on Devin-Desktop, 2026-11-20, on the code diff. Five findings, each checked against the code:

1. A jump could land the heading behind the bars. Not so at normal text size (the page already kept 64 px clear), but true once large text wraps the bar to two rows. The jump now measures both pinned bars; checked with a wrapped bar on a 320 px phone.
2. At the end of the page the bar always marked the last group, even with another group at the top. Now it marks the group at the top, with the one exception above; checked by scrolling to the end by hand.
3. The mark was not worked out when the screen opened or when what sits above the groups changed height. It is now.
4. The audit of the "It stopped" confirmation had moved to the top of the page, dropping the scrolled state. Both states are audited now, as above.
5. The check that Tab reaches a group's first tile only proved focus was inside the group. It now names the tile.

## Acceptance criteria, step 4

Lab build only (`changeReasons`). Changing a log used to ask why from six reasons, every time. Moving a log 5 minutes took 6 taps there and 3 in the caregiver build. Now Save change saves, fills in the reason from what was changed, and closes the sheet: 3 taps in both builds.

| What was changed                                    | Reason recorded  |
| --------------------------------------------------- | ---------------- |
| The time, "time is approximate", or when it stopped | `wrong_time`     |
| What happened just before, alone                    | `other`          |
| A time and what happened before, in one save        | `wrong_time`     |
| The behavior (its own path, F-64, unchanged)        | `wrong_item`     |
| A delete                                            | Still asks, D-14 |

This changes one sentence of F-59 and design note 019: an edit records why, it no longer asks why. The six codes, the append-only history, the history view and the export are unchanged. Adding what happened before is not an error, and the six codes have no better word for it than `other`; a seventh code would change the draft export contract (F-60), so that is left as a question for the PI's review packet with step 5.

1. Save change asks nothing and closes the sheet; the entry carries the code in the table (`e2e/change-reasons.cjs`, `tests/reasonFor.test.ts`).
2. Before saving, the sheet says which reason will be recorded (`e2e/change-reasons.cjs`).
3. A chip tapped on and off again is no change: the sheet shows Done, and nothing is recorded (`e2e/change-reasons.cjs`).
4. A refused save (an end before its start) keeps the sheet open with the message and the draft (`e2e/it-stopped.cjs`).
5. A delete still asks why from the six reasons, with no free text, and waits for one (`e2e/change-reasons.cjs`).
6. History stays append-only; the history view lists each change with its reason (`e2e/change-reasons.cjs`).
7. The caregiver build is unchanged: edits save as they are made (`e2e/flows.cjs`, `e2e/today.cjs`).
8. axe WCAG 2.2 AA, 0 violations in four modes for the held change, the delete step and the history view.

## Acceptance criteria, step 5

Lab build only. The PIN (F-46) stood between opening the app and a tile once per shift: a keypad, 4 digits, and a 6-digit setup PIN before the first caregiver could be added. Devin chose by card on 2026-11-20 to take it out of the daily path: who is logging is remembered on the phone, and the phone's own lock is the login. The switch `pin` is now off in both builds.

What this gives up, said plainly: with the PIN, a log's "by" code was backed by a secret (threat model T3, another caregiver on a shared phone). Without it, "by" is whoever the chip says, and anyone holding the unlocked phone can switch it in one tap. The data was never protected by the PIN; that is the phone's passcode (T2), unchanged. This changes the assumed answer for R1 and is the PI's to confirm (register F-67, review packet row A8).

The PIN is switched off, not removed. A lab build made with `VITE_STUDY_PIN=on` has it; `npm run checks` builds that too and runs `e2e/sign-in.cjs` against it, so the code is known to work if it is asked for back. A caregiver build can never have the PIN.

1. Adding the first caregiver asks for initials and nothing else; no setup PIN, no PIN to choose (`e2e/caregivers.cjs`).
2. Closing and opening the app shows the tiles with the same caregiver logging; no sign-in screen. The first tap logs and carries that caregiver's code (`e2e/caregivers.cjs`).
3. Switching who is logging is one tap in "Who is logging?"; the sheet has no Sign out (`e2e/caregivers.cjs`).
4. The day-14 rating, watching hours and every other lab check pass with no PIN step (`e2e/blind-rating.cjs` and the rest of the lab checks).
5. `pin` is off in both builds, and only a lab build asked for by name has it (`tests/settings.test.ts`).
6. The PIN's own check passes against the PIN build: once per shift, wrong tries, the setup PIN, Sign out, axe in four modes (`e2e/sign-in.cjs`).
7. The caregiver build is unchanged.

Open for the PI, both in the review packet: is the phone's own lock enough as the login (F-67, row A8), and does a change to "what happened before" need its own reason code instead of `other` (F-68, row E8)?

## Acceptance criteria, step 6

Lab build only (`watchingHours`). Log carried a strip above the tiles: "Not marked as with P-01" and an "I'm here" button. It read as something to do before logging, and it was not: a log starts a watch by itself (D-25). The strip leaves Log.

It moves to Today instead of being deleted, directly above the band it feeds. Reason: a watch with no logs in it is the only record of "watched and calm", and a watch started only by a log can never be one. Keeping "I'm here" and "I've left" one tab away keeps that data possible and keeps D-25 as written; nothing is asked on Log. In the lab build the first tile now starts 179 px from the top at 390 x 844 (340 px when this plan began).

1. Log shows no strip and no "I'm here", before or after a log (`e2e/watching.cjs`).
2. A log with no watch open starts one, marked as started by a log; a second log starts no second watch (`e2e/watching.cjs`).
3. Today shows the strip in one line, with nothing logged and with logs: "Not marked as with P-01" / "With P-01 since", and "I'm here" / "I've left" each work in one tap (`e2e/watching.cjs`).
4. The band, a switch of resident ending the watch, and the 4-hour question are unchanged (`e2e/watching.cjs`).
5. axe WCAG 2.2 AA, 0 violations: Log, Today with the strip (empty and with logs), four display modes.
6. The caregiver build is unchanged (`e2e/today.cjs`, `e2e/flows.cjs`, `e2e/screenshots.cjs`).

## Acceptance criteria, step 7

Lab build only (`labView`). Settings carried the lab's tools in four places: the research export and three lab spreadsheets on Backup and export, a role picker on every row of Caregivers, and two rows of their own, Clock check and Demo data. A caregiver handed a lab phone met all of it on the way to a backup. Now one row, "Lab and research", holds them: Export for research, Lab files, Roles, Clock check, Demo data. Nothing is removed and nothing about what each one does or stores changes.

The caregiver build has no lab tools, so it has no such row and keeps its Demo data row (F-54).

1. Settings in the lab build lists six rows: Backup and export, Display, Keep data safe, Caregivers, Lab and research, How ratings are worked out. No Clock check row and no Demo data row (`e2e/caregivers.cjs`).
2. Lab and research shows Export for research, Lab files, Roles, Clock check and Demo data, and each works as before (`e2e/caregivers.cjs`, `e2e/research-export.cjs`, `e2e/clock.cjs`).
3. Backup and export has no research export and no lab spreadsheets; the backup, its protection and the caregiver's exports are unchanged (`e2e/caregivers.cjs`, `e2e/protect-backup.cjs`).
4. Caregivers asks for no role. A role is set on Lab and research, saved on the profile and stamped on the research export as before (F-58); every role target is 44 px tall and fits a 390 px phone (`e2e/caregivers.cjs`, `e2e/research-export.cjs`).
5. The old addresses `#/data/clock` and `#/data/demo` open Lab and research; Back returns to Settings (`e2e/caregivers.cjs`, `e2e/clock.cjs`).
6. axe WCAG 2.2 AA, 0 violations on Lab and research (`e2e/caregivers.cjs`).
7. The caregiver build is unchanged: its Settings rows, its Demo data page and `#/data/demo` (`e2e/navigation.cjs`, `e2e/flows.cjs`, `e2e/screenshots.cjs`, `docs/audits/axe-run.cjs`).

## Acceptance criteria, step 8

Both builds. The app is one page that stays loaded: a caregiver who last looked at Today, Two weeks or a Settings page found that screen, not Log, the next time the phone came out, and had to find the Log tab before logging. A fresh start was already Log (the installed app starts at its start address, which is Log).

Rule: brought back to the front after 5 minutes or more out of sight, the app shows Log. Five minutes separates "looked at something else for a moment" from "opened the app again"; it is one constant (`AWAY_MS`, `src/ui/route.ts`).

It never takes work away. The app stays where it is when a rating is open, a sheet is open, or something has been typed into a field and not yet used, whether or not the field still has the focus. An empty field that only kept the focus does not hold it back. An address still opens the screen it names, so links, a reload and the back gesture work as before.

1. Left on Today, Two weeks or a Settings page and brought back after 5 minutes or more: Log (`e2e/rollover.cjs`, `tests/route.test.ts`).
2. Brought back sooner: the same screen (`e2e/rollover.cjs`).
3. With a sheet open, something typed into a field (focused or not), or a rating open: the same screen, nothing lost. An empty focused field does not count (`e2e/rollover.cjs`, `tests/route.test.ts`).
4. After the move, Log starts at the top with focus on the page; the back gesture does not return to the Settings page that was left (`e2e/rollover.cjs`).
5. Already on Log: nothing moves, the scroll position is kept (`e2e/rollover.cjs`).
6. A fresh start with no address is Log; an address opens what it names; a reload keeps the screen (`e2e/navigation.cjs`, `tests/route.test.ts`).
7. Nothing is stored, and no new screen or text is added, so the accessibility audit is unchanged.

## Sources

- Review page with before and after screens: project Library, `audits/simplicity-2026-11-18/`.
- WCAG 2.2 SC 2.5.8 (target size) and SC 2.2.1 (timing) apply to steps 2 and 3 and are checked there.

## Review, step 4

Built by Claude (cloud session). Reviewed by Codex on Devin-Desktop, 2026-11-20, on the diff of `src`, `tests` and `e2e`. Four findings, each checked against the code:

| #   | Finding                                                                                                           | Checked                                                                                     | Outcome                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A field could still be changed while a save is on its way, and that change would be dropped when the sheet closes | True in principle; the save takes a few milliseconds                                        | Fixed: the sheet takes no new change while a save is pending                                                                                             |
| 2   | If the save handler threw, Save change would stay stuck                                                           | Both callers (Log and Today) already catch and return false, so it cannot happen today      | Hardened anyway: a thrown save is treated as refused and the button works again                                                                          |
| 3   | No check proved a refused save keeps the sheet and the draft                                                      | `e2e/it-stopped.cjs` covered the message and that nothing invalid was stored, not the draft | Fixed: it now also checks the stored log and revision are unchanged, the sheet is open, the entered time is still there and Save change is still offered |
| 4   | History check did not prove old values are kept                                                                   | True                                                                                        | Fixed: `e2e/change-reasons.cjs` checks the old and new value in the first two entries                                                                    |

## Review, step 5

Built by Claude (cloud session). Reviewed by Codex on Devin-Desktop, 2026-11-20, on the diff of `src`, `tests`, `e2e` and `scripts`. Four findings, each checked against the code:

| #   | Finding                                                                                                   | Checked                                                                                                                 | Outcome                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | The normal lab build did not name the PIN off, so a `VITE_STUDY_PIN` left in the shell could switch it on | True for the lab build in `npm run checks`; a caregiver build ignores it either way                                     | Fixed: the runner sets `VITE_STUDY_PIN=off` for the caregiver and lab builds                         |
| 2   | The runner's wait for the lab preview to stop could hang if the process had already ended from a signal   | True in principle                                                                                                       | Fixed: it also reads `signalCode`                                                                    |
| 3   | A reload keeps a tab's session storage, so the check might pass while a real reopen loses the caregiver   | The choice is kept in the phone's database, not session storage, so it could not; a new tab is still the stronger check | Check strengthened: a new tab opens with the same caregiver logging                                  |
| 4   | Nothing covered a session left over from when the PIN was on                                              | True                                                                                                                    | Fixed: the check plants a 13-hour-old PIN session for another caregiver and shows it changes nothing |

The runner change (items 1 and 2) is proven by the CI run of `npm run checks` on the pull request; the full run in the cloud was made before those two lines changed.

## Review, step 6

Built by Claude (cloud session). Reviewed by Codex on Devin-Desktop, 2026-11-20, on the diff of `src` and `e2e`. Four findings, each checked against the code:

| #   | Finding                                                                                                                         | Checked                                                                                          | Outcome                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A resident switched away from while a log was being saved could get a watch reopened                                            | True, in a window of a few milliseconds; the old code had the same window when no watch was open | Fixed: Log checks the resident on screen is still the one the log was for before it starts a watch                                |
| 2   | After a switch of resident the strip could show the last resident's watch for a moment, and "I've left" could end the wrong one | True                                                                                             | Fixed: the strip keeps whose watch it read and shows or ends it only for the resident on screen; taps wait until it has been read |
| 3   | The strip refreshed only when the logs changed, so a caregiver switch or the 4-hour timeout could leave it stale                | True; the old strip on Log had the same gap                                                      | Fixed: the watch data tells its screens about every change (`onWatchChange`); the strip and the band follow                       |
| 4   | The second-log check counted watches after a fixed wait and could pass if the second log never saved                            | True                                                                                             | Fixed: it waits for the second log, then checks the first watch is the same one and still open                                    |

`e2e/watching.cjs` also checks that P-01's strip ignores P-02's watch, and that the strip follows the timeout and "Yes, still here" with no tap on Today.

## Review, step 7

Built by Claude (cloud session). Reviewed by Codex on the diff, 2026-11-20. Each finding was checked against the code.

| Finding                                                                                                     | Checked                                                                                                                | Result                                                                        |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| The research export and lab spreadsheets now need `labView`; a build with one on and `labView` off loses it | True in principle. No build is set that way: both are on only in the lab build                                         | Held by a unit test (`tests/settings.test.ts`) and a note beside the switches |
| The role picker shows only with `researchExport`                                                            | Intended: a role is only ever stamped on the research export (F-58). The Roles card is left out, not empty, without it | No change                                                                     |
| Backup and Lab files share one message slot, so a message could show on the wrong page                      | Not so: the message is cleared whenever the page changes (`DataScreen.tsx`, the `page` effect)                         | No change                                                                     |
| The role check never reloads, so it would pass if saved roles were not read back                            | True                                                                                                                   | `e2e/caregivers.cjs` reloads and checks both caregivers' roles                |

## Review, step 8

Built by Claude (cloud session). Reviewed by Codex on the diff, 2026-11-20. Each finding was checked against the code.

| Finding                                                                          | Checked                                                                                                                                                          | Result                                                                                                      |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A draft is only protected while its field has the focus                          | True: a code typed in Settings, then a tap elsewhere, was lost                                                                                                   | Fixed: any text typed into a field on the page holds the app, focused or not; checked in `e2e/rollover.cjs` |
| A field that keeps the focus stops the return for good                           | True for an empty field or a choice list                                                                                                                         | Fixed: focus alone no longer counts, only typed text; checked                                               |
| A hidden element with a dialog role could block the return                       | The app's sheets are all the native `<dialog>` (`src/ui/Sheet.tsx`); nothing else carries the role                                                               | The test is now `dialog[open]` only                                                                         |
| Time away is measured on the wall clock                                          | Intended: the wall clock keeps counting while a phone sleeps, a monotonic timer may not. A clock set back while away reads as no absence, which is the safe side | No change                                                                                                   |
| Focus is not managed after the move                                              | Not so: every change of screen scrolls to the top and focuses the page (`src/App.tsx`, the screen effect)                                                        | No change; a check now holds it                                                                             |
| The Back check passes on any address but the Settings page                       | True                                                                                                                                                             | The check now names where Back lands and that Forward is Log                                                |
| Only made-up visibility events are checked: no exact boundary, no doubled events | True for the boundary and doubled events. A page restored from the back-forward cache also gets `visibilitychange`, so it takes the same path                    | Checks added for exactly 5 minutes and for doubled events; a rating is held by the unit test                |
