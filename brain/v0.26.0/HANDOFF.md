# Project Constellation 0.26.0 handoff

The v0.25.0 prerelease is the accepted baseline. The v0.26.0 candidate is based on main merge commit `5f1b103297f9f45cf9d9adb1d2c7876a0c7b5e6f` and is being prepared on `release/v0.26.0`. The unified release workflow is the publication authority: it rebuilds the extension, desktop, Windows setup, native monitor and Computer Tools, verifies checksums and publishes the immutable prerelease plus live Wiki only after every required workflow passes.

This release adds configurable conversation closeout runway, prominent capacity warnings during active agent work, automatic local-only continuation checkpoints, visible local checkpoint status in chat details, and acknowledged trusted GitHub/Google Drive approval automation with strict scope guards. It also fixes the settings-render race that could overwrite unsaved approval policy changes.

Preserve the distinctions between provider-reported hard limits and local capacity estimates, local checkpoints and verified remote backups, a provider dialog closing and an external connector action actually succeeding, and code-level test evidence versus owner account acceptance.

The owner authorized continuing improvements and versioned release closeout. Do not publish historical bundles or mutate unrelated project data. Run the complete unified release workflow; its Windows acceptance includes setup, repair, diagnostics, rollback, owner GUI, installed hub lifecycle and reversible integration. Verify the final public tag, release asset readbacks, SHA256 sums, release receipt, exact source tree and live Wiki after publication.

External acceptance remains explicit: physical audio/OS notification visibility, owner Chrome/Edge/Opera GX/Firefox profile enrollment, permanent Firefox signing, Windows publisher signing and signed-in account backup/restore round trips. Never claim those are complete based solely on hosted automation.
