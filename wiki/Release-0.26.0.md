# Project Constellation 0.26.0 — Conversation runway and scoped approval recovery

This release focuses on preventing long-running agent work from being lost at a provider conversation limit, and making trusted connector permission recovery explicit, narrow and auditable. It preserves existing project memory, capture, desktop, native monitor, setup and Computer Tools capabilities.

## Protect conversation runway before a provider hard limit

Live Chat Health now reserves a configurable closeout budget in both turns and captured characters. Defaults reserve 24 turns and 50,000 characters before the configured handoff boundary. The planner keeps a minimum warning window and uses recent response size, active-branch structure, tool/app messages and transcript growth to estimate pressure.

Capacity states are **Clear**, **Watch**, **Handoff** and **Reached**. A handoff warning remains visible even while an agent is actively working or using tools. Provider-declared maximum-length errors remain authoritative. The estimates are conservative local signals, not provider token meters and not a claim about exact remaining context.

## Automatically preserve local continuation checkpoints

When capacity escalates or the transcript grows materially, Constellation creates a local-only handoff checkpoint containing the conversation identity, captured handoff markdown, capacity evidence, recent turn references, project baseline references and relevant file/knowledge references.

Checkpoint saves are coalesced per conversation and deduplicated until capacity state or transcript evidence changes materially. They do not wait for Google Drive, submit a provider message, branch the conversation or click provider Retry. Manual handoff and Branch & Continue retain their existing remote synchronization behavior when configured.

Chat details now show the timestamp and capacity stage of the saved **local closeout checkpoint**. Local persistence is intentionally distinguished from a verified Google Drive round-trip backup.

## Trusted connector approval autopilot

Approval Autopilot remains off by default. It only operates after the user explicitly enables it and acknowledges the scoped policy in Constellation Home.

The current trusted allowlist is GitHub and Google Drive. Automatic approval is restricted to the exact **Allow for this conversation** control, or the separately enabled **Allow once** fallback. Broader/account-wide/privileged scopes, unknown connectors and ambiguous prompts remain manual. Constellation verifies that the provider dialog closes before reporting an approval as accepted, and records connector, scope, timestamp and decision source in chat history.

Manual scans never grant permission. The automation does not submit messages or click provider Retry controls.

## Settings and reliability fixes

Approval-policy drafts are preserved when unrelated settings sections rerender. Saving Live Chat Health can no longer silently overwrite unsaved approval choices. Approval policy changes are explicitly saved and the UI distinguishes unsaved, saving, saved and failed states accurately.

## Verification and prerelease boundaries

The merged candidate passed full browser/core verification, browser-monitor tests, Linux and Windows native transport tests, Windows desktop/Electron smoke, installer/portable build, fresh portable launch and checksum receipt, plus Windows setup/repair/rollback acceptance. The v0.26.0 unified release workflow reruns all required release families and creates the immutable GitHub prerelease only after those gates pass.

Physical audio/OS notification visibility, owner profile enrollment, signed-in account backup/restore round trips, permanent Firefox signing and Windows publisher signing remain explicit external acceptance boundaries; automated tests do not claim those user/account outcomes.
