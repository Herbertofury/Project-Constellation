# Constellation 0.27.0: published and verified

Version **0.27.0 is a published prerelease**. PR60 merged to
`02be6690ddf4ff1bf53cbcb184eac15ed34bc001`, tree
`4f8f89883448bc1829e5638e9d0b18a67c1b8241`.
The published release tag points to that commit. Unified workflow
`46547249743` passed all seven required families and the publish job. All 17
live asset hashes match the staged bytes; all 1,103 source-archive files match
Git objects and modes. The publisher downloaded and verified every declared
checksum entry, compared the manifest, and synchronized the Wiki. See
`releases/v0.27.0/PUBLICATION-RECEIPT.json` and `INDEPENDENT-READBACK.json`.

For Session History and Terminal, use the **Windows Desktop installer** or
**Windows Portable ZIP** from the matching release. The compact Windows Setup
installs the native browser hub and stages browser sensors. Open Session history
or press Ctrl+Shift+F, enable local indexing, and inspect the source coverage.

Owner profile/audio checks, signed-in Google/GitHub backup-and-restore,
permanent Firefox and Windows publisher signing, and actual owner WSL
acceptance remain open. Configured OAuth clients in the production package do
not establish an authenticated account round trip.

PR61 is a separate broader roadmap proposal. Automatic approval review rejected
its protected-default-branch merge during this session for insufficiently
specific authorization. Its branch can be prepared for review; do not treat
this release closeout as approval to merge that proposal.

Preserve local indexing consent and source-host identity. Never run a peer
resume command locally. Approval scans never resume paused output. An uncertain
external action remains journaled until a genuinely new output epoch. Keep
complete inventories, original transcripts, byte-equivalent source archives and
the existing capability set. Do not move the published release tag or replace its verified asset bytes.
GitHub immutable releases are not enabled for this release.

The earlier unpublished worktree was unavailable after reconnection. This
release was reconstructed from immutable source and retained requirements,
tested again, and checkpointed to GitHub. Earlier transient candidate results
were not used to certify the reconstructed release. This handoff is a later
publication record; it is not claimed to be part of the published source ZIP.
