# Pull request reconciliation for 0.27.0

PR60 consolidates the implemented and retested 0.27 work. Historical PR8 (lifecycle), PR20 (PC Bridge), PR44 (Task Recovery companion), and related older continuation branches were previously closed during a cloud-only continuation. Closure was not proof their semantics were present in main. This release explicitly restores the missing lifecycle states, compatibility adapter and companion, and tests them alongside the current architecture.

The accepted 0.26 release was 01449ad4a6e019bc3b5a96e35348f84b07e9c620; subsequent main baseline 7059856cb0a49a5329894b31e6df357771861434 contained roadmap updates. Earlier unpublished 0.27 files were unavailable after reconnection, so this candidate was reconstructed from immutable heads and retained requirements and certified again. Verified GitHub source checkpoints preserve the reconstruction.

Required proof is the final PR source, completed seven-family unified workflow, immutable release artifacts/receipt/hashes, downloaded-byte readback and live Wiki synchronization. Keep tracker issues for physical owner-profile, account-round-trip, signing, external automation access and WSL acceptance open until that evidence exists. Do not close an issue merely to make the issue count zero.
