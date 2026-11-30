# Conversation runway and closeout protection

## Purpose

Prevent long-running agent work from reaching a provider conversation limit without warning, a durable local checkpoint, and a continuation path. Constellation cannot increase a provider's actual context or conversation-length limit. Its capacity display is a conservative local estimate based on observed conversation messages, transcript size, active-branch structure, tool/app messages and recent response size.

## Capacity stages

- **Clear:** below the configured warning boundary.
- **Watch:** early warning; large recent responses and structured/tool activity can escalate this stage before visible message count alone would.
- **Handoff:** the reserved closeout boundary has been reached. Stop adding unrelated work, save state and prepare a continuation while the provider still accepts messages.
- **Reached:** the provider explicitly reports its maximum conversation length. This signal outranks stale running/network evidence.

The planner protects a configurable closeout reserve in both turns and captured characters. Defaults are 24 turns and 50,000 captured characters, bounded by the configured handoff thresholds. These values are not provider token counts or guaranteed remaining capacity. Provider limits vary by model, account, plan and feature.

## Automatic local checkpoints

When the capacity state escalates or the safety estimate grows materially, the content monitor requests a local-only checkpoint. The background worker coalesces concurrent saves per conversation and suppresses duplicates unless the state escalates or the observed transcript grows by at least eight messages or 16,000 characters. A checkpoint contains the captured handoff markdown, conversation identity, project/baseline reference when available, recent turn references, knowledge/file references and capacity evidence.

Automatic checkpointing does not wait for Google Drive, does not submit a provider message, does not branch a conversation, and does not click provider retry controls. Manual handoff/branch flows retain their existing Drive round-trip behavior when configured. The dashboard must distinguish local persistence from verified remote backup.

## Approval autopilot

Approval automation is separate from capacity recovery. It only runs when Approval Autopilot is enabled and acknowledged in the user's settings. The current automatic allowlist recognizes GitHub and Google Drive. It may click only the explicit **Allow for this conversation** control when the setting permits it, or **Allow once** when the one-time fallback is enabled. It does not select account-wide or broader grants. Unknown connectors, ambiguous dialogs, and broader scopes remain manual and visible. Each successful decision is recorded on the chat with connector, scope, timestamp and source.

A browser API acceptance is not proof that the provider completed the requested operation. The monitor must verify the resulting state before describing an action as successful.

## Verification requirements

- Capacity tests cover early warning, closeout-reserve boundaries, exact provider maximum copy, large recent turns and structured/tool branch pressure.
- Static integration tests verify the background checkpoint route, local-only behavior, per-chat concurrency coalescing, duplicate suppression and approval scope guards.
- Full `npm run verify`, rendered browser smoke, native broker tests, Windows setup/repair/rollback and packaged desktop acceptance remain required before release.
- A release must report local-only checkpoints separately from remote round-trip verification and must not claim provider token-level remaining capacity.

## Checkpoint acknowledgement and navigation

A checkpoint request that arrives while another save is running retains its strongest capacity evidence in one pending follow-up. Saves for that conversation execute serially, and callers wait until pending evidence is persisted. Unrelated conversations save independently. The content monitor advances its saved state only after a confirmed response; attempts have their own bounded cooldown. Stronger warnings can bypass the ordinary cooldown without launching concurrent same-chat writes. Failed, cancelled and old-navigation replies cannot acknowledge another conversation or roll back a newer saved state. No retry polling loop or provider operation is introduced.
