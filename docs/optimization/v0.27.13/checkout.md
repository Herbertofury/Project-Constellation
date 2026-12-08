# 0.27.13: Windows taskbar incident priority

The only runtime change is a Rust sort priority for a verified open incident
([PR #91](https://github.com/Herbertofury/Project-Constellation/pull/91)).
It does not add polling, sorting passes, allocations or background work.

- Shrink Anything 0.1.3: ran a read-only scan of the native monitor; no
  cuts. UI rows, sorting, fixtures and existing platform verification stay.
- Fast Anything 1.7.0: its explain mode does not support this native Rust
  test command. No profiler result or speedup is claimed.
- Rust Anything 5.1.1 and Google migrate-to-Rust: no applicable port.
  The edited decision function already runs in the native Rust monitor.

Baseline and candidate exercise the same status snapshot, including exact
incident identity and resolution. Native Windows and Linux checks must pass;
actual owner accounts and shell acceptance are separate.
