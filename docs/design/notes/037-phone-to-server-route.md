# 037. Phone to lab server: the route (plan only, nothing built)

2026-12-25 · Register: F-81 (and F-80) · Lab build only · Self-test and made-up data only · No app or server code in this note

## Problem

The lab server (draft pull request 109, note 023) and the app's send switch (draft pull request 110, note 024) work when the browser and the server are on the same computer. A phone cannot use them, for three reasons:

1. The app page is HTTPS, and a browser blocks an HTTPS page from calling a plain `http://` address on another machine (mixed content). The one exception is the device's own loopback address, and on a phone that is the phone, not the desktop. The server speaks plain HTTP, published on the desktop's `127.0.0.1:8787`.
2. Only the caregiver build is published (GitHub Pages). No phone can open the lab build.
3. A plain-HTTP route on the home network would send the write key unencrypted.

Notes 023 and 024 both leave "the HTTPS route" open and name Tailscale as the first idea. This note is that decision, written for Devin to pick. It was planned twice, separately, as the review gate asks for a hard change: by Claude (Fable 5.2) and by Codex (OpenAI). The two plans are compared below.

## Recommendation

**Tailscale Serve, with the lab build and the server on one private address.** Appetite: one evening. Kill rule: if both phones have not sent a self-test log end to end after two evenings, stop and keep using the manual "Export for research" file.

What it is, in parts:

