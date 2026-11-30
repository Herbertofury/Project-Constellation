# Current continuation: Project Constellation 0.26.0

Read `brain/v0.26.0/COMPASS.json`, `STATUS.json`, `HANDOFF.md`,
`docs/v0.26.0-release-notes.md`, `docs/CONVERSATION-RUNWAY.md`, and the
v0.26.0 optimization/stack carry-forward receipts before continuing.

The accepted baseline is the published v0.25.0 prerelease. The v0.26.0 release
candidate is based on main merge commit `5f1b103297f9f45cf9d9adb1d2c7876a0c7b5e6f`
and the `release/v0.26.0` branch. The unified release workflow is the
publication authority and must pass Linux/browser, native transport, Windows
desktop, Windows setup/repair/rollback, native monitor, Computer Tools and
local recovery gates before it creates the immutable tag and release.

This candidate protects conversation runway with configurable turn/character
reserves, active-work warnings and automatic deduplicated local-only checkpoints.
Chat details show local checkpoint freshness and capacity stage; local saves
must never be described as verified Drive round trips. Trusted approval
automation is explicitly enabled and acknowledged, limited to GitHub/Drive
conversation-only or one-time controls, and refuses broader or unknown grants.
The approval settings UI preserves unsaved drafts across unrelated renders.

Preserve every existing project, browser, desktop, native and Computer Tools
capability. Keep external acceptance boundaries explicit: physical sound/OS
notification visibility, owner profile enrollment, permanent Firefox signing,
Windows publisher signing and signed-in backup/restore round trips.

## Historical continuation records

The following notes retain earlier version lineage and technical operating
guidance. Checkout paths and release checks are portable across maintainer
machines. Older version strings do not override the current release record.

# Contributor and agent continuation

## Canonical state

- Local checkout: `<PROJECT_CONSTELLATION_CHECKOUT>` (replace this placeholder with your own absolute checkout path).
- GitHub: `Herbertofury/Project-Constellation`
- Release authority: matching public tags, release receipts, source trees and completed hosted checks.
- Base lineage: v0.13.0; historical development line: v0.17.6 within v0.17.x. Current published records take precedence over these earlier version labels.

ProjectDump is historical input only. Do not write Project Constellation changes back into it. Preserve unrelated ProjectDump content.

## Start-of-work checklist

1. Read `AGENTS.md`, this document, latest `CHANGELOG.md`, release receipt, and the highest-versioned `brain/` state present. Never hardcode an older brain version as the continuation authority.
2. Run `git status`, inspect the public remote/tag/release state, and compare the source commit/tree with the matching release receipt before assuming currentness.
3. Run `npm run verify` to establish the local baseline.
4. Treat generated `build/` and `logs/` as disposable; never infer release success from stale output.

## Engineering invariants

- Preserve provider content and native functionality.
- Do not add content-script network traffic.
- Keep observations bounded, batched, idle-scheduled, and visibility-aware.
- Use semantic/accessible selectors with provider-specific priority and tested fallback.
- Do not claim completeness beyond recorded coverage.
- Separate OAuth tokens from exported/synced state.
- Keep production build/release gates truthful.
- Maintain the stable manifest key/extension ID unless a coordinated OAuth migration is explicitly approved.

## End-of-work checklist

1. Add/update tests and run full verification.
2. Update docs/wiki/changelog for behavior changes.
3. Build production only with secure OAuth client ID injection.
4. Load/test the actual built extension in Chrome and exercise signed-in Google, GitHub, ChatGPT, storage, service-worker restart, restore, and failure states.
5. Package, checksum, sign/tag/commit, publish the release and Wiki, and verify the public tag, source tree, asset readbacks and release receipt agree.
6. Record unresolved external acceptance explicitly; never translate “code path tested” into “account integration verified.”


## v0.17.6 continuation checkpoint

- Treat explicit provider terminal UI as authoritative: delivery timeout/interrupted send failures and provider-declared maximum conversation length are red Critical even if stale network/tool evidence looks active.
- Current ChatGPT terminal cards may be plain styled DOM. Use the bounded current-frontier fallback in Live Sentinel/content health; do not regress to ARIA-only detection.
- Keep historical/quoted error text out of current-state detection. Long-chat status collection must favor the newest bounded controls.
- Pulse/Popup bucketing must use `healthState` as well as `status`, especially `capacity-reached` with an otherwise idle provider status.
- Never auto-click provider Retry or auto-branch on a hard limit; recovery remains explicit user action.
