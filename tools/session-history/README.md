# Rebuilding the pinned session engine

Normal application builds use the reviewed CJS bundles in
`desktop/src/session-history/upstream/`. They need Node 24+ (or the packaged
Electron runtime) and no additional JavaScript packages for the session engine.

The source reference is `stablyai/orca` **v1.4.284**, commit
`d02f63665294434d86853308bdff93e484b43ca2`. Reuse the registered read-only sparse
reference at `build/references/orca` in the canonical project root. Do not create
another development copy. The builder refuses a different commit or tracked
modifications. Its locked build packages are isolated from application packages.

```sh
npm ci --prefix tools/session-history --no-audit --no-fund
node tools/session-history/build.mjs
node tools/session-history/build.mjs --check
node --test desktop/tests/session-history-*.test.mjs
```

For a new environment, fetch that exact source commit into the designated
reference location and make the needed `src/` tree and root `LICENSE` available.
`--reference PATH` and `--dependencies PATH` are supported for audited alternate
locations; generated source-location comments mean byte-for-byte checks should
use the same canonical layout as the committed build.

The build emits the engine, native foreign-SQLite worker, framed WSL SQLite
reader, isolated WSL filesystem reader, synthetic upstream fixture helper,
upstream license, four dependency licenses and a provenance manifest. The
manifest records every included upstream source SHA-256, exact dependency
version, adapter SHA-256, strict source-patch match and output SHA-256. Do not edit
generated bundles by hand.

## Host adapters

- Export only the released session discovery, query, index, preview, child and
  resume boundary. Constellation owns settings, consent, worker lifecycle, MCP,
  federation, CLI and renderer integration.
- Locate native SQLite workers next to the engine bundle; use worker threads.
- Enforce inherited lexical/canonical filesystem scope in metadata/stream
  readers and the common read-only SQLite constructor, including OpenCode 2 and
  Hermes paths. The application's derived writable index stays host-owned.
- Validate WSL UNC scope before admission without touching a stopped distro;
  perform canonical checks inside the admitted, killable child. Scoped sync
  readers fail closed if they cannot use that admission path.
- Pass only approved guest roots to the framed WSL SQLite reader. Initialize
  policy before its hard-deadline worker starts. The host helper inherits a
  restricted environment and `ELECTRON_RUN_AS_NODE=1` when packaged.
- Add event-driven watch requests to the host filesystem helper. The runtime
  materializes content-addressed helpers outside ASAR and uses existing guest
  Node 24; no automatic guest runtime download/install is performed.

Every source adaptation is a strict expected-count replacement; an upstream
source change therefore requires a reviewed adapter update. The vendored
algorithms and provider behavior otherwise remain at the release pin. Tests use
synthetic transcripts, real native SQLite files, real CLI child processes and
real local HTTP peers. Do not add owner transcripts or account credentials as
fixtures.

Review the [parity matrix](../../docs/SESSION-HISTORY-PARITY-0.27.0.md), update all
pins and notices together, rebuild, run the session suite, and execute packaged
Electron, Windows and browser gates before upgrading this boundary. Source-level
test success does not stand in for physical WSL or owner-account acceptance.
