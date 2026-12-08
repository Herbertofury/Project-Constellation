# 0.27.12: focused browser Home checkout

Functional change: PR #89, head `469e6805b69a7d3eda1837d5f437feed4c368eb7`.
The relevant runtime change is Electron navigation completion and error
handling. This is a correctness fix, not a speedup. No controls, tests, or
browser capabilities were removed.

- Shrink Anything 0.1.3: read-only Desktop scan completed. The changed callbacks
  are live Electron and renderer entry points; no proposed destructive cut was
  accepted. Unrelated findings are not part of this release.
- Fast Anything 1.7.0: profiled the focused workspace and main IPC fixtures. The
  ordinary normalization routine used about 1 ms of profiled self-time across
  the fixture; this is not a full desktop or cold-start result. The changed
  action waits on Chromium navigation, not a CPU kernel. No port was promoted.
- Rust Anything 5.1.1: Desktop TypeScript/JavaScript analysis completed, with 25
  units and no parser errors. There is no standalone compute operation in this
  patch; the affected behavior needs Electron WebContents and renderer events.
- Google migrate-to-Rust: no supported port pilot for this change. Moving a
  short state check across a bridge would still require the same Chromium
  navigation and renderer IPC; it would not resolve the original failure.

Source fixture and Windows packaging evidence are separate from live sign-in
or access to owner files.
