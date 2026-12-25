# 034. Correctness audit: three fixes and the tests that were missing

2026-12-25 · Register: F-71, F-72, F-73, F-74 (fixed or done); F-75 to F-79 (findings, nothing built) · No scoring change · No storage change · No export format change

## Problem

Devin asked for an audit of whether the app's numbers and saved data are right, end to end, and whether the tests would notice if they were not. The full report is `docs/audits/2026-12-25-correctness-audit.md`. This note covers what the audit changed.

## The simplicity rule first

Design note 030 (F-65): open, tap, done. Nothing here adds a step, a setting, a screen or a word a caregiver reads. One caregiver-facing behavior changes: "Backup due" now stays until a backup is really saved (F-73).

## What was wrong, and the fix

Each fault was reproduced with a failing test before the code changed.

### F-71. Research export and clock changes (lab build)

The app stamps a log's UTC offset at the moment the log is made. The export's safety check compared that offset with the zone's offset at the time the behavior happened. For a log made just after the clocks change and then moved back to before the change, the two differ by an hour, so the export refused the whole date range with "a time offset that does not match".

```ts
// old (src/data/researchExport.ts)
const real = zoneOffsetMin(zone, o.at); // the zone's offset when the behavior happened
// ...
else if (o.tzOffsetMin !== real) mismatched++;
```

```ts
// new
else if (o.tzOffsetMin !== zoneOffsetMin(zone, o.loggedAt)) mismatched++;
```

The check still does its job: an offset that does not fit the zone at the moment it was stamped is still refused. The sample seeder had the same slip (it stamped at the behavior's time) and now stamps at logging time, as the app does; the sample files did not change.

### F-72. Watched minutes counted twice (lab build)

`scores.csv` summed each watch by itself. Two caregivers watching the same two hours gave 240 minutes there and 120 in the label file and on screen. D-25 says overlapping watches are joined. The CSV now calls the same `coverage` function the screens use, and the label rows use `mergeSpans` from the same file; the local copy of the sum is gone.

### F-73. A CSV download cleared "Backup due" (both builds)

Any download from Backup and export set the last-export date. A CSV cannot be restored, so a caregiver who saved a scores CSV got a week with no backup and no reminder.

```ts
// old (src/ui/DataScreen.tsx, exportFile)
const t = Date.now();
localStorage.setItem(LAST_EXPORT, String(t));
setLastExport(t);
```

```ts
// new
if (kind === "json") {
  const t = Date.now();
  localStorage.setItem(LAST_EXPORT, String(t));
  setLastExport(t);
}
```

### F-74. Tests that would not have noticed

Thirty faults were planted one at a time in `src/scoring` and `src/data` (a `<` turned into `<=`, a rule row changed, a filter dropped) and the unit tests run against each. 26 failed a test. Four did not:

| Planted fault                                      | What it would do                           | Now caught by                                             |
| -------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------- |
| A log exactly on a period's last line counts       | The log is scored in two periods           | `tests/engine.test.ts`, "period lines to the millisecond" |
| A period is "finished" one millisecond early       | A final score shows before the period ends | same                                                      |
| One row of a group's agitation rule changed        | "Agitated" wrong for that group            | `tests/engine.test.ts`, "agitated, row by row"            |
| Deleted logs no longer filtered out of the screens | A removed log still counts in every score  | `tests/useCmaiData.test.ts`                               |

To make the last one testable, the database read inside the `useCmaiData` hook moved into an exported `readCmaiData`; the hook calls it and behaves as before.

## Acceptance criteria

1. A log made after a clock change and moved to before it exports, with the offset it was stamped with. `tests/researchExportBuilder.test.ts`, "a log moved back over a clock change still exports (F-71)".
2. A wrong offset is still refused. Existing test, unchanged.
3. Two overlapping watches of two hours give `watched_minutes` 120 in `scores.csv` and in the label file. `tests/exportV2.test.ts`, "two caregivers watching at once count once".
4. After "Scores CSV" the page says "CSV saved.", "Last export: never" still shows and the Settings tab still says backup due. `e2e/flows.cjs`.
5. After a full backup the reminder clears, as before. Existing check, unchanged.
6. All four planted faults in the table now fail a test.
7. No file under `src/scoring` changed, `RULE_VERSION` is unchanged and `docs/test-cases.json` passes untouched.

## Not changed, on purpose

F-75 to F-79 are in the register with what was reproduced and a suggested answer each. They are a data rule (which copy of a log wins on restore, D-19), a scoring-spec reading, or a new path on a caregiver screen, so they are Devin's or the principal investigator's to pick, not something to settle in code.

## Limits

Run in headless Chromium on Linux with made-up data. Not run on a real phone or in Safari. The clock-change cases use America/New_York; zones that change at midnight were not tried.
