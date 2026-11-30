# Project Constellation 0.26.0 — verification record

Source starts at main 5f1b103297f9f45cf9d9adb1d2c7876a0c7b5e6f, retaining the
published 0.25.0 lineage. This committed record identifies candidate evidence;
matching final hosted runs and release receipts establish artifact acceptance.

## Local implementation evidence

- All 54 commands in the initial root Node regression suite passed on the candidate,
  including a second complete run under Shrink Anything verification. Source,
  UI and message validation passed with 94 owned UI message types. The local
  production build and unsigned Firefox sensor build passed; local OAuth
  client IDs were not provisioned, so configured distributions remain a hosted
  build responsibility.
- Thirteen runtime checkpoint regressions exercise in-flight escalation,
  strongest active evidence, duplicate/growth decisions, finite/enriched counts,
  independent chats, durable-write failures, SPA navigation, stale callbacks,
  retry cooldowns and cancelled dispatches. They execute the production code.
- Bridge regressions preserve every original assertion and add focus races,
  superseded/failed refreshes and 36 independently referenced Unicode fixtures.
- Dashboard logic covers exact profile/provider scopes, identical labels and
  URLs, disappeared profiles, scoped batch cancellation, keyboard guards and
  same-context versus replacement-document focus.
- Native validation passed 30 unit tests and 19 real child-process transport
  tests, plus formatting and strict Linux/Windows-GNU Clippy checks. Coverage
  includes complete maximum-fleet transport, Unicode, fragmented and interrupted
  writes, frame boundaries, immutable shared frames, durable state and focus
  routing. Windows-GNU Clippy is compilation evidence; it does not establish
  actual Windows runtime behavior. One manual performance harness is explicitly
  ignored in ordinary tests and was invoked for the 28 measured Rust-reader runs.
- Real browser execution was unavailable in the local runtime: the image's
  Chromium launcher has no binary, and the official Playwright download
  returned HTTP 403. No browser pass is inferred from that failed attempt.
  Existing hosted Chromium/Firefox lanes execute the real browser proof.

## Hosted preflight and release repairs

PR #56 exercised the source in actual Chromium/Firefox and Windows runners.
The initial browser/core job passed all 43 discovered browser smoke workflows;
the dedicated monitor browser lane passed its profile, focus, triage and
narrow-screen checks with no page errors. The Linux native lane passed 30 unit
and 19 real-process tests; the Windows lane passed 31 unit and 20 real-process
tests, including restricted-job startup and complete fleet fanout. These are
executed preflight results; the final release still requires matching runs.

Two packaging/provenance failures were repaired without weakening their gates.
Imported source verification now fetches the manifest's immutable commits, so
upstream branch advancement cannot change the historical snapshot under test.
Exact trees, history counts, blobs, bytes and object integrity remain required.
Native payload and Electron version metadata now derive from their package
inputs. Version and helper changes invalidate the native source fingerprint,
and packaged payload validation continues to reject mismatches. A new real-Git
source-verification regression raises the current root suite to 55 commands.

The corrected preflight at `246dcee6e29bfab71a29a19f725f6cf295d50e8a`
(tree `183b550fcad3bb282881a0f25aa06133ce077e96`) passed every triggered
workflow. Its checkout merge was `8c1e68fa4103cbf158656f8137d079e7d2dbd54c`;
that synthetic checkout is not the final release identity.

| Corrected preflight | Passed run |
| --- | --- |
| Browser/core, desktop regressions and full dashboard benchmark | [46473915639](https://github.com/Herbertofury/Project-Constellation/actions/runs/46473915639) |
| Linux/Windows native monitor and Chromium/Firefox | [46473915648](https://github.com/Herbertofury/Project-Constellation/actions/runs/46473915648) |
| Immutable import verification and Linux/Windows Computer Tools | [46473915644](https://github.com/Herbertofury/Project-Constellation/actions/runs/46473915644) |
| Real Windows desktop and packaged portable runtime | [46473915646](https://github.com/Herbertofury/Project-Constellation/actions/runs/46473915646) |
| Real Windows setup, repair, rollback and uninstall | [46473915704](https://github.com/Herbertofury/Project-Constellation/actions/runs/46473915704) |

The Windows setup ran all 11 acceptance checks and 12 owner-window stability
sweeps. Its nested Computer Tools manifest and all six packaged desktop native
executables report 0.26.0; source, payload hashes and clean build receipts were
independently read back. The setup builder passed 32 Rust and eight Python
tests. The final unified workflow reruns the retained local-recovery family,
whose unchanged files do not trigger its PR path filter, along with every
other family on the final merged source.

The initial hosted native production build had both Google and GitHub client
IDs configured. Final published receipts must independently establish that
configuration for the shipped artifacts; configured IDs do not prove signed-in
account backup/restore acceptance.

## Measurements and preservation

`NATIVE-BRIDGE-PERFORMANCE-0.26.0.json` records 31 alternating paired complete
workload runs, exact output parity, source/tool hashes, CPU/wall distributions
and fixture limits. `NATIVE-FANOUT-PERFORMANCE-0.26.0.json` records native
before/after CPU, memory, full delivery and acknowledgement tails, including
both Python-consumer and optimized Rust-reader observations. Do not combine
these distinct measurement methods into a single claimed result.

The CI job runs the existing full-dashboard benchmark at 100, 1,000 and 2,000
sessions, with seven alternating pairs, complete rendered inventories, cold
startup, unchanged/changed refresh and post-GC JS heap. Its JSON and desktop,
triage and narrow-screen screenshots are retained as
`constellation-dashboard-evidence`. Final acceptance must inspect this actual
report; setting up the job is not evidence that it passed.

The reviewed Fast Anything, Shrink Anything and Rust Anything assessments are
recorded in `RELEASE-OPTIMIZATION-0.26.0.json`. Native code stays native; browser
host bindings preserve their API contracts. No capabilities, records, formats,
assets, providers or original test coverage are removed for performance.

## Required hosted and release proof

Retain all six workflow families: browser/core/desktop checks, Linux/Windows
native monitor, native Computer Tools, Windows desktop runtime and portable
acceptance, Windows setup/repair/rollback/uninstall, and local recovery.
The unified release depends on all families. It packages exact source, confirms
clean source identity, validates receipts and SHA-256 checksums, publishes an
immutable prerelease, downloads its bytes again and verifies them, then
synchronizes the live Wiki. Inspect the matching completed jobs and release
receipt before describing those actions as successful.

Physical audio and OS-notification visibility, signed-in account backup/restore,
owner browser-profile enrollment, permanent Firefox signing and Windows
publisher signing remain explicit prerelease boundaries. Prior executed
0.25.0 evidence remains in `MONITOR-VERIFICATION-0.25.0.md`; it does not certify
changed 0.26.0 files.
