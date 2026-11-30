# Project Constellation 0.26.0 — Profile control and reliable long runs

This release brings conversation runway protection into the downloadable build,
adds precise profile and provider controls to Agent Monitor, and improves the
Rust hub and browser bridge without removing existing workflows or records.
The source continues from released 0.25.0 and the accepted runway changes on
`main` at `5f1b103297f9f45cf9d9adb1d2c7876a0c7b5e6f`.

## Install and try it

Use **Constellation-0.26.0-Windows-Setup.exe** for the compact Rust hub, browser
sensors and native Computer Tools. Choose **Install / Repair**, then reload the
enabled sensor in each browser/profile. Keep existing extension data and
account configuration. The matching checksum file verifies the downloaded EXE.

The full desktop shell remains available as
**Project-Constellation-v0.26.0-Windows-Desktop-Setup.exe** and
**Project-Constellation-v0.26.0-Windows-Portable.zip**. The Chromium extension,
Firefox sensor, Linux browser hub and exact source are separate release assets.

In Agent Monitor, name the browser profiles, connect the hub, select one profile
and provider, and use **Test alert**. Press **N** or **Shift+N** to move focus
through pending incidents; **Enter** activates the focused button. **/** focuses
search. **Clear filters** returns to the complete observed inventory.

## One precise view of the profiles you choose

The profile filter distinguishes separate profiles in the same browser even
when they use the same name or open the same conversation URL. Provider,
browser, profile and search filters apply to both activity and the attention
inbox. Counts make the active scope visible. Profile labels are user labels;
they do not claim to authenticate or discover a provider account.

A disappearing selected profile stays selected with an unavailable-source
label. It cannot silently expand the view to other profiles. Duplicate names
receive an identity suffix that is long enough to distinguish them. Standalone
local observations retain the configured profile name.

Changing the visible scope stops batch actions that have not been dispatched.
Already-sent requests finish and retain their individual outcomes. Live updates
preserve the focused action for the same document/run; a replacement document
does not inherit focus from a stale action. Every matching row remains rendered.
The Accounts & Connections and Autopilot links now open the actual settings views.

## Protect time for a proper handoff

Capacity Guard protects a configurable closeout reserve, initially 24 messages
and 50,000 measured characters, within its conservative local thresholds.
Stored and already-loaded transcript evidence, structured/tool messages and
recent response size contribute to early warnings. Provider hard-limit text
remains authoritative. These are local estimates, not provider token counts or
a guarantee of how much capacity a model has left.

Local checkpoints save the captured handoff and its conversation, project,
knowledge and file references without waiting for Drive. Checkpoint details
distinguish local persistence from verified remote backup. Conversation
branching and provider recovery remain separate controls.

This release also fixes checkpoint races discovered in the new pathway:

- An escalation arriving during a save is coalesced into a serialized follow-up
  and must itself be durably saved before callers receive success.
- A late weaker observation cannot downgrade stronger evidence within that save.
- Only a confirmed save advances the content monitor's checkpoint watermark.
  Two failed overlapping requests cannot invent a saved state.
- Navigation, late replies and cancelled dispatches cannot acknowledge a save
  for the wrong conversation. A failed save retains a bounded retry cooldown.
- Stored turn enrichment and the strongest finite message/character counts
  survive the final checkpoint marker write.

## Scoped approval automation

The owner-authorized Approval Autopilot is available across supported provider
surfaces. It requires both enablement and explicit acknowledgement in settings.
It recognizes GitHub and Google Drive prompts with an exact
**Allow for this conversation** control. The separately enabled fallback may
choose **Allow once**. Unknown connectors, broader/account-wide grants, sign-in
and ambiguous scopes remain visible for direct review. An uncertain click stops
for review; the dialog must close before the decision is recorded as accepted.
Approval recovery never submits a conversation message or clicks provider Retry.

## Faster full-fleet coordination

The browser bridge calculates UTF-8 scalar widths directly and indexes exact
session/incident contexts. It retains Unicode boundaries, first-match behavior,
all observations and the complete existing protocol. Focus requests revalidate
the document, run, availability and source connection after asynchronous browser
lookups. Refresh results distinguish accepted, superseded and unavailable
observations.

The source-bound bridge report contains 31 alternating paired runs with full
output-hash equality. At 128 sessions, median fresh-adapter initialization and
complete first synchronization fell from **24.68 to 13.92 ms**; a complete
acknowledged observation batch fell from **7.65 to 3.56 ms**. The latter's p95
fell from **18.17 to 5.60 ms**. These are controlled browser/API fixtures, not
end-to-end provider, disk or rendering claims.
Some tails increased: the 8-session stable-refresh wall p95 rose from 1.78 to
2.31 ms, the 128-session changed-refresh wall p95 from 8.54 to 9.15 ms, and the
128-session fresh-adapter CPU p95 from 56.71 to 82.62 ms. The complete report
retains these results; the selected median gains are not a universal latency win.

The Rust hub shares one immutable encoded snapshot among connected profiles
instead of cloning and serializing its JSON tree for each recipient. The frame
header and body use one complete write path, preserving fragmented/interrupted
writes, size validation, durable acknowledgements, reply priority and snapshot
coalescing. In seven alternating paired runs with optimized Rust readers, the 16-profile
workload delivered all 96 updates in a median **1,146.30 ms**, down from
**1,811.22 ms**. Broker CPU fell **78.95%**, total native CPU **42.39%** and
broker peak RSS **63.75%**. Median per-run acknowledgement p95/p99 fell from
**17.84/30.16 ms** to **8.15/12.24 ms**. The worst single candidate ACK was
109 ms versus 47 ms at baseline, so this is not a guaranteed maximum-latency
claim. The report retains both the optimized-reader and Python-consumer
contention experiments and their complete distributions.
No dependencies or protocol limits were added or removed.

The real Chromium dashboard benchmark preserves every matching row: at the
largest workload, all 2,000 chats and 1,000 incidents are rendered. The frozen
runtime removes duplicate per-row field arrays while preserving exact context,
focus, delivery text, snooze expiry and age labels. In seven alternating pairs,
median post-GC JavaScript heap fell from **4,407,124 to 4,275,864 bytes (3.0%)**.
Cold rendering was **382.3 → 382.9 ms**; unchanged refresh **23.5 → 23.2 ms**.
Changed refresh remained slower at **21.0 → 21.9 ms**, with p95/p99
**23.3 → 26.1 ms**. At 1,000 chats, unchanged refresh was **15.1 → 16.6 ms**;
the 100-chat candidate used 45,116 additional heap bytes. These results qualify
the richer controls' cost and do not claim a universal dashboard speedup.
`AGENT-MONITOR-PERFORMANCE-0.26.0.json` retains all three complete datasets,
including the earlier slower candidates. Compare paired measurements within a
run; different hosted machines produced different absolute timings. With seven
samples, the reported p95/p99 are the maximum sample. This is JavaScript heap,
not total browser memory, and the benchmark is not a provider-response test.

## Verification and release evidence

Release preflight also hardened two packaging boundaries. Historical imported
source is verified by its immutable recorded commits, preserving all tree,
history and file checks when upstream branches advance. Native payload and
Electron versions derive from package metadata, with regression checks for
version parity and source fingerprints.

See `MONITOR-VERIFICATION.md`, the original, RECHECK and FINAL
`RELEASE-OPTIMIZATION-0.26.0` reports, `AGENT-MONITOR-PERFORMANCE-0.26.0.json`,
`NATIVE-BRIDGE-PERFORMANCE-0.26.0.json` and the native performance report.
The exact release source must pass the retained browser/core, Linux/Windows
native transport, Computer Tools, local recovery, Windows setup/repair/rollback
and packaged desktop workflow families. The unified release job binds source,
build receipts, hashes and artifact readbacks, then updates the live Wiki.

This remains a prerelease while Windows publisher signing, permanent Firefox
signing, physical speaker/OS-notification confirmation, owner profile enrollment
and signed-in backup/restore round trips remain open. Configured distributions
retain the product OAuth client IDs. Provisioning and fixtures do not establish
an authenticated account round trip.
