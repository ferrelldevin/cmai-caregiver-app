# 040. Small phones and large text

2026-12-25 · Register: F-90, F-91, F-92, F-93, F-94 · Lane A · Both builds · No storage, scoring or export change

## Problem

Found by doing the caregiver's tasks on demo data at 320 x 568, 375 x 667 and 390 x 844, at the usual text size and at one and a half times it (the most the app follows, F-69).

- F-90: the confirmation after a log cut the behavior, resident and time to "Rep..." and "P-DE...", so a wrong tap or wrong resident could not be caught.
- F-91: at large text the log details ran off the side of the screen. The time and the "how long before" buttons could not be reached.
- F-92: at large text on the smallest phone the resident bar took almost half the screen.
- F-93: the confirmation's live region was added to the page together with its message, which screen readers often do not announce. Inferred from how live regions work; not heard on VoiceOver.
- F-94: WebKit showed a keyboard focus ring on the resident bar after a tap closed the switcher.

## The simplicity rule first

Design note 030: open, tap, done. No screen, step or setting is added. Logging is still one tap.

## What changed, and what was passed over

- Confirmation: it wraps instead of cutting. On a 320px phone Edit and Undo move to a second line. Passed over: a shorter time format, which would not have fixed large text.
- Log details: one column that cannot grow past the sheet; the five time buttons and the "before" choices wrap. On a screen shorter than 600px the sheet uses the full height.
- Resident bar: when the bar is narrower than 17 times its text size, Switch keeps its icon only, as it already does beside the caregiver chip. Passed over: letting the bar scroll away, which loses sight of who is being logged.
- The live region is always in the page; the message arrives inside it.
- A sheet closed after a tap puts focus back without a ring (`focusVisible: false`).
- The "how long before" buttons are 44px high, was 40.

## Acceptance criteria

1. At 320 x 568 and large text the resident bar is no more than a quarter of the screen (`e2e/small-phone.cjs`).
2. The confirmation shows the behavior and resident in full (same check).
3. Nothing in the log details runs off the side (same check).
4. The status region exists before the first log (same check).
5. Screens at the usual size on a 390px phone are unchanged (`e2e/screenshots.cjs`).

## Not confirmed

No real iPhone or Android phone, no VoiceOver or TalkBack. Large text was set by changing the root font size in Chromium, not through the phone's setting.