| Part                      | Choice                                                                                                                                                                                                                                                                                                 | Why                                                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reach                     | The desktop and Devin's own phones are in his existing tailnet. Nothing is opened on the home router and no part of the app or server can be reached from the public internet. The machine's name is public, in the certificate ledger (step 1)                                                        | Tailscale Serve "lets you route traffic from other devices on your Tailscale network" ([Serve](https://tailscale.com/docs/features/tailscale-serve), read 2026-12-25). Funnel is the public version and stays off |
| HTTPS                     | Tailscale Serve ends HTTPS on the desktop at `https://<machine>.<tailnet>.ts.net` and passes requests to `http://127.0.0.1:8787`                                                                                                                                                                       | A real certificate (Let's Encrypt, through Tailscale), so no certificate is installed on a phone by hand. The server keeps listening on this computer only, which Tailscale's page calls best practice            |
| Where the lab build lives | On the same address as the server: the built `dist-lab` folder at `/`, the server at `/v1`                                                                                                                                                                                                             | One address means no cross-site rule (CORS) to keep right, `connect-src 'self'` stays as it is, the lab build is never published, and its storage is not shared with other GitHub Pages sites (F-80)              |
| App build                 | PowerShell, repo root: `$env:VITE_STUDY_MODE="lab"; $env:VITE_SYNC_ORIGIN="https://<machine>.<tailnet>.ts.net"; npx vite build --outDir dist-lab`                                                                                                                                                      | Already supported by pull request 110. `base: "./"` already works at `/`                                                                                                                                          |
| Server settings           | `BIND_ADDR` stays `127.0.0.1`. That is the compose file's doing: the server itself listens on every interface inside its container, so it is run through Compose, never bare with `npm start`, on a machine that is on a network. `ALLOWED_ORIGIN` is not needed when page and server share an address | No server code change                                                                                                                                                                                             |
| Phone                     | Tailscale app on, open the address, add to Home Screen, paste a write key made on the desktop                                                                                                                                                                                                          | The read key never leaves the desktop                                                                                                                                                                             |

Two ways to put the lab build at `/`, to be settled by trying the first:

- **a. Tailscale Serve serves the folder** and mounts the server at `/v1` with `--set-path`. No code. Not confirmed: the Serve pages do not show a folder at `/` together with a proxy on a sub-path, and on Windows serving a folder needs an Administrator console. The review (Codex, reading Tailscale's source, not tried here) says Serve removes the mount path before passing a request on, so the `/v1` mount must point at `http://127.0.0.1:8787/v1`, and `/healthz` needs a mount of its own.
- **b. The server itself serves the folder** (Codex's plan): a small static-file handler in `server/src/index.mjs`, API routes first, the folder mounted read-only in `compose.yaml`. A code change with its own pull request and review. Use it only if (a) does not work.

## What Devin does (plan, in order; none of it is done)

Every step is his: accounts, admin consoles and network settings are not changed by a thread.

1. Tailscale admin console (browser): give the desktop a plain machine name first. Certificate names are published in a public ledger, and Tailscale says not to turn HTTPS on "if any of your machine names contain sensitive information" ([Enabling HTTPS](https://tailscale.com/docs/how-to/set-up-https-certificates), read 2026-12-25).
2. Same console: turn on MagicDNS and HTTPS Certificates.
3. Same console, access rules: only Devin's two phones may reach the desktop on port 443. Tailscale's rules add up, so a wider rule already there still applies: find it and narrow it.
4. Desktop (PowerShell as Administrator, repo root): build the lab app with the address, start the server (`server/README.md`), then start Serve in the background. The exact Serve commands are written when step (a) is tried, because the two-mount form is not confirmed.
5. Phones: Tailscale on, open the address, install, paste the write key. Add a new resident for the test, with made-up logs, and mark it self-test. Do not restore a backup into this install and do not mark a resident that already has logs: marking one sends its whole history, deleted logs included.

## Checks before calling it working

- From a phone on mobile data with Tailscale off: the address does not load.
- From a computer on the home network that is not in the tailnet: port 8787 and the address do not answer.
- From a device that is in the tailnet but is not one of the two phones: the address does not answer.
- Both phones, on Wi-Fi and on mobile data: `/healthz` answers, a log is sent, and a pull on the desktop with the read key returns it unchanged.
- A send is interrupted (Tailscale switched off mid-send) and repeats without a double.
- A wrong key and a write key used to pull are refused, and each shows in the server's audit list.
- The desktop restarts: Docker, the server and Serve come back by themselves.
- The caregiver build on GitHub Pages still has `connect-src 'self'` and no send card.

## What was rejected

| Option                                                         | Why not                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Tailscale Funnel                                               | Puts the server on the public internet. Nothing here needs that                                                                |
| Cloudflare Tunnel                                              | A second provider, a domain and an access rule to keep, for something the tailnet already does                                 |
| Home network with a home-made certificate                      | A root certificate installed on each phone by hand, and it stops working away from home                                        |
| Lab build in a second GitHub Pages folder, server behind Serve | The lab build becomes public, and it would share storage with every other site on that address (F-80), including the write key |
| No route: keep the manual file                                 | Always the fallback. It cannot test the live send, which is the point of the app send                                          |
| A university server                                            | The right home for real data. Not available yet (P-13), and nothing here should wait for it                                    |

## How the two plans differed

| Point                   | Claude (Fable 5.2)                                                                      | Codex                                                                                                         | Taken                                                                                                                                                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route                   | Tailscale Serve, one private address                                                    | The same                                                                                                      | Agreed                                                                                                                                                                                                                                                           |
| Lab build at `/`        | Serve serves the folder                                                                 | The server serves the folder                                                                                  | Try the first, fall back to the second                                                                                                                                                                                                                           |
| Who can reach it        | The tailnet                                                                             | Only the two phones, by an access rule, and check for wider rules                                             | Codex's, step 3                                                                                                                                                                                                                                                  |
| Machine name            | Not raised                                                                              | Pick a neutral name before turning HTTPS on, because the name is public                                       | Codex's, step 1. Also: pull request 110 has a comment in `src/env.d.ts` with what looks like a real tailnet address; replace it with a made-up one before that pull request merges                                                                               |
| Guard against real data | The existing ones: self-test mark, lab build only, the server's refusal of a real class | A permanent "test data only" banner, one fixed test resident, imports and notes switched off in the lab build | Not built now; step 5 asks for a new resident and no restore instead. The lab build is not a caregiver's build, and these change the app being tested. Codex's point stands that a label cannot prove data is made up, so the rule below stays a rule for people |
| Real data               | Never on this route                                                                     | The same                                                                                                      | Agreed                                                                                                                                                                                                                                                           |

## The line for real data

This route is on a personal Tailscale account and a home computer. It carries self-test and made-up data only, and it is never promoted to participant use. Real data needs the PI's written word on where it may live (P-03, P-04, P-13), a university-provided server and accounts, and a new threat model first (`docs/security/threat-model.md`, "If the PI picks option B").

One open question touches even self-test data. Note 023 asks the PI (P-15, question 1) whether Devin's own test logs count as participant data, and says that until he answers they do not leave the desktop. That line was written for logs typed into a browser on the desktop. With this route the logs are made on a phone, stay in that phone's storage, and travel encrypted to the desktop, so it is not the same line. **Assumed, sign-off pending:** until the PI answers, the route carries made-up logs only, under a resident added for the test, and no log about a real person, Devin included. Sending his own real logs from his phone waits for the PI's answer.

## Known limits of the route

- The server sees every request as coming from one address once it is behind Serve, so the audit list's address column and the no-key rate limit stop telling callers apart. Serve adds the caller's Tailscale login as a header and strips copies sent by the caller; recording it would be a small server change, not planned here.
- A write key is not tied to one phone or resident (note 023). Fine for one tester.
- A web page cannot send while it is closed. The next open sends what is waiting (note 024).
- Tailscale's free Personal plan covers this today (pricing page read 2026-12-25). If that changes, the fallback is the manual file.

## Review

Codex reviewed this note and the rest of the pull request on 2026-12-25 (names replaced by roles, no instrument wording, no data). Nine findings, each checked against the code, all taken up. In this note: the self-test line above (the logs do not rest only on the desktop), a new resident and no restore for the test, the mount path, the server's own listening address, the test from a third tailnet device, the loopback exception and the PowerShell form of the build command.

## Credits

Second plan: Codex (OpenAI), run on Devin's desktop through `second-opinion.mjs` on 2026-12-25 from a brief with no instrument wording, no names and no data. Tailscale facts are from Tailscale's own pages on the dates given. AI was used to write this note.
