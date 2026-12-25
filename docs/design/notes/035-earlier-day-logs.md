# 035. Fix a log from an earlier day

2026-12-25 · Register: F-77 · Lane A · Both builds · No storage change · No scoring change · No export change

## Problem

A log could be changed or removed only from the confirmation right after the tap and from Today's list. A wrong tap noticed the next morning stayed in the count for the whole period and could raise a rating, and nothing in the app could reach it (F-77, found in the 2026-12-25 correctness audit by using the app on demo data). The scoring spec, section 5, already says ratings are computed from the live logs and that a delete takes a reason and a confirm; the screens just did not reach older logs.

Built on the coordinator's call during Devin's bulk run, as a draft. It is not Devin's approval.

## The simplicity rule first

Design note 030 (F-65): open, tap, done. Nothing is added to Log, and nothing is added to Today. The new path starts on Two weeks, where a caregiver or the lab sees an earlier day's count in the first place.

## Options looked at

1. Make each bar in "Logs per day" a button. Rejected: 14 bars across a phone are about 23 px wide each, under the 24 px target size (WCAG 2.2, 2.5.8), and the chart is one image with a text alternative today.
2. Earlier and later arrows on Today. Rejected: it adds controls to a screen used every shift for a job done rarely.
3. **Chosen:** under "Logs per day" on Two weeks, a closed line "Fix a log from one of these days". Opened, it lists the period's earlier days that have logs, newest first, each a full-width button. A day opens that day's logs in the same layout as Today, with the same Edit sheet.

## What it does

- Two weeks, "Logs per day": the list shows days of the chosen period with one or more logs, except today (today's logs are on Today). Any period can be chosen, so any day since the first is in reach.
- A day opens at its own address, `#/day/<start>`, with the Two weeks tab still marked. Reload keeps it. The back gesture, the "Two weeks" button and a tap on the Two weeks tab return to the period that holds the day, also after a reload. Switching resident leaves it. Today's own date or a day still to come at that address shows Two weeks.
- Opening a day starts at the top of the page with focus on it, like any other screen change.
- The day view is the Today screen given a day: the date, the three figures, logs by hour, and one row per behavior that opens to its logs with Edit.
- Edit is the same log details sheet. A time can be moved, the behavior corrected, what happened before changed, and the log removed. Removing still asks for a reason and a confirm, and offers Undo. Every change is kept in the log's history with a new revision, as on Today.
- Not offered on an earlier day: the "Nothing to log today" check-in, the watching strip and band, and "It stopped" (it stamps the present moment).

## What it does not change

- No database change of any kind. No new field, table or version.
- No scoring change. A finished period's ratings can now move when one of its logs is fixed. That is what spec section 5 describes ("computed from the live logs at that moment"), and the export already carries each log's revision and history, but until now nothing in the app could cause it for a finished period. Whether a finished period should be closed to changes after some point is a question for the principal investigator; it is recorded on F-77.
- No quiet-day check-in for a past day. Turning an "unknown" day into a quiet one after the fact is a data rule (D-11), not part of this.

## Acceptance criteria

1. On Two weeks, a finished period with logs offers "Fix a log from one of these days"; a day's button names the date and its count. `e2e/twoweeks.cjs`.
2. The day opens at `#/day/<start>`, shows the same count as its button, keeps the Two weeks tab marked, and survives a reload. Same check.
3. An earlier day offers no "Nothing to log" button, no watching strip and no "It stopped". By reading the code only: the caregiver-build check cannot show it, and no lab-build check was added.
4. Removing a log there asks for a reason before Delete is enabled; after it the day's count drops by one and Undo is offered. Same check.
5. After a reload on the day, the "Two weeks" button returns to the period that holds the day, and the day's row counts one fewer. Same check.
6. A malformed day address is treated as unknown. `tests/route.test.ts`.
7. Log and Today are unchanged: their checks and screenshot baselines pass untouched.

## Limits

- A typed clock time later than the time the log was made means the day before, as on Today (`fromClock`). On an earlier day that moves the log off the day being viewed, and the sheet does not say which date it now has.
- Lab build: a stretch that began before midnight cannot be given an end after midnight from the sheet (`endFromClock` uses the start's date). The fault is older than this change; this change makes such logs reachable.
- If the log was removed on another screen meanwhile, the message says "check Today", which is the wrong place here.

These three came from the independent review and are not fixed here.

Headless Chromium on Linux with made-up data. Not tried on a real phone, in Safari or with a screen reader. The line under the chart is one more thing on Two weeks; if Devin would rather not have it, the commit reverts cleanly.
