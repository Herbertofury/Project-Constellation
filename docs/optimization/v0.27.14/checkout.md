# 0.27.14 local text edit checkout

[PR #93](https://github.com/Herbertofury/Project-Constellation/pull/93)
reuses the existing strict UTF-8 reader for the edit path. No file actions
or checks are cut. The exact fixture reproduces an unwanted rewrite on .13
and proves rejection or semantic edit without collateral byte changes.

- Shrink Anything 0.1.3: read-only Desktop scan; no cut accepted.
- Fast Anything 1.7.0: profiled two focused Node tests, not an end-to-end
  desktop speed claim; no port promoted.
- Rust Anything 5.1.1: 25 TypeScript/JavaScript units examined. This patch
  delegates validation to Node's native TextDecoder; not a portable
  compute hotspot shown to benefit from crossing a runtime boundary.
- Google migrate-to-Rust: no proven port candidate. Corruption is resolved
  by sharing strict validation, not by changing runtime or tool permissions.
