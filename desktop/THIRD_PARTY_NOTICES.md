# Third-party notices and research provenance

Constellation Commander is an independent application that includes the licensed session-history components listed below.

The design was informed by the public tool surface and documentation of Desktop Commander / Remote Desktop Commander and the open Model Context Protocol specification. Desktop Commander's hosted remote-service implementation is proprietary and was not copied.

Public references:
- https://github.com/desktop-commander/remote-desktop-commander
- https://github.com/wonderwhy-er/DesktopCommanderMCP
- https://modelcontextprotocol.io/

The upstream local DesktopCommanderMCP project is MIT licensed. Constellation's Desktop Commander compatibility code is an original implementation; that reference is retained for provenance and future interoperability work. The incorporated Orca components are documented below.

## Orca Session History

Session discovery, provider parsers, SQLite storage and indexing, query planning,
transcript preview and resume-command construction include source from
[stablyai/orca](https://github.com/stablyai/orca), release v1.4.284, commit
`d02f63665294434d86853308bdff93e484b43ca2`.

Copyright (c) 2026 Lovecast Inc. Licensed under MIT. The complete notice is
distributed in `src/session-history/upstream/LICENSE.orca`. The manifest at
`src/session-history/upstream/provenance.json` records source hashes, adaptations,
bundled dependency versions and output hashes. Constellation-specific adapters
provide filesystem scope, worker lifecycle and WSL packaging. These components
do not imply affiliation with or endorsement by Orca or Lovecast Inc.

The generated session bundles also include these dependencies, with their full
licenses distributed alongside the bundles:

| Dependency | Version | License | Distributed notice |
| --- | --- | --- | --- |
| @noble/hashes | 1.8.0 | MIT | `src/session-history/upstream/licenses/noble-hashes.txt` |
| stream-chain | 4.2.6 | BSD-3-Clause | `src/session-history/upstream/licenses/stream-chain.txt` |
| stream-json | 3.7.0 | BSD-3-Clause | `src/session-history/upstream/licenses/stream-json.txt` |
| zod | 4.6.7 | MIT | `src/session-history/upstream/licenses/zod.txt` |

## Native terminal and terminal display

The desktop package includes [Microsoft node-pty](https://github.com/microsoft/node-pty)
1.1.0 under MIT and [xterm.js](https://github.com/xtermjs/xterm.js) 6.0.0 with its
fit addon 0.11.0 under MIT. Their original notices and licenses remain in the
distributed dependencies.

Constellation applies reviewed lifecycle repairs to node-pty's POSIX and Windows
output-close fallbacks. A paused output reader suspends the fallback timer;
resume and data events rearm it. This prevents a slow durable-output sink from
losing the final terminal bytes. Windows natural exit also closes the exact
owned input socket and waits for the console-output worker to terminate before
emitting public exit. It does not rediscover or kill processes using an exited
shell's PID. Early worker readiness cannot reconnect a disposed output socket.

`scripts/patch-node-pty-output.cjs` and
`scripts/node-pty-windows-patches.cjs` pin each original and modified source hash,
preserve upstream copyright notices, and refuse unknown versions or source.
Source and runtime evidence, including the distinction between portable worker
tests and actual Windows execution, are recorded in
`docs/PTY-OUTPUT-VERIFICATION-0.27.0.json` in the project repository. These
modifications are Constellation's responsibility and do not imply endorsement by
Microsoft or the upstream projects.
