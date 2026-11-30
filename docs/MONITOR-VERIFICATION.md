# Project Constellation 0.26.0 — verification record

Source starts at main 5f1b103297f9f45cf9d9adb1d2c7876a0c7b5e6f, retaining the
published 0.25.0 lineage. This committed record identifies candidate evidence;
matching final hosted runs and release receipts establish artifact acceptance.

## Local implementation evidence

- All 54 commands in the root Node regression suite passed on the candidate,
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
