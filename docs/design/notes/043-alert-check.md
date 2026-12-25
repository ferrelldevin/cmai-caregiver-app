# 043. Alert check: asking the caregiver about a sensor flag

2026-12-25 · Register: F-43 · Build plan step 7.1 · Stop lane · Design only: nothing built, no switch, no storage, no permission prompt

## Problem

A sensor model that flags possible agitation will sometimes be wrong. A review of sensor studies says false positives "will discourage their adoption" and suggests that future work evaluate a human-in-the-loop framework (Kleine Deters 2024, [DOI 10.1016/j.pmcj.2024.101876](https://doi.org/10.1016/j.pmcj.2024.101876), abstract only). It does not report that one works. No model, server or approval exists here.

## The cost to the caregiver

Almost every choice in the app keeps questions after the tap and optional (design note 030; the four-hour watching question is one the app raises itself). This one interrupts, and it is new work that the caregiver did not start. It should not be built until someone can say how often it would ask.

## Shape, if it is ever built

The prompt, one line with three buttons:

> Did you see agitation in the last 10 minutes? **Yes** · **No** · **Not sure**

Stored for each prompt:

| Field       | Meaning                      |
| ----------- | ---------------------------- |
| Flag ID     | Which sensor flag asked      |
| Shown at    | When the prompt appeared     |
| Answer      | Yes, no, not sure, or missed |
| Answered at | When                         |
| By          | Caregiver code               |

## What it must never do

- It is not an alarm. Nobody's safety may depend on it, and the screen may not suggest it (P-12).
- A missed prompt is stored as missed, never as "no".
- A "yes" is not a log. The caregiver still taps the behavior, so ratings come from the same logs as today and `docs/test-cases.json` is untouched.
- It does not say which behavior the model thinks it saw. That would lead the answer (inference).

## Open before any build

None of these is settled here. Step 7.1 asked for the prompt, the stored fields and the limits; the rest of this note is a proposal.

- Where the flag comes from and how it reaches the phone (server, P-03, P-04; design note 020).
- Whether an app in a care setting may prompt staff (the principal investigator, IRB).
- The most prompts in a shift, and what happens past it.
- Whether a prompted answer may count as a label at all. The caregiver was told where to look, so it is not an independent observation (inference). Keep such answers apart from unprompted logs.

## Kill when

In a test with made-up events, prompts are ignored more often than answered, or unprompted logging drops once prompts start.
